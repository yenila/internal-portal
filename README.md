# Internal Portal

## Overview

Internal Portal is a full-stack web application built with Next.js that provides a central workspace for team announcements. Both Admins and Employees can view, search, filter and sort announcements, while Admins have additional permission to create and publish them. The application also includes a read-only team directory and role-based access control.

Announcements were chosen as the primary content section to demonstrate a complete creation and viewing workflow while keeping the application focused and manageable.

**Live application:** [internal-portal-navy-six.vercel.app](https://internal-portal-navy-six.vercel.app)

Sign in using one of the demo accounts below, or create a new account as an Admin or Employee.

| Demo account | Role | Email | Demo password |
| --- | --- | --- | --- |
| Maya Ellis | Admin | `maya@example.com` | `Demo-Board-2026!` |
| Theo Silva | Employee | `theo@example.com` | `Demo-Board-2026!` |
| Nina Patel | Employee | `nina@example.com` | `Demo-Board-2026!` |

## Technology Stack

| Technology | Responsibility |
| --- | --- |
| Next.js 16 App Router, React 19, TypeScript | Server-rendered pages, interactive views and API routes |
| Tailwind CSS 4, shadcn/ui, Radix Dialog | Responsive layouts, local UI components and slide-out panels |
| NextAuth.js 4.24.15 | Credentials sign-in and encrypted JWT sessions |
| Zod 4 | Input validation |
| PostgreSQL, hosted on Neon | Persistent storage and relational constraints |
| Prisma 7 | Typed database access, schema and migrations |
| Vitest, React Testing Library | Unit, API and component tests |
| Vercel | Application hosting, server functions and firewall rules |

## Features

- Register as an Admin or Employee in the demo, sign in and sign out. Server-side checks protect workspace pages and APIs.
- **Admins** publish a title, category and message with inline validation and a success notification.
- **Both roles** can search titles, messages and authors, filter by category and sort by date. Switch between a chronological List and a Board grouped by category.
- Search the read-only Team directory by name to find a colleague's role.
- On small screens, the sidebar collapses into a menu and the workspace adapts to the available width.

## Project Structure and Architecture

```text
src/
  app/
    layout.tsx, app-shell.tsx       Shared layout and navigation
    login/, register/               Authentication pages
    announcements/, team/           Protected pages and interactive views
    collection.tsx                  Shared data loading and retry controls
    api/                            Route handlers
  components/                       Reusable controls and UI primitives
  lib/
    auth.ts, authorization.ts       Sessions and permission checks
    database.ts, prisma.ts          PostgreSQL adapter and Prisma client
    validation.ts, password.ts      Input schemas and password hashing
  proxy.ts                          Invalid session cookie recovery
prisma/                             Schema, migrations and development seed
tests/                              Vitest suites
```

Server pages redirect guests to sign in. Client components fetch JSON from route handlers, which check access independently and query PostgreSQL through Prisma. A `User` can author many announcements. The server sets `Announcement.authorId` from the signed-in account.

| Method | Endpoint | Purpose | Access |
| --- | --- | --- | --- |
| POST | `/api/register` | Create an account | Public, subject to the Admin signup setting |
| GET, POST | `/api/auth/[...nextauth]` | Sign in, read the session and sign out | NextAuth.js handles session and CSRF checks |
| GET | `/api/announcements` | List announcements | Admin or Employee |
| POST | `/api/announcements` | Publish an announcement | Admin only |
| GET | `/api/team` | List member IDs, names and roles | Admin or Employee |

## Local Setup

Use Git, Node.js **24.x** (24.15.0 or later for jsdom) and npm. Verified with Node.js 24.16.0 and npm 11.13.0.

### Install dependencies

```sh
git clone https://github.com/yenila/internal-portal.git
cd internal-portal
npm ci
```

`npm ci` generates Prisma Client. If PowerShell restricts scripts, use `npm.cmd` in place of `npm`. Copy the template only if `.env` is absent. The PowerShell equivalent is `Copy-Item .env.example .env`.

```sh
cp .env.example .env
```

### Configure a development database

Create an empty PostgreSQL database in your own [Neon](https://neon.com/) project. In **Connect**, select your development branch, database and role. Toggle pooling on and off to get both URLs for that selection. Edit `.env` in the project root.

| Variable | Local value |
| --- | --- |
| `DATABASE_URL` | Pooled URL (`-pooler` hostname) for the application and seed |
| `DIRECT_URL` | Direct URL with pooling off for Prisma migrations |
| `NEXTAUTH_URL` | `http://localhost:3000` |
| `AUTH_SECRET` | Stable, random secret of at least 32 characters, unique to this environment |
| `ALLOW_DEMO_ADMIN_SIGNUP` | Defaults to `false` for Employee registration only. Use `true` to offer both roles in an isolated demo. |
| `SEED_DEVELOPMENT_HOST` | For seeding only, uncomment and enter the direct hostname without protocol, credentials, port or path. |

Generate a local `AUTH_SECRET` once. Keep `.env` out of version control.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

### Apply migrations and load sample data

Confirm both URLs point to your empty development database. `db:migrate` applies the committed migrations with `prisma migrate deploy`.

```sh
npm run db:validate
npm run db:migrate
npm run db:status
```

The optional seed requires matching direct and pooled Neon hosts, database and role on port 5432. It accepts only `sslmode=require` or `sslmode=verify-full` and optional `channel_binding=require`. It refuses to run in production mode, on Vercel or with `PGOPTIONS` set.

```sh
npm run db:seed
```

A fresh seed creates the three accounts above and two announcements by Maya. Remove `SEED_DEVELOPMENT_HOST` afterward. Maya can sign in even with Admin registration disabled.

**Database compatibility:** The application uses PostgreSQL with Prisma, with Neon as the tested database provider. Other PostgreSQL environments may be used with compatible connection and TLS settings, but have not been verified. The included development seed is specifically configured for Neon.

### Start the application

```sh
npm run dev -- --hostname localhost
```

Open [localhost:3000](http://localhost:3000) and sign in or create an account.

## Key Design Decisions

- **Full-stack architecture.** Next.js keeps pages and API routes within a single application, simplifying deployment and enabling shared TypeScript types between the frontend and backend.
- **Relational storage.** PostgreSQL enforces unique emails and valid author references. Prisma provides typed queries and versioned migrations. Separate databases and credentials isolate development from hosted data.
- **Authentication.** Credentials sign-in avoids external identity setup. Node.js scrypt hashes each password with an independent random salt. NextAuth.js encrypts eight-hour JWT sessions. The Next.js proxy clears invalid session cookies so users can sign in again.
- **Authorization.** Looking up the account on each protected request costs a database query, but role changes take effect even while an older session is valid.
- **Input validation.** The announcement form and API share a Zod schema to keep validation consistent and avoid duplicating rules. The server rejects invalid input before writing to the database.
- **UI/UX design.** Tailwind CSS provides consistent styling and responsive layouts, while shadcn/ui and Radix provide reusable UI components and accessibility primitives. List and Board views offer flexible ways to browse announcements, and the slide-out publishing form preserves the user's context.
- **Shared components and state.** Announcements and Team reuse `AppShell`, `SearchInput` and `useCollection` for navigation, search and data fetching. React's local state manages filters and form drafts, avoiding the complexity of a global state management library for a small application. List and Board share one fetched collection to maintain consistency, while the view preference persists in `localStorage`. Loading, error and retry controls provide feedback during API requests.
- **Publishing.** The workspace adds a post only after server confirmation. On timeout, the form retains the draft and prompts the author to refresh before retrying to avoid duplicates.

## Testing and Deployment

```sh
npm test
npm run lint
npm run typecheck
npm run db:validate
npm run build
```

**188 automated tests passed across 12 files.** Isolated fixtures cover password verification, session recovery, permissions, input validation, API responses, seed safeguards and UI interactions. Lint, strict TypeScript checks, Prisma validation and the production build passed. Uncached builds need network access to fetch Geist.

Live checks verified registration, sign-in and logout for both roles. Protected pages redirected guests and protected APIs returned 401. Invalid and duplicate registrations returned 400 and 409 respectively. An Employee's direct request to publish returned 403.

At 375 px, an Admin used the mobile navigation and published an announcement. The post survived a refresh and a new sign-in. An Employee could read it in both List and Board views. Temporary test records were removed.

Vercel builds GitHub's `main` branch with Node.js 24.x, `npm ci` and `npm run build`. Functions run in Singapore (`sin1`), alongside the Neon database. Standard Deployment Protection is enabled. The hosted app uses Production-scoped `DATABASE_URL`, `AUTH_SECRET`, `NEXTAUTH_URL` and `ALLOW_DEMO_ADMIN_SIGNUP=true`. Migrations run separately from builds.

The Vercel firewall applies one shared limit of **10 matching POST requests per IP per 60 seconds** to paths starting with `/api/auth/callback/credentials` and the exact path `/api/register`. Live checks confirmed HTTP 429 on both endpoints and recovery after the fixed window.

## Scope and Future Improvements

This release focuses on publishing and reading announcements. The read-only Team directory helps readers identify colleagues.

**Demo access.** Preconfigured demo accounts and open registration allow visitors to explore both Admin and Employee workflows. The demo accounts share a publicly documented password, and visitors can register for either role. For organizational use, registration would be invitation-based and Admin assignment would be restricted. The hosted demo is intended for sample data only.

### Future improvements

- Authorized editing and deletion of announcements.
- Invitation-based registration, email verification, password reset and account recovery.
- Restricted Admin assignment, user and role management, and audit logging.
- Expanded monitoring and abuse prevention beyond per-IP rate limits.

## Screenshots

| Sign in | Create an account |
| --- | --- |
| ![Sign-in form with email and password fields](docs/screenshots/login.png) | ![Registration form with the Employee role selected](docs/screenshots/register.png) |
| **Announcements · List**<br>![Announcements sorted newest first with search and category filters](docs/screenshots/announcements-list.png) | **Announcements · Board**<br>![The same announcements grouped into three category columns](docs/screenshots/announcements-board.png) |
| **New announcement**<br>![Admin publishing form with title, category and message fields](docs/screenshots/new-announcement.png) | **Team directory**<br>![Searchable directory listing the three sample team members and their roles](docs/screenshots/team.png) |
