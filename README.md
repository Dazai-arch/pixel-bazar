# Pixel Bazaar

An online store for games, mechanical keyboards, figures, anime merch, accessories and gaming merch, built as an end-to-end DevOps mini project: CI/CD (GitHub Actions and Jenkins), Kubernetes (kind), and monitoring (Prometheus, Alertmanager, Grafana).

## What the site does

- Homepage with keycap category tiles, staff picks, deals and new arrivals
- Catalogue with category filter, search and sorting; product pages with specs
- Cart, checkout (UPI, card or cash on delivery, mock payment), stock handled in a database transaction
- Accounts: register, sign in, profile with default address, order history
- Order summary page with itemised totals, GST and delivery address; cancel an order and stock returns
- Light and dark theme, responsive layout
- PostgreSQL schema: `users`, `categories`, `products`, `orders`, `order_items`, `settings`, `session`
- `/healthz`, `/readyz`, `/metrics`, and a **Chaos mode** page (`/chaos`) that injects errors and latency so you can demo alerts

## Layout

```
src/            Express app, routes, DB, metrics, seed data
views/          EJS templates      public/   CSS and JS
tests/          Jest + Supertest (needs Postgres)
Dockerfile      docker-compose.yml
.github/workflows/ci.yml   GitHub Actions
Jenkinsfile                Jenkins pipeline (deploys to kind)
k8s/            namespace, config, Postgres StatefulSet, app Deployment, Service, HPA, kind config
monitoring/     Prometheus, alert rules, Alertmanager, Grafana (dashboard as JSON), alert inbox
scripts/        deploy-local.sh, simulate-orders.js, traffic.sh
```

## 1. Run locally

```bash
docker compose up --build        # http://localhost:3000
```

Without Docker (needs a local Postgres):

```bash
cp .env.example .env             # then export the variables, or set DATABASE_URL yourself
npm install
npm run dev
```

Tests and lint:

```bash
createdb store_test              # or use any Postgres, then:
DATABASE_URL=postgres://store:store@localhost:5432/store_test npm test
npm run lint
```

## 2. Deploy to Kubernetes (kind)

Prerequisites: Docker, [kind](https://kind.sigs.k8s.io), kubectl.

```bash
./scripts/deploy-local.sh
```

It creates the cluster (host ports mapped in `k8s/kind-config.yaml`), builds and loads the image, applies `k8s/` and `monitoring/`, and waits for every rollout.

| What | URL |
|---|---|
| Store | http://localhost:8080 |
| Chaos mode | http://localhost:8080/chaos |
| Grafana | http://localhost:3030 (admin / admin) |
| Prometheus | http://localhost:9090 |
| Alertmanager | http://localhost:9093 |
| Alert inbox (webhook receiver) | http://localhost:9099 |

Manual steps instead of the script:

```bash
kind create cluster --name pixel-bazaar --config k8s/kind-config.yaml
docker build -t pixel-bazaar:local .
kind load docker-image pixel-bazaar:local --name pixel-bazaar
kubectl apply -k k8s
kubectl apply -k monitoring
kubectl get pods -A
```

The HPA needs metrics-server. On kind:

```bash
kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/latest/download/components.yaml
kubectl -n kube-system patch deployment metrics-server --type=json \
  -p='[{"op":"add","path":"/spec/template/spec/containers/0/args/-","value":"--kubelet-insecure-tls"}]'
```

## 3. CI/CD

### GitHub Actions (`.github/workflows/ci.yml`)

Runs on every push and pull request: lint and test against a Postgres service container, validate the Kubernetes manifests with kubeconform, build the Docker image, and on pushes to `main` push it to GHCR (`ghcr.io/<owner>/pixel-bazaar:<sha>` and `latest`) with a Trivy scan. No secrets to add: it uses the built-in `GITHUB_TOKEN`.

### Jenkins (`Jenkinsfile`)

Stages: Checkout, Install, Lint, Test (throwaway Postgres container), Build image, Load into kind, Deploy app, Deploy monitoring, Smoke test.

1. Install Jenkins on the same machine as Docker and kind (Jenkins in a container makes kind's kubeconfig awkward). Give the `jenkins` user access to Docker: `sudo usermod -aG docker jenkins`, then restart Jenkins.
2. The agent needs `node` 20, `npm`, `docker`, `kind` and `kubectl` on its PATH.
3. Copy the kubeconfig so Jenkins can reach the cluster: `kind get kubeconfig --name pixel-bazaar | sudo tee /var/lib/jenkins/.kube/config` (create the folder, `chown -R jenkins:jenkins` it). If the cluster does not exist yet, the pipeline creates it.
4. New Item, Pipeline, "Pipeline script from SCM", point it at your GitHub repo, branch `main`, script path `Jenkinsfile`. Add a GitHub webhook (or "Poll SCM") to trigger builds on push.

## 4. Monitoring and the alert demo

Prometheus discovers the store pods through the `prometheus.io/scrape` annotation, so new replicas appear automatically. The Grafana dashboard **Pixel Bazaar: Store Overview** is provisioned from `monitoring/grafana/store.json`.

Alert rules (`monitoring/prometheus/alerts.yml`): `StoreDown`, `NoStoreTargets`, `HighErrorRate`, `HighLatencyP95`, `CheckoutFailures`, `LowStockProducts`, `HighMemory`. Alertmanager sends notifications to the alert inbox page; a Slack example is commented in `monitoring/alertmanager.yaml`.

Demo script:

1. Open Grafana, then generate traffic: `node scripts/simulate-orders.js http://localhost:8080 300` (and optionally `scripts/traffic.sh`). Orders, revenue and request graphs start moving.
2. Open http://localhost:8080/chaos and click **Break 40% of requests**.
3. Within about two minutes the error rate panel turns red, `HighErrorRate` goes pending then firing in Prometheus (Alerts tab), appears in Alertmanager, and lands in the alert inbox.
4. Click **Add 1.5 s latency** to trigger `HighLatencyP95`. Click **Back to normal** and watch the alerts resolve.
5. Pod failure: `kubectl -n pixel-bazaar delete pod -l app=store` shows Kubernetes self-healing; `kubectl -n pixel-bazaar scale deployment store --replicas=0` triggers `NoStoreTargets`.

## Notes

- Secrets in `k8s/config.yaml` are demo values; use a real secret store outside a lab. Set `CHAOS_ENABLED` to `"false"` for a production-style deploy.
- `k8s/optional/ingress.yaml` is an ingress example (needs ingress-nginx).
- Ideas to extend: product reviews, wishlist, an admin page for stock, Postgres exporter, kube-state-metrics and cAdvisor panels, Argo CD for GitOps.
