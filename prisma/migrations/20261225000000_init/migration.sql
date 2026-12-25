BEGIN;

CREATE SCHEMA IF NOT EXISTS "public";

CREATE TYPE "Role" AS ENUM ('ADMIN', 'EMPLOYEE');

CREATE TYPE "AnnouncementCategory" AS ENUM ('ACTION_REQUIRED', 'TEAM_UPDATE', 'EVENT_REMINDER');

CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'EMPLOYEE',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id"),
    -- Protect the unique key even when writes bypass application validation.
    CONSTRAINT "User_email_normalized" CHECK ("email" = lower("email") AND "email" !~ '[[:space:]]')
);

CREATE TABLE "Announcement" (
    "id" UUID NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "message" VARCHAR(5000) NOT NULL,
    "category" "AnnouncementCategory" NOT NULL,
    "authorId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Announcement_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

CREATE INDEX "Announcement_createdAt_idx" ON "Announcement"("createdAt");

ALTER TABLE "Announcement" ADD CONSTRAINT "Announcement_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
