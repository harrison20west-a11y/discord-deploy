const express = require('express');
const { body, validationResult } = require('express-validator');
const { db } = require('../lib/db');
const { requireAuth, requireBotOwner } = require('../middleware/auth');
const { encrypt, decrypt } = require('../lib/crypto');

const router = express.Router({ mergeParams: true });

// GET /api/env/:botId
router.get('/:botId', requireAuth, requireBotOwner, async (req, res) => {
  const result = await db.query(
    'SELECT id, key, is_secret, created_at, updated_at FROM env_vars WHERE bot_id=$1 ORDER BY key',
    [req.bot.id]
  );
  // Never return encrypted values — frontend shows keys only, values are write-only
  res.json(result.rows);
});

// PUT /api/env/:botId — bulk upsert env vars
router.put('/:botId', requireAuth, requireBotOwner, async (req, res) => {
  const { vars } = req.body; // [{ key, value, is_secret }]
  if (!Array.isArray(vars)) return res.status(400).json({ error: 'vars must be array' });

  // Validate
  for (const v of vars) {
    if (!v.key || !/^[A-Z_][A-Z0-9_]*$/i.test(v.key)) {
      return res.status(400).json({ error: `Invalid env key: ${v.key}` });
    }
    if (v.key === 'DISCORD_TOKEN') {
      return res.status(400).json({ error: 'DISCORD_TOKEN is managed separately via the token field' });
    }
  }

  await db.transaction(async (client) => {
    for (const v of vars) {
      const encrypted = encrypt(v.value);
      await client.query(
        `INSERT INTO env_vars (bot_id, key, value_encrypted, is_secret)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (bot_id, key) DO UPDATE SET value_encrypted=$3, is_secret=$4, updated_at=NOW()`,
        [req.bot.id, v.key, encrypted, !!v.is_secret]
      );
    }
  });

  res.json({ message: `${vars.length} variable(s) saved` });
});

// DELETE /api/env/:botId/:key
router.delete('/:botId/:key', requireAuth, requireBotOwner, async (req, res) => {
  await db.query('DELETE FROM env_vars WHERE bot_id=$1 AND key=$2', [req.bot.id, req.params.key]);
  res.json({ message: 'Variable deleted' });
});

module.exports = router;
