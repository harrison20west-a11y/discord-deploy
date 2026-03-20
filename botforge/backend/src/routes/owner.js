const express = require('express');
const { db } = require('../lib/db');
const { requireAuth, requireOwner } = require('../middleware/auth');
const { BotRunnerService } = require('../services/bot-runner');
const jwt = require('jsonwebtoken');
const { logger } = require('../lib/logger');

const router = express.Router();

// All owner routes require owner role
router.use(requireAuth, requireOwner);

// ── Platform Overview ─────────────────────────────────────────────────────────
router.get('/stats', async (req, res) => {
  const [users, bots, revenue, activity] = await Promise.all([
    db.query(`
      SELECT
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '24 hours') as new_today,
        COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '7 days') as new_this_week,
        COUNT(*) FILTER (WHERE tier = 'free') as free_count,
        COUNT(*) FILTER (WHERE tier = 'hobby') as hobby_count,
        COUNT(*) FILTER (WHERE tier = 'pro') as pro_count,
        COUNT(*) FILTER (WHERE tier = 'business') as business_count,
        COUNT(*) FILTER (WHERE is_suspended) as suspended_count
      FROM users
    `),
    db.query(`
      SELECT
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE status = 'running') as running,
        COUNT(*) FILTER (WHERE status = 'crashed') as crashed,
        COUNT(*) FILTER (WHERE status = 'stopped') as stopped,
        COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '24 hours') as new_today
      FROM bots
    `),
    db.query(`
      SELECT
        COALESCE(SUM(amount_cents) FILTER (WHERE status='paid'), 0) as total_revenue_cents,
        COALESCE(SUM(amount_cents) FILTER (WHERE status='paid' AND created_at > NOW() - INTERVAL '30 days'), 0) as mrr_cents,
        COALESCE(SUM(amount_cents) FILTER (WHERE status='paid' AND created_at > NOW() - INTERVAL '24 hours'), 0) as today_cents,
        COUNT(*) FILTER (WHERE status = 'paid') as paid_invoices,
        COUNT(*) FILTER (WHERE status = 'open') as open_invoices
      FROM invoices
    `),
    db.query(`
      SELECT action, COUNT(*) as count
      FROM activity_log
      WHERE created_at > NOW() - INTERVAL '24 hours'
      GROUP BY action ORDER BY count DESC LIMIT 10
    `),
  ]);

  res.json({
    users: users.rows[0],
    bots: bots.rows[0],
    revenue: revenue.rows[0],
    topActions: activity.rows,
  });
});

