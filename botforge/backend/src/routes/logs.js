const express = require('express');
const { requireAuth, requireBotOwner } = require('../middleware/auth');
const { db } = require('../lib/db');

const router = express.Router();
const LOKI_URL = process.env.LOKI_URL || 'http://loki:3100';

// GET /api/logs/:botId — fetch recent logs
router.get('/:botId', requireAuth, requireBotOwner, async (req, res) => {
  const { since = '1h', limit = 500 } = req.query;
  const bot = req.bot;

  try {
    const durationMap = { '15m': 15, '1h': 60, '6h': 360, '24h': 1440, '7d': 10080 };
    const minutes = durationMap[since] || 60;
    const start = Math.floor((Date.now() - minutes * 60 * 1000) * 1_000_000); // nanoseconds
    const end = Math.floor(Date.now() * 1_000_000);

    const query = encodeURIComponent(`{bot_id="${bot.id}"}`);
    const url = `${LOKI_URL}/loki/api/v1/query_range?query=${query}&start=${start}&end=${end}&limit=${limit}&direction=backward`;

    const response = await fetch(url, {
      headers: { 'X-Scope-OrgID': 'botforge' },
    });

    if (!response.ok) {
      // Loki not available - return deployment logs as fallback
      const deplogs = await db.query(
        'SELECT build_log, created_at FROM deployments WHERE bot_id=$1 ORDER BY created_at DESC LIMIT 1',
        [bot.id]
      );
      return res.json({
        lines: deplogs.rows[0]?.build_log?.split('\n').map((line, i) => ({
          timestamp: new Date(deplogs.rows[0].created_at).toISOString(),
          line,
        })) || [],
        source: 'deployment',
      });
    }

    const data = await response.json();
    const lines = [];

    for (const stream of data.data?.result || []) {
      for (const [ts, line] of stream.values || []) {
        lines.push({ timestamp: new Date(parseInt(ts) / 1_000_000).toISOString(), line });
      }
    }

    lines.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
    res.json({ lines, source: 'loki' });
  } catch (err) {
    res.status(500).json({ error: `Failed to fetch logs: ${err.message}` });
  }
});

// GET /api/logs/:botId/stream — SSE real-time log streaming
router.get('/:botId/stream', requireAuth, requireBotOwner, async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const bot = req.bot;
  let lastTs = Date.now() * 1_000_000;

  const sendLine = (timestamp, line) => {
    res.write(`data: ${JSON.stringify({ timestamp, line })}\n\n`);
  };

  const poll = setInterval(async () => {
    try {
      const end = Date.now() * 1_000_000;
      const query = encodeURIComponent(`{bot_id="${bot.id}"}`);
      const url = `${LOKI_URL}/loki/api/v1/query_range?query=${query}&start=${lastTs}&end=${end}&limit=100&direction=forward`;

      const response = await fetch(url, {
        headers: { 'X-Scope-OrgID': 'botforge' },
      });
      if (!response.ok) return;

      const data = await response.json();
      for (const stream of data.data?.result || []) {
        for (const [ts, line] of stream.values || []) {
          sendLine(new Date(parseInt(ts) / 1_000_000).toISOString(), line);
          if (parseInt(ts) > lastTs) lastTs = parseInt(ts) + 1;
        }
      }
    } catch {}
  }, 2000);

  const heartbeat = setInterval(() => {
    res.write(': heartbeat\n\n');
  }, 30000);

  req.on('close', () => {
    clearInterval(poll);
    clearInterval(heartbeat);
  });
});

// GET /api/logs/:botId/deployment/:deployId — deployment build log
router.get('/:botId/deployment/:deployId', requireAuth, requireBotOwner, async (req, res) => {
  const result = await db.query(
    'SELECT build_log, status, created_at, finished_at FROM deployments WHERE id=$1 AND bot_id=$2',
    [req.params.deployId, req.bot.id]
  );
  if (!result.rows[0]) return res.status(404).json({ error: 'Deployment not found' });
  res.json(result.rows[0]);
});

module.exports = router;
