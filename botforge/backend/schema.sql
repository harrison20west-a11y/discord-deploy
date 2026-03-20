-- BotForge PostgreSQL Schema
-- Run with: psql -U botforge -d botforge < schema.sql

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- USERS & AUTH
-- ============================================================

CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email         VARCHAR(255) UNIQUE NOT NULL,
  username      VARCHAR(64) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  avatar_url    TEXT,
  role          VARCHAR(32) NOT NULL DEFAULT 'user', -- user, admin, owner
  tier          VARCHAR(32) NOT NULL DEFAULT 'free',  -- free, hobby, pro, business
  is_active     BOOLEAN NOT NULL DEFAULT true,
  is_suspended  BOOLEAN NOT NULL DEFAULT false,
  suspension_reason TEXT,
  email_verified BOOLEAN NOT NULL DEFAULT false,
  email_verify_token TEXT,
  password_reset_token TEXT,
  password_reset_expires TIMESTAMPTZ,
  discord_id    VARCHAR(32),
  discord_username VARCHAR(64),
  last_login_at TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE sessions (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,
  ip_address  INET,
  user_agent  TEXT,
  expires_at  TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sessions_user_id ON sessions(user_id);
CREATE INDEX idx_sessions_token_hash ON sessions(token_hash);

-- ============================================================
-- BOTS
-- ============================================================

CREATE TABLE bots (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name            VARCHAR(128) NOT NULL,
  slug            VARCHAR(128) NOT NULL, -- used as k8s deployment name
  description     TEXT,
  runtime         VARCHAR(32) NOT NULL DEFAULT 'nodejs20', -- nodejs20, nodejs18, python311, python310
  status          VARCHAR(32) NOT NULL DEFAULT 'stopped', -- stopped, starting, running, error, crashed, deploying
  region          VARCHAR(32) NOT NULL DEFAULT 'us-east-1',
  
  -- Source
  source_type     VARCHAR(32) NOT NULL DEFAULT 'upload', -- upload, github, gitlab
  github_repo     TEXT,
  github_branch   VARCHAR(128) DEFAULT 'main',
  github_install_id BIGINT,
  
  -- Resources
  memory_mb       INT NOT NULL DEFAULT 256,
  cpu_shares      DECIMAL(4,2) NOT NULL DEFAULT 0.05,
  disk_mb         INT NOT NULL DEFAULT 500,
  
  -- Discord-specific
  bot_token_encrypted TEXT, -- AES-256 encrypted
  discord_app_id  VARCHAR(32),
  discord_guild_ids TEXT[], -- optional: restrict to specific guilds
  
  -- Runtime config
  main_file       VARCHAR(256) DEFAULT 'index.js',
  build_command   TEXT,
  start_command   TEXT,
  node_version    VARCHAR(16) DEFAULT '20',
  python_version  VARCHAR(16),
  
  -- State
  last_deploy_at  TIMESTAMPTZ,
  last_crash_at   TIMESTAMPTZ,
  crash_count     INT NOT NULL DEFAULT 0,
  total_uptime_seconds BIGINT NOT NULL DEFAULT 0,
  
  -- K8s metadata
  k8s_namespace   VARCHAR(128),
  k8s_deployment  VARCHAR(128),
  k8s_pod_name    VARCHAR(256),
  
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  UNIQUE(user_id, slug)
);

CREATE INDEX idx_bots_user_id ON bots(user_id);
CREATE INDEX idx_bots_status ON bots(status);
CREATE INDEX idx_bots_slug ON bots(slug);

-- ============================================================
-- ENVIRONMENT VARIABLES
-- ============================================================

CREATE TABLE env_vars (
  id        UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  bot_id    UUID NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
  key       VARCHAR(256) NOT NULL,
  value_encrypted TEXT NOT NULL, -- AES-256 encrypted
  is_secret BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  UNIQUE(bot_id, key)
);

CREATE INDEX idx_env_vars_bot_id ON env_vars(bot_id);

-- ============================================================
-- DEPLOYMENTS
-- ============================================================

CREATE TABLE deployments (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  bot_id        UUID NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
  user_id       UUID NOT NULL REFERENCES users(id),
  status        VARCHAR(32) NOT NULL DEFAULT 'pending', -- pending, building, deploying, success, failed, cancelled
  trigger       VARCHAR(32) NOT NULL DEFAULT 'manual',  -- manual, git_push, auto_restart
  commit_sha    VARCHAR(64),
  commit_message TEXT,
  build_log     TEXT,
  error_message TEXT,
  image_tag     VARCHAR(256),
  duration_ms   INT,
  started_at    TIMESTAMPTZ,
  finished_at   TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_deployments_bot_id ON deployments(bot_id);
CREATE INDEX idx_deployments_status ON deployments(status);

-- ============================================================
-- BOT FILES (uploaded archives)
-- ============================================================

CREATE TABLE bot_uploads (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  bot_id      UUID NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
  deployment_id UUID REFERENCES deployments(id),
  filename    VARCHAR(512) NOT NULL,
  storage_key TEXT NOT NULL, -- S3/R2 key
  size_bytes  BIGINT NOT NULL,
  checksum    VARCHAR(128),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- METRICS SNAPSHOTS (timeseries stored in Prometheus but summarised here)
-- ============================================================

CREATE TABLE bot_metrics_hourly (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  bot_id        UUID NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
  hour_bucket   TIMESTAMPTZ NOT NULL, -- truncated to hour
  uptime_pct    DECIMAL(5,2),
  avg_memory_mb DECIMAL(8,2),
  avg_cpu_pct   DECIMAL(5,2),
  restart_count INT DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  UNIQUE(bot_id, hour_bucket)
);

CREATE INDEX idx_bot_metrics_bot_id_hour ON bot_metrics_hourly(bot_id, hour_bucket DESC);

-- ============================================================
-- ALERTS & NOTIFICATIONS
-- ============================================================

CREATE TABLE alert_rules (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  bot_id      UUID NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
  type        VARCHAR(64) NOT NULL, -- crash, high_memory, offline, deploy_fail
  threshold   JSONB,
  notify_email BOOLEAN DEFAULT true,
  notify_discord_webhook TEXT,
  is_active   BOOLEAN DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE alert_events (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  bot_id      UUID NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
  alert_rule_id UUID REFERENCES alert_rules(id),
  type        VARCHAR(64) NOT NULL,
  message     TEXT NOT NULL,
  metadata    JSONB,
  resolved_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_alert_events_bot_id ON alert_events(bot_id, created_at DESC);

-- ============================================================
-- BILLING & SUBSCRIPTIONS
-- ============================================================

CREATE TABLE subscriptions (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id               UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stripe_customer_id    VARCHAR(128),
  stripe_subscription_id VARCHAR(128),
  tier                  VARCHAR(32) NOT NULL DEFAULT 'free',
  status                VARCHAR(32) NOT NULL DEFAULT 'active', -- active, past_due, cancelled, trialing
  current_period_start  TIMESTAMPTZ,
  current_period_end    TIMESTAMPTZ,
  cancel_at_period_end  BOOLEAN DEFAULT false,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  UNIQUE(user_id)
);

CREATE TABLE invoices (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id           UUID NOT NULL REFERENCES users(id),
  stripe_invoice_id VARCHAR(128) UNIQUE,
  amount_cents      INT NOT NULL,
  currency          VARCHAR(8) DEFAULT 'usd',
  status            VARCHAR(32) NOT NULL, -- paid, open, void, uncollectible
  invoice_url       TEXT,
  period_start      TIMESTAMPTZ,
  period_end        TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_invoices_user_id ON invoices(user_id);

-- ============================================================
-- ACTIVITY LOG (owner-level audit trail)
-- ============================================================

CREATE TABLE activity_log (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  actor_id    UUID REFERENCES users(id),
  actor_email VARCHAR(255), -- denormalized for deleted users
  target_type VARCHAR(64),  -- user, bot, subscription, platform
  target_id   UUID,
  action      VARCHAR(128) NOT NULL,
  metadata    JSONB,
  ip_address  INET,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_activity_log_actor ON activity_log(actor_id, created_at DESC);
CREATE INDEX idx_activity_log_target ON activity_log(target_type, target_id, created_at DESC);
CREATE INDEX idx_activity_log_created ON activity_log(created_at DESC);

-- ============================================================
-- PLATFORM SETTINGS (owner-controlled)
-- ============================================================

CREATE TABLE platform_settings (
  key         VARCHAR(128) PRIMARY KEY,
  value       JSONB NOT NULL,
  description TEXT,
  updated_by  UUID REFERENCES users(id),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed default platform settings
INSERT INTO platform_settings (key, value, description) VALUES
  ('free_tier_enabled', 'true', 'Whether free tier signups are allowed'),
  ('max_free_bots', '1', 'Max bots on free tier'),
  ('signup_enabled', 'true', 'Whether new signups are accepted'),
  ('maintenance_mode', 'false', 'Put platform in maintenance mode'),
  ('featured_bots_enabled', 'true', 'Show featured bots on homepage'),
  ('discord_server_url', '"https://discord.gg/botforge"', 'Support Discord server'),
  ('allowed_runtimes', '["nodejs20","nodejs18","python311","python310"]', 'Enabled runtimes'),
  ('max_upload_mb', '100', 'Max bot upload size in MB');

-- ============================================================
-- SUPPORT / IMPERSONATION
-- ============================================================

CREATE TABLE impersonation_sessions (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  admin_id        UUID NOT NULL REFERENCES users(id),
  target_user_id  UUID NOT NULL REFERENCES users(id),
  reason          TEXT NOT NULL,
  ended_at        TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- WEBHOOKS (user-configured outbound)
-- ============================================================

CREATE TABLE webhooks (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  bot_id      UUID REFERENCES bots(id) ON DELETE CASCADE,
  url         TEXT NOT NULL,
  events      TEXT[] NOT NULL, -- crash, deploy, alert
  secret      TEXT,
  is_active   BOOLEAN DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- TRIGGERS: auto-update updated_at
-- ============================================================

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_bots_updated_at BEFORE UPDATE ON bots FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_env_vars_updated_at BEFORE UPDATE ON env_vars FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_subscriptions_updated_at BEFORE UPDATE ON subscriptions FOR EACH ROW EXECUTE FUNCTION update_updated_at();
