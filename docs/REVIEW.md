# Sprint 7: Review against current guidance

After the brief was fully delivered (Sprints 1–6), I reviewed the solution against current published guidance, to find practices that were out of date or missing. Every item below:
- names the guidance it was checked against
- says what we found
- says what I decided and why

Changes are on the `feature/review-hardening` branch, with decision records [ADR 0007](adr/0007-session-timeout-warning.md) and [ADR 0008](adr/0008-supply-chain-and-container-hardening.md).

Review date: 29 November 2026.

## How the review was done
1. Listed the areas a Trust reviewer would check: authentication, sessions, the OWASP Top 10, accessibility law, UK GDPR and PECR, CI/CD supply chain, and container security.
2. For each area, read the current primary source (OWASP cheat sheets, W3C WCAG Understanding documents, GOV.UK, NCSC, GitHub and Docker documentation) instead of relying on memory, because several figures have changed in the last few years.
3. Compared the code and configuration with each source, and recorded the result as **fixed**, **already met** or **accepted with a reason**.

## Fixed in Sprint 7

| # | Finding | Guidance | Change | Why it matters |
|---|---|---|---|---|
| 1 | Password hashing used ASP.NET Core Identity's default of **100,000** PBKDF2-HMAC-SHA512 iterations | OWASP Password Storage Cheat Sheet: **220,000** for PBKDF2-HMAC-SHA512 | Raised to 220,000 (`PasswordHashing.cs`). Existing hashes are upgraded silently at the next sign-in (`SuccessRehashNeeded`). | Defaults lag behind hardware. Raising the work factor slows offline cracking of a stolen database. Unit tests read the iteration count from the stored hash. |
| 2 | The dummy hash for unknown usernames was made with a separate default hasher | OWASP Authentication Cheat Sheet: responses must not reveal whether an account exists, including through timing | The dummy hash now comes from the configured hasher | Without this, finding 1 would have made unknown-user responses measurably faster than real ones, which reveals which accounts exist. A change in one place can quietly weaken a control in another. |
| 3 | No warning before the 30-minute idle timeout. Typed work was lost without notice | WCAG 2.2 SC 2.2.1 Timing Adjustable (level A); DWP and Home Office timeout patterns | A session timeout warning dialog, 2 minutes before the end, with "Stay signed in" ([ADR 0007](adr/0007-session-timeout-warning.md)) | A legal accessibility requirement for public sector services, and the most likely way staff would lose work |
| 4 | No accessibility statement | Public Sector Bodies (Websites and Mobile Applications) (No. 2) Accessibility Regulations 2018; GOV.UK sample statement | `/accessibility` page in the sample-statement structure, linked from every page's footer | Required by law for public sector websites and apps, including internal ones |
| 5 | No information about cookies | PECR regulation 6; ICO guidance on strictly necessary cookies | `/cookies` page listing each cookie, its purpose and expiry, linked from the footer | Strictly necessary cookies need no consent banner, but users must still be told what is stored. All three cookies are strictly necessary, so there's no banner. |
| 6 | Session and anti-forgery cookie names had no prefix | OWASP Session Management Cheat Sheet; RFC 6265bis cookie prefixes | On HTTPS they're named `__Host-mcs_session` and `__Host-mcs_antiforgery`, with `Path=/` set explicitly | The browser then refuses the cookie unless it is Secure, host-only and site-wide, which blocks cookie-injection attacks from subdomains or plain HTTP. Local HTTP keeps the plain names, as browsers require. |
| 7 | GitHub Actions referenced by movable tags (`@v4`), several major versions out of date | GitHub "Security hardening for GitHub Actions": pin to a full commit SHA | Pinned to SHAs with version comments, current majors (Node 24 runtime), Dependabot updating both ([ADR 0008](adr/0008-supply-chain-and-container-hardening.md)) | A retargeted tag runs new code in CI with no change on our side. This happened in the 2025 `tj-actions/changed-files` compromise. |
| 8 | `actions/checkout` kept the token in `.git/config` | Same guide; OpenSSF Scorecard | `persist-credentials: false` | Later steps (npm install scripts, test code) can no longer read the token |
| 9 | CI jobs had no time limit | GitHub Actions good practice | `timeout-minutes` on every job | A hung job stops after minutes, not after GitHub's 6-hour default |
| 10 | The `api` and `web` containers ran with Docker's default privileges and a writable filesystem | OWASP Docker Security Cheat Sheet rules 3, 4 and 8 | `read_only`, `cap_drop: [ALL]`, `no-new-privileges`, a `noexec` tmpfs for `/tmp` | Limits what an attacker can do after compromising either container |
| 11 | SQL Server image `2022-latest`; nginx `1.27`, an old release that no longer gets fixes | Reproducible builds; nginx release policy | SQL Server pinned to `2022-CU28-ubuntu-22.04` in Compose and tests; nginx `1.30` (stable); Dependabot watches Compose | Every machine and CI run uses the same engine, and updates arrive as reviewable PRs |
| 14 | Once the repo was public, Dependabot opened 20 major-version PRs. Some would have broken documented decisions: .NET 11 is standard-term, nginx 1.31 is mainline, and Node 26 isn't our LTS line. | ADR 0001; nginx release policy; GitHub Dependabot `ignore` rules | Dependabot now proposes patch and minor updates (plus security updates, which ignore these rules); major upgrades are planned by hand. The open PRs were closed with a reason on each. | Automation should carry out decisions, not undo them. Major upgrades need code changes and a regression run, which a bot PR can't plan. |
| 13 | Signing out could land on the sign-in page without the "You have signed out" confirmation | Found by a new Sprint 7 component test | The signed-out auth state now records *why* (`none`, `expired`, `signed-out`), and the route guard picks the destination from that | Two navigations raced: the route guard redirected (with `returnTo`) and the Sign out button redirected (with the confirmation). Whichever ran last won. Deciding in one place removes the race. |
| 12 | `ACCESSIBILITY.md` said focus moves to the `h1` on every route change | Our own keyboard test (Sprint 5) | Corrected: focus moves after in-app navigation only | The documentation must describe what the code does |

