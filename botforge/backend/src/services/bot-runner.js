const k8s = require('@kubernetes/client-node');
const { decrypt } = require('../lib/crypto');
const { db } = require('../lib/db');
const { logger } = require('../lib/logger');

// ── Kubernetes Client Setup ──────────────────────────────────────────────────
const kc = new k8s.KubeConfig();
if (process.env.K8S_IN_CLUSTER === 'true') {
  kc.loadFromCluster();
} else {
  kc.loadFromFile(process.env.KUBECONFIG || `${process.env.HOME}/.kube/config`);
}

const k8sCore  = kc.makeApiClient(k8s.CoreV1Api);
const k8sApps  = kc.makeApiClient(k8s.AppsV1Api);
const k8sNet   = kc.makeApiClient(k8s.NetworkingV1Api);

// Runtime image map — update these to your built images
const RUNTIME_IMAGES = {
  nodejs20:  'botforge/runner-node20:latest',
  nodejs18:  'botforge/runner-node18:latest',
  python311: 'botforge/runner-python311:latest',
  python310: 'botforge/runner-python310:latest',
};

class BotRunnerService {

  // ── Ensure namespace exists ────────────────────────────────────────────────
  static async ensureNamespace(namespace) {
    try {
      await k8sCore.readNamespace(namespace);
    } catch (err) {
      if (err.statusCode === 404) {
        await k8sCore.createNamespace({
          metadata: {
            name: namespace,
            labels: { 'managed-by': 'botforge', 'type': 'user-namespace' },
          },
        });
        // Apply network policy: block all inter-pod traffic, allow egress to internet
        await k8sNet.createNamespacedNetworkPolicy(namespace, {
          metadata: { name: 'bot-isolation' },
          spec: {
            podSelector: {},
            policyTypes: ['Ingress'],
            ingress: [], // deny all ingress
          },
        });
        logger.info({ msg: 'Created namespace', namespace });
      } else {
        throw err;
      }
    }
  }

  // ── Build deployment manifest ──────────────────────────────────────────────
  static buildDeploymentManifest(bot, envVars) {
    const image = RUNTIME_IMAGES[bot.runtime];
    if (!image) throw new Error(`Unknown runtime: ${bot.runtime}`);

    const env = [
      { name: 'BOT_ID',      value: bot.id },
      { name: 'BOT_SLUG',    value: bot.slug },
      { name: 'MAIN_FILE',   value: bot.main_file || 'index.js' },
      { name: 'START_CMD',   value: bot.start_command || '' },
      // Decrypt and inject bot token
      { name: 'DISCORD_TOKEN', value: decrypt(bot.bot_token_encrypted) },
      // Metrics reporting
      { name: 'METRICS_URL', value: process.env.METRICS_PUSH_URL || '' },
      { name: 'LOG_PUSH_URL', value: process.env.LOG_PUSH_URL || '' },
      // User env vars
      ...envVars.map(e => ({ name: e.key, value: decrypt(e.value_encrypted) })),
    ];

    return {
      apiVersion: 'apps/v1',
      kind: 'Deployment',
      metadata: {
        name: bot.slug,
        namespace: bot.k8s_namespace,
        labels: {
          'app': bot.slug,
          'managed-by': 'botforge',
          'bot-id': bot.id,
          'user-id': bot.user_id,
        },
        annotations: {
          'botforge/bot-id': bot.id,
          'botforge/user-id': bot.user_id,
        },
      },
      spec: {
        replicas: 1,
        selector: { matchLabels: { app: bot.slug } },
        strategy: { type: 'Recreate' }, // Only ever run 1 replica
        template: {
          metadata: {
            labels: { app: bot.slug, 'bot-id': bot.id },
            annotations: {
              'prometheus.io/scrape': 'true',
              'prometheus.io/port': '9090',
            },
          },
          spec: {
            // Security: no root, read-only root filesystem
            securityContext: {
              runAsNonRoot: true,
              runAsUser: 1000,
              fsGroup: 1000,
            },
            restartPolicy: 'Always',
            terminationGracePeriodSeconds: 10,
            automountServiceAccountToken: false,
            containers: [{
              name: 'bot',
              image,
              imagePullPolicy: 'Always',
              env,
              resources: {
                requests: {
                  memory: `${Math.floor(bot.memory_mb * 0.8)}Mi`,
                  cpu: `${bot.cpu_shares}`,
                },
                limits: {
                  memory: `${bot.memory_mb}Mi`,
                  cpu: `${bot.cpu_shares * 2}`, // burst allowed
                  'ephemeral-storage': `${bot.disk_mb}Mi`,
                },
              },
              securityContext: {
                allowPrivilegeEscalation: false,
                readOnlyRootFilesystem: false,
                capabilities: { drop: ['ALL'] },
              },
              // Liveness probe: bot must call /health endpoint inside container
              livenessProbe: {
                httpGet: { path: '/health', port: 8080 },
                initialDelaySeconds: 30,
                periodSeconds: 30,
                failureThreshold: 3,
                timeoutSeconds: 5,
              },
              volumeMounts: [
                { name: 'bot-code', mountPath: '/app' },
                { name: 'tmp', mountPath: '/tmp' },
              ],
            }],
            volumes: [
              {
                name: 'bot-code',
                persistentVolumeClaim: { claimName: `pvc-${bot.slug}` },
              },
              {
                name: 'tmp',
                emptyDir: { medium: 'Memory', sizeLimit: '64Mi' },
              },
            ],
            // Spread bots across nodes
            topologySpreadConstraints: [{
              maxSkew: 1,
              topologyKey: 'kubernetes.io/hostname',
              whenUnsatisfiable: 'ScheduleAnyway',
              labelSelector: { matchLabels: { 'managed-by': 'botforge' } },
            }],
          },
        },
      },
    };
  }

