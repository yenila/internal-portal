import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

export function createPrismaClient(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error("DATABASE_URL is required");

  const url = new URL(connectionString);
  // Keep certificate and hostname verification explicit across pg versions.
  url.searchParams.set("sslmode", "verify-full");
  const adapter = new PrismaPg({ connectionString: url.href });
  return new PrismaClient({ adapter });
}
