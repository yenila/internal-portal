import { describe, expect, it } from "vitest";
import { accountSchema, announcementSchema, emailSchema } from "../src/lib/validation";

describe("account validation", () => {
  const account = {
    name: " Alex ",
    email: " Alex+Team@Example.COM ",
    password: " 0123456789 ",
  };

  it("normalizes email and name while preserving password whitespace", () => {
    expect(accountSchema.parse(account)).toEqual({
      name: "Alex",
      email: "alex+team@example.com",
      password: account.password,
    });
  });

  it("accepts the maximum lengths", () => {
    expect(accountSchema.safeParse({
      name: "n".repeat(100),
      email: "a".repeat(242) + "@example.com",
      password: "p".repeat(128),
    }).success).toBe(true);
  });

  it.each(["", "invalid", "a b@example.com", "a".repeat(243) + "@example.com"])(
    "rejects invalid or oversized email addresses (%#)",
    (email) => expect(emailSchema.safeParse(email).success).toBe(false),
  );

  it.each([
    { name: " " },
    { name: "n".repeat(101) },
    { password: "p".repeat(11) },
    { password: "p".repeat(129) },
    { role: "ADMIN" },
  ])("rejects invalid fields and untrusted role assignment (%#)", (fields) => {
    expect(accountSchema.safeParse({ ...account, ...fields }).success).toBe(false);
  });
});

describe("announcement validation", () => {
  const post = { title: " Notice ", message: " Update ", category: "TEAM_UPDATE" };

  it("trims content and accepts all categories at the length limits", () => {
    expect(announcementSchema.parse(post)).toEqual({ ...post, title: "Notice", message: "Update" });
    for (const category of ["ACTION_REQUIRED", "TEAM_UPDATE", "EVENT_REMINDER"]) {
      expect(announcementSchema.safeParse({
        title: "t".repeat(120),
        message: "m".repeat(5000),
        category,
      }).success).toBe(true);
    }
  });

  it.each([
    { title: " " },
    { title: "t".repeat(121) },
    { message: "\n" },
    { message: "m".repeat(5001) },
    { category: "OTHER" },
    { authorId: "untrusted" },
  ])("rejects invalid content and supplied authors (%#)", (fields) => {
    expect(announcementSchema.safeParse({ ...post, ...fields }).success).toBe(false);
  });
});
