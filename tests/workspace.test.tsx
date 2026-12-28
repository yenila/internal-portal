// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import type { Announcement } from "../src/app/api/announcements/route";
import { Workspace } from "../src/app/announcements/workspace";

const update: Announcement = {
  id: "a", category: "TEAM_UPDATE", title: "Office news",
  message: "Welcome to the team.\nMeet in the atrium.", author: { name: "Alex West" },
  createdAt: "2026-01-04T12:00:00.000Z",
};
const event: Announcement = {
  ...update, id: "b", category: "EVENT_REMINDER", title: "Workshop",
  message: "Bring a notebook.", createdAt: "2026-01-03T12:00:00.000Z",
};
const request = vi.fn<typeof fetch>();

function setup(items: Announcement[] = [], admin = false) {
  vi.stubGlobal("fetch", request.mockResolvedValueOnce(Response.json({ data: items })));
  render(<Workspace canCreateAnnouncements={admin} />);
  return userEvent.setup();
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
  request.mockReset();
});

it("loads the list, retries a failed request and displays the empty state", async () => {
  request.mockResolvedValueOnce(new Response(null, { status: 500 }));
  const user = setup();
  expect(screen.getByText("Loading announcements…")).toBeTruthy();
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Unable to load announcements.");
  await user.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("No announcements yet")).toBeTruthy();
  expect(request).toHaveBeenCalledTimes(2);
});

it("offers a return to login for an expired session", async () => {
  request.mockResolvedValueOnce(new Response(null, { status: 401 }));
  setup();
  expect(await screen.findByRole("link", { name: "Sign in again" })).toHaveProperty("pathname", "/login");
});

it.each([true, false])("keeps the page heading and gates creation when canCreateAnnouncements is %s", async (admin) => {
  const user = setup([update], admin);
  await screen.findByRole("article");
  expect(screen.getByRole("heading", { level: 1, name: "Announcements" })).toBeTruthy();
  expect(screen.getByText("Keep up with what's happening across your team.")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Board" }));
  const button = screen.queryByRole("button", { name: "New announcement" });
  if (admin) {
    expect(button).toHaveProperty("disabled", false);
  } else {
    expect(button).toBeNull();
  }
});

it("shows complete read-only articles for Employees", async () => {
  setup([update]);
  const article = await screen.findByRole("article");
  expect(article.textContent).toContain(update.message);
  expect(article.textContent).toContain(update.author.name);
  expect(article.textContent).toContain("Team updates");
  expect(article.querySelector("time")?.dateTime).toBe(update.createdAt);
  expect(screen.queryByRole("button", { name: /new announcement/i })).toBeNull();
});

it("searches, filters and sorts one collection, breaking date ties by ID", async () => {
  const user = setup([event, update, { ...update, id: "c", title: "Reminder" }]);
  const titles = () => screen.getAllByRole("article").map((el) => within(el).getByRole("heading").textContent);
  await screen.findByText("Workshop");
  expect(titles()).toEqual(["Reminder", "Office news", "Workshop"]);
  await user.selectOptions(screen.getByLabelText("Sort by date"), "Oldest first");
  expect(titles()).toEqual(["Workshop", "Office news", "Reminder"]);
  await user.type(screen.getByRole("searchbox"), "ATRIUM");
  expect(screen.getAllByRole("article")).toHaveLength(2);
  await user.selectOptions(screen.getByLabelText("Filter by category"), event.category);
  expect(screen.getByText("No matching announcements")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: /Clear filters/ }));
  expect(screen.getAllByRole("article")).toHaveLength(3);
  expect(request).toHaveBeenCalledTimes(1);
});

