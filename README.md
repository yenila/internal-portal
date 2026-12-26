# Internal Portal

Internal Portal is a workplace announcements app built with Next.js 16 App Router, React 19 and TypeScript. Employees and Admins can read and search announcements. Admins can publish them. PostgreSQL on Neon stores users and announcements through Prisma.

## Set up a development database

1. Use Node.js 24 (24.15.0 or newer for jsdom) and npm. In Neon, create your own empty PostgreSQL 18 development branch and verify its name in the connection dialog. No local PostgreSQL server is needed.
2. Copy `.env.example` to `.env` in the project root. On PowerShell use `Copy-Item .env.example .env` only if `.env` does not already exist. Copy the two connection strings for the same branch, role and database with TLS enabled.
   - `DATABASE_URL` uses the pooled host (`-pooler`) for application queries and seeding.
   - `DIRECT_URL` uses the direct host for Prisma migrations.
3. Set the authentication variables in the same ignored `.env` before building or running the app.
   - `NEXTAUTH_URL` is the exact site origin, normally `http://localhost:3000`. Use the same address in your browser. Set the canonical HTTPS origin for a deployment.
   - `AUTH_SECRET` protects Auth.js sessions. Generate a random value of at least 32 characters.
   - `ALLOW_DEMO_ADMIN_SIGNUP` is optional and defaults to `false`. Leave it disabled outside isolated assessment demos.
4. From the repository root, run the following commands. Use `npm.cmd` in PowerShell if script execution is restricted.

```sh
npm ci
npm run db:validate
npm run db:migrate
npm run db:status
npm run dev -- --hostname localhost
```

`db:migrate` applies the checked-in SQL with `prisma migrate deploy`. It requires no shadow database. Review the target before applying migrations. Keep the migration history in Git and never commit real environment files or expose these values through `NEXT_PUBLIC_*`.

## Try authentication

Open `/register` to create an Employee account. Admin signup is disabled by default. The registration API rejects direct Admin requests with HTTP 403 when disabled, even if someone changes the form.

**Isolated assessment demo only.** To demonstrate both roles using fictional data, set `ALLOW_DEMO_ADMIN_SIGNUP=true` in the ignored local `.env` and restart the server. Only the exact value `true` enables the role selector and allows anyone who can register to become an Admin. Never enable it on a public or production instance. Disabling it later prevents new Admin signups and leaves existing roles unchanged. The seeded accounts below also work with the flag off.

Sign in at `/login` and verify the name and role on `/announcements`. While signed in, visiting `/`, `/login` or `/register` redirects there. Sign out and revisit `/announcements` or `/` to verify the redirect to `/login`.

Passwords must be 8–128 characters. Spaces are preserved and confirmation must match exactly. The eight-character minimum is a usability choice for this assessment demo. Review the password policy before public deployment.

The JSON endpoint `POST /api/register` requires the configured origin and limits the body to 8 KiB. The database enforces email uniqueness even for concurrent submissions. Auth.js Credentials verifies passwords against Prisma. Auth.js handles CSRF protection, cookies and encrypted JWT sessions without session tables or a database adapter.

## Authorization

Authentication identifies the signed-in user. Authorization determines what that account can do now. Server pages use `getCurrentUser()` in `src/lib/authorization.ts` to verify the NextAuth session and look up the user by ID in PostgreSQL. Only the current database role grants access. React shares the lookup within a server render, never between requests.

| Account | View announcements and Team | Create announcements |
| --- | --- | --- |
| Guest | No | No |
| Employee | Yes | No |
| Admin | Yes | Yes |

The page uses `canCreateAnnouncements` for presentation only. Each announcement handler calls `authorizeAnnouncements` once. It verifies the session, checks the current database role and supplies the authenticated user ID.

**Session lifetime and roles.** Each JWT expires after eight hours. Reading the session through the Auth.js session endpoint can renew it without refreshing the role claim. The database check prevents a stale claim from granting access after demotion or account removal. Logout clears the current browser's session cookie. There is no centralized JWT revocation, so other copies of a valid token remain usable until expiry.

**Before public deployment**, add shared rate limiting across all instances for login and registration. No rate limiter is included. Anyone who can reach this demo can register as an Employee, and duplicate registration can reveal account existence. Restrict membership with invitations, verify email ownership and provision Admins through a controlled process. Never deploy the seeded accounts publicly or expose real internal data in the demo.

## Using Internal Portal

Sign in and open `/announcements`. Search titles, messages and authors, filter by category or switch between newest and oldest first. Times use the browser’s local time zone. Use the mobile menu to navigate or sign out.

List is the default. Board groups the same results into Action required, Team updates and Events & reminders. Switching views retains search, filters and sorting without a second request. The browser remembers the last view in `localStorage` when available. Invalid or unavailable storage falls back to List.

