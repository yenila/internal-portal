import { z } from "zod";
import { AnnouncementCategory } from "../generated/prisma/enums";

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());

// Role assignment is a separate server-side authorization decision.
export const accountSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  email: emailSchema,
  password: z.string().min(12).max(128),
});

export const announcementSchema = z.strictObject({
  title: z.string().trim().min(1).max(120),
  message: z.string().trim().min(1).max(5000),
  category: z.enum(AnnouncementCategory),
});