it("keeps filters and sorting across views and remembers the Board after remount", async () => {
  const older = { ...update, id: "old", title: "Earlier news", createdAt: event.createdAt };
  const user = setup([update, event, older]);
  await screen.findByText("Workshop");
  await user.selectOptions(screen.getByLabelText("Sort by date"), "Oldest first");
  await user.type(screen.getByRole("searchbox"), "news");
  await user.selectOptions(screen.getByLabelText("Filter by category"), update.category);
  await user.click(screen.getByRole("button", { name: "Board" }));
  const team = screen.getByRole("region", { name: "Team updates" });
  expect(within(team).getAllByRole("heading", { level: 3 }).map((h) => h.textContent))
    .toEqual([older.title, update.title]);
  expect(screen.queryByText(event.title)).toBeNull();
  await user.click(screen.getByRole("button", { name: "Clear filters" }));
  expect(within(screen.getByRole("region", { name: "Events & reminders" })).getByText("Workshop")).toBeTruthy();
  expect(within(screen.getByRole("region", { name: "Action required" })).getByText("No announcements yet")).toBeTruthy();
  expect(request).toHaveBeenCalledTimes(1);
  cleanup();
  setup([update]);
  await screen.findByText(update.title);
  expect(screen.getByRole("button", { name: "Board", pressed: true })).toBeTruthy();
});

it("defaults to List with an invalid preference and still switches with unavailable storage", async () => {
  localStorage.setItem("internal-portal:announcement-view", "unknown");
  setup([event]);
  await screen.findByText(event.title);
  expect(screen.getByRole("button", { name: "List", pressed: true })).toBeTruthy();
  cleanup();
  vi.stubGlobal("localStorage", {
    getItem() { throw new Error("Blocked"); },
    setItem() { throw new Error("Blocked"); },
  });
  const user = setup([update]);
  await screen.findByText(update.title);
  await user.click(screen.getByRole("button", { name: "Board" }));
  expect(screen.getByRole("button", { name: "Board", pressed: true })).toBeTruthy();
});

async function openSheet(filtered = false, board = false) {
  const user = setup([event], true);
  await screen.findByText("Workshop");
  if (filtered) {
    await user.type(screen.getByRole("searchbox"), "workshop");
    await user.selectOptions(screen.getByLabelText("Filter by category"), event.category);
    await user.selectOptions(screen.getByLabelText("Sort by date"), "Oldest first");
  }
  const trigger = screen.getByRole("button", { name: /new announcement/i });
  if (board) await user.click(screen.getByRole("button", { name: "Board" }));
  await user.click(trigger);
  const title = screen.getByLabelText("Title");
  const message = screen.getByLabelText("Message");
  const publish = screen.getByRole("button", { name: "Publish announcement" });
  async function fill() {
    await user.type(title, update.title);
    await user.selectOptions(screen.getByLabelText("Category"), "Team updates");
    await user.type(message, update.message);
  }
  return { user, trigger, title, message, publish, fill };
}

it.each([
  { field: "Title", threshold: 100, limit: 120 },
  { field: "Message", threshold: 4500, limit: 5000 },
])("shows the $field counter only near its limit", async ({ field, threshold, limit }) => {
  const { user } = await openSheet();
  const input = screen.getByLabelText(field);
  const counter = () => screen.queryByText(new RegExp(` / ${limit}$`));
  const enter = (length: number) => fireEvent.change(input, { target: { value: "a".repeat(length) } });

  expect(input).toHaveProperty("maxLength", limit);
  expect(input.getAttribute("aria-describedby")?.split(" ")).toContain(screen.getByText(`Maximum ${limit} characters.`).id);
  expect(counter()).toBeNull();
  enter(threshold - 1);
  expect(counter()).toBeNull();
  enter(threshold);
  expect(counter()?.textContent).toBe(`${threshold} / ${limit}`);
  expect(counter()?.closest("[aria-live]")).toBeNull();
  enter(limit);
  expect(counter()?.textContent).toBe(`${limit} / ${limit}`);
  expect(screen.getByText("Character limit reached.").getAttribute("aria-live")).toBe("polite");
  await user.click(input);
  await user.keyboard("x");
  expect(input).toHaveProperty("value", "a".repeat(limit));
  enter(threshold - 1);
  expect(counter()).toBeNull();
  expect(screen.queryByText("Character limit reached.")).toBeNull();
});

it("rejects oversized drafts even if the browser length constraints are bypassed", async () => {
  const { user, title, message, publish } = await openSheet();
  fireEvent.change(title, { target: { value: "a".repeat(121) } });
  fireEvent.change(message, { target: { value: "b".repeat(5001) } });
  await user.selectOptions(screen.getByLabelText("Category"), "Team updates");
  await user.click(publish);
  expect(screen.getByText("Title must be at most 120 characters.")).toBeTruthy();
  expect(screen.getByText("Message must be at most 5000 characters.")).toBeTruthy();
  expect(request).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("Announcement published.")).toBeNull();
});

