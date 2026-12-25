import type { Prisma } from "../../../generated/prisma/client";
import { apiError, privateJson, readJsonBody } from "../../../lib/api";
import { authOrigin } from "../../../lib/auth-env";
import { authorizeAnnouncements } from "../../../lib/authorization";
import { prisma } from "../../../lib/prisma";
import { announcementSchema } from "../../../lib/validation";

// Limit request body bytes independently of the title and message character limits.
const maxBytes = 32 * 1024;

const select = {
  id: true,
  title: true,
  message: true,
  category: true,
  createdAt: true,
  author: { select: { name: true } },
} satisfies Prisma.AnnouncementSelect;

type Row = Prisma.AnnouncementGetPayload<{ select: typeof select }>;

function toAnnouncement({ id, title, message, category, createdAt, author }: Row) {
  return {
    id, title, message, category,
    createdAt: createdAt.toISOString(),
    author: { name: author.name },
  };
}

export type Announcement = ReturnType<typeof toAnnouncement>;

export async function GET() {
  const access = await authorizeAnnouncements("read");
  if (access instanceof Response) return access;

  try {
    const rows = await prisma.announcement.findMany({
      select,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    return privateJson({ data: rows.map(toAnnouncement) });
  } catch {
    console.error("Announcement retrieval failed.");
    return apiError(500, "Unable to load announcements.");
  }
}

export async function POST(request: Request) {
  const access = await authorizeAnnouncements("create");
  if (access instanceof Response) return access;

  const body = await readJsonBody(request, authOrigin, maxBytes);
  if (body instanceof Response) return body;

  const input = announcementSchema.safeParse(body.data);
  if (!input.success) {
    const { message, path } = input.error.issues[0];
    return apiError(400, message, typeof path[0] === "string" ? path[0] : undefined);
  }

  try {
    const row = await prisma.announcement.create({
      data: { ...input.data, authorId: access.userId },
      select,
    });
    return privateJson({ data: toAnnouncement(row) }, 201);
  } catch {
    console.error("Announcement creation failed.");
    return apiError(500, "Unable to create the announcement.");
  }
}
