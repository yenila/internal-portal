import { createRequire } from "node:module";
import { NextRequest } from "next/server";
import NextAuth from "next-auth";
import { encode } from "next-auth/jwt";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "../src/generated/prisma/client";
import { hashPassword, verifyPassword } from "../src/lib/password";

const users = vi.hoisted(() => ({ create: vi.fn(), findUnique: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("../src/lib/prisma", () => ({ prisma: { user: users } }));

const origin = "https://internal-portal.test";
const secret = crypto.randomUUID();
vi.stubEnv("NEXTAUTH_URL", origin);
vi.stubEnv("AUTH_SECRET", secret);
const { authOptions } = await import("../src/lib/auth");
const { proxy, config } = await import("../src/proxy");
const authRoute = await import("../src/app/api/auth/[...nextauth]/route");
const { authorizeAnnouncements } = await import("../src/lib/authorization");
const { POST } = await import("../src/app/api/register/route");
const { default: LoginPage } = await import("../src/app/login/page");
const { default: TeamPage } = await import("../src/app/team/page");
const { GET: getTeam } = await import("../src/app/api/team/route");
const sessionCookie = "__Secure-next-auth.session-token";

afterEach(() => {
  vi.stubEnv("ALLOW_DEMO_ADMIN_SIGNUP", undefined);
  vi.restoreAllMocks();
  vi.resetAllMocks();
});
afterAll(() => vi.unstubAllEnvs());

const password = " 123456 ";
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
  it.each([7, 129])("rejects a %i-character password before creating a user", async (length) => {
    const value = "a".repeat(length);
    const response = await register({ ...account, password: value, confirmPassword: value });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Use 8 to 128 characters for your password." });
    expect(users.create).not.toHaveBeenCalled();
  });

  it.each([
    { role: "EMPLOYEE", setting: undefined },
    { role: "EMPLOYEE", setting: "false" },
    { role: "EMPLOYEE", setting: "true" },
    { role: "ADMIN", setting: "true" },
  ])("creates a $role with only a password hash when demo signup is $setting", async ({ role, setting }) => {
    vi.stubEnv("ALLOW_DEMO_ADMIN_SIGNUP", setting);
    const response = await register({ ...account, role });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ registered: true });
    const { data } = users.create.mock.calls[0][0];
    expect(data).toEqual({
      name: "Alex", email: "alex@example.com", role, passwordHash: expect.any(String),
    });
    expect(await verifyPassword(password, data.passwordHash)).toBe(true);
  });

  it.each([undefined, "false", "", "TRUE", "1", " true "])(
    "rejects direct Admin signup unless explicitly enabled (%#)",
    async (setting) => {
      vi.stubEnv("ALLOW_DEMO_ADMIN_SIGNUP", setting);
      const response = await register({ ...account, role: "ADMIN" });
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: "Admin registration is disabled." });
      expect(users.create).not.toHaveBeenCalled();
    },
  );

  it("rejects attempts to enable demo registration in the request body", async () => {
    vi.stubEnv("ALLOW_DEMO_ADMIN_SIGNUP", "false");
    const response = await register({ ...account, role: "ADMIN", allowAdmin: true });
    expect(response.status).toBe(400);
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
    { role: { value: "ADMIN" } }, { passwordHash: "injected" }, { isAdmin: true },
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
function authClient(options = authOptions) {
  const handler = options === authOptions ? authRoute : { GET: NextAuth(options), POST: NextAuth(options) };
  const context = createRequire(import.meta.url)("next/headers");
  const cookies = new Map<string, string>();
  const headers = vi.spyOn(context, "headers");
  const jar = vi.spyOn(context, "cookies");

  function receive(response: Response) {
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(";")[0];
      const [name, value] = pair.split("=");
      if (value) cookies.set(name, decodeURIComponent(value));
      else cookies.delete(name);
    }
  }

  async function visit(path: string) {
    const req = new NextRequest(origin + path);
    for (const [key, value] of cookies) req.cookies.set(key, value);
    const response = await proxy(req);
    receive(response);
    return response;
  }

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
    const handle = data ? handler.POST : handler.GET;
    const response: Response = await handle(req, {
      params: Promise.resolve({ nextauth: path.split("/") }),
    });
    receive(response);
    return response;
  }

  return { request, cookies, visit };
}