it("publishes directly into its Board column and shares the confirmed item with List", async () => {
  const { user, fill, publish } = await openSheet(false, true);
  await fill();
  request.mockResolvedValueOnce(Response.json({ data: update }, { status: 201 }));
  await user.click(publish);
  await screen.findByText("Announcement published.");
  expect(within(screen.getByRole("region", { name: "Team updates" })).getByText(update.title)).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "List" }));
  expect(screen.getAllByText(update.title)).toHaveLength(1);
  expect(request).toHaveBeenCalledTimes(2);
});

it("does not replay a publication toast when returning to the workspace", async () => {
  const { user, fill, publish } = await openSheet();
  await fill();
  request.mockResolvedValueOnce(Response.json({ data: update }, { status: 201 }));
  await user.click(publish);
  await screen.findByText("Announcement published.");
  cleanup();
  const returningUser = setup([update], true);
  await screen.findByText(update.title);
  await returningUser.click(screen.getByRole("button", { name: "Board" }));
  expect(screen.queryByText("Announcement published.")).toBeNull();
});

it("validates required fields before publishing and returns focus on Escape", async () => {
  const { user, trigger, title, publish } = await openSheet();
  await user.type(title, "   ");
  await user.click(publish);
  expect(screen.getByText("Title is required.")).toBeTruthy();
  expect(screen.getByText("Choose a valid announcement category.")).toBeTruthy();
  expect(screen.getByText("Message is required.")).toBeTruthy();
  expect(request).toHaveBeenCalledTimes(1);
  await user.keyboard("{Escape}");
  await waitFor(() => expect(document.activeElement).toBe(trigger));
});

it("publishes once, shows one polite toast only after confirmation and restores focus", async () => {
  const { user, fill, publish, trigger } = await openSheet();
  await fill();
  const pending = Promise.withResolvers<Response>();
  request.mockReturnValueOnce(pending.promise);
  await user.dblClick(publish);
  expect(publish).toHaveProperty("disabled", true);
  expect(screen.queryByText("Announcement published.")).toBeNull();
  expect(request).toHaveBeenCalledTimes(2);
  const [url, options] = request.mock.calls[1];
  expect(url).toBe("/api/announcements");
  expect(options?.method).toBe("POST");
  expect(JSON.parse(String(options?.body))).toEqual({
    title: update.title, category: update.category, message: update.message,
  });
  pending.resolve(Response.json({ data: update }, { status: 201 }));
  const confirmation = await screen.findByText("Announcement published.");
  const toast = confirmation.closest("[data-sonner-toast]");
  expect(toast?.closest('[aria-live="polite"]')).toBeTruthy();
  expect(toast?.textContent).toBe("Announcement published.");
  expect(toast?.querySelector("button")).toBeNull();
  expect(screen.getAllByText("Announcement published.")).toHaveLength(1);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getAllByText(update.title)).toHaveLength(1);
  expect(screen.getAllByRole("article")).toHaveLength(2);
  await waitFor(() => expect(document.activeElement).toBe(trigger));
});

it("preserves search, category and order when a published item is filtered out", async () => {
  const { user, fill, publish } = await openSheet(true);
  await fill();
  request.mockResolvedValueOnce(Response.json({ data: update }, { status: 201 }));
  await user.click(publish);
  await screen.findByText("Announcement published.");
  expect(screen.queryByText(/hidden by the current filters/i)).toBeNull();
  expect(screen.getByRole("searchbox")).toHaveProperty("value", "workshop");
  expect(screen.getByLabelText("Filter by category")).toHaveProperty("value", event.category);
  expect(screen.getByLabelText("Sort by date")).toHaveProperty("value", "oldest");
  expect(screen.getByRole("status").textContent).toBe("1 result");
  expect(screen.queryByText(update.title)).toBeNull();
  await user.click(screen.getByRole("button", { name: "Clear filters" }));
  const articles = screen.getAllByRole("article");
  expect(articles.map((el) => within(el).getByRole("heading").textContent)).toEqual([event.title, update.title]);
  expect(request).toHaveBeenCalledTimes(2);
});

