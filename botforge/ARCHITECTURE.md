# BotForge — Discord Bot Hosting Platform
## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              BOTFORGE PLATFORM                               │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                               │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────┐                   │
│  │  User Dashboard│   │ Admin Panel  │    │ Owner Panel  │                   │
│  │  (Next.js)   │    │  (Next.js)   │    │  (Next.js)   │                   │
│  └──────┬───────┘    └──────┬───────┘    └──────┬───────┘                   │
│         │                   │                    │                            │
│         └───────────────────┴────────────────────┘                           │
│                             │                                                 │
│                    ┌────────▼────────┐                                       │
│                    │   API Gateway   │  (Express + JWT Auth)                 │
│                    │  api.botforge.io│                                       │
│                    └────────┬────────┘                                       │
│                             │                                                 │
│         ┌───────────────────┼───────────────────┐                           │
│         │                   │                    │                            │
│  ┌──────▼──────┐   ┌───────▼──────┐   ┌────────▼──────┐                   │
│  │  Bot Runner │   │ Metrics Svc  │   │  Billing Svc  │                    │
│  │   Service   │   │  (Prom/Graf) │   │  (Stripe)     │                    │
│  └──────┬──────┘   └──────────────┘   └───────────────┘                   │
│         │                                                                     │
│  ┌──────▼────────────────────────────────────────────────┐                  │
│  │              Kubernetes Cluster (k3s / GKE)            │                  │
│  │                                                         │                  │
│  │  ┌──────────┐  ┌──────────┐  ┌──────────┐            │                  │
│  │  │ Bot Pod  │  │ Bot Pod  │  │ Bot Pod  │  ...        │                  │
│  │  │ user/bot1│  │ user/bot2│  │ user/bot3│             │                  │
│  │  │ 256MB RAM│  │ 256MB RAM│  │ 256MB RAM│             │                  │
│  │  │ 0.1 CPU  │  │ 0.1 CPU  │  │ 0.1 CPU  │             │                  │
│  │  └──────────┘  └──────────┘  └──────────┘            │                  │
│  └────────────────────────────────────────────────────────┘                  │
│                                                                               │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────┐                   │
│  │  PostgreSQL  │    │    Redis     │    │  S3/R2       │                   │
│  │  (Primary DB)│    │  (Queue+Cache│    │  (Bot Files) │                   │
│  └──────────────┘    └──────────────┘    └──────────────┘                   │
│                                                                               │
│  ┌──────────────┐    ┌──────────────┐                                       │
│  │  Loki/Grafana│    │  BullMQ      │                                       │
│  │  (Log Agg)   │    │  (Job Queue) │                                       │
│  └──────────────┘    └──────────────┘                                       │
└─────────────────────────────────────────────────────────────────────────────┘
```

## ⚠️ Hard-to-Reverse Architectural Decisions

1. **Container Runtime Choice**: Using Docker + Kubernetes (k3s for self-hosted, GKE for managed).
   Switching runtimes later (e.g., to Fly Machines or Firecracker VMs) requires rewriting
   the entire Bot Runner Service. Choose based on your budget at launch.

2. **Database**: PostgreSQL with Prisma ORM. Migrating away from Postgres later is painful.
   The schema uses JSONB heavily for flexible bot config — this is intentional.

3. **Multi-tenancy Model**: Namespace-per-user in Kubernetes. This is the right call for
   isolation but means you need at least a 3-node cluster from day one. Single-node won't
   give you the scheduling flexibility needed.

4. **Log Storage**: Loki (not Elasticsearch). Loki is cheaper but has weaker query capabilities.
   If you need full-text search across logs at scale, you'll regret not using ES from the start.

5. **Billing Anchor**: Stripe is the billing provider. Migrating billing providers mid-growth
   is extremely painful. This is the right default.

## Resource Budget (per-tier)

| Tier    | RAM    | CPU     | Storage | Bots | Price/mo |
|---------|--------|---------|---------|------|----------|
| Free    | 256MB  | 0.05    | 500MB   | 1    | $0       |
| Hobby   | 512MB  | 0.1     | 2GB     | 3    | $5       |
| Pro     | 1GB    | 0.25    | 10GB    | 10   | $15      |
| Business| 4GB    | 1.0     | 50GB    | 50   | $49      |

## Network Topology

- All bots run in isolated K8s namespaces
- Egress allowed (bots need to reach Discord API)
- Inter-pod communication blocked by NetworkPolicy
- Bot logs streamed via sidecar → Loki
- Metrics scraped by Prometheus per pod
