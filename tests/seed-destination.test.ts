import { describe, expect, it } from "vitest";
import { seedDatabaseUrl } from "../prisma/seed-destination";

const host = "ep-demo.region.aws.neon.tech";
const pooledHost = "ep-demo-pooler.region.aws.neon.tech";
const direct = `postgresql://demo:fixture@${host}/portal?sslmode=require&channel_binding=require`;
const pooled = direct.replace(host, pooledHost);
const development = {
  NODE_ENV: "development",
  SEED_DEVELOPMENT_HOST: host,
  DIRECT_URL: direct,
  DATABASE_URL: pooled,
};

describe("development seed destination", () => {
  it("returns the confirmed pooled URL with an explicit PostgreSQL port", () => {
    expect(seedDatabaseUrl({ ...development, PGPORT: "5555" })).toBe(
      pooled.replace(pooledHost, `${pooledHost}:5432`),
    );
  });

  it.each([
    { SEED_DEVELOPMENT_HOST: undefined },
    { SEED_DEVELOPMENT_HOST: "ep-other.region.aws.neon.tech" },
    { NODE_ENV: "production" },
    { VERCEL: "1" },
    { PGOPTIONS: "-c search_path=other" },
    { DIRECT_URL: undefined },
    { DIRECT_URL: direct.replace(host, pooledHost) },
    { DATABASE_URL: "invalid" },
    { DATABASE_URL: pooled.replace("ep-demo", "ep-other") },
    { DATABASE_URL: pooled.replace("/portal", "/other") },
    { DATABASE_URL: pooled.replace("demo:", "other:") },
    { DATABASE_URL: pooled.replace("/portal", "/") },
    { DATABASE_URL: pooled.replace("/portal", ":5555/portal") },
    { DATABASE_URL: pooled.replace("postgresql:", "https:") },
    { DATABASE_URL: pooled.replace("sslmode=require", "sslmode=disable") },
  ])("refuses unsafe or mismatched configuration (%#)", (changes) => {
    expect(seedDatabaseUrl({ ...development, ...changes })).toBeNull();
  });

  it.each([
    "host=other",
    "%68ost=other",
    "port=5432",
    "database=other",
    "user=other",
    "options=other",
    "connectionString=other",
    "sslmode=require",
    "channel_binding=disable",
  ])("rejects ambiguous parameters on either connection (%s)", (param) => {
    for (const key of ["DIRECT_URL", "DATABASE_URL"] as const) {
      expect(seedDatabaseUrl({
        ...development,
        [key]: `${development[key]}&${param}`,
      })).toBeNull();
    }
  });
});
