function parseSeedUrl(value: string | undefined) {
  const url = URL.parse(value ?? "");
  if (
    !url ||
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !url.username ||
    !url.password ||
    url.hash ||
    !/^\/[a-zA-Z0-9_.-]+$/.test(url.pathname) ||
    (url.port && url.port !== "5432")
  ) {
    return null;
  }

  // pg accepts query parameters that can override the URL's destination.
  const params = url.searchParams;
  for (const [key, value] of params) {
    if (params.getAll(key).length !== 1) return null;
    if (key === "sslmode" && ["require", "verify-full"].includes(value)) continue;
    if (key === "channel_binding" && value === "require") continue;
    return null;
  }

  // An omitted port would otherwise inherit PGPORT.
  url.port = "5432";
  return url;
}

export function seedDatabaseUrl(env: Record<string, string | undefined>) {
  const host = env.SEED_DEVELOPMENT_HOST;
  if (
    !host ||
    env.NODE_ENV === "production" ||
    env.VERCEL ||
    env.PGOPTIONS ||
    !/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.neon\.tech$/.test(host) ||
    host.split(".")[0].endsWith("-pooler")
  ) {
    return null;
  }

  const direct = parseSeedUrl(env.DIRECT_URL);
  const pooled = parseSeedUrl(env.DATABASE_URL);
  if (
    direct?.hostname !== host ||
    pooled?.hostname !== host.replace(".", "-pooler.") ||
    direct.pathname !== pooled.pathname ||
    direct.username !== pooled.username
  ) {
    return null;
  }

  return pooled.href;
}
