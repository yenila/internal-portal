import "server-only";
import type { NextAuthOptions } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";
import { Role } from "../generated/prisma/enums";
import { authSecret } from "./auth-env";
import { hashPassword, verifyPassword } from "./password";
import { prisma } from "./prisma";
import { accountSchema, loginSchema } from "./validation";

const maxAge = 8 * 60 * 60;
const identity = z.object({
  id: z.uuid(),
  name: accountSchema.shape.name,
  role: z.enum(Role),
});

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
          return identity.parse(user);
        } catch {
          // Auth.js can propagate authorize errors into redirect URLs.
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
      const user = identity.parse({ id: token.sub, name: token.name, role: token.role });
      return { expires: session.expires, user };
    },
    redirect({ url, baseUrl }) {
      const target = URL.parse(url, baseUrl);
      if (target?.origin === baseUrl && target.pathname === "/login") return baseUrl + "/login";
      return baseUrl;
    },
  },
  logger: {
    error(code) {
      console.error("Auth.js", code);
    },
  },
};
