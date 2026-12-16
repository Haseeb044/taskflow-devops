# DevSecOps findings — Stage 8

Scanned on 2026-12-16 with SonarScanner CLI 8.5.0.16571 (SonarCloud), Trivy 0.77.0
and npm audit (production dependencies only).

## SonarCloud (organization `haseeb044`, project `taskflow-devops`)

| Metric | Result |
| --- | --- |
| Quality Gate (`Sonar way`) | **OK** |
| Open issues after fixes | **0** (bugs 0, vulnerabilities 0, code smells 0) |
| Security hotspots | **0** |
| Overall coverage | **95.2%** |
| Coverage on new code | **100%** |
| Duplicated lines on new code | **0.0%** |

Notes:

- The initial scan created SonarCloud's main branch as `master`; the non-main `main` branch was removed and the main branch was renamed to `main` so the CI quality-gate check (main branch only, free plan) works.
- On the SonarCloud free plan, the quality gate is enforced in CI on `main` only; `dev`/PR runs perform the scan without gate enforcement.

Findings fixed:

- `javascript:S8786` (MAJOR, two occurrences in `RegisterPage.jsx` and `LoginPage.jsx`):
  the email regex had super-linear backtracking. Replaced with a linear-time
  `isValidEmail()` helper in `frontend/src/validation.js`, covered by unit tests.
- The first baseline scan reported these two code smells only; the backend had no
  Sonar findings.

## Trivy — container images

Command used (same as CI):

```bash
trivy image --exit-code 1 --severity CRITICAL,HIGH --ignore-unfixed taskflow-<service>:scan
```

| Image | Before fixes | After fixes |
| --- | --- | --- |
| backend | 1 CRITICAL, 54 HIGH (fixable) | **0 CRITICAL, 0 HIGH (fixable)** |
| frontend | 1 CRITICAL, 26 HIGH (fixable) | **0 CRITICAL, 0 HIGH (fixable)** |

Fixes applied:

- **Backend CRITICAL (CVE-2026-137199, `cross-spawn` 7.0.6)** and most backend
  HIGH findings came from package managers bundled inside the Node base image.
  The runtime stage no longer ships npm/corepack/yarn, and now applies Debian
  security updates during the build.
- Upgraded `express` 4.21.2 -> 4.22.3, which removes the vulnerable
  `body-parser`, `path-to-regexp` and `qs` versions reported by `npm audit`.
- **Frontend CRITICAL (CVE-2026-111497, `brotli-libs` 1.2.0-r1)** and the Alpine
  HIGH findings (OpenSSL, musl, expat, libxml2, busybox, zlib, curl, ...) are
  fixed by running `apk upgrade --no-cache` in the nginx runtime stage.

`--ignore-unfixed` is used in CI so the build fails only when a fix is available.
Unfixed base-image CVEs with no upstream patch are reported by Trivy in the job
log but do not block the build. The base images are pinned and should be bumped
periodically.

## Trivy — Terraform, Kubernetes and monitoring (IaC)

Commands used:

```bash
trivy config --exit-code 1 --severity CRITICAL,HIGH --ignorefile .trivyignore.yaml terraform
trivy config --exit-code 1 --severity CRITICAL,HIGH --ignorefile .trivyignore.yaml k8s
trivy config --exit-code 1 --severity CRITICAL,HIGH --ignorefile .trivyignore.yaml monitoring
```

Result after fixes: **0 CRITICAL, 0 HIGH** in all three targets.

Fixes applied:

- Replaced the all-protocol outbound rule with explicit TCP 80/443 egress plus
  DNS to the VPC resolver. `AWS-0104` still flags TCP 80/443 to `0.0.0.0/0`
  because the destination CIDR cannot be narrowed for Ubuntu mirrors, Docker Hub,
  GitHub and Helm chart CDNs.
- Set `readOnlyRootFilesystem: true` on the PostgreSQL container (with emptyDir
  mounts for `/tmp` and `/var/run/postgresql`) to clear `KSV-0014`.

Documented exceptions in `.trivyignore.yaml` (scoped to `terraform/main.tf` and
reviewed/expiring 2027-06-30):

| Check | Why it is accepted |
| --- | --- |
| `AWS-0104` | Outbound internet on 80/443 is required to install packages and pull images/charts. No all-protocol egress rule exists. |
| `AWS-0107` | SSH must be reachable from GitHub-hosted runners, whose IP ranges are dynamic. Compensating controls: ed25519 key-only login, password and root login disabled, fail2ban, single non-root user. |

## Residual findings reported, not fixed

- **`npm audit --omit=dev`: 1 HIGH (`zod` < 4.6.6, memory exhaustion).** The fix
  is a major upgrade to Zod 4. Risk is mitigated by `.max()` bounds on every
  field, a 32 KB JSON body limit, auth rate limiting, and an authenticated /
  validated API surface. Tracked for a planned dependency upgrade.
- **Unfixed base-image CVEs** (if any are reported without a fixed version) are
  upstream issues in the pinned Node/nginx/postgres images; rebuild after base
  image updates.
- **HTTP only (no TLS)** — no custom domain was provided; NodePort URLs are plain
  HTTP. Add an Ingress controller with cert-manager/Let's Encrypt before using
  real credentials.
- **Monitoring namespace uses the privileged Pod Security Admission profile**
  because the node-exporter DaemonSet requires host namespaces and hostPath
  volumes. The `taskflow` application namespace keeps the stricter `baseline`
  profile with `restricted` audit/warn.
- **Application JWT is stored in browser localStorage**, which is readable by
  XSS. React escaping, a strict Content-Security-Policy and no third-party
  scripts reduce the exposure; an httpOnly cookie with CSRF protection is the
  production hardening step.
