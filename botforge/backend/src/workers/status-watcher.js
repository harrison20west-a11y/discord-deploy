require('dotenv').config();
const k8s = require('@kubernetes/client-node');
const { db } = require('../lib/db');
const { logger } = require('../lib/logger');

const kc = new k8s.KubeConfig();
if (process.env.K8S_IN_CLUSTER === 'true') {
  kc.loadFromCluster();
} else {
  kc.loadFromFile(process.env.KUBECONFIG || `${process.env.HOME}/.kube/config`);
}

const k8sCore = kc.makeApiClient(k8s.CoreV1Api);
const k8sApps = kc.makeApiClient(k8s.AppsV1Api);

// Maps K8s pod phase to BotForge status
function mapPodStatus(pod) {
  if (!pod) return 'stopped';
  const phase = pod.status?.phase;
  const containerStatuses = pod.status?.containerStatuses || [];
  const mainContainer = containerStatuses[0];

  if (phase === 'Running' && mainContainer?.ready) return 'running';
  if (phase === 'Pending') return 'starting';
  if (mainContainer?.state?.waiting?.reason === 'CrashLoopBackOff') return 'crashed';
  if (mainContainer?.state?.terminated?.exitCode !== undefined) return 'crashed';
  if (phase === 'Failed') return 'error';
  return 'starting';
}

async function watchAllBots() {
  const result = await db.query(
    "SELECT * FROM bots WHERE status NOT IN ('stopped', 'deploying') AND k8s_namespace IS NOT NULL"
  );

  for (const bot of result.rows) {
    try {
      const pods = await k8sCore.listNamespacedPod(
        bot.k8s_namespace,
        undefined, undefined, undefined, undefined,
        `app=${bot.slug}`
      );
      const pod = pods.body.items[0];
      const newStatus = mapPodStatus(pod);
      const podName = pod?.metadata?.name || null;

      if (newStatus !== bot.status || podName !== bot.k8s_pod_name) {
        await db.query(
          "UPDATE bots SET status=$1, k8s_pod_name=$2, updated_at=NOW() WHERE id=$3",
          [newStatus, podName, bot.id]
        );

        // Track crashes
        if (newStatus === 'crashed' && bot.status !== 'crashed') {
          await db.query(
            "UPDATE bots SET crash_count=crash_count+1, last_crash_at=NOW() WHERE id=$1",
            [bot.id]
          );
          await db.query(
            `INSERT INTO alert_events (bot_id, type, message, metadata)
             VALUES ($1, 'crash', $2, $3)`,
            [bot.id, `Bot ${bot.name} crashed`, JSON.stringify({ previousStatus: bot.status, podName })]
          );
          logger.warn({ msg: 'Bot crashed', botId: bot.id, name: bot.name });
        }
      }
    } catch (err) {
      logger.error({ msg: 'Status watch error', botId: bot.id, err: err.message });
    }
  }
}

// Uptime tracker
async function trackUptime() {
  const result = await db.query("SELECT id FROM bots WHERE status='running'");
  if (result.rows.length) {
    const ids = result.rows.map(r => r.id);
    await db.query(
      'UPDATE bots SET total_uptime_seconds=total_uptime_seconds+30 WHERE id=ANY($1)',
      [ids]
    );
  }
}

// Auto-restart bots that are crashed and have auto-restart enabled
async function autoRestart() {
  const result = await db.query(
    "SELECT * FROM bots WHERE status='crashed' AND crash_count <= 10 AND bot_token_encrypted IS NOT NULL"
  );
  for (const bot of result.rows) {
    try {
      const { BotRunnerService } = require('../services/bot-runner');
      await BotRunnerService.restart(bot);
      logger.info({ msg: 'Auto-restarted crashed bot', botId: bot.id });
    } catch (err) {
      logger.error({ msg: 'Auto-restart failed', botId: bot.id, err: err.message });
    }
  }
}

// Run every 30 seconds
setInterval(async () => {
  await watchAllBots().catch(err => logger.error({ msg: 'Watch cycle error', err: err.message }));
  await trackUptime().catch(() => {});
  await autoRestart().catch(() => {});
}, 30_000);

// Initial run
watchAllBots();
logger.info('Status watcher worker started');
