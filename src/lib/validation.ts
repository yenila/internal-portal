import { z } from "zod";
import { AnnouncementCategory, Role } from "../generated/prisma/enums";

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());

// Role assignment is a separate server-side authorization decision.
export const accountSchema = z.strictObject({
  name: z.string().trim().min(1).max(100).refine((name) => !name.includes("\0")),
  email: emailSchema,
  password: z.string().min(12).max(128),
});

export const userIdentitySchema = z.object({
  id: z.uuid(),
  name: accountSchema.shape.name,
  role: z.enum(Role),
});

// Auth.js includes its own form metadata. Extract only the credentials.
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

export const registrationSchema = accountSchema.extend({
  confirmPassword: z.string().max(128),
  role: z.enum(Role),
  adminAccessCode: z.string().max(256).optional(),
}).refine((data) => data.password === data.confirmPassword, {
  path: ["confirmPassword"],
  message: "Passwords do not match.",
});

function announcementText(label: string, limit: number) {
  const required = `${label} is required.`;
  return z.string({ error: required }).trim().min(1, required)
    .max(limit, `${label} must be at most ${limit} characters.`)
    .refine((text) => !text.includes("\0"), `${label} contains an invalid character.`);
}

export const announcementSchema = z.strictObject({
  title: announcementText("Title", 120),
  message: announcementText("Message", 5000),
  category: z.enum(AnnouncementCategory, { error: "Choose a valid announcement category." }),
}, { error: "Provide only a title, message and category." });
