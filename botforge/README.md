# BotForge — Discord Bot Hosting Platform

A production-ready, self-hostable Discord bot hosting platform. Deploy, manage,
and monitor Discord bots with one-click deploys, auto-restart, real-time logs,
and a full owner control panel.

```
Stack:   Next.js 14 · Express · PostgreSQL · Redis · Kubernetes · Stripe
Runtime: Node.js 20 / Python 3.11 bot containers
Infra:   k3s (Hetzner, ~$60/mo) or GKE (Terraform, ~$300/mo)
```

---

## Quick Start (Local Dev)

### Prerequisites
- Docker + Docker Compose
- Node.js 20
- kubectl (for bot execution)

### 1. Clone and install
```bash
git clone https://github.com/you/botforge
cd botforge

# Backend
cd backend && npm install && cd ..

# Frontend
cd frontend && npm install && cd ..
```

### 2. Configure environment
```bash
cp backend/.env.example backend/.env
# Edit backend/.env:
#   - Generate ENCRYPTION_KEY: openssl rand -hex 32
#   - Generate JWT_SECRET: openssl rand -hex 32
#   - Add Stripe test keys (or leave as placeholders for now)
```

### 3. Start infrastructure
```bash
docker-compose up -d postgres redis minio loki prometheus grafana
sleep 5

# Run schema
docker-compose exec postgres psql -U botforge -d botforge < backend/schema.sql
```

### 4. Start the application
```bash
# Terminal 1: API
cd backend && npm run dev

# Terminal 2: Worker
cd backend && RUN_WORKER=true node src/workers/deploy-queue.js

# Terminal 3: Status watcher
cd backend && node src/workers/status-watcher.js

# Terminal 4: Frontend
cd frontend && npm run dev
```

### 5. Create your owner account
```bash
# Register at http://localhost:3000/register
# Then promote to owner:
psql postgresql://botforge:localdevpassword@localhost:5432/botforge \
  -c "UPDATE users SET role='owner' WHERE email='your@email.com';"
```

Open http://localhost:3000 and start deploying bots.

---

## Production Deployment

### Option A: Hetzner + k3s (Recommended — Cheapest)
```bash
# Set up cluster (~$57/mo for 3 workers)
bash infra/hetzner-k3s-setup.sh

# Apply platform
export KUBECONFIG=./kubeconfig-hetzner.yaml
kubectl apply -f infra/k8s/rbac.yaml
# Edit infra/k8s/platform.yaml with your secrets, then:
kubectl apply -f infra/k8s/platform.yaml
```

### Option B: Google Kubernetes Engine
```bash
cd infra/terraform
terraform init
terraform apply \
  -var="project_id=YOUR_GCP_PROJECT" \
  -var="db_password=STRONG_PASSWORD"
```

See [docs/RUNBOOK.md](docs/RUNBOOK.md) for full setup instructions.

---

## Project Structure

```
botforge/
├── backend/
│   ├── src/
│   │   ├── index.js              # Express app entry
│   │   ├── lib/                  # db, logger, crypto
│   │   ├── middleware/           # auth
│   │   ├── routes/               # all API routes
│   │   │   ├── auth.js
│   │   │   ├── bots.js           # Bot CRUD + start/stop/deploy
│   │   │   ├── logs.js           # Log streaming (Loki)
│   │   │   ├── metrics.js        # Prometheus metrics
│   │   │   ├── billing.js        # Stripe integration
│   │   │   ├── owner.js          # Full platform control
│   │   │   └── admin.js          # Admin helpers
│   │   ├── services/
│   │   │   ├── bot-runner.js     # Kubernetes deployment engine
│   │   │   ├── deployment.js     # Deploy pipeline orchestration
│   │   │   └── storage.js        # S3/R2 file storage
│   │   └── workers/
│   │       ├── deploy-queue.js   # BullMQ build+deploy worker
│   │       └── status-watcher.js # K8s status sync loop
│   ├── schema.sql                # Complete PostgreSQL schema
│   ├── Dockerfile
│   └── Dockerfile.worker
│
├── frontend/
│   └── src/
│       ├── app/
│       │   ├── page.tsx          # Landing page
│       │   ├── login/page.tsx
│       │   ├── register/page.tsx
│       │   ├── dashboard/
│       │   │   ├── layout.tsx    # Sidebar layout
│       │   │   ├── page.tsx      # Dashboard overview
│       │   │   └── bots/[botId]/page.tsx  # Bot control panel
│       │   └── admin/page.tsx    # Owner/Admin panel
│       ├── lib/api.ts            # Typed API client
│       └── store/auth.ts         # Zustand auth store
│
├── infra/
│   ├── k8s/
│   │   ├── rbac.yaml             # ServiceAccount + ClusterRole
│   │   └── platform.yaml        # Deployments, Services, Ingress
│   ├── docker/
│   │   ├── Dockerfile.runner-node20
│   │   ├── Dockerfile.runner-python311
│   │   └── runner-entrypoint.sh
│   ├── terraform/main.tf         # GKE production infrastructure
│   ├── hetzner-k3s-setup.sh      # Budget alternative
│   └── prometheus/prometheus.yml
│
├── docs/
│   ├── GTM.md                    # Go-to-market playbook
│   └── RUNBOOK.md               # Operations guide
│
├── ARCHITECTURE.md               # System design + hard decisions
├── docker-compose.yml            # Local dev environment
└── .github/workflows/deploy.yml  # CI/CD pipeline
```

---

## ⚠️ Hard-to-Reverse Decisions

See [ARCHITECTURE.md](ARCHITECTURE.md) for full details. Key ones:

1. **Kubernetes** — switching to a different orchestrator (Fly Machines, Nomad) later
   requires rewriting `bot-runner.js`. Commit to this early.

2. **PostgreSQL** — schema uses JSONB extensively. Migrating to another DB is painful.

3. **Multi-tenancy via K8s namespaces** — one namespace per user. Good isolation,
   but requires a 3-node cluster from day one.

4. **Stripe** — migrating billing providers mid-growth is very hard.

5. **Cloudflare R2 for storage** — zero egress fees makes this the right call.
   Switching to S3 later means paying egress on every bot archive download.

---

## Security Notes

- Bot tokens are AES-256-GCM encrypted at rest; never logged or returned in API responses
- Env vars are encrypted with the same key
- Bot pods run as UID 1000 (non-root), with `allowPrivilegeEscalation: false`
- NetworkPolicy blocks all inter-pod ingress (bots cannot reach each other)
- Impersonation sessions are logged to `impersonation_sessions` and `activity_log`
- All owner actions are logged to `activity_log` with IP address

---

## License

MIT — fork, sell, run as your own SaaS. Attribution appreciated but not required.