## Checked and already met

| Area | Guidance | What's in place |
|---|---|---|
| Account lockout | NCSC password guidance: if you lock out, allow 5 to 10 attempts. Cyber Essentials: lock after no more than 10 attempts | Lockout after 5 failures, released automatically after 15 minutes, plus a per-IP sign-in rate limit, which is the throttling NCSC prefers |
| Injection | OWASP A03 | EF Core parameterises every query. There's no raw SQL built from strings. Email bodies are HTML-encoded. |
| Cross-site scripting | OWASP XSS Prevention Cheat Sheet | React escapes output. No `dangerouslySetInnerHTML`. CSP has no `unsafe-inline`. |
| CSRF | OWASP CSRF Prevention Cheat Sheet | `SameSite=Strict` cookies plus a double-submit token on every state-changing call |
| Access control | OWASP A01 | Deny by default. Role policies. Another user's request returns 404, not 403. |
| Error handling | OWASP A05, RFC 9457 | ProblemDetails with a correlation ID. Stack traces are never returned. |
| Logging and privacy | UK GDPR data minimisation | Sign-in, request and outbox logs record IDs, never email addresses or passwords. Two deliberate exceptions: the opt-in `Log` email mode prints whole emails (it exists for development and tests, and Compose uses SMTP), and user-import warnings quote the bad cell so an administrator can fix the file. Passwords are never logged. Emails contain booking details only. |
| Dependencies | OWASP A06 | `npm audit` and NuGet vulnerability gates fail CI on High or Critical. Dependabot covers NuGet, npm, Docker, Compose and Actions. CodeQL is weekly and on every PR. |
| Non-root containers | OWASP Docker rule 2 | The API runs as `$APP_UID` and nginx as `nginx`. Data protection keys are in a volume owned by the app user. |

## Accepted, with reasons

| Item | Why it isn't changed here | What production would do |
|---|---|---|
| Hard lockout rather than progressive throttling | NCSC prefers throttling, but a temporary 15-minute lockout combined with a per-IP rate limit is within NCSC and Cyber Essentials limits, and is easy to explain and support | Entra ID smart lockout and conditional access |
| No breached-password check, no MFA | The service has no password set or change journey, and accounts come from the supplied file | Entra ID with MFA. The NCSC deny-list and "three random words" advice then apply to the Trust's identity platform. |
| The `XSRF-TOKEN` cookie keeps its plain name | It has to be readable by script, by design. It's paired with the HttpOnly `__Host-` anti-forgery cookie and `SameSite=Strict`, so a prefix adds little | Revisit if the app ever shares a parent domain with other services |
| A form in progress is lost if the session does end | Keeping drafts in browser storage would leave request details on shared clinical workstations. The new warning makes the loss much less likely. | Server-side drafts, if users ask for them |
| The local stack uses the SQL `sa` login, and `db` and `mail` are not hardened | They're local development containers only and aren't deployed | A least-privilege SQL login with a separate migration identity; Azure SQL; the NHSmail relay (SECURITY.md checklist) |
| No container image scanning, SBOM or signing | A blocking scan needs an agreed process for vulnerabilities that have no fix yet, or CI goes red for things the team can't fix | Trivy or Grype as SARIF in code scanning, an SBOM per image, and signed images promoted by digest |
| FluentAssertions stays on 7.x | Version 8 moved to a commercial licence (Xceed) for commercial use, while 7.x stays Apache 2.0. Upgrading is a licensing decision, not a version bump. | Either buy the licence, or switch to an open-source alternative (AwesomeAssertions, a community fork of 7.x, or Shouldly) |
| The email outbox assumes one API instance | Recorded in ADR 0005 | Row claiming (`UPDLOCK, READPAST`) or Azure Service Bus |

## Sources
- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)
- [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- [OWASP Docker Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Docker_Security_Cheat_Sheet.html)
- [W3C: Understanding SC 2.2.1 Timing Adjustable](https://www.w3.org/WAI/WCAG22/Understanding/timing-adjustable)
- [DWP Design System: Manage a session timeout](https://design-system.dwp.gov.uk/patterns/manage-a-session-timeout)
- [Home Office Design System: Help users to manage a service timing out](https://design.homeoffice.gov.uk/design-system/patterns/help-users-to/manage-service-timing-out)
- [The Public Sector Bodies (Websites and Mobile Applications) (No. 2) Accessibility Regulations 2018](https://www.legislation.gov.uk/uksi/2018/952/contents)
- [GDS: Public sector website accessibility statements](https://gds.blog.gov.uk/2018/11/21/public-sector-website-accessibility-statements-what-you-need-to-know/)
- [ICO: Cookies and similar technologies (strictly necessary exemption)](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guide-to-pecr/cookies-and-similar-technologies/)
- [NCSC: Password administration for system owners](https://www.ncsc.gov.uk/collection/passwords/updating-your-approach)
- [GitHub: Security hardening for GitHub Actions](https://docs.github.com/en/actions/security-for-github-actions/security-guides/security-hardening-for-github-actions)
- [GitHub changelog: Actions policy supports SHA pinning](https://github.blog/changelog/2025-08-15-github-actions-policy-now-supports-blocking-and-sha-pinning-actions/)
- [Microsoft: Cookie name encoding removed (cookie prefixes)](https://learn.microsoft.com/en-us/dotnet/core/compatibility/aspnet-core/5.0/security-cookie-name-encoding-removed)
