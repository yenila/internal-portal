import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "../src/app/api/announcements/route";

const { origin, session, findUser, findMany, create } = vi.hoisted(() => ({
  origin: "https://internal-portal.test",
  session: vi.fn(),
  findUser: vi.fn(),
  findMany: vi.fn(),
  create: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next-auth", () => ({ getServerSession: session }));
vi.mock("../src/lib/auth", () => ({ authOptions: {} }));
vi.mock("../src/lib/auth-env", () => ({ authOrigin: origin }));
vi.mock("../src/lib/prisma", () => ({
  prisma: { user: { findUnique: findUser }, announcement: { findMany, create } },
}));

const admin = { id: crypto.randomUUID(), name: "Reese", role: "ADMIN" };
const employee = { id: crypto.randomUUID(), name: "Harper", role: "EMPLOYEE" };
const input = { title: "Office hours", message: "Join us at noon.", category: "EVENT_REMINDER" };
const announcement = {
  ...input, id: crypto.randomUUID(), createdAt: "2026-12-01T10:00:00.000Z", author: { name: admin.name },
};
const row = {
  ...announcement,
  createdAt: new Date(announcement.createdAt),
  authorId: admin.id,
  author: { ...admin, passwordHash: "private" },
};
const select = {
  id: true, title: true, message: true, category: true, createdAt: true,
  author: { select: { name: true } },
};

beforeEach(() => {
  vi.resetAllMocks();
  session.mockResolvedValue({ user: admin });
  findUser.mockResolvedValue(admin);
});
afterEach(() => vi.restoreAllMocks());

function post(body: unknown, headers: Record<string, string> = {}) {
  return POST(new Request(origin + "/api/announcements", {
    method: "POST",
    headers: { origin, "content-type": "application/json; charset=utf-8", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));
}

async function check(response: Response, status: number) {
  expect(response.status).toBe(status);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(response.headers.get("content-type")).toContain("application/json");
  const json = await response.json();
  if (status >= 400) expect(json.error).toEqual(expect.any(String));
  return json;
}

describe("GET /api/announcements", () => {
  it.each([admin, employee])("requests stable newest-first order and only public fields for $role", async (user) => {
    session.mockResolvedValue({ user });
    findUser.mockResolvedValue(user);
    findMany.mockResolvedValue([row]);

    expect(await check(await GET(), 200)).toEqual({ data: [announcement] });
    expect(findUser).toHaveBeenCalledTimes(1);
    expect(findMany).toHaveBeenCalledExactlyOnceWith({
      select,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
  });

  it("returns an empty collection", async () => {
    findMany.mockResolvedValue([]);
    expect(await check(await GET(), 200)).toEqual({ data: [] });
  });

  it("denies guests before reading or creating announcements", async () => {
    session.mockResolvedValue(null);
    await check(await GET(), 401);
    await check(await post(input), 401);
    expect(findMany).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });
});

describe("POST /api/announcements", () => {
  it("uses one fresh authorization lookup, normalized content and server-derived authorship", async () => {
    create.mockResolvedValue(row);
    const response = await post({ ...input, title: " Office hours ", message: "\nJoin us at noon.  " });
    expect(await check(response, 201)).toEqual({ data: announcement });
    expect(session).toHaveBeenCalledTimes(1);
    expect(findUser).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledExactlyOnceWith({
      data: { ...input, authorId: admin.id }, select,
    });
  });

  it.each(["EMPLOYEE", "ADMIN"])("denies a database Employee with a %s claim", async (role) => {
    session.mockResolvedValue({ user: { ...employee, role } });
    findUser.mockResolvedValue(employee);
    await check(await post(input), 403);
    expect(create).not.toHaveBeenCalled();
  });

  it.each([
    ["title", undefined], ["title", "  "], ["title", "x".repeat(121)],
    ["message", undefined], ["message", "\n"], ["message", "x".repeat(5001)],
    ["message", "bad\0text"], ["category", "OTHER"], ["category", null],
  ])("rejects invalid %s with field feedback (%#)", async (field, value) => {
    const json = await check(await post({ ...input, [field]: value }), 400);
    expect(json.field).toBe(field);
    expect(create).not.toHaveBeenCalled();
  });

  it.each(["id", "authorId", "author", "role", "createdAt", "unexpected"])(
    "rejects a client-supplied %s", async (field) => {
      const json = await check(await post({ ...input, [field]: "private value" }), 400);
      expect(json).toEqual({ error: "Provide only a title, message and category." });
      expect(create).not.toHaveBeenCalled();
    },
  );

  it("rejects malformed JSON and non-object bodies", async () => {
    for (const body of ["{", "", null, []]) await check(await post(body), 400);
    expect(create).not.toHaveBeenCalled();
  });

  it("rejects foreign or absent origins and non-JSON content", async () => {
    await check(await post(input, { origin: "https://other.test" }), 403);
    await check(await post(input, { origin: "" }), 403);
    await check(await post(input, { "content-type": "text/plain" }), 415);
    expect(create).not.toHaveBeenCalled();
  });

  it("checks declared and actual byte size, including multibyte input", async () => {
    await check(await post(input, { "content-length": "32769" }), 413);
    await check(await post("é".repeat(16385)), 413);
    expect(create).not.toHaveBeenCalled();
  });

  it("accepts fully escaped text at the schema limits", async () => {
    const title = "\\u0041".repeat(120);
    const message = "\\u0042".repeat(5000);
    create.mockResolvedValue(row);
    await check(await post(`{"title":"${title}","message":"${message}","category":"TEAM_UPDATE"}`), 201);
    expect(create.mock.calls[0][0].data.message).toBe("B".repeat(5000));
  });
});

it.each(["retrieval", "creation"])("sanitizes %s failures in the response and log", async (operation) => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const read = operation === "retrieval";
  (read ? findMany : create).mockRejectedValue(new Error("private database detail"));
  const json = await check(await (read ? GET() : post(input)), 500);
  expect(json).toEqual({ error: read ? "Unable to load announcements." : "Unable to create the announcement." });
  expect(log).toHaveBeenCalledExactlyOnceWith(`Announcement ${operation} failed.`);
});
