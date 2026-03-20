# BotForge Production Infrastructure — Google Kubernetes Engine
# Alternative: use k3s on Hetzner for ~60% cheaper (see README)
#
# Prerequisites:
#   terraform init
#   gcloud auth application-default login
#   terraform plan -var="project_id=YOUR_PROJECT"
#   terraform apply

terraform {
  required_version = ">= 1.8"
  required_providers {
    google = { source = "hashicorp/google", version = "~> 5.0" }
    kubernetes = { source = "hashicorp/kubernetes", version = "~> 2.30" }
  }
  backend "gcs" {
    bucket = "botforge-terraform-state"
    prefix = "terraform/state"
  }
}

variable "project_id" { type = string }
variable "region"     { type = string; default = "us-central1" }
variable "zone"       { type = string; default = "us-central1-a" }

provider "google" {
  project = var.project_id
  region  = var.region
}

# ── VPC ─────────────────────────────────────────────────────────────────────
resource "google_compute_network" "botforge" {
  name                    = "botforge-vpc"
  auto_create_subnetworks = false
}

resource "google_compute_subnetwork" "botforge" {
  name          = "botforge-subnet"
  ip_cidr_range = "10.10.0.0/20"
  region        = var.region
  network       = google_compute_network.botforge.id

  secondary_ip_range {
    range_name    = "pods"
    ip_cidr_range = "10.20.0.0/16"
  }
  secondary_ip_range {
    range_name    = "services"
    ip_cidr_range = "10.30.0.0/20"
  }
}

# ── GKE Cluster ──────────────────────────────────────────────────────────────
resource "google_container_cluster" "botforge" {
  name     = "botforge-prod"
  location = var.zone

  # Remove default node pool — we manage our own
  remove_default_node_pool = true
  initial_node_count       = 1

  network    = google_compute_network.botforge.name
  subnetwork = google_compute_subnetwork.botforge.name

  ip_allocation_policy {
    cluster_secondary_range_name  = "pods"
    services_secondary_range_name = "services"
  }

  workload_identity_config {
    workload_pool = "${var.project_id}.svc.id.goog"
  }

  network_policy {
    enabled  = true
    provider = "CALICO"
  }

  addons_config {
    horizontal_pod_autoscaling { disabled = false }
    http_load_balancing        { disabled = false }
    network_policy_config      { disabled = false }
  }
}

# ── System Node Pool (platform components) ───────────────────────────────────
resource "google_container_node_pool" "system" {
  name       = "system"
  cluster    = google_container_cluster.botforge.name
  location   = var.zone
  node_count = 2

  node_config {
    machine_type = "e2-standard-2"  # 2 vCPU, 8GB RAM
    disk_size_gb = 50
    disk_type    = "pd-ssd"
    preemptible  = false

    oauth_scopes = [
      "https://www.googleapis.com/auth/cloud-platform",
    ]

    labels = { role = "system" }
    taint  = []
  }

  management {
    auto_repair  = true
    auto_upgrade = true
  }
}

# ── Bot Workload Node Pool (runs user bots) ───────────────────────────────────
# ⚠️ HARD-TO-REVERSE: Using spot/preemptible VMs for bots cuts cost by ~70%
# but means pods can be evicted. Bots auto-restart so this is acceptable,
# but users will see occasional brief downtime. Use on-demand if you promise
# higher SLAs.
resource "google_container_node_pool" "bots" {
  name     = "bot-workers"
  cluster  = google_container_cluster.botforge.name
  location = var.zone

  autoscaling {
    min_node_count = 2
    max_node_count = 20
  }

  node_config {
    machine_type = "e2-standard-4"  # 4 vCPU, 16GB RAM → ~60 bots per node
    disk_size_gb = 100
    disk_type    = "pd-standard"
    spot         = true             # Remove this line for on-demand

    labels = { role = "bot-worker" }
    taint = [{
      key    = "role"
      value  = "bot-worker"
      effect = "NO_SCHEDULE"
    }]

    oauth_scopes = ["https://www.googleapis.com/auth/cloud-platform"]
  }

  management {
    auto_repair  = true
    auto_upgrade = true
  }
}

# ── Cloud SQL (PostgreSQL) ────────────────────────────────────────────────────
resource "google_sql_database_instance" "botforge" {
  name             = "botforge-postgres"
  database_version = "POSTGRES_16"
  region           = var.region

  settings {
    tier              = "db-g1-small"    # Start small, resize up
    availability_type = "REGIONAL"       # HA

    backup_configuration {
      enabled                        = true
      start_time                     = "03:00"
      point_in_time_recovery_enabled = true
      retained_backups               = 7
    }

    database_flags {
      name  = "max_connections"
      value = "200"
    }
  }

  deletion_protection = true
}

resource "google_sql_database" "botforge" {
  name     = "botforge"
  instance = google_sql_database_instance.botforge.name
}

resource "google_sql_user" "botforge" {
  name     = "botforge"
  instance = google_sql_database_instance.botforge.name
  password = var.db_password
}

variable "db_password" {
  type      = string
  sensitive = true
}

# ── Cloud Memorystore (Redis) ─────────────────────────────────────────────────
resource "google_redis_instance" "botforge" {
  name           = "botforge-redis"
  tier           = "STANDARD_HA"
  memory_size_gb = 1
  region         = var.region

  redis_version   = "REDIS_7_0"
  display_name    = "BotForge Redis"
  reserved_ip_range = "10.40.0.0/29"
}

# ── Outputs ───────────────────────────────────────────────────────────────────
output "cluster_name"   { value = google_container_cluster.botforge.name }
output "cluster_endpoint" { value = google_container_cluster.botforge.endpoint; sensitive = true }
output "postgres_connection" { value = google_sql_database_instance.botforge.connection_name }
output "redis_host"     { value = google_redis_instance.botforge.host }
