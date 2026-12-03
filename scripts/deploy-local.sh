#!/usr/bin/env bash
# One-shot local deploy to kind (what Jenkins does, without Jenkins).
set -euo pipefail
cd "$(dirname "$0")/.."
CLUSTER=pixel-bazaar
TAG=${1:-local}

kind get clusters | grep -qx "$CLUSTER" || kind create cluster --name "$CLUSTER" --config k8s/kind-config.yaml
docker build -t pixel-bazaar:"$TAG" .
kind load docker-image pixel-bazaar:"$TAG" --name "$CLUSTER"

kubectl apply -k k8s
kubectl -n pixel-bazaar set image deployment/store store=pixel-bazaar:"$TAG"
kubectl -n pixel-bazaar rollout status statefulset/postgres --timeout=180s
kubectl -n pixel-bazaar rollout status deployment/store --timeout=180s

kubectl apply -k monitoring
kubectl -n monitoring rollout status deployment/prometheus --timeout=180s
kubectl -n monitoring rollout status deployment/alertmanager --timeout=180s
kubectl -n monitoring rollout status deployment/grafana --timeout=180s

cat <<MSG

Pixel Bazaar        http://localhost:8080
Chaos mode          http://localhost:8080/chaos
Grafana             http://localhost:3030   (admin / admin)
Prometheus          http://localhost:9090
Alertmanager        http://localhost:9093
Alert inbox         http://localhost:9099
MSG
