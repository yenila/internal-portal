import "server-only";
import { getServerSession } from "next-auth";
import { cache } from "react";
import { authOptions } from "./auth";
import { prisma } from "./prisma";
import { userIdentitySchema } from "./validation";

// React deduplicates calls within a server render, never across requests.
export const getCurrentUser = cache(async () => {
  const session = await getServerSession(authOptions);
  const id = userIdentitySchema.shape.id.safeParse(session?.user?.id);
  if (!id.success) return null;

  const account = await prisma.user.findUnique({
    where: { id: id.data },
    select: { id: true, name: true, role: true },
  });
  if (!account) return null;

  const user = userIdentitySchema.safeParse(account);
  if (!user.success || user.data.id !== id.data) {
    throw new Error("Invalid account identity.");
  }

  return { ...user.data, canCreateAnnouncements: user.data.role === "ADMIN" };
});

function deny(status: 401 | 403 | 500, error: string) {
  return Response.json({ error }, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function authorizeAnnouncements(action: "read" | "create") {
  try {
    const user = await getCurrentUser();
    if (!user) return deny(401, "Sign in to continue.");

    if (action === "read" || (action === "create" && user.canCreateAnnouncements)) {
      return { userId: user.id };
    }
    return deny(403, "You do not have permission to perform this action.");
  } catch {
    return deny(500, "Unable to verify access.");
  }
}
