const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const { v4: uuidv4 } = require('uuid');
const { db } = require('../lib/db');
const { requireAuth } = require('../middleware/auth');
const { logger } = require('../lib/logger');

const router = express.Router();

// POST /api/auth/register
router.post('/register',
  body('email').isEmail().normalizeEmail(),
  body('username').isAlphanumeric().isLength({ min: 3, max: 32 }),
  body('password').isLength({ min: 8 }),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    // Check platform setting
    const setting = await db.query("SELECT value FROM platform_settings WHERE key = 'signup_enabled'");
    if (setting.rows[0]?.value === 'false') {
      return res.status(403).json({ error: 'New signups are temporarily disabled' });
    }

    const { email, username, password } = req.body;
    try {
      const existing = await db.query('SELECT id FROM users WHERE email=$1 OR username=$2', [email, username]);
      if (existing.rows.length) return res.status(409).json({ error: 'Email or username already taken' });

      const hash = await bcrypt.hash(password, 12);
      const verifyToken = uuidv4();
      const result = await db.query(
        `INSERT INTO users (email, username, password_hash, email_verify_token)
         VALUES ($1, $2, $3, $4) RETURNING id, email, username, role, tier`,
        [email, username, hash, verifyToken]
      );
      const user = result.rows[0];

      // Create free subscription
      await db.query(
        'INSERT INTO subscriptions (user_id, tier, status) VALUES ($1, $2, $3)',
        [user.id, 'free', 'active']
      );

      await db.query(
        `INSERT INTO activity_log (actor_id, actor_email, target_type, target_id, action, metadata)
         VALUES ($1, $2, 'user', $1, 'user.register', $3)`,
        [user.id, user.email, JSON.stringify({ username })]
      );

      const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET, { expiresIn: '30d' });
      res.status(201).json({ token, user: { id: user.id, email, username, role: user.role, tier: user.tier } });
    } catch (err) {
      logger.error({ msg: 'Register error', err: err.message });
      res.status(500).json({ error: 'Registration failed' });
    }
  }
);

// POST /api/auth/login
router.post('/login',
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { email, password } = req.body;
    try {
      const result = await db.query('SELECT * FROM users WHERE email=$1', [email]);
      const user = result.rows[0];
      if (!user || !(await bcrypt.compare(password, user.password_hash))) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }
      if (!user.is_active) return res.status(401).json({ error: 'Account deactivated' });
      if (user.is_suspended) return res.status(403).json({ error: `Account suspended: ${user.suspension_reason}` });

      await db.query('UPDATE users SET last_login_at=NOW() WHERE id=$1', [user.id]);
      const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET, { expiresIn: '30d' });
      res.json({
        token,
        user: { id: user.id, email: user.email, username: user.username, role: user.role, tier: user.tier, avatar_url: user.avatar_url }
      });
    } catch (err) {
      logger.error({ msg: 'Login error', err: err.message });
      res.status(500).json({ error: 'Login failed' });
    }
  }
);

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res) => {
  const result = await db.query(
    `SELECT u.id, u.email, u.username, u.role, u.tier, u.avatar_url, u.discord_username, u.created_at,
            s.stripe_subscription_id, s.status as sub_status, s.current_period_end
     FROM users u
     LEFT JOIN subscriptions s ON s.user_id = u.id
     WHERE u.id = $1`,
    [req.user.id]
  );
  res.json(result.rows[0]);
});

// POST /api/auth/change-password
router.post('/change-password', requireAuth,
  body('currentPassword').notEmpty(),
  body('newPassword').isLength({ min: 8 }),
  async (req, res) => {
    const { currentPassword, newPassword } = req.body;
    const result = await db.query('SELECT password_hash FROM users WHERE id=$1', [req.user.id]);
    const user = result.rows[0];
    if (!(await bcrypt.compare(currentPassword, user.password_hash))) {
      return res.status(400).json({ error: 'Current password incorrect' });
    }
    const hash = await bcrypt.hash(newPassword, 12);
    await db.query('UPDATE users SET password_hash=$1 WHERE id=$2', [hash, req.user.id]);
    res.json({ message: 'Password updated' });
  }
);

module.exports = router;
