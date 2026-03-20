# BotForge Operations Runbook

## First Run: Platform Bootstrap

### 1. Generate secrets
```bash
# JWT secret
openssl rand -hex 32

# Encryption key (for bot tokens + env vars)
openssl rand -hex 32

# Store these in your secrets manager (Vault, AWS Secrets Manager, or K8s secret)
```

### 2. Initialize database
```bash
# Local dev
docker-compose up -d postgres
sleep 3
psql postgresql://botforge:localdevpassword@localhost:5432/botforge < backend/schema.sql

# Production (GKE with Cloud SQL Proxy)
kubectl exec -it deploy/botforge-api -n botforge-system -- psql $DATABASE_URL < schema.sql
```

### 3. Create owner account
```bash
# Register via API (first user), then manually promote to owner:
psql $DATABASE_URL -c "UPDATE users SET role='owner' WHERE email='your@email.com';"
```

### 4. Create Stripe products
```
Dashboard → Products → Create:
  - Hobby: $5/month, price ID → STRIPE_PRICE_HOBBY
  - Pro: $15/month, price ID → STRIPE_PRICE_PRO
  - Business: $49/month, price ID → STRIPE_PRICE_BUSINESS

Dashboard → Webhooks → Add endpoint:
  URL: https://api.botforge.io/webhooks/stripe
  Events: checkout.session.completed, invoice.payment_succeeded,
          invoice.payment_failed, customer.subscription.deleted,
          customer.subscription.updated
```

### 5. Build and push runner images
```bash
cd infra/docker
docker build -t your-registry/botforge-runner-node20:latest -f Dockerfile.runner-node20 .
docker build -t your-registry/botforge-runner-python311:latest -f Dockerfile.runner-python311 .
docker push your-registry/botforge-runner-node20:latest
docker push your-registry/botforge-runner-python311:latest

# Update RUNTIME_IMAGES in backend/src/services/bot-runner.js with your registry
```

### 6. Apply Kubernetes manifests
```bash
kubectl apply -f infra/k8s/rbac.yaml
kubectl apply -f infra/k8s/platform.yaml   # Edit secrets first!
kubectl rollout status deployment/botforge-api -n botforge-system
```

---

## Common Operations

### View all running bots
```bash
kubectl get pods -A -l managed-by=botforge
```

### Force-restart a specific bot
```bash
kubectl rollout restart deployment/<bot-slug> -n bf-<user-id-prefix>
```

### View bot logs
```bash
kubectl logs -f deployment/<bot-slug> -n bf-<user-id-prefix>
```

### Check resource usage
```bash
kubectl top pods -A -l managed-by=botforge --sort-by=memory
```

### Emergency: stop all bots (platform incident)
```bash
# Scale down all bot deployments across all namespaces
kubectl get deployments -A -l managed-by=botforge -o name | \
  xargs -I{} kubectl scale {} --replicas=0 -n <namespace>
```

### Database backup
```bash
pg_dump $DATABASE_URL | gzip > botforge-backup-$(date +%Y%m%d).sql.gz
```

### View activity log (owner)
```bash
psql $DATABASE_URL -c "SELECT created_at, actor_email, action, metadata FROM activity_log ORDER BY created_at DESC LIMIT 50;"
```

---

## Incident Response

### Bot pods in CrashLoopBackOff
```bash
# Check pod events
kubectl describe pod <pod-name> -n <namespace>
# Check logs from previous container
kubectl logs <pod-name> -n <namespace> --previous
# Delete pod (will restart from deployment)
kubectl delete pod <pod-name> -n <namespace>
```

### Database connection pool exhausted
```bash
# Check active connections
psql $DATABASE_URL -c "SELECT count(*), state FROM pg_stat_activity GROUP BY state;"
# Kill idle connections older than 10 minutes
psql $DATABASE_URL -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE state='idle' AND query_start < NOW() - INTERVAL '10 minutes';"
```

### API pod OOMKilled
```bash
# Check node memory
kubectl top nodes
# Check which pods are biggest
kubectl top pods -n botforge-system --sort-by=memory
# Increase API deployment memory limit in platform.yaml and re-apply
```

### Stripe webhook failing
```bash
# Check webhook logs in Stripe dashboard
# Re-send failed events from Stripe → Developers → Webhooks → Event history
# Verify STRIPE_WEBHOOK_SECRET matches dashboard
```

---

## Monitoring Dashboards

Grafana (port-forward or ingress):
- **BotForge Overview**: bot count, crash rate, deploy rate
- **Resource Usage**: per-namespace CPU/memory heatmap
- **API Performance**: request rate, error rate, p99 latency
- **Business**: signups, conversions, MRR (linked from owner panel)

Alerts configured (Grafana → Alerting):
- API error rate > 5% for 5 minutes → PagerDuty + Discord
- Node memory > 85% for 10 minutes → Discord warning
- CrashLoopBackOff pods > 5 → Discord warning  
- Postgres connections > 150 → Discord warning
- Deploy failure rate > 20% → Discord alert

---

## Scaling Guide

### Adding more bot capacity (Hetzner)
```bash
# Add a worker node
hcloud server create --name botforge-worker-4 --type cx41 --image ubuntu-24.04 --location nbg1
# Get IP, join to k3s cluster (same command as setup script)
```

### Adding more bot capacity (GKE)
```bash
# Cluster autoscaler handles this automatically up to max_node_count: 20
# To increase max:
terraform apply -var="max_bot_nodes=30"
```

### Upgrading a user's tier mid-cycle
```bash
# Via owner panel UI → Users → Set tier
# Or directly:
psql $DATABASE_URL -c "UPDATE users SET tier='pro' WHERE email='user@example.com';"
psql $DATABASE_URL -c "UPDATE subscriptions SET tier='pro' WHERE user_id=(SELECT id FROM users WHERE email='user@example.com');"
```
