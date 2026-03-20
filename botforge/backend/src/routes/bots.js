const express = require('express');
const multer = require('multer');
const { body, validationResult } = require('express-validator');
const { v4: uuidv4 } = require('uuid');
const { db } = require('../lib/db');
const { requireAuth, requireBotOwner } = require('../middleware/auth');
const { encrypt, decrypt, maskToken } = require('../lib/crypto');
const { BotRunnerService } = require('../services/bot-runner');
const { DeploymentService } = require('../services/deployment');
const { uploadToStorage } = require('../services/storage');
const { logger } = require('../lib/logger');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 100 * 1024 * 1024 } });

// GET /api/bots — list user's bots
router.get('/', requireAuth, async (req, res) => {
  const result = await db.query(
    `SELECT b.*, 
      (SELECT COUNT(*) FROM deployments d WHERE d.bot_id = b.id) as deployment_count,
      (SELECT created_at FROM deployments d WHERE d.bot_id = b.id ORDER BY created_at DESC LIMIT 1) as last_deploy_at
     FROM bots b WHERE b.user_id = $1 ORDER BY b.created_at DESC`,
    [req.user.id]
  );
  // Never expose encrypted token
  const bots = result.rows.map(b => ({ ...b, bot_token_encrypted: undefined }));
  res.json(bots);
});

