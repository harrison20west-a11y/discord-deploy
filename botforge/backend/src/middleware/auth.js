const jwt = require('jsonwebtoken');
const { db } = require('../lib/db');

async function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const token = header.slice(7);
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const result = await db.query(
      'SELECT id, email, username, role, tier, is_active, is_suspended FROM users WHERE id = $1',
      [payload.userId]
    );
    const user = result.rows[0];
    if (!user) return res.status(401).json({ error: 'User not found' });
    if (!user.is_active) return res.status(401).json({ error: 'Account deactivated' });
    if (user.is_suspended) return res.status(403).json({ error: 'Account suspended' });
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
}

// requireOwner: only role=owner can access
const requireAdmin = requireRole('admin', 'owner');
const requireOwner = requireRole('owner');

// Bot ownership check middleware — call after requireAuth
async function requireBotOwner(req, res, next) {
  const { botId } = req.params;
  const result = await db.query('SELECT * FROM bots WHERE id = $1', [botId]);
  const bot = result.rows[0];
  if (!bot) return res.status(404).json({ error: 'Bot not found' });
  if (bot.user_id !== req.user.id && !['admin','owner'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Not your bot' });
  }
  req.bot = bot;
  next();
}

module.exports = { requireAuth, requireAdmin, requireOwner, requireBotOwner };
