// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { TeamDirectory } from "../src/app/team/team-directory";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("loads the directory once and filters only by name", async () => {
  const user = userEvent.setup();
  const request = vi.fn().mockResolvedValue(Response.json({ data: [
    { id: "a", name: "Ari Green", role: "ADMIN" },
    { id: "b", name: "Jess West", role: "EMPLOYEE" },
  ] }));
  vi.stubGlobal("fetch", request);
  render(<TeamDirectory />);
  expect(screen.getByRole("status").textContent).toContain("Loading");
  await screen.findByText("Ari Green");
  expect(screen.getByText("Admin")).toBeTruthy();
  const search = screen.getByRole("searchbox");
  await user.type(search, " WEST ");
  expect(screen.queryByText("Ari Green")).toBeNull();
  expect(screen.getByText("Jess West")).toBeTruthy();
  await user.clear(search);
  await user.type(search, "Admin");
  expect(screen.getByText("No matching team members")).toBeTruthy();
  expect(request).toHaveBeenCalledExactlyOnceWith("/api/team", expect.objectContaining({ cache: "no-store" }));
});

it("recovers from a failed directory request and distinguishes an empty directory", async () => {
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 500 }))
    .mockResolvedValueOnce(Response.json({ data: [] })));
  render(<TeamDirectory />);
  expect((await screen.findByRole("alert")).textContent).toBe("Unable to load team members.");
  await userEvent.setup().click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("No team members yet")).toBeTruthy();
});