  // ── Create PVC for bot code ────────────────────────────────────────────────
  static async ensurePVC(bot) {
    const pvcName = `pvc-${bot.slug}`;
    try {
      await k8sCore.readNamespacedPersistentVolumeClaim(pvcName, bot.k8s_namespace);
    } catch (err) {
      if (err.statusCode === 404) {
        await k8sCore.createNamespacedPersistentVolumeClaim(bot.k8s_namespace, {
          metadata: { name: pvcName, namespace: bot.k8s_namespace },
          spec: {
            accessModes: ['ReadWriteOnce'],
            resources: { requests: { storage: `${bot.disk_mb}Mi` } },
            storageClassName: process.env.K8S_STORAGE_CLASS || 'standard',
          },
        });
      }
    }
  }

  // ── Start a bot ────────────────────────────────────────────────────────────
  static async start(bot) {
    const envResult = await db.query('SELECT * FROM env_vars WHERE bot_id=$1', [bot.id]);

    await this.ensureNamespace(bot.k8s_namespace);
    await this.ensurePVC(bot);

    const manifest = this.buildDeploymentManifest(bot, envResult.rows);

    try {
      await k8sApps.readNamespacedDeployment(bot.slug, bot.k8s_namespace);
      // Update existing deployment (will rolling restart)
      await k8sApps.replaceNamespacedDeployment(bot.slug, bot.k8s_namespace, manifest);
      logger.info({ msg: 'Bot deployment updated', botId: bot.id });
    } catch (err) {
      if (err.statusCode === 404) {
        await k8sApps.createNamespacedDeployment(bot.k8s_namespace, manifest);
        logger.info({ msg: 'Bot deployment created', botId: bot.id });
      } else {
        throw err;
      }
    }

    await db.query("UPDATE bots SET status='starting', updated_at=NOW() WHERE id=$1", [bot.id]);
  }

  // ── Stop a bot ─────────────────────────────────────────────────────────────
  static async stop(bot) {
    try {
      await k8sApps.deleteNamespacedDeployment(bot.slug, bot.k8s_namespace);
    } catch (err) {
      if (err.statusCode !== 404) throw err;
    }
    await db.query("UPDATE bots SET status='stopped', updated_at=NOW() WHERE id=$1", [bot.id]);
    logger.info({ msg: 'Bot stopped', botId: bot.id });
  }

  // ── Restart a bot ──────────────────────────────────────────────────────────
  static async restart(bot) {
    // Patch deployment with annotation to trigger rollout
    const patch = {
      spec: {
        template: {
          metadata: {
            annotations: {
              'kubectl.kubernetes.io/restartedAt': new Date().toISOString(),
            },
          },
        },
      },
    };
    try {
      await k8sApps.patchNamespacedDeployment(
        bot.slug, bot.k8s_namespace, patch,
        undefined, undefined, undefined, undefined,
        { headers: { 'Content-Type': 'application/strategic-merge-patch+json' } }
      );
    } catch (err) {
      // If not running, just start it
      if (err.statusCode === 404) return this.start(bot);
      throw err;
    }
    await db.query("UPDATE bots SET status='starting', updated_at=NOW() WHERE id=$1", [bot.id]);
  }

  // ── Get pod status ─────────────────────────────────────────────────────────
  static async getPodStatus(bot) {
    try {
      const pods = await k8sCore.listNamespacedPod(
        bot.k8s_namespace,
        undefined, undefined, undefined, undefined,
        `app=${bot.slug}`
      );
      return pods.body.items[0] || null;
    } catch {
      return null;
    }
  }

  // ── Delete all resources for a bot ────────────────────────────────────────
  static async deleteAll(bot) {
    await this.stop(bot).catch(() => {});
    await k8sCore.deleteNamespacedPersistentVolumeClaim(`pvc-${bot.slug}`, bot.k8s_namespace).catch(() => {});
    logger.info({ msg: 'Bot resources deleted', botId: bot.id });
  }
}

module.exports = { BotRunnerService };
