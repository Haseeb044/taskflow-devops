# TaskFlow — 3-tier Task Manager with an end-to-end DevOps pipeline

[![CI/CD](https://github.com/Haseeb044/taskflow-devops/actions/workflows/ci-cd.yml/badge.svg?branch=main)](https://github.com/Haseeb044/taskflow-devops/actions/workflows/ci-cd.yml)
[![Quality Gate Status](https://sonarcloud.io/api/project_badges/measure?project=taskflow-devops&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=taskflow-devops)

TaskFlow is a clean, responsive task manager (React + Node.js/Express + PostgreSQL)
deployed on AWS EC2 inside a single-node minikube cluster, with a complete pipeline:
Terraform provisioning, idempotent Ansible configuration, Prometheus/Grafana
monitoring, SonarCloud + Trivy DevSecOps checks, Selenium E2E tests and GitHub
Actions CI/CD.

## Live URLs

The Elastic IP is stable across EC2 stop/start. If you re-apply Terraform, read
the current IP with `terraform -chdir=terraform output`.

| Service | URL | Access |
| --- | --- | --- |
| TaskFlow app | <http://56.10.195.123:30080> | Public |
| Grafana | <http://56.10.195.123:30030> | Admin CIDR only (your public IP /32) |
| Prometheus | <http://56.10.195.123:30090> | Admin CIDR only (your public IP /32) |
| SonarCloud | <https://sonarcloud.io/project/overview?id=taskflow-devops> | GitHub account |
| GitHub repository | <https://github.com/Haseeb044/taskflow-devops> | Public |
| GitHub Actions | <https://github.com/Haseeb044/taskflow-devops/actions/workflows/ci-cd.yml> | Public |

> HTTP only: no custom domain was provided, so TLS is intentionally out of scope.
> Do not reuse real passwords on this demo.

## Architecture

```mermaid
flowchart LR
  subgraph Clients["Clients"]
    U["User browser"]
    SEL["Selenium headless Chrome<br/>(GitHub Actions)"]
  end

  subgraph AWS["AWS ap-southeast-1 · VPC 10.20.0.0/16"]
    SG["Security Group<br/>22, 30080 public · 30030/30090 admin IP only"]
    subgraph EC2["EC2 m7i-flex.large · Ubuntu 22.04 · Elastic IP"]
      subgraph K8S["minikube · namespace taskflow"]
        FE["frontend pod<br/>nginx :8080"]
        BE["backend pod<br/>Express :5000"]
        PG[("postgres pod<br/>PVC 5 Gi")]
        FE -->|"/api proxy"| BE --> PG
      end
      subgraph MON["namespace monitoring"]
        PROM["Prometheus :9090"]
        GRAF["Grafana :3000"]
        SM["ServiceMonitor"]
        EXP["node-exporter · kube-state-metrics"]
      end
      PROM -->|"scrape :5000/metrics"| BE
      GRAF -->|"Prometheus data source"| PROM
      SM -.->|"discovers backend Service"| PROM
    end
  end

  subgraph GH["GitHub + external services"]
    REPO["GitHub repo<br/>main / dev"]
    ACT["GitHub Actions"]
    SONAR["SonarCloud"]
    DH["Docker Hub"]
    SEC[("GitHub Secrets")]
  end

  U -->|"HTTP :30080"| SG --> FE
  U -->|"admin :30030 / :30090"| SG
  SG --> GRAF
  SG --> PROM
  ACT --> REPO
  ACT -->|"tests, coverage, scan"| SONAR
  ACT -->|"build + Trivy + push SHA tag"| DH
  ACT -->|"SSH :22 · kubectl set image"| K8S
  ACT -.->|"reads"| SEC
  SEL -->|"E2E :30080"| SG
```

### Request and data flow

1. **User request:** browser → EC2 Elastic IP `:30080` → minikube NodePort → `frontend` Service → nginx pod.
2. **API request:** nginx proxies `/api/*` to `http://backend.taskflow.svc.cluster.local:5000` using kube-dns (`10.96.0.10`). Express validates input, verifies the JWT, hashes/compares passwords with bcrypt, and queries PostgreSQL with parameterized SQL and `user_id` ownership checks.
3. **Database:** PostgreSQL stores `users` and `tasks` in a 5 Gi PVC. The schema is applied by `db/init/001_schema.sql` on first start and re-applied idempotently on deployments.
4. **Monitoring:** Prometheus scrapes `backend:5000/metrics` every 15 s through the `taskflow-backend` ServiceMonitor. The provisioned Grafana dashboard queries Prometheus through a `datasource` template variable (the chart-provisioned Prometheus data source).
5. **CI/CD:** push → lint/unit tests → SonarCloud + quality gate → Trivy IaC/secret scan → image build + Trivy image scan → push immutable `<git-sha>` tags to Docker Hub (main only) → SSH to EC2 → `kubectl set image` + rollout status + health check → Selenium E2E against the EC2 URL.

## Repository layout

```
frontend/            React 18 + Vite SPA, nginx runtime config, unit tests
backend/             Express REST API, prom-client metrics, Vitest + Supertest tests
db/init/             PostgreSQL schema / migration
k8s/base/            Namespace, ConfigMaps, PVC, Deployments, Services, kustomization
k8s/overlays/minikube/  Kustomize overlay (namespace + local image tags)
terraform/           AWS VPC, subnet, IGW, SG, key pair, Elastic IP, EC2, outputs
ansible/             Roles (common, docker, kubectl, minikube, helm, app, monitoring),
                     generated inventory, encrypted group_vars/all/vault.yml
monitoring/          kube-prometheus-stack values, ServiceMonitor, Grafana dashboard
selenium-tests/      Python + pytest + Selenium Page Objects
docs/                Security findings, screenshot placeholders
.github/workflows/   CI/CD pipeline
```

## Technology choices (and why)

| Tool | Why it is used |
| --- | --- |
| React + Vite | Fast SPA build, simple client-side routing, small static bundle served by nginx. |
| Node.js + Express | Same language across the stack, mature JWT/bcrypt/validation/metrics ecosystem. |
| PostgreSQL | Relational integrity (FK users→tasks, unique email), UUID keys, transactional CRUD. |
| Docker / Compose | Reproducible local stack and multi-stage non-root runtime images. |
| Terraform | Declarative, reviewable AWS infrastructure with plan/apply/destroy lifecycle. |
| Ansible | Idempotent host configuration and app bootstrap (Docker, kubectl, minikube, Helm). |
| Kubernetes + minikube | Self-healing deployments, probes, Services, PVC, ConfigMaps/Secrets, ServiceMonitor discovery. |
| Helm (kube-prometheus-stack) | Versioned, repeatable Prometheus Operator + Grafana installation. |
| Prometheus + Grafana | Pull-based metrics, PromQL, provisioned dashboards as code. |
| SonarCloud | Static analysis, coverage tracking and Quality Gate as a CI blocker. |
| Trivy | Vulnerability scanning for images and misconfiguration/secret scanning for IaC. |
| Selenium | Real browser regression of the user journeys against the deployed app. |
| GitHub Actions | Event-driven CI/CD co-located with the repository and protected secrets. |

## Logins and where passwords are stored

No password is stored in git or printed in logs.

| Account | Username | Where the password lives |
| --- | --- | --- |
| TaskFlow demo user | `demo@taskflow.local` | Local git-ignored `.secrets/generated-credentials.env` (`DEMO_USER_PASSWORD`) and encrypted `ansible/group_vars/all/vault.yml` (`vault_demo_user_password`). |
| Grafana admin | `admin` | Local `.secrets/generated-credentials.env` (`GRAFANA_ADMIN_PASSWORD`), Ansible Vault (`vault_grafana_admin_password`) and Kubernetes Secret `grafana-admin` in namespace `monitoring`. |
| PostgreSQL app user | `taskflow` (not an app UI login) | Ansible Vault (`vault_postgres_password`) / `.secrets/generated-credentials.env` / K8s Secret `taskflow-secrets`. |
| SonarCloud | Your GitHub account | No local password; `SONAR_TOKEN` in `.secrets/secrets.env` and GitHub Actions Secrets. |
| GitHub / Docker Hub | `Haseeb044` / Docker Hub username | Tokens in `.secrets/secrets.env` (git-ignored) and GitHub Actions Secrets. |

View the Ansible Vault (WSL; the vault password file is `~/.taskflow/vault_pass`):

```bash
cd "/mnt/e/Wajih_DevOps Project/ansible"
ANSIBLE_CONFIG="$PWD/ansible.cfg" ansible-vault view group_vars/all/vault.yml
```

Users can also register their own account in the TaskFlow UI. Selenium tests create
unique throw-away accounts per run.

## Prerequisites

- AWS account, IAM user with VPC/EC2/EIP/SG/key-pair permissions, AWS CLI configured (`aws sts get-caller-identity`).
- GitHub account with a public repo, Docker Hub account + access token, SonarCloud account/organization.
- Windows + WSL2 Ubuntu (this build used WSL2 for Docker Engine, Ansible, kubectl, minikube, Helm, Trivy, gh, SonarScanner) or any Linux/macOS host with the same tools.
- Versions pinned in this project: Terraform `>= 1.6` (AWS provider `~> 6.0`, lock file committed), kubectl `v1.37.4`, minikube `v1.39.0` (Kubernetes `v1.37.0`), Helm `v3.22.2`, kube-prometheus-stack `96.3.0`, Trivy `v0.77.0`, Node `22.24.0` in images (local Node 22+), Python `3.13`, Selenium `4.55.0`, pytest `9.2.0`.
- Local secrets file at `.secrets/secrets.env` (git-ignored). `.secrets/.gitignore` contains `*` as a second protection layer.

`.gitignore` blocks `.secrets/`, `*.env` (except `.env.example`), private keys, Terraform state/tfvars/plans, Ansible vault password files and generated inventories. Before every push run `gitleaks` and a Trivy secret scan; CI repeats them.

## Stage 1 — Run the application locally

```bash
# 1. Create a local .env (git-ignored) from the example and generate values
cp .env.example .env
# Edit .env: POSTGRES_PASSWORD=$(openssl rand -hex 24), JWT_SECRET=$(openssl rand -hex 48)

# 2. Start PostgreSQL 16 with the schema (host port 55432 avoids local 5432 conflicts)
docker compose up -d db

# 3. Backend (terminal A)
cd backend && npm ci && npm run dev       # http://127.0.0.1:5000

# 4. Frontend (terminal B)
cd frontend && npm ci && npm run dev      # http://127.0.0.1:5173 (proxies /api to :5000)
```

Useful commands:

```bash
cd backend
npm run lint
TEST_DATABASE_URL="postgres://taskflow:<POSTGRES_PASSWORD>@127.0.0.1:55432/taskflow_test" npm run test:coverage
cd ../frontend
npm run lint && npm run test:coverage && npm run build
```

API: `POST /api/register`, `POST /api/login`, `GET|POST /api/tasks`, `PUT|DELETE /api/tasks/:id`, `GET /health`, `GET /ready`, `GET /metrics` (not proxied publicly). Input validation uses Zod; auth uses JWT HS256 (2 h) and bcrypt cost 12; login/register are rate-limited; Helmet sets security headers.

## Stage 2 — Docker Compose full stack

```bash
docker compose up -d --build
docker compose ps                    # db, backend, frontend healthy
curl http://127.0.0.1:3000/api/health
docker compose exec backend id       # uid=1000(node)
docker compose exec frontend id      # uid=101(nginx)
```

Open <http://127.0.0.1:3000>. Postgres data lives in the `pgdata` volume and the host port is bound to loopback only (`127.0.0.1:55432`). Both images are multi-stage and run as non-root; nginx uses runtime DNS resolution so replacing the backend container does not leave a stale upstream IP.

## Stage 3 — Git and GitHub

```bash
git init -b main
git switch -c dev
# work on dev, commit per stage, then:
git push -u origin dev
git switch main && git merge --ff-only dev && git push origin main
```

Branches: `main` (deployable) and `dev` (integration). History is preserved (no force-push). `.gitattributes` forces LF for scripts/manifests.

Pre-push checks:

```bash
git ls-files | grep -Ei "secret|\.env|\.pem|tfstate"   # only .env.example is expected
gitleaks detect --source . --redact
git archive HEAD | tar -x -C /tmp/scan && trivy fs --scanners secret --exit-code 1 /tmp/scan
git check-ignore -v ".secrets/secrets.env"
```

## Stage 4 — Kubernetes manifests and local minikube

Manifests: `k8s/base/` + `k8s/overlays/minikube/` (Kustomize). Resources: Namespace, two ConfigMaps, `postgres-init` ConfigMap, PVC `postgres-data` (5 Gi), Postgres Deployment (Recreate), backend/frontend Deployments (RollingUpdate, probes, resource requests/limits, non-root, read-only root filesystems, dropped capabilities), ClusterIP Services for Postgres/backend and NodePort `30080` for the frontend.

```bash
minikube start --driver=docker --cpus=2 --memory=4096 --disk-size=20g \
  --ports=30080:30080 --ports=30030:30030 --ports=30090:30090
docker build -t taskflow-backend:bootstrap ./backend
docker build -t taskflow-frontend:bootstrap ./frontend
minikube image load taskflow-backend:bootstrap
minikube image load taskflow-frontend:bootstrap
kubectl apply -k k8s/overlays/minikube
kubectl -n taskflow get pods,svc,pvc
# Create the secret out-of-band (never commit it):
#   keys: POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB, DATABASE_URL, JWT_SECRET
kubectl -n taskflow rollout status deployment/postgres
kubectl -n taskflow rollout status deployment/backend
kubectl -n taskflow rollout status deployment/frontend
kubectl -n taskflow port-forward --address 127.0.0.1 svc/frontend 30080:80
```

`NGINX_RESOLVER` is `10.96.0.10` (default minikube `kube-dns` ClusterIP; check with `kubectl -n kube-system get svc kube-dns`). The frontend ConfigMap uses the fully qualified name `backend.taskflow.svc.cluster.local` because nginx's resolver does not apply pod DNS search domains. Rebuild/reload nginx if the DNS IP changes.

### Multi-node minikube option (documented, not used in the single-EC2 deployment)

On a larger host (16 GiB+, e.g. `t3.xlarge`/`m7i-flex.xlarge`):

```bash
minikube start --driver=docker --nodes 3 --cpus=4 --memory=12g --disk-size=30g
minikube addons enable csi-hostpath-driver
kubectl patch storageclass csi-hostpath-sc -p '{"metadata":{"annotations":{"storageclass.kubernetes.io/is-default-class":"true"}}}'
kubectl patch storageclass standard -p '{"metadata":{"annotations":{"storageclass.kubernetes.io/is-default-class":"false"}}}'
```

Notes: single-node is the tested configuration. The default `standard` StorageClass is node-local `hostPath`; on multi-node it is not replicated, so either use the CSI hostpath driver with the Postgres pod pinned to one node or replace it with a networked storage class before expecting Postgres data to survive rescheduling. `--ports` publishing and the fixed NodePort URLs target the single-node layout; multi-node needs external load balancing/ingress.

## Stage 5 — Terraform (AWS)

Resources: dedicated VPC `10.20.0.0/16`, one public subnet, internet gateway, route table, security group, EC2 key pair (public key only), Elastic IP, and an EC2 `m7i-flex.large` (2 vCPU / 8 GiB) with a 30 GiB encrypted gp3 root volume and IMDSv2 required. State is local (`terraform/terraform.tfstate`, git-ignored).

```bash
cd terraform
cp terraform.tfvars.example terraform.tfvars   # set key_name, public_key_path, admin_allowed_cidrs (your IP/32)
terraform init
terraform validate
terraform plan -out=tfplan
terraform apply tfplan
terraform output
```

Key points:

- `t3.large`/`t3.medium` were rejected by this AWS account with `InvalidParameterCombination: ... not eligible for Free Tier`; `m7i-flex.large` is free-tier-eligible on the account and provides 8 GiB, which fits minikube plus monitoring.
- Security group: `22` and `30080` from `0.0.0.0/0` (GitHub-hosted runners are dynamic; SSH is key-only), `30030`/`30090` from `admin_allowed_cidrs`, egress only TCP 80/443 + DNS to the VPC resolver. Ports 80/443 inbound and 5432 are closed.
- **Cost estimate (ap-southeast-1, on-demand, if left running):** roughly **US$80/month** (compute ~US$70–75, 30 GiB gp3 ~US$2.90, public IPv4 ~US$3.65). The AWS Pricing API was not permitted for this IAM user, so confirm the exact figure in AWS Billing/Cost Explorer. Stopping the instance saves compute but EBS and the public IPv4 remain billable.
- **Teardown:** `cd terraform && terraform destroy` (releases EC2, EIP and all networking resources).

## Stage 6 — Ansible (EC2 configuration + deployment)

The control node is WSL Ubuntu. Because the repository lives on a world-writable `/mnt/e` mount, Ansible ignores `ansible.cfg` unless it is passed explicitly (`export ANSIBLE_CONFIG="$PWD/ansible.cfg"`).

```bash
# 1. Generate inventory from Terraform output (Windows Python where terraform is on PATH)
python ansible/scripts/gen_inventory.py

# 2. From WSL: check and run
cd "/mnt/e/Wajih_DevOps Project/ansible"
export ANSIBLE_CONFIG="$PWD/ansible.cfg"
ansible-inventory --graph
ansible-playbook site.yml --syntax-check
ansible-playbook site.yml                 # full deploy, including monitoring
ansible-playbook site.yml --skip-tags monitoring   # app-only first pass
ansible-playbook site.yml --tags monitoring        # monitoring only
```

Roles: `common` (packages, Python Kubernetes client, SSH hardening, fail2ban), `docker` (official repo, systemd cgroup driver, ubuntu in docker group with connection reset), `kubectl`, `minikube` (checksum-pinned binaries; Docker driver; 2 CPU / 5 GiB / 20 GiB; publishes NodePorts `30080/30030/30090` on the host via `--ports`), `helm`, `app` (rsync, bootstrap image build/load into minikube, namespace + Secret from Vault, `kubectl apply -k`, rollout waits, schema re-apply, demo account seed), `monitoring`.

Idempotency was verified: a second full `ansible-playbook site.yml` run reports `changed=0` with `failed=0`.

Secrets: `ansible/group_vars/all/vault.yml` is encrypted with Ansible Vault. The vault password is `~/.taskflow/vault_pass` in WSL (outside the repo, mode 600). Kubernetes Secrets are created from the vaulted values; nothing sensitive is committed.

## Stage 7 — Monitoring (Prometheus + Grafana)

- Helm chart: `prometheus-community/kube-prometheus-stack` `96.3.0` in namespace `monitoring`, values in `monitoring/values.yaml`.
- Grafana admin credentials come from Kubernetes Secret `grafana-admin` (created from Ansible Vault).
- Grafana NodePort `30030`, Prometheus NodePort `30090` (both limited by the security group to the admin IP).
- `monitoring/servicemonitor.yaml` selects Service `backend` in namespace `taskflow` on port `http`, path `/metrics`, interval 15 s.
- `monitoring/dashboards/taskflow-overview.json` is generated into ConfigMap `taskflow-dashboard` (label `grafana_dashboard=1`) via `kubectl apply -k monitoring`. Panels: HTTP request rate, 5xx error rate, 4xx client error rate, p95 latency, CPU by pod, memory working set by pod, backend process RSS/CPU from prom-client, and backend targets up. All panels use the `Prometheus` data source through a `datasource` template variable.
- Alertmanager is disabled to save memory; control-plane scrape targets not exposed by minikube are disabled; node-exporter, kubelet, CoreDNS, kube-state-metrics are enabled.
- Namespace `monitoring` uses the privileged Pod Security profile because node-exporter needs host namespaces/hostPath; namespace `taskflow` keeps `baseline` enforcement with `restricted` audit/warn.

Verify:

```bash
curl -s http://<EIP>:30090/-/ready
curl -s http://<EIP>:30030/api/health
# PromQL examples (Prometheus UI or API):
#   up{namespace="taskflow",service="backend"}
#   sum(rate(taskflow_http_requests_total{namespace="taskflow"}[5m]))
#   (sum(rate(taskflow_http_requests_total{namespace="taskflow",status_code=~"5.."}[5m])) or vector(0))
#   sum by (pod) (rate(container_cpu_usage_seconds_total{namespace="taskflow",container!="",container!="POD"}[5m]))
#   sum by (pod) (container_memory_working_set_bytes{namespace="taskflow",container!="",container!="POD"})
```

Verified results: ServiceMonitor target `up == 1`, request-rate, 4xx-rate (after invalid logins), 5xx query (0 when healthy), CPU/memory for 3 pods, backend process RSS/CPU, Grafana dashboard loaded with 9 panels, and Grafana successfully queried Prometheus through the provisioned data source (13/13 checks).

## Stage 8 — DevSecOps (SonarCloud + Trivy)

```bash
# SonarCloud (token is read from the git-ignored secrets file, never from argv)
export SONAR_TOKEN="<from .secrets/secrets.env>" SONAR_HOST_URL="https://sonarcloud.io"
sonar-scanner -Dsonar.projectKey=taskflow-devops -Dsonar.organization=haseeb044

# Trivy
trivy image --severity CRITICAL,HIGH --ignore-unfixed taskflow-backend:local
trivy image --severity CRITICAL,HIGH --ignore-unfixed taskflow-frontend:local
trivy config --severity CRITICAL,HIGH --ignorefile .trivyignore.yaml terraform
trivy config --severity CRITICAL,HIGH --ignorefile .trivyignore.yaml k8s
trivy config --severity CRITICAL,HIGH --ignorefile .trivyignore.yaml monitoring
trivy fs --scanners secret --exit-code 1 .
```

Results: **SonarCloud Quality Gate OK**, 0 open issues, 0 hotspots, 95.2% coverage; **both images 0 fixable CRITICAL/HIGH** after removing runtime package managers from the Node image, upgrading Express, applying Debian/Alpine security updates; **IaC scans 0 CRITICAL/HIGH** with documented, scoped exceptions for required outbound 80/443 egress and SSH from CI. Details and residual risk (e.g. Zod major-upgrade advisory, HTTP-only, JWT localStorage) are in [`docs/SECURITY-FINDINGS.md`](docs/SECURITY-FINDINGS.md).

## Stage 9 — Selenium E2E tests

```bash
cd selenium-tests
python -m venv .venv && . .venv/Scripts/activate    # Windows; use .venv/bin/activate on Linux
pip install -r requirements.txt

# Option A: local headless Chrome (Windows/macOS/Linux with Chrome installed)
APP_BASE_URL="http://56.10.195.123:30080" SELENIUM_REMOTE_URL=local pytest -v

# Option B: Selenium Grid container (Compose network or CI service container)
#   start selenium/standalone-chrome on port 4444, then:
APP_BASE_URL="http://<reachable-app-url>" SELENIUM_REMOTE_URL="http://localhost:4444" pytest -v
```

Coverage: landing page, register (+ duplicate rejection), invalid login, login, add/edit/complete/delete tasks with summary counts and empty state, logout clearing storage, protected dashboard redirect, and login persistence. Verified **5 passed** in headless Chrome against the EC2 URL. On failure the suite writes a screenshot to `selenium-tests/screenshots/` (git-ignored).

## Stage 10 — CI/CD (GitHub Actions)

Workflow: [`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml). Triggers: push to `main`/`dev`, PR to `main`, manual dispatch. `main` runs are never cancelled mid-deploy; dev/PR runs are.

Jobs on every push/PR:

1. **Backend lint & unit tests** — `npm ci`, ESLint, Vitest + Supertest against a PostgreSQL service container, coverage artifact.
2. **Frontend lint, tests & build** — `npm ci`, ESLint, Vitest + Testing Library, coverage, Vite build.
3. **SonarCloud scan & quality gate** — downloads both coverage reports, runs the official scanner action, and on `main` waits for the Quality Gate (fails the pipeline on error). SonarCloud's free plan only exposes quality-gate data for the main branch, so feature branches (`dev`, PRs) run the scan without the gate check.
4. **Trivy IaC & secret scan** — Terraform/Kubernetes/monitoring config scans (with `.trivyignore.yaml`) and repository secret scan.
5. **Build, scan & push image** (matrix backend/frontend) — Buildx build, Trivy image scan (`--exit-code 1 --ignore-unfixed`, severity CRITICAL,HIGH), then on `main` only: tag `docker.io/<DOCKERHUB_USERNAME>/taskflow-<service>:<git-sha>` and push.
6. **Deploy to EC2 minikube** (main only) — pins the EC2 host key, SSHes with the deployment key, runs `kubectl set image` for backend/frontend, waits for both rollouts, checks `/api/health` locally on EC2 and from the runner.
7. **Selenium E2E** (main only, after deploy) — headless Chrome service container + pytest against `http://<EC2_HOST>:30080`; uploads failure screenshots.

Required GitHub configuration (set via `gh` from `.secrets/secrets.env`; never in workflow files):

| Kind | Name | Purpose |
| --- | --- | --- |
| Secret | `DOCKERHUB_USERNAME` | Docker Hub login and image repository prefix |
| Secret | `DOCKERHUB_TOKEN` | Docker Hub access token (read/write) |
| Secret | `SONAR_TOKEN` | SonarCloud analysis + quality gate |
| Secret | `EC2_HOST` | Elastic IP (deploy, Selenium, smoke tests) |
| Secret | `EC2_USER` | `ubuntu` |
| Secret | `EC2_SSH_PRIVATE_KEY` | Deployment private key (ed25519) |
| Secret | `EC2_HOST_KEY` | Pinned EC2 ed25519 host key (`ssh-keyscan` line) |

Set them with:

```bash
gh secret set SONAR_TOKEN --repo Haseeb044/taskflow-devops < token-file
gh secret set EC2_SSH_PRIVATE_KEY --repo Haseeb044/taskflow-devops < ~/.ssh/taskflow-ec2-key
gh secret set EC2_HOST_KEY --repo Haseeb044/taskflow-devops < ec2-host-key.txt
```

The deploy job uses the `production` GitHub Environment (no protection rules
required) so deployments are grouped in the Actions UI.

CI only rolls new image tags. Changes to Kubernetes manifests, ConfigMaps or Secrets are applied with Ansible (`ansible-playbook site.yml`). Rollback: `kubectl -n taskflow rollout undo deployment/backend` (or `frontend`) on EC2.

## Stage 11 — Screenshots

Replace these placeholders with screenshots from your own walkthrough (keep them under `docs/screenshots/`):

| Screenshot | Placeholder |
| --- | --- |
| Landing page | `![Landing page](docs/screenshots/01-landing.png)` |
| Dashboard with tasks and summary | `![Dashboard](docs/screenshots/02-dashboard.png)` |
| Grafana TaskFlow Overview | `![Grafana dashboard](docs/screenshots/03-grafana.png)` |
| SonarCloud quality gate | `![SonarCloud](docs/screenshots/04-sonarcloud.png)` |
| GitHub Actions green run | `![GitHub Actions](docs/screenshots/05-actions.png)` |

## Viva Q&A

**Q1. Why Terraform and Ansible instead of doing everything in one tool?**
Terraform owns the cloud resource lifecycle (VPC, SG, EC2, EIP) declaratively with plan/destroy. Ansible owns in-instance configuration and app bootstrap, which is stateful software installation that Terraform is not suited for. Keeping them separate also means `terraform destroy` cleanly removes everything without Ansible state.

**Q2. Why minikube instead of EKS?**
EKS costs ~$73/month for the control plane alone and adds IAM/IRSA complexity. Minikube gives a real Kubernetes API (Deployments, Services, PVC, Helm, CRDs) on one EC2 host at a fraction of the cost, which fits a semester project while keeping manifests portable to EKS later.

**Q3. How does the frontend reach the backend inside Kubernetes?**
The browser only calls `/api` on the same origin. nginx in the frontend pod proxies `/api/` to `backend.taskflow.svc.cluster.local:5000`, resolved at request time via kube-dns (`10.96.0.10`). Using a variable upstream plus `resolver` prevents stale IP caching when pods are replaced.

**Q4. How does Prometheus find the backend?**
`monitoring/servicemonitor.yaml` selects Services labelled `app.kubernetes.io/name=backend` in namespace `taskflow`, port `http`, path `/metrics`. The Prometheus Operator turns it into a scrape config, adds Kubernetes target labels (`namespace`, `pod`, `service`), and Prometheus scrapes the pod IP every 15 s. Grafana uses the Helm-provisioned Prometheus data source through `${datasource}`.

**Q5. What metrics are collected and how are they exposed?**
`prom-client` default Node/process metrics with the `taskflow_` prefix plus `taskflow_http_requests_total` and `taskflow_http_request_duration_seconds` labelled by method, route and status code. Routes are normalized (`/api/tasks/:id`, `unmatched`) to keep cardinality bounded. `/metrics` is not exposed through nginx; only the cluster-internal ServiceMonitor reaches it.

**Q6. How are secrets protected?**
`.secrets/` and `.env*` are git-ignored (and `.secrets/.gitignore` blocks everything inside). `.env.example` contains placeholders only. Ansible Vault encrypts app/Grafana secrets in git. Kubernetes Secrets are created at deploy time. GitHub Actions secrets are written with `gh` from the local secrets file and masked in logs. gitleaks + Trivy secret scans run before pushes and in CI.

**Q7. Why is the app not reachable on port 80/443?**
No domain or TLS certificate was available, so an ingress controller would add cost/complexity without HTTPS. NodePorts 30080 (app), 30030 (Grafana) and 30090 (Prometheus) are used; the security group restricts monitoring ports to the admin IP and only opens the ports actually served. Port 30080 is public because CI Selenium runs on dynamic GitHub-hosted runner IPs.

**Q8. What happens when I push to `main`?**
Backend/frontend jobs run install, lint and tests with coverage in parallel; SonarCloud scans and waits for the Quality Gate; Trivy scans IaC and secrets; Docker builds both images, scans them, pushes SHA-tagged images to Docker Hub; the deploy job pins the EC2 host key, SSHes in, updates both Deployments, waits for rollouts and health; finally Selenium runs in headless Chrome against the EC2 URL. Any red job blocks downstream jobs.

**Q9. How is the Ansible playbook idempotent?**
Tasks use state-based modules (`apt`, `get_url` with checksums, `template`, `file`, `line`/copy for configs), `kubectl apply` only reports changed on real changes, image build/load is skipped when `minikube image ls` finds the bootstrap images, the schema SQL uses `IF NOT EXISTS`, the demo registration accepts 409 as already-present, and handlers restart services only on change. The second full run reports `changed=0`.

**Q10. What happens if a new image is broken?**
Deployments use `maxUnavailable: 0` rolling updates, so old pods keep serving while the new pod must pass startup/readiness probes. `rollout status` fails the workflow and the old ReplicaSet remains available. `kubectl rollout undo deployment/backend` restores the previous tag. Health (`/health`) and readiness (`/ready`, which checks PostgreSQL) are separate so a database outage does not restart-loop the backend.

**Q11. Why Docker driver minikube and `--ports`?**
Docker driver runs minikube inside a container on the EC2 host; NodePorts exist inside that container. Publishing 30080/30030/30090 with `minikube start --ports=...` makes the security-group rules and URL layout work without an extra ingress or tunnel process. The tradeoff is a single-node cluster.

**Q12. What are the main limitations?**
No TLS/custom domain; public SSH is required for GitHub-hosted CI runners (compensated by key-only auth, no root/password login and fail2ban); single-node minikube means node failure causes downtime; local Terraform state; JWT in `localStorage`; one HIGH npm advisory (`zod` major upgrade pending); unfixed upstream base-image CVEs may appear over time. Multi-node minikube is documented but not tested on the single EC2 instance.

## Troubleshooting notes (real issues hit during the build)

- **Host port 5432 occupied:** Compose maps Postgres to `127.0.0.1:55432` to avoid a local PostgreSQL service.
- **Stale nginx upstream after backend container recreation:** nginx now uses `resolver 127.0.0.11 valid=5s` + variable `proxy_pass` in Compose and `resolver 10.96.0.10` + FQDN in Kubernetes.
- **502 from nginx in Kubernetes:** `backend` was resolved as an absolute name by nginx's resolver; fixed with `backend.taskflow.svc.cluster.local`.
- **Monitoring Helm install timed out:** node-exporter DaemonSet was rejected by Pod Security `baseline`; the `monitoring` namespace now uses `privileged` PSA while `taskflow` remains `baseline`.
- **Trivy `--no-progress` rejected for `config`:** only image/fs scans accept it; config scans omit it.
- **Trivy ignore file didn't match Terraform findings:** scan targets are relative to the scanned directory, so `.trivyignore.yaml` lists both `main.tf` and `terraform/main.tf`.
- **Ansible ignored `ansible.cfg`:** the repo is on a world-writable `/mnt/e` mount; export `ANSIBLE_CONFIG="$PWD/ansible.cfg"` before running Ansible.
- **SonarCloud gate returned 403 "not allowed to access data from non main branches":** the first scanner run created the SonarCloud main branch as `master`, so the GitHub `main` branch was treated as a short-lived branch (SonarCloud free plan only exposes quality-gate data for the main branch). Fix: delete the non-main `main` branch and rename `master` to `main` via `POST /api/project_branches/delete` (`project=taskflow-devops&branch=main`) and `POST /api/project_branches/rename` (`project=taskflow-devops&name=main`). Also set the scanner's SCM branch on first creation so the main branch is named `main` from the start.
- **WSL disk pressure:** Docker/minikube/Selenium caches filled the WSL VHDX; clean unused Docker data, shut down WSL, and run `wsl --manage Ubuntu --compact`.

## Teardown

```bash
# 1. Destroy all AWS resources (EC2, EIP, SG, VPC, key pair)
cd "/mnt/e/Wajih_DevOps Project/terraform"
terraform destroy

# 2. Local minikube and Compose resources (if you used them locally)
minikube delete
docker compose down -v

# 3. Optional: clean Docker data in WSL
docker system prune -a -f --volumes
```

The EC2-hosted minikube cluster disappears with the instance; nothing remains billable after `terraform destroy` except any manually created resources (none are expected). GitHub, Docker Hub and SonarCloud records remain unless deleted in their UIs.

## Manual verification checklist

1. **Landing page:** open the app URL; hero, features, steps and CTA render; "Get started" goes to `/register`, "I already have an account" goes to `/login`.
2. **Register:** create a new account; you are redirected to login with a success message. Trying the same email again from `/register` shows "Email is already registered".
3. **Login/logout:** log in with the demo account (`demo@taskflow.local`) or your new account; `/dashboard` loads. Click **Log out**; you return to the landing page. Opening `/dashboard` directly redirects to `/login`.
4. **Tasks:** add two tasks (one with a note); counts show Total 2 / Done 0 / Pending 2. Edit one task; tick the other complete (Counts 2/1/1, green Done badge); delete a task (list and counts update); empty state returns when all are deleted.
5. **API health:** `curl http://<EIP>:30080/api/health` returns `{"status":"ok","service":"taskflow-backend"}`; `/metrics` is **not** reachable through the frontend URL (`/api/metrics` is fine to ignore; `/metrics` at the frontend port returns the SPA HTML or 404).
6. **Docker (if running locally):** `docker compose ps` shows all three healthy; `docker compose exec backend id` and `frontend id` show non-root; `docker compose restart backend` then API still works through port 3000.
7. **Kubernetes:** on EC2 (`ssh -i ~/.ssh/taskflow-ec2-key ubuntu@<EIP>`), `kubectl -n taskflow get pods,pvc` shows Running/Bound; delete the postgres pod, wait for recreation, and confirm previously created tasks are still listed.
8. **Grafana:** open `http://<EIP>:30030`, log in as `admin`, open **TaskFlow Overview**; request-rate/error-rate/latency/CPU/memory panels show data after browsing the app and attempting one invalid login. Prometheus at `:30090` shows the `backend` target as UP.
9. **Terraform:** `terraform -chdir=terraform plan` reports no changes; `terraform output` lists the app/monitoring URLs.
10. **Ansible:** re-run `ansible-playbook site.yml` from WSL (`ANSIBLE_CONFIG` exported); it finishes with `changed=0` and `failed=0`.
11. **SonarCloud:** open the project page; Quality Gate is **Passed**, 0 open issues, coverage above 90%.
12. **Selenium:** run `APP_BASE_URL=http://<EIP>:30080 SELENIUM_REMOTE_URL=local pytest -v` in `selenium-tests`; all 5 tests pass.
13. **CI/CD:** push a commit to `dev` (CI checks run, no deploy); open a PR or merge to `main` and watch the workflow run all jobs through deploy and Selenium. On EC2, `kubectl -n taskflow get deploy backend frontend -o jsonpath='{range .items[*]}{.metadata.name}{" "}{.spec.template.spec.containers[0].image}{"\n"}{end}'` shows the new SHA tags.
14. **Secret hygiene:** `git ls-files | grep -Ei "secret|\.env|\.pem|tfstate"` lists only `.env.example`; `gitleaks detect --source . --redact` reports no leaks; `git check-ignore -v .secrets/secrets.env` shows the ignore rule.