// POST /api/bots — create a bot
router.post('/',
  requireAuth,
  body('name').trim().isLength({ min: 1, max: 128 }),
  body('runtime').isIn(['nodejs20', 'nodejs18', 'python311', 'python310']),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    // Check tier limits
    const countResult = await db.query('SELECT COUNT(*) FROM bots WHERE user_id=$1', [req.user.id]);
    const tierLimits = { free: 1, hobby: 3, pro: 10, business: 50 };
    const limit = tierLimits[req.user.tier] ?? 1;
    if (parseInt(countResult.rows[0].count) >= limit) {
      return res.status(403).json({ error: `Your ${req.user.tier} plan allows up to ${limit} bot(s). Upgrade to add more.` });
    }

    const { name, runtime, description, main_file, build_command, start_command } = req.body;
    const resourceMap = {
      free:     { memory_mb: 256,  cpu_shares: 0.05, disk_mb: 500 },
      hobby:    { memory_mb: 512,  cpu_shares: 0.10, disk_mb: 2048 },
      pro:      { memory_mb: 1024, cpu_shares: 0.25, disk_mb: 10240 },
      business: { memory_mb: 4096, cpu_shares: 1.00, disk_mb: 51200 },
    };
    const resources = resourceMap[req.user.tier];

    const slug = `${req.user.username}-${name.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${uuidv4().slice(0, 6)}`;
    const k8sNamespace = `bf-${req.user.id.slice(0, 8)}`;

    try {
      const result = await db.query(
        `INSERT INTO bots (user_id, name, slug, description, runtime, main_file, build_command, start_command,
                          memory_mb, cpu_shares, disk_mb, k8s_namespace, k8s_deployment)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
        [req.user.id, name, slug, description, runtime, main_file || 'index.js',
         build_command, start_command, resources.memory_mb, resources.cpu_shares,
         resources.disk_mb, k8sNamespace, slug]
      );
      const bot = result.rows[0];

      await db.query(
        `INSERT INTO activity_log (actor_id, actor_email, target_type, target_id, action, metadata)
         VALUES ($1,$2,'bot',$3,'bot.create',$4)`,
        [req.user.id, req.user.email, bot.id, JSON.stringify({ name, runtime })]
      );

      res.status(201).json({ ...bot, bot_token_encrypted: undefined });
    } catch (err) {
      logger.error({ msg: 'Create bot error', err: err.message });
      res.status(500).json({ error: 'Failed to create bot' });
    }
  }
);

// GET /api/bots/:botId
router.get('/:botId', requireAuth, requireBotOwner, async (req, res) => {
  const bot = { ...req.bot, bot_token_encrypted: undefined };
  // Include masked token hint
  if (req.bot.bot_token_encrypted) {
    try {
      const decrypted = decrypt(req.bot.bot_token_encrypted);
      bot.bot_token_masked = maskToken(decrypted);
    } catch {}
  }
  res.json(bot);
});

// PATCH /api/bots/:botId
router.patch('/:botId', requireAuth, requireBotOwner, async (req, res) => {
  const allowed = ['name', 'description', 'main_file', 'build_command', 'start_command', 'discord_app_id', 'github_repo', 'github_branch'];
  const updates = {};
  allowed.forEach(k => { if (req.body[k] !== undefined) updates[k] = req.body[k]; });

  if (Object.keys(updates).length === 0) return res.status(400).json({ error: 'No valid fields to update' });

  const keys = Object.keys(updates);
  const values = Object.values(updates);
  const setClause = keys.map((k, i) => `${k} = $${i + 2}`).join(', ');

  const result = await db.query(
    `UPDATE bots SET ${setClause}, updated_at=NOW() WHERE id=$1 RETURNING *`,
    [req.bot.id, ...values]
  );
  res.json({ ...result.rows[0], bot_token_encrypted: undefined });
});

// PUT /api/bots/:botId/token — update bot token
router.put('/:botId/token', requireAuth, requireBotOwner,
  body('token').notEmpty(),
  async (req, res) => {
    const { token } = req.body;
    // Basic Discord token validation (starts with known patterns)
    if (!/^[A-Za-z0-9._-]{50,}$/.test(token)) {
      return res.status(400).json({ error: 'Invalid Discord bot token format' });
    }
    const encrypted = encrypt(token);
    await db.query('UPDATE bots SET bot_token_encrypted=$1, updated_at=NOW() WHERE id=$2', [encrypted, req.bot.id]);

    await db.query(
      `INSERT INTO activity_log (actor_id, actor_email, target_type, target_id, action)
       VALUES ($1,$2,'bot',$3,'bot.token_updated')`,
      [req.user.id, req.user.email, req.bot.id]
    );

    res.json({ message: 'Bot token updated', masked: maskToken(token) });
  }
);

// POST /api/bots/:botId/start
router.post('/:botId/start', requireAuth, requireBotOwner, async (req, res) => {
  if (req.bot.status === 'running') return res.status(400).json({ error: 'Bot is already running' });
  if (!req.bot.bot_token_encrypted) return res.status(400).json({ error: 'Bot token not set' });

  try {
    await BotRunnerService.start(req.bot);
    await db.query("UPDATE bots SET status='starting', updated_at=NOW() WHERE id=$1", [req.bot.id]);
    res.json({ message: 'Bot starting' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/bots/:botId/stop
router.post('/:botId/stop', requireAuth, requireBotOwner, async (req, res) => {
  if (req.bot.status === 'stopped') return res.status(400).json({ error: 'Bot is already stopped' });
  try {
    await BotRunnerService.stop(req.bot);
    await db.query("UPDATE bots SET status='stopped', updated_at=NOW() WHERE id=$1", [req.bot.id]);
    res.json({ message: 'Bot stopped' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/bots/:botId/restart
router.post('/:botId/restart', requireAuth, requireBotOwner, async (req, res) => {
  try {
    await BotRunnerService.restart(req.bot);
    res.json({ message: 'Bot restarting' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/bots/:botId/deploy — upload zip file
router.post('/:botId/deploy', requireAuth, requireBotOwner, upload.single('archive'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  if (!['application/zip', 'application/x-zip-compressed'].includes(req.file.mimetype) &&
      !req.file.originalname.endsWith('.zip')) {
    return res.status(400).json({ error: 'Only .zip archives are accepted' });
  }

  try {
    const deployment = await DeploymentService.createFromUpload(req.bot, req.user, req.file);
    res.status(201).json(deployment);
  } catch (err) {
    logger.error({ msg: 'Deploy error', err: err.message });
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/bots/:botId
router.delete('/:botId', requireAuth, requireBotOwner, async (req, res) => {
  try {
    await BotRunnerService.stop(req.bot).catch(() => {}); // best-effort stop
    await db.query('DELETE FROM bots WHERE id=$1', [req.bot.id]);
    await db.query(
      `INSERT INTO activity_log (actor_id, actor_email, target_type, target_id, action, metadata)
       VALUES ($1,$2,'bot',$3,'bot.delete',$4)`,
      [req.user.id, req.user.email, req.bot.id, JSON.stringify({ name: req.bot.name })]
    );
    res.json({ message: 'Bot deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