describe("Auth.js credentials and sessions", () => {
  const user = { id: crypto.randomUUID(), name: "Alex", role: "EMPLOYEE" };
  const login = { email: account.email, password };

  it("ignores browser diagnostic beacons even when they claim a trusted server event", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { request } = authClient();
    for (const level of ["error", "warn", "debug"]) {
      const response = await request("_log", { level, code: "JWT_SESSION_ERROR", message: "private" });
      expect(response.status).toBe(204);
    }
    expect(error).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it("bounds server diagnostic codes and never prints metadata or unknown identifiers", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const logger = authOptions.logger!;
    logger.error!("SIGNOUT_ERROR", new Error("private signout details"));
    logger.error!("private\n" + "x".repeat(500), { error: new Error("private"), body: "private" });
    logger.warn!("NO_SECRET");
    expect(error.mock.calls).toEqual([["Auth.js", "SIGNOUT_ERROR"], ["Auth.js", "AUTH_ERROR"]]);
    expect(warn).toHaveBeenCalledExactlyOnceWith("Auth.js", "NO_SECRET");
  });

  it("matches session-reading pages and APIs while leaving NextAuth and assets alone", async () => {
    const { unstable_doesMiddlewareMatch: matches } = await import("next/experimental/testing/server");
    for (const url of ["/", "/register", "/login", "/announcements", "/team", "/api/team", "/api/announcements"]) {
      expect(matches({ config, url }), url).toBe(true);
    }
    for (const url of ["/api/auth/session", "/api/auth/callback/credentials", "/_next/static/example.js"]) {
      expect(matches({ config, url }), url).toBe(false);
    }
  });

  it("denies an expired Auth.js session before looking up the account", async () => {
    const { request } = authClient();
    users.findUnique.mockResolvedValue({ ...user, passwordHash: await hashPassword(password) });
    const { csrfToken } = await (await request("csrf")).json();
    await request("callback/credentials", { ...login, csrfToken });
    expect((await (await request("session")).json()).user).toEqual(user);
    expect(await authorizeAnnouncements("read")).toEqual({ userId: user.id });

    users.findUnique.mockClear();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(Date.now() + 9 * 60 * 60 * 1000);
      expect(await authorizeAnnouncements("read")).toMatchObject({ status: 401 });
      expect(users.findUnique).not.toHaveBeenCalled();
      expect(log).not.toHaveBeenCalled();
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

    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    users.findUnique.mockRejectedValue(new Error("private database detail"));
    const failure = await request("callback/credentials", { ...login, csrfToken });
    expect(log).toHaveBeenCalledExactlyOnceWith("Auth.js", "SIGN_IN_UNAVAILABLE");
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

  const claims = { sub: user.id, name: user.name, role: "EMPLOYEE" as const };

  it("leaves a missing session alone, including on login", async () => {
    const { request, visit } = authClient();
    const response = await visit("/login");
    expect(response.headers.has("set-cookie")).toBe(false);
    expect(response.headers.has("location")).toBe(false);
    expect(await (await request("session")).json()).toEqual({});
    expect(users.findUnique).not.toHaveBeenCalled();
  });

  const rejectedSessions: [string, () => string | Promise<string>][] = [
    ["malformed", () => "invalid"],
    ["expired", () => encode({ secret, token: claims, maxAge: -60 })],
    ["different secret", () => encode({ secret: crypto.randomUUID(), token: claims })],
    ["incompatible identity", () => encode({ secret, token: { sub: user.id } })],
  ];

  it.each(rejectedSessions)("rejects a %s cookie in both server reads and NextAuth routes", async (_, issue) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { request, cookies } = authClient();
    const value = await issue();
    cookies.set(sessionCookie, value);
    await request("csrf"); // Set up a server request with the original cookie.
    await expect(TeamPage()).rejects.toMatchObject({ digest: expect.stringContaining(";/login;") });
    expect((await LoginPage()).props.mode).toBe("login");
    expect((await getTeam()).status).toBe(401);
    expect(await authorizeAnnouncements("create")).toMatchObject({ status: 401 });
    expect(users.findUnique).not.toHaveBeenCalled();

    const req = new NextRequest(origin + "/login");
    req.cookies.set(sessionCookie, value);
    const response = await proxy(req);
    expect(response.headers.has("location")).toBe(false);
    expect(response.cookies.get(sessionCookie)).toMatchObject({
      value: "", maxAge: 0, secure: true, httpOnly: true, sameSite: "lax", path: "/",
    });
    expect(req.cookies.has(sessionCookie)).toBe(false);

    expect(await (await request("session")).json()).toEqual({});
    expect(cookies.has(sessionCookie)).toBe(false);
    expect(log).not.toHaveBeenCalled();
  });

  it("clears only invalid chunks and allows login, database role checks and logout", async () => {
    const { request, cookies, visit } = authClient();
    cookies.set(sessionCookie + ".0", "invalid");
    cookies.set(sessionCookie + ".1", "chunks");
    cookies.set("preference", "keep");
    const response = await visit("/api/announcements");
    expect(response.cookies.getAll().map(c => [c.name, c.maxAge])).toEqual([
      [sessionCookie + ".0", 0], [sessionCookie + ".1", 0],
    ]);
    expect([...cookies.keys()]).toEqual(["preference"]);

    users.findUnique.mockResolvedValue({ ...user, passwordHash: await hashPassword(password) });
    const { csrfToken } = await (await request("csrf")).json();
    await request("callback/credentials", { ...login, csrfToken });
    expect((await (await request("session")).json()).user).toEqual(user);
    expect((await visit("/announcements")).headers.has("set-cookie")).toBe(false);
    expect(await authorizeAnnouncements("create")).toMatchObject({ status: 403 });
    users.findUnique.mockResolvedValue({ ...user, role: "ADMIN" });
    expect(await authorizeAnnouncements("create")).toEqual({ userId: user.id });
    await request("signout", { csrfToken, callbackUrl: "/login" });
    expect(cookies.has(sessionCookie)).toBe(false);
    expect(await (await request("session")).json()).toEqual({});
  });

  it("keeps valid session chunks even when they arrive out of order", async () => {
    const { request, cookies, visit } = authClient();
    const token = await encode({ secret, token: claims });
    cookies.set(sessionCookie + ".1", token.slice(100));
    cookies.set(sessionCookie + ".0", token.slice(0, 100));
    expect((await visit("/team")).headers.has("set-cookie")).toBe(false);
    expect((await (await request("session")).json()).user).toEqual(user);
  });

  it("allows sign-out with a stale cookie and valid CSRF token", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { request, cookies } = authClient();
    const { csrfToken } = await (await request("csrf")).json();
    cookies.set(sessionCookie, "invalid");
    const response = await request("signout", { csrfToken, callbackUrl: "/login" });
    expect((await response.json()).url).toBe(origin + "/login");
    expect(cookies.has(sessionCookie)).toBe(false);
    expect(log).not.toHaveBeenCalled();
  });

  it("still reports unexpected session failures without logging error details", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { request, cookies } = authClient({
      ...authOptions,
      callbacks: {
        ...authOptions.callbacks,
        session() { throw new Error("private callback detail"); },
      },
    });
    cookies.set(sessionCookie, await encode({ secret, token: claims }));
    expect(await (await request("session")).json()).toEqual({});
    expect(log).toHaveBeenCalledExactlyOnceWith("Auth.js", "JWT_SESSION_ERROR");
  });
});
