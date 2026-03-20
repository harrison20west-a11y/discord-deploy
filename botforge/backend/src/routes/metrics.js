const express = require('express');
const { requireAuth, requireBotOwner } = require('../middleware/auth');
const { db } = require('../lib/db');

const router = express.Router();
const PROMETHEUS_URL = process.env.PROMETHEUS_URL || 'http://prometheus:9090';

async function promQuery(query, start, end, step = '5m') {
  const url = `${PROMETHEUS_URL}/api/v1/query_range?query=${encodeURIComponent(query)}&start=${start}&end=${end}&step=${step}`;
  const res = await fetch(url);
  const data = await res.json();
  return data.data?.result || [];
}

// GET /api/metrics/:botId — current + historical metrics
router.get('/:botId', requireAuth, requireBotOwner, async (req, res) => {
  const { range = '1h' } = req.query;
  const bot = req.bot;

  const rangeMap = { '15m': 900, '1h': 3600, '6h': 21600, '24h': 86400, '7d': 604800 };
  const seconds = rangeMap[range] || 3600;
  const end = Math.floor(Date.now() / 1000);
  const start = end - seconds;
  const step = seconds <= 3600 ? '1m' : seconds <= 86400 ? '5m' : '30m';

  try {
    const [memSeries, cpuSeries, restarts] = await Promise.all([
      promQuery(`container_memory_working_set_bytes{pod=~"${bot.slug}.*",namespace="${bot.k8s_namespace}"}`, start, end, step),
      promQuery(`rate(container_cpu_usage_seconds_total{pod=~"${bot.slug}.*",namespace="${bot.k8s_namespace}"}[2m])`, start, end, step),
      promQuery(`kube_pod_container_status_restarts_total{pod=~"${bot.slug}.*",namespace="${bot.k8s_namespace}"}`, start, end, step),
    ]);

    // Also pull DB summary stats
    const stats = await db.query(
      `SELECT
         total_uptime_seconds,
         crash_count,
         status,
         last_crash_at,
         last_deploy_at,
         memory_mb,
         cpu_shares
       FROM bots WHERE id=$1`,
      [bot.id]
    );

    const hourlyHistory = await db.query(
      `SELECT * FROM bot_metrics_hourly WHERE bot_id=$1 ORDER BY hour_bucket DESC LIMIT 168`,
      [bot.id]
    );

    res.json({
      current: stats.rows[0],
      timeseries: {
        memory: memSeries[0]?.values || [],
        cpu: cpuSeries[0]?.values || [],
        restarts: restarts[0]?.values || [],
      },
      hourlyHistory: hourlyHistory.rows,
    });
  } catch (err) {
    // Prometheus unavailable — return DB stats only
    const stats = await db.query(
      'SELECT total_uptime_seconds, crash_count, status, last_crash_at, memory_mb FROM bots WHERE id=$1',
      [bot.id]
    );
    res.json({ current: stats.rows[0], timeseries: {}, hourlyHistory: [] });
  }
});

// GET /api/metrics/:botId/uptime — uptime percentage last 30d
router.get('/:botId/uptime', requireAuth, requireBotOwner, async (req, res) => {
  const result = await db.query(
    `SELECT
       AVG(uptime_pct) as avg_uptime,
       MIN(uptime_pct) as min_uptime,
       SUM(restart_count) as total_restarts
     FROM bot_metrics_hourly
     WHERE bot_id=$1 AND hour_bucket > NOW() - INTERVAL '30 days'`,
    [req.bot.id]
  );
  res.json(result.rows[0]);
});

module.exports = router;
