import { afterEach, expect, it, vi } from "vitest";
import type { Prisma } from "../src/generated/prisma/client";

const { insertUsers, insertPosts, countUsers, disconnect } = vi.hoisted(() => ({
  insertUsers: vi.fn(),
  insertPosts: vi.fn(),
  countUsers: vi.fn(),
  disconnect: vi.fn(),
}));

vi.mock("../src/lib/password", () => ({ hashPassword: async () => "test-hash" }));
vi.mock("../prisma/seed-destination", () => ({ seedDatabaseUrl: () => "isolated" }));
vi.mock("../src/lib/database", () => ({
  createPrismaClient: () => ({
    $transaction: (run: (tx: unknown) => Promise<void>) => run({
      user: { createMany: insertUsers, count: countUsers },
      announcement: { createMany: insertPosts },
    }),
    $disconnect: disconnect,
  }),
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

it("uses stable insert-only fixtures for two announcements without overriding database timestamps", async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  countUsers.mockResolvedValue(3);
  for (let run = 1; run <= 2; run++) {
    vi.resetModules();
    await import("../prisma/seed");
    await vi.waitFor(() => expect(disconnect).toHaveBeenCalledTimes(run));
  }
  const users = insertUsers.mock.calls[0][0];
  expect(users.skipDuplicates).toBe(true);
  const admin = users.data.find((user: Prisma.UserCreateManyInput) => user.role === "ADMIN");
  const { data, skipDuplicates } = insertPosts.mock.calls[0][0];
  expect(skipDuplicates).toBe(true);
  expect(data).toEqual([
    { title: "Timesheets due Friday", category: "ACTION_REQUIRED", authorId: admin.id, id: expect.any(String), message: expect.any(String) },
    { title: "Office Wi-Fi maintenance", category: "TEAM_UPDATE", authorId: admin.id, id: expect.any(String), message: expect.any(String) },
  ]);
  expect(data[0].id).not.toBe(data[1].id);
  expect(insertPosts.mock.calls[1]).toEqual(insertPosts.mock.calls[0]);
});