// ── Users Management ──────────────────────────────────────────────────────────
router.get('/users', async (req, res) => {
  const { page = 1, limit = 50, search, tier, role, status } = req.query;
  const offset = (page - 1) * limit;
  const conditions = [];
  const params = [];

  if (search) {
    params.push(`%${search}%`);
    conditions.push(`(u.email ILIKE $${params.length} OR u.username ILIKE $${params.length})`);
  }
  if (tier) { params.push(tier); conditions.push(`u.tier = $${params.length}`); }
  if (role) { params.push(role); conditions.push(`u.role = $${params.length}`); }
  if (status === 'suspended') conditions.push('u.is_suspended = true');
  if (status === 'active') conditions.push('u.is_suspended = false AND u.is_active = true');

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  params.push(limit, offset);

  const result = await db.query(
    `SELECT u.id, u.email, u.username, u.role, u.tier, u.is_active, u.is_suspended,
            u.suspension_reason, u.last_login_at, u.created_at,
            COUNT(b.id) as bot_count,
            s.stripe_customer_id, s.status as sub_status
     FROM users u
     LEFT JOIN bots b ON b.user_id = u.id
     LEFT JOIN subscriptions s ON s.user_id = u.id
     ${where}
     GROUP BY u.id, s.stripe_customer_id, s.status
     ORDER BY u.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  const countResult = await db.query(
    `SELECT COUNT(*) FROM users u ${where}`,
    params.slice(0, -2)
  );

  res.json({ users: result.rows, total: parseInt(countResult.rows[0].count), page: parseInt(page) });
});

// ── All Bots Management ────────────────────────────────────────────────────────
router.get('/bots', async (req, res) => {
  const { page = 1, limit = 50, status, userId } = req.query;
  const offset = (page - 1) * limit;
  const conditions = [];
  const params = [];

  if (status) { params.push(status); conditions.push(`b.status = $${params.length}`); }
  if (userId) { params.push(userId); conditions.push(`b.user_id = $${params.length}`); }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  params.push(limit, offset);

  const result = await db.query(
    `SELECT b.*, u.email as user_email, u.username as user_username, u.tier as user_tier
     FROM bots b
     LEFT JOIN users u ON u.id = b.user_id
     ${where}
     ORDER BY b.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  res.json(result.rows.map(b => ({ ...b, bot_token_encrypted: undefined })));
});

// ── User Actions ────────────────────────────────────────────────────────────────
router.post('/users/:userId/suspend', async (req, res) => {
  const { reason } = req.body;
  if (!reason) return res.status(400).json({ error: 'Reason required' });

  await db.query(
    'UPDATE users SET is_suspended=true, suspension_reason=$1 WHERE id=$2',
    [reason, req.params.userId]
  );

  await db.query(
    `INSERT INTO activity_log (actor_id, actor_email, target_type, target_id, action, metadata)
     VALUES ($1,$2,'user',$3,'user.suspend',$4)`,
    [req.user.id, req.user.email, req.params.userId, JSON.stringify({ reason })]
  );

  res.json({ message: 'User suspended' });
});

router.post('/users/:userId/unsuspend', async (req, res) => {
  await db.query(
    'UPDATE users SET is_suspended=false, suspension_reason=NULL WHERE id=$1',
    [req.params.userId]
  );

  await db.query(
    `INSERT INTO activity_log (actor_id, actor_email, target_type, target_id, action)
     VALUES ($1,$2,'user',$3,'user.unsuspend')`,
    [req.user.id, req.user.email, req.params.userId]
  );

  res.json({ message: 'User unsuspended' });
});

router.patch('/users/:userId/tier', async (req, res) => {
  const { tier } = req.body;
  if (!['free','hobby','pro','business'].includes(tier)) {
    return res.status(400).json({ error: 'Invalid tier' });
  }

  await db.query('UPDATE users SET tier=$1 WHERE id=$2', [tier, req.params.userId]);
  await db.query('UPDATE subscriptions SET tier=$1 WHERE user_id=$2', [tier, req.params.userId]);

  await db.query(
    `INSERT INTO activity_log (actor_id, actor_email, target_type, target_id, action, metadata)
     VALUES ($1,$2,'user',$3,'user.tier_change',$4)`,
    [req.user.id, req.user.email, req.params.userId, JSON.stringify({ tier })]
  );

  res.json({ message: `User tier updated to ${tier}` });
});

// ── Impersonation ────────────────────────────────────────────────────────────────
router.post('/users/:userId/impersonate', async (req, res) => {
  const { reason } = req.body;
  if (!reason) return res.status(400).json({ error: 'Reason required for audit trail' });

  const userResult = await db.query('SELECT * FROM users WHERE id=$1', [req.params.userId]);
  const target = userResult.rows[0];
  if (!target) return res.status(404).json({ error: 'User not found' });
  if (target.role === 'owner') return res.status(403).json({ error: 'Cannot impersonate owner' });

  await db.query(
    `INSERT INTO impersonation_sessions (admin_id, target_user_id, reason)
     VALUES ($1,$2,$3)`,
    [req.user.id, target.id, reason]
  );

  await db.query(
    `INSERT INTO activity_log (actor_id, actor_email, target_type, target_id, action, metadata)
     VALUES ($1,$2,'user',$3,'user.impersonate',$4)`,
    [req.user.id, req.user.email, target.id, JSON.stringify({ reason })]
  );

  // Issue a short-lived impersonation token
  const token = jwt.sign(
    { userId: target.id, impersonatedBy: req.user.id, impersonation: true },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );

  logger.warn({ msg: 'IMPERSONATION', admin: req.user.email, target: target.email, reason });
  res.json({ token, targetUser: { id: target.id, email: target.email, username: target.username } });
});

// ── Bot Force Controls ─────────────────────────────────────────────────────────
router.post('/bots/:botId/force-stop', async (req, res) => {
  const botResult = await db.query('SELECT * FROM bots WHERE id=$1', [req.params.botId]);
  const bot = botResult.rows[0];
  if (!bot) return res.status(404).json({ error: 'Bot not found' });

  await BotRunnerService.stop(bot);
  await db.query(
    `INSERT INTO activity_log (actor_id, actor_email, target_type, target_id, action)
     VALUES ($1,$2,'bot',$3,'bot.force_stop')`,
    [req.user.id, req.user.email, bot.id]
  );
  res.json({ message: 'Bot force-stopped' });
});

// ── Platform Settings ──────────────────────────────────────────────────────────
router.get('/settings', async (req, res) => {
  const result = await db.query('SELECT * FROM platform_settings ORDER BY key');
  res.json(result.rows);
});

router.patch('/settings/:key', async (req, res) => {
  const { value } = req.body;
  await db.query(
    'UPDATE platform_settings SET value=$1, updated_by=$2, updated_at=NOW() WHERE key=$3',
    [JSON.stringify(value), req.user.id, req.params.key]
  );
  await db.query(
    `INSERT INTO activity_log (actor_id, actor_email, target_type, target_id, action, metadata)
     VALUES ($1,$2,'platform',NULL,'platform.setting_change',$3)`,
    [req.user.id, req.user.email, JSON.stringify({ key: req.params.key, value })]
  );
  res.json({ message: 'Setting updated' });
});

// ── Activity Log ────────────────────────────────────────────────────────────────
router.get('/activity', async (req, res) => {
  const { page = 1, limit = 100, actorId, action, targetType } = req.query;
  const offset = (page - 1) * limit;
  const conditions = [];
  const params = [];

  if (actorId) { params.push(actorId); conditions.push(`actor_id = $${params.length}`); }
  if (action) { params.push(action); conditions.push(`action = $${params.length}`); }
  if (targetType) { params.push(targetType); conditions.push(`target_type = $${params.length}`); }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  params.push(limit, offset);

  const result = await db.query(
    `SELECT * FROM activity_log ${where} ORDER BY created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  res.json(result.rows);
});

// ── Revenue Data ────────────────────────────────────────────────────────────────
router.get('/revenue', async (req, res) => {
  const [monthly, recent, customers] = await Promise.all([
    db.query(`
      SELECT
        DATE_TRUNC('month', created_at) as month,
        SUM(amount_cents) as revenue_cents,
        COUNT(*) as invoice_count
      FROM invoices WHERE status='paid'
      GROUP BY 1 ORDER BY 1 DESC LIMIT 12
    `),
    db.query(`
      SELECT i.*, u.email, u.username
      FROM invoices i
      JOIN users u ON u.id = i.user_id
      WHERE i.status = 'paid'
      ORDER BY i.created_at DESC LIMIT 20
    `),
    db.query(`
      SELECT u.email, u.username, u.tier,
             COUNT(i.id) as invoice_count,
             SUM(i.amount_cents) as total_paid_cents
      FROM users u
      JOIN invoices i ON i.user_id = u.id AND i.status = 'paid'
      GROUP BY u.id ORDER BY total_paid_cents DESC LIMIT 20
    `),
  ]);

  res.json({ monthly: monthly.rows, recent: recent.rows, topCustomers: customers.rows });
});

module.exports = router;
