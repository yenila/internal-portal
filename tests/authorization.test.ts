import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AnnouncementsPage from "../src/app/announcements/page";
import LoginPage from "../src/app/login/page";
import Home from "../src/app/page";
import RegisterPage from "../src/app/register/page";
import { authorizeAnnouncements, getCurrentUser } from "../src/lib/authorization";

const { session, findUser } = vi.hoisted(() => ({
  session: vi.fn(),
  findUser: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next-auth", () => ({ getServerSession: session }));
vi.mock("../src/lib/auth", () => ({ authOptions: {} }));
vi.mock("../src/lib/prisma", () => ({ prisma: { user: { findUnique: findUser } } }));
vi.mock("next/navigation", () => ({
  redirect(path: string) {
    throw new Error(`Redirect to ${path}`);
  },
}));

const employee = { id: crypto.randomUUID(), name: "Alex", role: "EMPLOYEE" };
const admin = { ...employee, role: "ADMIN" };

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  session.mockResolvedValue({ user: employee });
  findUser.mockResolvedValue(employee);
});

afterEach(() => vi.restoreAllMocks());

async function expectDenied(action: "read" | "create", status: number) {
  const result = await authorizeAnnouncements(action);
  if (!(result instanceof Response)) throw new Error("Expected an API denial");
  expect(result.status).toBe(status);
  expect(result.headers.get("Cache-Control")).toContain("no-store");
  const message = status === 500 ? "Unable to verify access." : expect.any(String);
  expect(await result.json()).toEqual({ error: message });
}

describe("announcement authorization", () => {
  it.each([null, {}, { user: { id: "invalid" } }])("rejects an absent or invalid identity (%#)", async (value) => {
    session.mockResolvedValue(value);
    await expectDenied("read", 401);
    await expectDenied("create", 401);
    expect(findUser).not.toHaveBeenCalled();
  });

  it("returns only current identity and permissions with one limited lookup", async () => {
    findUser.mockResolvedValue({ ...employee, name: "New name", passwordHash: "private" });
    expect(await getCurrentUser()).toEqual({
      ...employee, name: "New name", canCreateAnnouncements: false,
    });
    expect(findUser).toHaveBeenCalledExactlyOnceWith({
      where: { id: employee.id },
      select: { id: true, name: true, role: true },
    });
  });

  it("allows employees to read but not create", async () => {
    expect(await authorizeAnnouncements("read")).toEqual({ userId: employee.id });
    await expectDenied("create", 403);
  });

  it("isolates permissions between successive Admin and Employee identities", async () => {
    const otherAdmin = { ...admin, id: crypto.randomUUID(), name: "Morgan" };
    session.mockResolvedValueOnce({ user: otherAdmin }).mockResolvedValueOnce({ user: employee });
    findUser.mockResolvedValueOnce(otherAdmin).mockResolvedValueOnce(employee);

    expect(await authorizeAnnouncements("create")).toEqual({ userId: otherAdmin.id });
    await expectDenied("create", 403);
    expect(findUser.mock.calls.map(([query]) => query.where.id)).toEqual([otherAdmin.id, employee.id]);
  });

  it("allows a current admin to read and create even with a stale employee claim", async () => {
    findUser.mockResolvedValue(admin);
    expect(await authorizeAnnouncements("read")).toEqual({ userId: admin.id });
    expect(await authorizeAnnouncements("create")).toEqual({ userId: admin.id });
  });

  it("rechecks the database after demotion despite an unchanged Admin JWT", async () => {
    session.mockResolvedValue({ user: admin });
    findUser.mockResolvedValueOnce(admin).mockResolvedValueOnce(employee);
    expect(await authorizeAnnouncements("create")).toEqual({ userId: admin.id });
    await expectDenied("create", 403);
  });

  it("treats an account that no longer exists as unauthenticated", async () => {
    findUser.mockResolvedValue(null);
    await expectDenied("read", 401);
    await expectDenied("create", 401);
  });

  it.each([{ role: null }, { role: "OTHER" }, { id: crypto.randomUUID() }])(
    "fails closed for inconsistent database records (%#)",
    async (fields) => {
      findUser.mockResolvedValue({ ...admin, ...fields });
      await expectDenied("create", 500);
    },
  );

  it("keeps unexpected database details out of API errors", async () => {
    findUser.mockRejectedValue(new Error("private database detail"));
    await expectDenied("read", 500);
    expect(console.error).toHaveBeenCalledExactlyOnceWith("Announcement authorization failed.", "read");
  });
});

describe("page access", () => {
  it("sends guests to login from home and direct announcement URLs", async () => {
    session.mockResolvedValue(null);
    await expect(Home()).rejects.toThrow("Redirect to /login");
    await expect(AnnouncementsPage()).rejects.toThrow("Redirect to /login");
  });

  it("keeps login and registration reachable for a deleted account", async () => {
    findUser.mockResolvedValue(null);
    await expect(AnnouncementsPage()).rejects.toThrow("Redirect to /login");
    expect((await LoginPage()).props.mode).toBe("login");
    expect((await RegisterPage()).props.mode).toBe("register");
  });

  it("redirects signed-in users from home and both guest pages", async () => {
    for (const page of [Home, LoginPage, RegisterPage]) {
      await expect(page()).rejects.toThrow("Redirect to /announcements");
    }
  });

  it("shows current employee access instead of stale Admin information", async () => {
    session.mockResolvedValue({ user: { ...admin, name: "Old name" } });
    const html = renderToStaticMarkup(await AnnouncementsPage());
    expect(html).toContain("Alex (Employee)");
    expect(html).not.toContain("create announcements");
  });

  it("shows current Admin permissions", async () => {
    session.mockResolvedValue({ user: admin });
    findUser.mockResolvedValue(admin);
    const html = renderToStaticMarkup(await AnnouncementsPage());
    expect(html).toContain("Alex (Admin)");
    expect(html).toContain("create announcements");
  });
});
