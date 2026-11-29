# ADR 0007: Warn people before their session times out

**Status:** Accepted (Sprint 7, review and hardening)

## Context
Sessions end after 30 minutes without activity, and always 8 hours after signing in (ADR 0003). Before this change, the app gave no warning. Someone filling in a request could take a phone call, come back, press "Continue" and be sent to the sign-in page, losing what they had typed.

That fails **WCAG 2.2 Success Criterion 2.2.1 Timing Adjustable (level A)**. Where a time limit exists, users must be warned before it expires and be able to extend it, unless an exception applies. A security timeout is not one of the exceptions. Public sector services must meet WCAG 2.2 AA, which includes every level A criterion.

The NHS service manual has no timeout pattern. The GOV.UK Design System has one only in its backlog. The DWP and Home Office design systems both publish one, and they agree on the essentials:
- show a modal warning at least 2 minutes before the timeout
- show the time remaining
- offer "Stay signed in" and "Sign out"
- move focus into the dialog, and back again afterwards
- don't read the countdown aloud every second

## Options considered
1. **Make the timeout longer.** This weakens security (shared clinical workstations), and it still isn't compliant: any time limit under 20 hours needs a warning.
2. **Keep the form draft in browser storage, so nothing is lost.** This only helps the request form. It also leaves request details on shared machines, which goes against the data-minimisation decision on the cookies page.
3. **Warn people and let them extend (chosen).**

## Decision
- **The API says when the session ends.** It sends an `X-Session-Expires` header (UTC, ISO 8601) on every signed-in response. The value is the earlier of the idle expiry and the 8-hour absolute limit. Cookie authentication events work it out:
  - `OnSigningIn` covers a new session.
  - `OnCheckSlidingExpiration` covers each request, and allows for whether the cookie is being renewed.
  - `OnSigningOut` and a rejected principal clear it.

  The session cookie stays HttpOnly, so the browser can't read its expiry any other way.
- **The web app measures time against the server's clock.** The time left is worked out from the response's `Date` header, so a wrong clock on the user's PC doesn't move the warning.
- **The warning follows the DWP and Home Office pattern.** A modal `alertdialog` opens 2 minutes before the end:
  - focus moves to its heading, and the page behind is `inert`
  - the visible countdown updates every second
  - a polite live region repeats the time left every 30 seconds
  - Escape means "Stay signed in"
- **"Stay signed in" calls `GET /api/auth/me`.** By then more than half of the idle period has passed, so ASP.NET Core's sliding expiration reissues the cookie, and the new end time comes back in the header. There's no extra endpoint.
- **At the 8-hour limit the session can't be extended.** The dialog then says so, and drops the "Stay signed in" button rather than offering a button that does nothing.
- **When the time runs out, the app signs the user out straight away** and shows "You have been signed out because your session ended". They don't find out on their next click.

## Consequences
- The service meets SC 2.2.1. It also keeps the security benefit of a short idle timeout, which suits shared NHS workstations.
- Users can extend as many times as they like within the 8-hour limit. This meets DWP's minimum of 10 extensions.
- The header is not secret: it reveals only when the caller's own session ends.
- Background refetching, which TanStack Query does when the window regains focus, also counts as activity. That matches the server's view, because any signed-in request renews the session.
- Tested by:
  - integration tests: the header on sign-in and on signed-in calls, and its absence when anonymous or after sign-out
  - component tests: the dialog opens, takes focus, makes the page inert, extends, handles the 8-hour limit, signs out, expires, and passes axe
