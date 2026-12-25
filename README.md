# TeamBoard

TeamBoard is an internal announcements portal built with Next.js 16 and TypeScript. Phase 3 provides the data layer. The starter page remains in place. Sign-in, APIs and the announcement UI are still to come.

## Set up a development database

1. Use Node.js 24 and npm. In Neon, create your own empty PostgreSQL 18 development branch and verify its name in the connection dialog. No local PostgreSQL server is needed.
2. Copy `.env.example` to `.env` in the project root. On PowerShell use `Copy-Item .env.example .env` only if `.env` does not already exist. Copy the two connection strings for the same branch, role and database with TLS enabled.
   - `DATABASE_URL` uses the pooled host (`-pooler`) for application queries and seeding.
   - `DIRECT_URL` uses the direct host for Prisma migrations.
3. From the repository root, run the following commands. Use `npm.cmd` in PowerShell if script execution is restricted.

```sh
npm ci
npm run db:validate
npm run db:migrate
npm run db:status
```

`db:migrate` applies the checked-in SQL with `prisma migrate deploy`. It requires no shadow database. Review the target before applying migrations. Keep the migration history in Git and never commit real environment files or expose these values through `NEXT_PUBLIC_*`.

## Optional demo data

Verify the development branch in Neon. In your local `.env`, set `SEED_DEVELOPMENT_HOST` to the **direct hostname only** for that branch, without a protocol, credentials, port or path. Run `npm run db:seed`, then remove the setting. Never set it on Vercel or use these public demo accounts in production.

For seeding, use matching Neon URLs with the same role and database on port 5432. Only `sslmode=require` or `sslmode=verify-full` and `channel_binding=require` are accepted as optional query parameters. Leave `PGOPTIONS` unset.

| Name | Email | Role |
| --- | --- | --- |
| Maya Ellis | maya@example.com | Admin |
| Theo Silva | theo@example.com | Employee |
| Nina Patel | nina@example.com | Employee |

The development password for all three accounts is `Demo-Board-2026!`. Each password is hashed separately. The seed adds one announcement per category. Stable IDs and insert-only writes preserve existing records on reruns. Conflicting account identities or roles abort the transaction. The script refuses production mode, Vercel and mismatched hosts.

## Design notes

- PostgreSQL enforces normalized, unique emails and the author relationship. A timestamp index supports both chronological sort directions. The initial migration adds an email check alongside Prisma's unique index.
- Prisma 7 uses the PostgreSQL adapter. Server code imports `prisma` from `@/lib/prisma` to reuse the connection pool during development reloads.
- Prisma CLI 7.10.1 pins vulnerable transitive dependencies. The scoped npm overrides use `effect@3.22.6` for [regex denial of service](https://github.com/advisories/GHSA-7589-6fvf-x4pw) and `mysql2@3.27.0` for [SQL injection](https://github.com/advisories/GHSA-f763-mv98-7rv9). Remove each override when an upgraded CLI resolves a patched version on its own and a clean install, audit and Prisma checks pass.
- Zod validates account fields and announcement content. Admin authorization and author identity must come from trusted server logic. Passwords use Node's asynchronous scrypt with a random salt and timing-safe comparison.
- `npm ci` generates the ignored Prisma client via `postinstall`, including on Vercel. Install dev dependencies during the build. Regenerate after schema changes with `npm run db:generate`. Builds never migrate or seed the database.

## Checks

```sh
npm test
npm run lint
npm run typecheck
npm run build
```

Uncached production builds need network access to Google Fonts to download Geist and Geist Mono through `next/font`.

Vitest runs password, validation and seed safeguard tests without connecting to Neon. To verify demo data, run the seed twice on a fresh development branch and check that Neon still shows three users and three announcements, all authored by Maya. Use `npm run dev` to start Next.js locally.
