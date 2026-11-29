import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { axe } from "vitest-axe";
import { mockApi, renderApp } from "../test/utils";

describe("Support pages", () => {
  it("shows the accessibility statement without signing in, and it passes axe checks", async () => {
    mockApi({}, null);
    const { container, router } = renderApp("/accessibility");

    await screen.findByRole("heading", { level: 1, name: "Accessibility statement for MPFT Clinic Space" });
    expect(router.state.location.pathname).toBe("/accessibility");
    expect(screen.getByRole("heading", { name: "Enforcement procedure" })).toBeInTheDocument();
    expect(screen.getByText(/WCAG\) version 2\.2 AA/)).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("lists every cookie the service sets, and the page passes axe checks", async () => {
    mockApi({}, null);
    const { container } = renderApp("/cookies");

    const table = await screen.findByRole("table", { name: "Strictly necessary cookies" });
    for (const name of ["mcs_session", "mcs_antiforgery", "XSRF-TOKEN"]) {
      expect(within(table).getByRole("cell", { name })).toBeInTheDocument();
    }
    expect(await axe(container)).toHaveNoViolations();
  });

  it("links to both pages from the footer on every page", async () => {
    mockApi({}, null);
    const { router } = renderApp("/sign-in");

    const footer = await screen.findByRole("contentinfo");
    await userEvent.click(within(footer).getByRole("link", { name: "Cookies" }));

    await screen.findByRole("heading", { level: 1, name: "Cookies" });
    expect(router.state.location.pathname).toBe("/cookies");
    expect(within(footer).getByRole("link", { name: "Accessibility statement" })).toHaveAttribute("href", "/accessibility");
  });
});
