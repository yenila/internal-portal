import { createRequire } from "node:module";
import { NextRequest } from "next/server";
import NextAuth from "next-auth";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "../src/generated/prisma/client";
import { hashPassword, verifyPassword } from "../src/lib/password";

const users = vi.hoisted(() => ({ create: vi.fn(), findUnique: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("../src/lib/prisma", () => ({ prisma: { user: users } }));

const origin = "https://teamboard.test";
const code = crypto.randomUUID().replaceAll("-", "");
const secret = crypto.randomUUID();
vi.stubEnv("NEXTAUTH_URL", origin);
vi.stubEnv("AUTH_SECRET", secret);
vi.stubEnv("ADMIN_ACCESS_CODE", code);
const { authOptions } = await import("../src/lib/auth");
const { POST } = await import("../src/app/api/register/route");

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
});
afterAll(() => vi.unstubAllEnvs());

const password = "This is a fixture!";
const account = {
  name: " Alex ",
  email: " Alex@Example.com ",
  password,
  confirmPassword: password,
  role: "EMPLOYEE",
};

function register(data: unknown, headers = {}) {
  return POST(new Request(origin + "/api/register", {
    method: "POST",
    headers: { origin, "content-type": "application/json", ...headers },
    body: typeof data === "string" ? data : JSON.stringify(data),
  }));
}

describe("registration", () => {
  it.each(["EMPLOYEE", "ADMIN"])("creates a %s with only a password hash", async (role) => {
    const adminAccessCode = role === "ADMIN" ? code : undefined;
    const response = await register({ ...account, role, adminAccessCode });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ registered: true });
    const { data } = users.create.mock.calls[0][0];
    expect(data).toEqual({
      name: "Alex", email: "alex@example.com", role, passwordHash: expect.any(String),
    });
    expect(await verifyPassword(password, data.passwordHash)).toBe(true);
  });

  it.each([undefined, "", crypto.randomUUID()])("rejects unauthorized admins (%#)", async (adminAccessCode) => {
    expect((await register({ ...account, role: "ADMIN", adminAccessCode })).status).toBe(403);
    expect(users.create).not.toHaveBeenCalled();
  });

  it.each([
    { reason: "missing", configured: undefined },
    { reason: "identical to the session secret", configured: secret },
    { reason: "31 characters", configured: code.slice(1) },
    { reason: "padded with whitespace", configured: " " + code.slice(1) },
  ])("disables Admin registration when the code is $reason", async ({ configured }) => {
    vi.stubEnv("ADMIN_ACCESS_CODE", configured);
    try {
      const response = await register({ ...account, role: "ADMIN", adminAccessCode: configured });
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: "Admin registration is unavailable." });
    } finally {
      vi.stubEnv("ADMIN_ACCESS_CODE", code);
    }
    expect(users.create).not.toHaveBeenCalled();
  });

  it("does not expose unexpected registration database errors", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    users.create.mockRejectedValueOnce(new Error("private database detail"));
    const response = await register(account);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Registration is temporarily unavailable." });
    expect(log).toHaveBeenCalledExactlyOnceWith("Account registration failed.");
  });

  it("maps the database uniqueness race to a safe conflict for either casing", async () => {
    users.create.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("private detail", {
      code: "P2002", clientVersion: Prisma.prismaVersion.client,
    }));
    for (const email of ["alex@example.com", "ALEX@example.com"]) {
      const response = await register({ ...account, email });
      expect(response.status).toBe(409);
      expect(await response.text()).not.toContain("private detail");
      expect(users.create.mock.lastCall?.[0].data.email).toBe("alex@example.com");
    }
  });

  it.each([
    { name: " " }, { email: "not-email" }, { password: "short" },
    { confirmPassword: "different" }, { role: "admin" }, { role: ["ADMIN"] },
    { adminAccessCode: {} }, { passwordHash: "injected" }, { isAdmin: true },
  ])("rejects malformed and manipulated fields (%#)", async (changes) => {
    expect((await register({ ...account, ...changes })).status).toBe(400);
    expect(users.create).not.toHaveBeenCalled();
  });

  it("rejects foreign origins, non-JSON, invalid JSON and oversized bodies", async () => {
    expect((await register(account, { origin: "https://other.test" })).status).toBe(403);
    expect((await register(account, { origin: "" })).status).toBe(403);
    expect((await register(account, { "content-type": "text/plain" })).status).toBe(415);
    expect((await register("{")).status).toBe(400);
    expect((await register(account, { "content-length": "9000" })).status).toBe(413);
    expect((await register("é".repeat(5000))).status).toBe(413);
    expect(users.create).not.toHaveBeenCalled();
  });
});

