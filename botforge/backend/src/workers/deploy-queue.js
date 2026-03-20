const Bull = require('bull');
const { exec } = require('child_process');
const { promisify } = require('util');
const path = require('path');
const fs = require('fs').promises;
const { db } = require('../lib/db');
const { downloadFromStorage } = require('../services/storage');
const { BotRunnerService } = require('../services/bot-runner');
const { logger } = require('../lib/logger');

const execAsync = promisify(exec);

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

const deployQueue = new Bull('deploy', REDIS_URL, {
  defaultJobOptions: {
    removeOnComplete: 50,
    removeOnFail: 100,
  },
});

module.exports = deployQueue;

// ── Worker (runs in separate process) ────────────────────────────────────────
if (require.main === module || process.env.RUN_WORKER === 'true') {
  deployQueue.process('deploy', 5, async (job) => {
    const { deploymentId, botId, userId, storageKey, runtime } = job.data;
    const workDir = `/tmp/build-${deploymentId}`;

    try {
      await appendLog(deploymentId, '=== BotForge Build Started ===');
      await db.query("UPDATE deployments SET status='building', started_at=NOW() WHERE id=$1", [deploymentId]);

      // 1. Download archive
      await appendLog(deploymentId, '📦 Downloading source archive...');
      await fs.mkdir(workDir, { recursive: true });
      const zipPath = `${workDir}/source.zip`;
      const fileBuffer = await downloadFromStorage(storageKey);
      await fs.writeFile(zipPath, fileBuffer);

      // 2. Extract
      await appendLog(deploymentId, '📂 Extracting archive...');
      await execAsync(`unzip -q ${zipPath} -d ${workDir}/src`);

      // 3. Validate runtime entry point
      const srcDir = `${workDir}/src`;
      const botResult = await db.query('SELECT * FROM bots WHERE id=$1', [botId]);
      const bot = botResult.rows[0];
      const mainFile = bot.main_file || (runtime.startsWith('node') ? 'index.js' : 'main.py');

      try {
        await fs.access(path.join(srcDir, mainFile));
        await appendLog(deploymentId, `✅ Entry point found: ${mainFile}`);
      } catch {
        throw new Error(`Entry point not found: ${mainFile} — check your main file setting`);
      }

      // 4. Run install command
      if (runtime.startsWith('nodejs')) {
        const pkgJsonPath = path.join(srcDir, 'package.json');
        try {
          await fs.access(pkgJsonPath);
          await appendLog(deploymentId, '📦 Installing npm dependencies...');
          const { stdout, stderr } = await execAsync(`cd ${srcDir} && npm install --production 2>&1`);
          await appendLog(deploymentId, stdout || stderr);
        } catch {
          await appendLog(deploymentId, '⚠️  No package.json found, skipping npm install');
        }
      } else if (runtime.startsWith('python')) {
        const reqPath = path.join(srcDir, 'requirements.txt');
        try {
          await fs.access(reqPath);
          await appendLog(deploymentId, '📦 Installing pip dependencies...');
          const { stdout } = await execAsync(`pip install -r ${reqPath} --target=${srcDir}/.deps 2>&1`);
          await appendLog(deploymentId, stdout);
        } catch {
          await appendLog(deploymentId, '⚠️  No requirements.txt found, skipping pip install');
        }
      }

      // 5. Run custom build command if set
      if (bot.build_command) {
        await appendLog(deploymentId, `🔨 Running build command: ${bot.build_command}`);
        const { stdout, stderr } = await execAsync(`cd ${srcDir} && ${bot.build_command} 2>&1`, {
          timeout: 120000,
        });
        await appendLog(deploymentId, stdout || stderr);
      }

      // 6. Copy built code to PVC via kubectl cp (or initContainer in prod)
      // In production: use a Kubernetes Job with an initContainer that pulls from S3
      // For now we update the K8s ConfigMap to trigger re-deploy
      await appendLog(deploymentId, '🚀 Deploying to container...');

      // Update deployment status to deploying
      await db.query("UPDATE deployments SET status='deploying' WHERE id=$1", [deploymentId]);
      await db.query("UPDATE bots SET status='deploying', updated_at=NOW() WHERE id=$1", [botId]);

      // Trigger K8s deployment update
      await BotRunnerService.start(bot);

      // Mark successful
      await db.query(
        "UPDATE deployments SET status='success', finished_at=NOW(), duration_ms=$1 WHERE id=$2",
        [Date.now() - new Date(job.timestamp).getTime(), deploymentId]
      );
      await db.query(
        "UPDATE bots SET last_deploy_at=NOW(), status='starting', updated_at=NOW() WHERE id=$1",
        [botId]
      );

      await appendLog(deploymentId, '✅ Deploy successful!');
      logger.info({ msg: 'Deploy success', deploymentId, botId });

    } catch (err) {
      logger.error({ msg: 'Deploy failed', deploymentId, err: err.message });
      await appendLog(deploymentId, `❌ Deploy failed: ${err.message}`);
      await db.query(
        "UPDATE deployments SET status='failed', error_message=$1, finished_at=NOW() WHERE id=$2",
        [err.message, deploymentId]
      );
      await db.query("UPDATE bots SET status='error', updated_at=NOW() WHERE id=$1", [botId]);
      throw err;
    } finally {
      await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
    }
  });

  logger.info('Deploy worker started');
}

async function appendLog(deploymentId, text) {
  await db.query(
    "UPDATE deployments SET build_log = COALESCE(build_log, '') || $1 || E'\\n' WHERE id=$2",
    [text, deploymentId]
  );
}
