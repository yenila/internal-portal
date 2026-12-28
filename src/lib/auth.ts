import "server-only";
import type { NextAuthOptions } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authSecret } from "./auth-env";
import { hashPassword, verifyPassword } from "./password";
import { prisma } from "./prisma";
import { isInvalidSession, sessionUser } from "./session";
import { loginSchema, userIdentitySchema } from "./validation";

const maxAge = 8 * 60 * 60;
const authErrors = new Set([
  "JWT_SESSION_ERROR", "SESSION_ERROR", "SIGNOUT_ERROR", "NO_SECRET",
  "INVALID_CALLBACK_URL_ERROR", "CALLBACK_CREDENTIALS_HANDLER_ERROR",
  "CALLBACK_CREDENTIALS_JWT_ERROR", "MISSING_NEXTAUTH_API_ROUTE_ERROR",
  "AUTH_ON_ERROR_PAGE_ERROR", "LOGGER_ERROR",
]);

export const authOptions: NextAuthOptions = {
  secret: authSecret,
  session: { strategy: "jwt", maxAge },
  jwt: { maxAge },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const input = loginSchema.safeParse(credentials);
        if (!input.success) return null;

        const { email, password } = input.data;
        try {
          const user = await prisma.user.findUnique({
            where: { email },
            select: { id: true, name: true, role: true, passwordHash: true },
          });
          if (!user) {
            // Do comparable scrypt work for unknown emails and wrong passwords.
            await hashPassword(password);
            return null;
          }
          if (!(await verifyPassword(password, user.passwordHash))) return null;
          return userIdentitySchema.parse(user);
        } catch {
          // Auth.js can propagate authorize errors into redirect URLs.
          console.error("Auth.js", "SIGN_IN_UNAVAILABLE");
          throw new Error("SignInUnavailable");
        }
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) return { sub: user.id, name: user.name, role: user.role };
      return token;
    },
    session({ session, token }) {
      return { expires: session.expires, user: sessionUser(token) };
    },
    redirect({ url, baseUrl }) {
      const target = URL.parse(url, baseUrl);
      if (target?.origin === baseUrl && ["/login", "/announcements"].includes(target.pathname)) {
        return baseUrl + target.pathname;
      }
      return baseUrl;
    },
  },
  logger: {
    error(code, error) {
      if ((code === "JWT_SESSION_ERROR" || code === "SIGNOUT_ERROR") && isInvalidSession(error)) {
        return;
      }
      console.error("Auth.js", authErrors.has(code) ? code : "AUTH_ERROR");
    },
    warn(code) {
      if (code === "NEXTAUTH_URL" || code === "NO_SECRET" || code === "DEBUG_ENABLED") {
        console.warn("Auth.js", code);
      }
    },
  },
};
