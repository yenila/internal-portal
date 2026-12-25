import { timingSafeEqual } from "node:crypto";
import { Prisma } from "../../../generated/prisma/client";
import { apiError, privateJson, readJsonBody } from "../../../lib/api";
import { authOrigin, authSecret } from "../../../lib/auth-env";
import { hashPassword } from "../../../lib/password";
import { prisma } from "../../../lib/prisma";
import { registrationSchema } from "../../../lib/validation";

export async function POST(request: Request) {
  const body = await readJsonBody(request, authOrigin, 8 * 1024);
  if (body instanceof Response) return body;

  const result = registrationSchema.safeParse(body.data);
  if (!result.success) {
    const field = result.error.issues[0].path[0];
    if (field === "confirmPassword") return apiError(400, "Passwords do not match.");
    if (field === "password") return apiError(400, "Use 12 to 128 characters for your password.");
    return apiError(400, "Check your name, email address and account details.");
  }

  const { name, email, password, role, adminAccessCode } = result.data;
  if (role === "ADMIN") {
    const code = process.env.ADMIN_ACCESS_CODE;
    if (!code || code.trim().length < 32 || code === authSecret) {
      return apiError(503, "Admin registration is unavailable.");
    }
    const expected = Buffer.from(code);
    const submitted = Buffer.from(adminAccessCode ?? "");
    if (expected.length !== submitted.length || !timingSafeEqual(expected, submitted)) {
      return apiError(403, "A valid admin access code is required.");
    }
  }

  try {
    await prisma.user.create({
      data: { name, email, role, passwordHash: await hashPassword(password) },
      select: { id: true },
    });
    return privateJson({ registered: true }, 201);
  } catch (cause) {
    if (cause instanceof Prisma.PrismaClientKnownRequestError && cause.code === "P2002") {
      return apiError(409, "Unable to register this email. Try signing in.");
    }
    console.error("Account registration failed.");
    return apiError(500, "Registration is temporarily unavailable.");
  }
}