it("supports retrying the same draft after a failed publication", async () => {
  const { user, fill, publish } = await openSheet();
  await fill();
  request.mockRejectedValueOnce(new Error("offline"));
  await user.click(publish);
  await screen.findByText(/Could not confirm publication/);
  expect(screen.queryByText("Announcement published.")).toBeNull();
  request.mockResolvedValueOnce(Response.json({ data: update }, { status: 201 }));
  await user.click(publish);
  expect(await screen.findByText(update.title)).toBeTruthy();
  expect(await screen.findByText("Announcement published.")).toBeTruthy();
  expect(request.mock.calls[1][1]?.body).toEqual(request.mock.calls[2][1]?.body);
});

it.each(["headers", "body"])("recovers from stalled publication %s and ignores late success", async (stage) => {
  const { user, fill, title, message, publish } = await openSheet();
  await fill();
  const delayed = Promise.withResolvers<Response>();
  const success = Response.json({ data: update }, { status: 201 });
  const read = vi.spyOn(success, "json");
  if (stage === "body") {
    read.mockImplementation(() => delayed.promise.then(() => ({ data: update })));
    request.mockResolvedValueOnce(success);
  } else {
    request.mockReturnValueOnce(delayed.promise);
  }

  vi.useFakeTimers();
  await act(async () => { fireEvent.click(publish); });
  const signal = request.mock.calls[1][1]?.signal;
  expect(publish).toHaveProperty("disabled", true);
  if (stage === "body") expect(read).toHaveBeenCalledOnce();
  await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
  expect(signal?.aborted).toBe(true);
  expect(publish).toHaveProperty("disabled", false);
  expect(title.matches(":disabled")).toBe(false);
  expect(title).toHaveProperty("value", update.title);
  expect(message).toHaveProperty("value", update.message);
  expect(screen.getByLabelText("Category")).toHaveProperty("value", update.category);
  expect(screen.getByText(/timed out.*may have been saved.*refresh the list/i)).toBeTruthy();
  expect(request).toHaveBeenCalledTimes(2);
  await act(async () => { delayed.resolve(success); });
  expect(screen.queryByText("Announcement published.")).toBeNull();
  vi.useRealTimers();
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getAllByRole("article")).toHaveLength(1);
});

it("aborts pending publication and clears its deadline on unmount", async () => {
  const { fill, publish } = await openSheet();
  await fill();
  request.mockReturnValueOnce(new Promise(() => {}));
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const schedule = vi.spyOn(window, "setTimeout");
  const cancel = vi.spyOn(window, "clearTimeout");
  fireEvent.click(publish);
  const signal = request.mock.calls[1][1]?.signal;
  expect(signal?.aborted).toBe(false);
  const deadline = schedule.mock.calls.findIndex(([, delay]) => delay === 15_000);
  expect(deadline).toBeGreaterThanOrEqual(0);
  cleanup();
  expect(signal?.aborted).toBe(true);
  expect(cancel).toHaveBeenCalledWith(schedule.mock.results[deadline].value);
  schedule.mockRestore();
  cancel.mockRestore();
});

it("does not claim success when a 201 response lacks the confirmed announcement", async () => {
  const { user, fill, publish } = await openSheet();
  await fill();
  request.mockResolvedValueOnce(Response.json({}, { status: 201 }));
  await user.click(publish);
  expect(await screen.findByText(/may have been saved/)).toBeTruthy();
  expect(screen.queryByText("Announcement published.")).toBeNull();
});

it.each([
  [400, /Check the title/],
  [401, /session has expired/],
  [403, /no longer have permission/],
  [500, /Could not confirm publication/],
] as const)("retains the draft on HTTP %i", async (status, feedback) => {
  const { user, fill, title, message, publish } = await openSheet();
  await fill();
  request.mockResolvedValueOnce(Response.json({ field: "title", error: "Check the title." }, { status }));
  await user.click(publish);
  expect(await screen.findByText(feedback)).toBeTruthy();
  expect(screen.queryByText("Announcement published.")).toBeNull();
  expect(screen.getByRole("dialog")).toBeTruthy();
  expect(title).toHaveProperty("value", update.title);
  expect(message).toHaveProperty("value", update.message);
  expect(screen.getByLabelText("Category")).toHaveProperty("value", update.category);
});