// Exercise Auth.js itself. Only the Next.js request context and database are fixtures.
function authClient() {
  const handler = NextAuth(authOptions);
  const context = createRequire(import.meta.url)("next/headers");
  const cookies = new Map<string, string>();
  const headers = vi.spyOn(context, "headers");
  const jar = vi.spyOn(context, "cookies");

  async function request(path: string, data?: Record<string, string>, update?: object) {
    const form = data && new URLSearchParams({ ...data, json: "true" });
    const req = new NextRequest(origin + "/api/auth/" + path, {
      method: data ? "POST" : "GET",
      headers: { "content-type": update ? "application/json" : "application/x-www-form-urlencoded" },
      body: update ? JSON.stringify({ ...data, data: update }) : form,
    });
    for (const [key, value] of cookies) req.cookies.set(key, value);
    headers.mockResolvedValue(req.headers);
    jar.mockResolvedValue(req.cookies);
    const response: Response = await handler(req, {
      params: Promise.resolve({ nextauth: path.split("/") }),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(";")[0];
      const [name, value] = pair.split("=");
      if (value) cookies.set(name, decodeURIComponent(value));
      else cookies.delete(name);
    }
    return response;
  }

  return { request, cookies };
}

describe("Auth.js credentials and sessions", () => {
  const user = { id: crypto.randomUUID(), name: "Alex", role: "EMPLOYEE" };
  const login = { email: account.email, password };

  it("denies an expired Auth.js session before looking up the account", async () => {
    const { authorizeAnnouncements } = await import("../src/lib/authorization");
    const { request } = authClient();
    users.findUnique.mockResolvedValue({ ...user, passwordHash: await hashPassword(password) });
    const { csrfToken } = await (await request("csrf")).json();
    await request("callback/credentials", { ...login, csrfToken });
    expect((await (await request("session")).json()).user).toEqual(user);
    expect(await authorizeAnnouncements("read")).toEqual({ userId: user.id });

    users.findUnique.mockClear();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(Date.now() + 9 * 60 * 60 * 1000);
      expect(await authorizeAnnouncements("read")).toMatchObject({ status: 401 });
      expect(users.findUnique).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("ignores client role changes in both the updated session and the renewed cookie", async () => {
    const { request } = authClient();
    users.findUnique.mockResolvedValue({ ...user, passwordHash: await hashPassword(password) });
    const { csrfToken } = await (await request("csrf")).json();
    await request("callback/credentials", { ...login, csrfToken });
    const response = await request("session", { csrfToken }, {
      role: "ADMIN", user: { ...user, role: "ADMIN" },
    });
    expect(response.status).toBe(200);
    expect((await response.json()).user).toEqual(user);
    expect((await (await request("session")).json()).user).toEqual(user);
  });

  it("signs in a registered employee, enforces CSRF, ignores role and redirect overrides, and signs out", async () => {
    const { request } = authClient();
    expect((await register(account)).status).toBe(201);
    const stored = users.create.mock.calls[0][0].data;
    users.findUnique.mockResolvedValue({ ...stored, id: user.id });
    await request("callback/credentials", login);
    expect(users.findUnique).not.toHaveBeenCalled();

    const { csrfToken } = await (await request("csrf")).json();
    const response = await request("callback/credentials", {
      ...login, csrfToken, role: "ADMIN", callbackUrl: "https://other.test/",
    });
    expect((await response.json()).url).toBe(origin);
    expect(users.findUnique.mock.calls[0][0].where).toEqual({ email: "alex@example.com" });
    const cookie = response.headers.getSetCookie().find((item) => item.includes("session-token"));
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    const session = await (await request("session")).json();
    expect(session).toEqual({ user, expires: expect.any(String) });
    expect(Math.abs(Date.parse(session.expires) - Date.now() - 8 * 3600000)).toBeLessThan(5000);

    await request("signout", {});
    expect((await (await request("session")).json()).user).toEqual(user);
    await request("signout", { csrfToken, callbackUrl: "/login" });
    expect(await (await request("session")).json()).toEqual({});
  });

  it("rejects malformed credentials before lookup and keeps database errors private", async () => {
    const { request } = authClient();
    const { csrfToken } = await (await request("csrf")).json();
    const invalid = await request("callback/credentials", { ...login, email: "bad", csrfToken });
    expect(invalid.status).toBe(401);
    expect(users.findUnique).not.toHaveBeenCalled();

    users.findUnique.mockRejectedValue(new Error("private database detail"));
    const failure = await request("callback/credentials", { ...login, csrfToken });
    expect((await failure.json()).url).toBe(origin + "/api/auth/error?error=SignInUnavailable");
    expect(await (await request("session")).json()).toEqual({});
  });

  it("returns the same failure for unknown accounts and incorrect passwords", async () => {
    const { request } = authClient();
    const { csrfToken } = await (await request("csrf")).json();
    users.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({
      ...user, passwordHash: await hashPassword("Different password"),
    });
    for (let i = 0; i < 2; i++) {
      const response = await request("callback/credentials", { ...login, csrfToken });
      expect(response.status).toBe(401);
      expect((await response.json()).url).toContain("error=CredentialsSignin");
    }
    expect(await (await request("session")).json()).toEqual({});
  });

  it("discards a malformed session", async () => {
    const { request, cookies } = authClient();
    vi.spyOn(console, "error").mockImplementation(() => {});
    cookies.set("__Secure-next-auth.session-token", "invalid");
    expect(await (await request("session")).json()).toEqual({});
    expect(cookies.has("__Secure-next-auth.session-token")).toBe(false);
  });
});
