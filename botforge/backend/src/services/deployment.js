const { v4: uuidv4 } = require('uuid');
const { db } = require('../lib/db');
const { uploadToStorage, getSignedUrl } = require('./storage');
const { BotRunnerService } = require('./bot-runner');
const { logger } = require('../lib/logger');
const deployQueue = require('../workers/deploy-queue');

class DeploymentService {

  static async createFromUpload(bot, user, file) {
    const deployId = uuidv4();
    const storageKey = `bots/${bot.id}/uploads/${deployId}.zip`;

    // Create deployment record
    const depResult = await db.query(
      `INSERT INTO deployments (id, bot_id, user_id, status, trigger, started_at)
       VALUES ($1, $2, $3, 'pending', 'manual', NOW()) RETURNING *`,
      [deployId, bot.id, user.id]
    );
    const deployment = depResult.rows[0];

    // Upload to object storage
    try {
      await uploadToStorage(storageKey, file.buffer, file.mimetype);
    } catch (err) {
      await db.query("UPDATE deployments SET status='failed', error_message=$1 WHERE id=$2",
        [`Storage upload failed: ${err.message}`, deployId]);
      throw err;
    }

    // Record upload
    await db.query(
      `INSERT INTO bot_uploads (bot_id, deployment_id, filename, storage_key, size_bytes)
       VALUES ($1, $2, $3, $4, $5)`,
      [bot.id, deployId, file.originalname, storageKey, file.size]
    );

    // Queue the build + deploy job
    await deployQueue.add('deploy', {
      deploymentId: deployId,
      botId: bot.id,
      userId: user.id,
      storageKey,
      runtime: bot.runtime,
    }, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 5000 },
    });

    await db.query("UPDATE bots SET status='deploying', updated_at=NOW() WHERE id=$1", [bot.id]);

    return deployment;
  }

  static async getDeployments(botId, limit = 20) {
    const result = await db.query(
      `SELECT * FROM deployments WHERE bot_id=$1 ORDER BY created_at DESC LIMIT $2`,
      [botId, limit]
    );
    return result.rows;
  }

  static async cancelDeployment(deploymentId, userId) {
    const result = await db.query(
      `UPDATE deployments SET status='cancelled', finished_at=NOW()
       WHERE id=$1 AND user_id=$2 AND status IN ('pending','building')
       RETURNING *`,
      [deploymentId, userId]
    );
    if (!result.rows.length) throw new Error('Deployment not found or cannot be cancelled');
    return result.rows[0];
  }
}

module.exports = { DeploymentService };
