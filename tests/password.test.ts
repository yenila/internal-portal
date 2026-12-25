import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "../src/lib/password";

describe("scrypt passwords", () => {
  const password = " spaces matter ";

  it("verifies the original password and rejects a changed one", async () => {
    const hash = await hashPassword(password);
    expect(hash).not.toContain(password);
    expect(await verifyPassword(password, hash)).toBe(true);
    expect(await verifyPassword(password.trim(), hash)).toBe(false);
  });

  it("uses independent salts for identical passwords", async () => {
    const first = await hashPassword(password);
    const second = await hashPassword(password);
    expect(first.split("$")[4]).not.toBe(second.split("$")[4]);
  });

  it("rejects malformed hashes without accepting arbitrary cost parameters", async () => {
    const hash = await hashPassword(password);
    for (const invalid of [
      "",
      "plaintext",
      hash.slice(0, -1),
      hash + "$extra",
      hash.replace("131072", "2147483648"),
      hash.replace("scrypt", "unknown"),
      hash.slice(0, -1) + "z",
    ]) {
      expect(await verifyPassword(password, invalid)).toBe(false);
    }
  });
});
