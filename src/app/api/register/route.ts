import { timingSafeEqual } from "node:crypto";
import { Prisma } from "../../../generated/prisma/client";
import { authOrigin, authSecret } from "../../../lib/auth-env";
import { hashPassword } from "../../../lib/password";
import { prisma } from "../../../lib/prisma";
import { registrationSchema } from "../../../lib/validation";

const maxBytes = 8 * 1024;

function error(status: number, message: string) {
  return Response.json({ error: message }, { status });
}

async function readRegistration(request: Request) {
  const tooLarge = () => error(413, "Registration details are too large.");
  if (Number(request.headers.get("content-length")) > maxBytes) return tooLarge();

  const reader = request.body?.getReader();
  if (!reader) return error(400, "Missing registration details.");

  const bytes = new Uint8Array(maxBytes);
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.length > maxBytes) {
        await reader.cancel();
        return tooLarge();
      }
      bytes.set(value, size);
      size += value.length;
    }
    const json = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size));
    const result = registrationSchema.safeParse(JSON.parse(json));
    if (result.success) return result.data;
    const field = result.error.issues[0].path[0];
    if (field === "confirmPassword") return error(400, "Passwords do not match.");
    if (field === "password") return error(400, "Use 12 to 128 characters for your password.");
    return error(400, "Check your name, email address and account details.");
  } catch {
    return error(400, "Invalid registration request.");
  }
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== authOrigin) {
    return error(403, "Registration must be submitted from TeamBoard.");
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return error(415, "Expected a JSON request.");
  }

  const input = await readRegistration(request);
  if (input instanceof Response) return input;

  const { name, email, password, role, adminAccessCode } = input;
  if (role === "ADMIN") {
    const code = process.env.ADMIN_ACCESS_CODE;
    if (!code || code.trim().length < 32 || code === authSecret) {
      return error(503, "Admin registration is unavailable.");
    }
    const expected = Buffer.from(code);
    const submitted = Buffer.from(adminAccessCode ?? "");
    if (expected.length !== submitted.length || !timingSafeEqual(expected, submitted)) {
      return error(403, "A valid admin access code is required.");
    }
  }

  try {
    await prisma.user.create({
      data: { name, email, role, passwordHash: await hashPassword(password) },
      select: { id: true },
    });
    return Response.json({ registered: true }, { status: 201 });
  } catch (cause) {
    if (cause instanceof Prisma.PrismaClientKnownRequestError && cause.code === "P2002") {
      return error(409, "Unable to register this email. Try signing in.");
    }
    return error(500, "Registration is temporarily unavailable.");
  }
}