The shared sidebar and mobile menu live in `src/app/app-shell.tsx`. The server page supplies the verified name, role and creation permission. The client workspace fetches one collection with native `fetch`. React state drives the list, filters and sorting locally. Refresh to load other users' updates. The Admin **New announcement** Sheet validates drafts with the shared Zod schema and inserts the confirmed response once. Publishing preserves the current search, category and sort order. If the new item is filtered out, the confirmation explains how the filters affect visibility.

The [shadcn/ui manual setup](https://ui.shadcn.com/docs/installation/manual) uses Tailwind 4 theme tokens in `src/app/globals.css`, local components in `src/components/ui`, Lucide icons, native selects and Radix Dialog for both Sheets.

### Team directory

The read-only `/team` directory is a small supporting feature beyond the announcements assessment. Employees and Admins can search registered users by name. The protected `GET /api/team` endpoint checks the signed-in account, selects only ID, full name and role, and returns private, non-cacheable JSON ordered by name and then ID. Guests are redirected to sign in on the page and receive HTTP 401 from the API. Both Team and Announcements load a full collection for the small demo dataset.

## Announcements API

Both operations use the signed-in browser's session cookie and return private, non-cacheable JSON. The assessment intentionally supports creation and viewing only. There are no edit or delete operations.

- `GET /api/announcements` returns **200** with `{"data": [...]}` for Employees and Admins. An empty collection is `{"data":[]}`. Results are newest first by `createdAt`, then by descending ID for ties. The small demo dataset fits one response. Add cursor pagination on those keys if it grows.
- `POST /api/announcements` requires Admin access, an `Origin` matching `NEXTAUTH_URL`, and `Content-Type: application/json`. The body limit is 32 KiB. Title (1–120 characters) and message (1–5,000) are trimmed. Category must be `ACTION_REQUIRED`, `TEAM_UPDATE` or `EVENT_REMINDER`. Extra fields are rejected. The server assigns the author, ID and publication time.

Example POST body

```json
{
  "title": "Workshop room change",
  "message": "Meet in the library at noon.",
  "category": "EVENT_REMINDER"
}
```

Example **201** response. GET returns the same item shape in its array.

```json
{
  "data": {
    "id": "13c43340-2fd9-4199-8add-816a9e77eb9b",
    "title": "Workshop room change",
    "message": "Meet in the library at noon.",
    "category": "EVENT_REMINDER",
    "createdAt": "2026-12-01T10:00:00.000Z",
    "author": { "name": "Maya Ellis" }
  }
}
```

Errors include a message and, for field validation, the affected field, e.g. `{"error":"Title is required.","field":"title"}`. Status codes are **400** invalid input, **401** missing or invalid identity, **403** insufficient permission or invalid origin, **413** oversized body, **415** unsupported media type and **500** unexpected server error.

## Optional demo data

Verify the development branch in Neon. In your local `.env`, set `SEED_DEVELOPMENT_HOST` to the **direct hostname only** for that branch, without a protocol, credentials, port or path. Run `npm run db:seed`, then remove the setting. Never set it on Vercel or use these public demo accounts in production.

A fresh seed creates three fictional accounts and two announcements by Maya Ellis, **Timesheets due Friday** and **Office Wi-Fi maintenance**. PostgreSQL supplies the timestamps. Stable IDs and insert-only writes prevent duplicates on repeat runs. Existing posts, accounts and roles are preserved. A conflicting demo identity aborts the transaction.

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
- Zod validates account fields and announcement content. Passwords use Node's asynchronous scrypt with a random salt and timing-safe comparison.
- `npm ci` generates the ignored Prisma client via `postinstall`, including on Vercel. Install dev dependencies during the build. Regenerate after schema changes with `npm run db:generate`. Builds never migrate or seed the database.

## Checks

```sh
npm test
npm run lint
npm run typecheck
npm run build
```

Uncached production builds need network access to Google Fonts to download Geist through `next/font`.

Vitest runs without Neon. Use `npm test -- tests/auth.test.ts tests/authorization.test.ts` for authentication and authorization checks. The tests exercise hashing, CSRF, sessions, logout, redirects and permission changes with isolated fixtures. To verify demo data, run the seed twice on a fresh development branch and check that Neon still shows three users and two announcements, all authored by Maya.

Run `npm test -- tests/announcements.test.ts` for isolated API tests. The component tests in `tests/workspace.test.tsx`, `tests/team.test.tsx` and `tests/auth-form.test.tsx` use React Testing Library and jsdom with simulated requests. For a live check on your development branch, publish a fictional announcement as an Admin and sign in as an Employee to verify read-only visibility. This creates a persistent record.
