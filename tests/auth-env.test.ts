import { afterEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it.each([
  ["AUTH_SECRET", undefined],
  ["AUTH_SECRET", "x".repeat(31)],
  ["AUTH_SECRET", " ".repeat(32)],
  ["NEXTAUTH_URL", undefined],
  ["NEXTAUTH_URL", "invalid"],
  ["NEXTAUTH_URL", "http://internal-portal.test"],
  ["NEXTAUTH_URL", "https://internal-portal.test/login"],
] as const)("refuses invalid %s configuration (%#)", async (key, value) => {
  vi.stubEnv("AUTH_SECRET", crypto.randomUUID());
  vi.stubEnv("NEXTAUTH_URL", "https://internal-portal.test");
  vi.stubEnv(key, value);

  await expect(import("../src/lib/auth-env")).rejects.toThrow(key);
});
