import type { Prisma } from "../../../generated/prisma/client";
import { apiError, privateJson } from "../../../lib/api";
import { getCurrentUser } from "../../../lib/authorization";
import { prisma } from "../../../lib/prisma";

const select = { id: true, name: true, role: true } satisfies Prisma.UserSelect;
export type TeamMember = Prisma.UserGetPayload<{ select: typeof select }>;

export async function GET() {
  try {
    if (!await getCurrentUser()) return apiError(401, "Sign in to continue.");

    const members = await prisma.user.findMany({ select });
    const alphabet = new Intl.Collator("en", { sensitivity: "base" });
    members.sort((a, b) => alphabet.compare(a.name, b.name) || a.id.localeCompare(b.id));
    return privateJson({ data: members });
  } catch {
    console.error("Team lookup failed.");
    return apiError(500, "Unable to load team members.");
  }
}
