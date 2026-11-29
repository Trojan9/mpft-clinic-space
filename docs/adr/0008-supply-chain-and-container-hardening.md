# ADR 0008: Supply chain and container hardening

**Status:** Accepted (Sprint 7, review and hardening)

## Context
A review against current guidance found these gaps:
- **Actions referenced by movable tags.** GitHub Actions were referenced by major-version tags (`actions/checkout@v4`). A tag can be moved to different code at any time, so a compromised action would run in our CI without any change on our side. This happened in the 2025 `tj-actions/changed-files` incident. The actions were also several major versions behind.
- **Token left on disk.** `actions/checkout` left the workflow token in `.git/config` for every later step.
- **Containers ran with Docker's defaults.** That means default Linux capabilities, a writable root filesystem, and privilege escalation through setuid binaries still possible.
- **Images floated.** The SQL Server image was `2022-latest`, so two machines could run different engines. The nginx image (`1.27`) was an old mainline release that no longer gets fixes.

## Decision
- **Actions are pinned to full commit SHAs, with the version as a comment.** GitHub's security hardening guide recommends this. Dependabot keeps both the SHA and the comment up to date. They were also upgraded to the current majors, which run on Node 24.
- **Checkout uses `persist-credentials: false`.** Nothing after checkout needs to push.
- **Workflow token scopes stay minimal.** The token is `contents: read`, plus `security-events: write` for CodeQL only. Each job has a `timeout-minutes`, so a hung job can't use runner time for hours.
- **The `api` and `web` containers are hardened.** They share a Compose anchor that sets `read_only: true`, `cap_drop: [ALL]`, `no-new-privileges` and a small `noexec` tmpfs for `/tmp`. These are OWASP Docker Security Cheat Sheet rules 3, 4 and 8. Both images already ran as non-root users, and nginx already kept all of its writable paths under `/tmp` (Sprint 4).
- **Images are pinned to known versions.**
  - SQL Server is pinned to a specific cumulative update (`2022-CU28-ubuntu-22.04`), in Compose and in the Testcontainers fixture.
  - nginx moves to the current stable branch (`1.30-alpine`).
  - Dependabot now watches `docker-compose.yml` as well as the Dockerfiles.

- **Dependabot proposes patch and minor updates only.** Security updates still arrive whatever the version. Major upgrades are planned by hand, which keeps automation in line with ADR 0001 (.NET 10 LTS), nginx stable and Node 22 LTS.

## Not changed, and why
- **The `db` and `mail` containers.** They're third-party images used for local development only, and neither is deployed: production uses Azure SQL and the Trust's mail relay. Changing their capabilities risks breaking start-up for little gain.
- **The `sa` login for the local database.** A least-privilege login needs an init script and a separate migration identity. That's in the production checklist in SECURITY.md, not the local stack.
- **Image digests (`@sha256:`).** Tags plus Dependabot are easier to read and review. A real pipeline would build once, scan the image, sign it and promote that digest through each environment.
- **Container image scanning (Trivy or Grype) in CI.** This is listed as next work. Without an agreed process for base-image vulnerabilities that have no fix yet, a blocking scan would turn CI red for problems the team can't fix.

## Consequences
- A tag being retargeted upstream can no longer change what runs in CI. Updates arrive as reviewable Dependabot PRs.
- If an attacker gets code running in the API or web container, they can't write to the filesystem (beyond `/tmp`, where nothing can be executed), gain capabilities or escalate through setuid.
- The CI end-to-end job runs the hardened Compose stack, so a missing writable path shows up as a failed build, not in production.
