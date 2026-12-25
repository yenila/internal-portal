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
    title: "Confirm your emergency contact",
    message: "Please review your emergency contact in the HR portal by Friday. Contact People Operations if you need help updating it.",
    category: "ACTION_REQUIRED",
  },
  {
    id: "ad000000-0000-4000-8000-000000000002",
    title: "Support handover notes have moved",
    message: "The team handbook now has a Support section. You’ll find the shift checklist and escalation contacts there.",
    category: "TEAM_UPDATE",
  },
  {
    id: "ad000000-0000-4000-8000-000000000003",
    title: "Thursday lunch and learn",
    message: "Join the design team at noon in the library for a walkthrough of keyboard navigation. A video link is in the calendar invite.",
    category: "EVENT_REMINDER",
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
        data: announcements.map(({ id, ...content }, index) => ({
          id,
          ...announcementSchema.parse(content),
          authorId: accounts[0].id,
          createdAt: new Date(Date.now() - index * 86_400_000),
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
