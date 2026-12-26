import type { Prisma } from "../src/generated/prisma/client";
import { createPrismaClient } from "../src/lib/database";
import { hashPassword } from "../src/lib/password";
import { accountSchema, announcementSchema } from "../src/lib/validation";
import { seedDatabaseUrl } from "./seed-destination";

const accounts = [
  {
    id: "ac000000-0000-4000-8000-000000000001",
    name: "Maya Ellis",
    email: "maya@example.com",
    role: "ADMIN",
  },
  {
    id: "ac000000-0000-4000-8000-000000000002",
    name: "Theo Silva",
    email: "theo@example.com",
    role: "EMPLOYEE",
  },
  {
    id: "ac000000-0000-4000-8000-000000000003",
    name: "Nina Patel",
    email: "nina@example.com",
    role: "EMPLOYEE",
  },
] as const;

const announcements = [
  {
    id: "ad000000-0000-4000-8000-000000000001",
    title: "Timesheets due Friday",
    message: "Please submit your timesheets by Friday at noon so payroll can be processed on time.",
    category: "ACTION_REQUIRED",
  },
  {
    id: "ad000000-0000-4000-8000-000000000002",
    title: "Office Wi-Fi maintenance",
    message: "IT will carry out scheduled network maintenance on Saturday from 8 AM to 10 AM.",
    category: "TEAM_UPDATE",
  },
];

async function seed() {
  const databaseUrl = seedDatabaseUrl(process.env);
  if (!databaseUrl) {
    console.error("Seed refused. Check the local development host and both database URLs.");
    process.exitCode = 1;
    return;
  }

  const users: Prisma.UserCreateManyInput[] = [];
  for (const { id, role, name, email } of accounts) {
    const input = accountSchema.parse({ name, email, password: "Demo-Board-2026!" });
    users.push({
      id,
      role,
      name: input.name,
      email: input.email,
      passwordHash: await hashPassword(input.password),
    });
  }

  const prisma = createPrismaClient(databaseUrl);
  try {
    await prisma.$transaction(async (tx) => {
      await tx.user.createMany({ data: users, skipDuplicates: true });

      // A pre-existing email or changed role must never become a demo identity.
      const matching = await tx.user.count({
        where: { OR: accounts.map(({ id, email, role }) => ({ id, email, role })) },
      });
      if (matching !== accounts.length) throw new Error("Demo account conflict");

      await tx.announcement.createMany({
        data: announcements.map(({ id, ...content }) => ({
          id,
          ...announcementSchema.parse(content),
          authorId: accounts[0].id,
        })),
        skipDuplicates: true,
      });
    });
    console.log("Demo seed complete.");
  } finally {
    await prisma.$disconnect();
  }
}

seed().catch(() => {
  console.error("Seed failed. Check connectivity, migration status and demo account conflicts.");
  process.exitCode = 1;
});
