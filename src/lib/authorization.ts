import "server-only";
import { getServerSession } from "next-auth";
import { cache } from "react";
import { apiError } from "./api";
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

export async function authorizeAnnouncements(action: "read" | "create") {
  try {
    const user = await getCurrentUser();
    if (!user) return apiError(401, "Sign in to continue.");

    if (action === "read" || (action === "create" && user.canCreateAnnouncements)) {
      return { userId: user.id };
    }
    return apiError(403, "You do not have permission to perform this action.");
  } catch {
    console.error("Announcement authorization failed.", action);
    return apiError(500, "Unable to verify access.");
  }
}
