import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { axe } from "vitest-axe";
import { mockApi, renderApp, requester } from "../test/utils";

const emptyPage = { items: [], page: 1, pageSize: 10, totalCount: 0, totalPages: 0 };

/** The API's X-Session-Expires header, for a session ending `seconds` from now. */
const endsIn = (seconds: number) => ({ "X-Session-Expires": new Date(Date.now() + seconds * 1000).toISOString() });

describe("Session timeout warning", () => {
  it("is not shown while plenty of time is left", async () => {
    mockApi(
      {
        "GET /api/auth/me": () => ({ body: requester, headers: endsIn(30 * 60) }),
        "GET /api/requests/mine": () => ({ body: emptyPage }),
      },
      requester,
    );
    renderApp("/requests");

    await screen.findByRole("heading", { name: "My requests" });
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("warns two minutes before the end, moves focus to it and passes axe checks", async () => {
    mockApi(
      {
        "GET /api/auth/me": () => ({ body: requester, headers: endsIn(100) }),
        "GET /api/requests/mine": () => ({ body: emptyPage }),
      },
      requester,
    );
    renderApp("/requests");

    const dialog = await screen.findByRole("alertdialog", { name: "You're about to be signed out" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveTextContent(/we'll sign you out in 1 minute \d+ seconds if you do nothing/i);
    expect(screen.getByRole("heading", { name: "You're about to be signed out" })).toHaveFocus();
    expect(await axe(dialog)).toHaveNoViolations();
  });

  it("makes the page behind it inert", async () => {
    mockApi(
      {
        "GET /api/auth/me": () => ({ body: requester, headers: endsIn(60) }),
        "GET /api/requests/mine": () => ({ body: emptyPage }),
      },
      requester,
    );
    renderApp("/requests");

    await screen.findByRole("alertdialog");
    expect(document.getElementById("maincontent")?.closest("[inert]")).not.toBeNull();
  });

  it("closes when the user chooses to stay signed in and the session is renewed", async () => {
    let meCalls = 0;
    mockApi(
      {
        "GET /api/auth/me": () => {
          meCalls += 1;
          return { body: requester, headers: endsIn(meCalls === 1 ? 60 : 30 * 60) };
        },
        "GET /api/requests/mine": () => ({ body: emptyPage }),
      },
      requester,
    );
    renderApp("/requests");

    await userEvent.click(await screen.findByRole("button", { name: "Stay signed in" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(meCalls).toBe(2);
  });

  it("explains when the session can't be extended because the maximum time is reached", async () => {
    const fixedEnd = endsIn(90);
    mockApi(
      {
        "GET /api/auth/me": () => ({ body: requester, headers: fixedEnd }),
        "GET /api/requests/mine": () => ({ body: emptyPage }),
      },
      requester,
    );
    renderApp("/requests");

    await userEvent.click(await screen.findByRole("button", { name: "Stay signed in" }));

    expect(await screen.findByRole("alertdialog", { name: "You need to sign in again soon" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Stay signed in" })).not.toBeInTheDocument();
  });

  it("signs the user out when they choose to", async () => {
    mockApi(
      {
        "GET /api/auth/me": () => ({ body: requester, headers: endsIn(60) }),
        "GET /api/requests/mine": () => ({ body: emptyPage }),
        "POST /api/auth/logout": () => ({ status: 204 }),
      },
      requester,
    );
    const { router } = renderApp("/requests");

    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Sign out" }));

    await screen.findByRole("heading", { name: /sign in/i });
    expect(router.state.location.search).toContain("reason=signed-out");
  });

  it("sends the user to sign in, saying why, when the time runs out", async () => {
    mockApi(
      {
        "GET /api/auth/me": () => ({ body: requester, headers: endsIn(0.5) }),
        "GET /api/requests/mine": () => ({ body: emptyPage }),
      },
      requester,
    );
    const { router } = renderApp("/requests");

    await screen.findByRole("heading", { name: /sign in/i }, { timeout: 4000 });
    expect(router.state.location.search).toContain("reason=expired");
    expect(screen.getByText(/you have been signed out because your session ended/i)).toBeInTheDocument();
  });
});
