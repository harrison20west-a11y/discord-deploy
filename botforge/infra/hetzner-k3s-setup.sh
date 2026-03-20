#!/bin/bash
# BotForge on Hetzner Cloud + k3s
# ~$60/month vs ~$300/month on GKE for equivalent capacity
# Suitable for up to ~500 bots
#
# Usage: bash hetzner-setup.sh
# Requires: hcloud CLI authenticated, kubectl, helm

set -euo pipefail

CLUSTER_NAME="botforge"
REGION="nbg1"   # Nuremberg — low latency to Discord EU servers

echo "=== BotForge Hetzner k3s Setup ==="

# ── Create servers ────────────────────────────────────────────────────────────
echo "Creating control plane..."
hcloud server create \
  --name "${CLUSTER_NAME}-control" \
  --type cx21 \
  --image ubuntu-24.04 \
  --location "$REGION" \
  --ssh-key "$HOME/.ssh/id_ed25519.pub"

echo "Creating worker nodes..."
for i in 1 2 3; do
  hcloud server create \
    --name "${CLUSTER_NAME}-worker-${i}" \
    --type cx41 \
    --image ubuntu-24.04 \
    --location "$REGION" \
    --ssh-key "$HOME/.ssh/id_ed25519.pub"
done

CONTROL_IP=$(hcloud server describe "${CLUSTER_NAME}-control" -o json | jq -r '.public_net.ipv4.ip')
echo "Control plane IP: $CONTROL_IP"

# ── Install k3s on control plane ──────────────────────────────────────────────
echo "Installing k3s control plane..."
ssh -o StrictHostKeyChecking=no "root@${CONTROL_IP}" << 'EOF'
  curl -sfL https://get.k3s.io | sh -s - server \
    --disable traefik \
    --disable servicelb \
    --write-kubeconfig-mode 644 \
    --node-taint node-role.kubernetes.io/control-plane:NoSchedule \
    --flannel-backend=wireguard-native

  systemctl enable k3s
  cat /var/lib/rancher/k3s/server/node-token
EOF

K3S_TOKEN=$(ssh "root@${CONTROL_IP}" cat /var/lib/rancher/k3s/server/node-token)

# ── Join workers ──────────────────────────────────────────────────────────────
for i in 1 2 3; do
  WORKER_IP=$(hcloud server describe "${CLUSTER_NAME}-worker-${i}" -o json | jq -r '.public_net.ipv4.ip')
  echo "Joining worker-${i} ($WORKER_IP)..."
  ssh -o StrictHostKeyChecking=no "root@${WORKER_IP}" << EOF
    curl -sfL https://get.k3s.io | K3S_URL=https://${CONTROL_IP}:6443 K3S_TOKEN=${K3S_TOKEN} sh -s - agent \
      --node-label role=bot-worker
EOF
done

# ── Get kubeconfig ────────────────────────────────────────────────────────────
echo "Fetching kubeconfig..."
scp "root@${CONTROL_IP}:/etc/rancher/k3s/k3s.yaml" ./kubeconfig-hetzner.yaml
sed -i "s/127.0.0.1/${CONTROL_IP}/g" ./kubeconfig-hetzner.yaml
export KUBECONFIG="$(pwd)/kubeconfig-hetzner.yaml"

# ── Install Nginx ingress ─────────────────────────────────────────────────────
echo "Installing nginx ingress..."
helm repo add ingress-nginx https://kubernetes.github.io/ingress-nginx
helm upgrade --install ingress-nginx ingress-nginx/ingress-nginx \
  --namespace ingress-nginx --create-namespace \
  --set controller.service.type=LoadBalancer

# ── Install cert-manager ──────────────────────────────────────────────────────
echo "Installing cert-manager..."
helm repo add jetstack https://charts.jetstack.io
helm upgrade --install cert-manager jetstack/cert-manager \
  --namespace cert-manager --create-namespace \
  --set installCRDs=true

# ── Install Loki stack ────────────────────────────────────────────────────────
echo "Installing Loki + Grafana..."
helm repo add grafana https://grafana.github.io/helm-charts
helm upgrade --install loki grafana/loki-stack \
  --namespace monitoring --create-namespace \
  --set grafana.enabled=true \
  --set prometheus.enabled=true \
  --set prometheus.alertmanager.persistentVolume.enabled=false \
  --set prometheus.server.persistentVolume.enabled=true

# ── Install Longhorn (distributed storage for PVCs) ──────────────────────────
echo "Installing Longhorn storage..."
helm repo add longhorn https://charts.longhorn.io
helm upgrade --install longhorn longhorn/longhorn \
  --namespace longhorn-system --create-namespace

echo ""
echo "=== Setup Complete! ==="
echo "Control Plane: $CONTROL_IP"
echo "Kubeconfig: $(pwd)/kubeconfig-hetzner.yaml"
echo ""
echo "Next steps:"
echo "  1. Point DNS A records to your load balancer IP"
echo "  2. Apply BotForge platform manifests: kubectl apply -f infra/k8s/"
echo "  3. Create secrets: kubectl apply -f infra/k8s/platform.yaml"
echo ""
echo "Monthly cost estimate (Hetzner nbg1):"
echo "  cx21 control:  €5.83/mo"
echo "  cx41 workers:  €16.90/mo × 3 = €50.70/mo"
echo "  Total:         ~€57/mo for 3-node cluster"
echo "  Capacity:      ~450-600 concurrent bots"
