// @vitest-environment jsdom

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";
import { AppShell } from "../src/app/app-shell";

afterEach(cleanup);

it.each([
  { active: "/announcements", label: "Announcements" },
  { active: "/team", label: "Team" },
] as const)("marks only $label as current in the sidebar and mobile menu", async ({ active, label }) => {
  const user = userEvent.setup();
  render(<AppShell name="Alex West" role="EMPLOYEE" active={active}>Content</AppShell>);

  function checkNavigation(container: HTMLElement) {
    const navigation = within(container).getByRole("navigation", { name: "Workspace" });
    const current = within(navigation).getByRole("link", { current: "page" });
    expect(current.textContent).toBe(label);
    expect(current.getAttribute("href")).toBe(active);
    expect(within(navigation).getAllByRole("link")).toHaveLength(2);
  }

  checkNavigation(screen.getByRole("complementary"));
  await user.click(screen.getByRole("button", { name: "Open navigation" }));
  checkNavigation(screen.getByRole("dialog", { name: "Navigation" }));
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).toBeNull();
});
