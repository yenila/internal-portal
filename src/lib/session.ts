import type { JWT } from "next-auth/jwt";
import { userIdentitySchema } from "./validation";

class InvalidSessionIdentity extends Error {}

export function sessionUser(token: JWT) {
  const user = userIdentitySchema.safeParse({ id: token.sub, name: token.name, role: token.role });
  if (!user.success) throw new InvalidSessionIdentity();
  return user.data;
}

// NextAuth v4 reports decode, callback and other failures under the same code.
const rejectedTokenCodes = new Set([
  "ERR_JWE_INVALID",
  "ERR_JWE_DECRYPTION_FAILED",
  "ERR_JWT_INVALID",
  "ERR_JWT_EXPIRED",
  "ERR_JWT_CLAIM_VALIDATION_FAILED",
  "ERR_JOSE_NOT_SUPPORTED",
  "ERR_JOSE_ALG_NOT_ALLOWED",
]);

export function isInvalidSession(error: unknown) {
  return error instanceof InvalidSessionIdentity ||
    (error instanceof Error && "code" in error && typeof error.code === "string" &&
      rejectedTokenCodes.has(error.code));
}
