# Milestone 2: Accounts and trips

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** People sign up, sign in, and create, edit and delete trips stored in the database.

**Architecture:** Postgres enforces every access rule; the app only reflects them. `src/features/trips/api.ts` is the one place that maps database rows to the `Trip` type the Plan screen already uses.

**Tech Stack:** Supabase (local, Docker), Supabase JS, TanStack Query, React Router, pgTAP, Playwright

**Spec:** `docs/superpowers/specs/2026-12-23-trip-planner-design.md`

## Global Constraints
- Row-level security on every table. New tables get no access until it is granted.
- Trips are created only through `create_trip`, so an owner membership always exists.
- The owner cannot be changed, and only the owner can delete.
- Only the publishable key reaches the browser. `.env.local` is never committed.
- Cached data is cleared on sign-out.

## Review Focus
- End date before start, or a trip over 366 days: refused in the form and the database (Tasks 1, 2)
- Budget typed as `1200,50` or as ambiguous `1.200`: first accepted, second refused (Task 2)
- "In 3 days" around midnight: uses the person's own calendar date (Task 2)
- Someone opening another person's trip link: "not found", nothing leaked (Tasks 1, 3)
- Next person on a shared computer: sees none of the previous person's trips (Task 3)

### Task 1: Schema and access rules
**Files:** `supabase/migrations/20261223170000_accounts_and_trips.sql`, `supabase/tests/accounts_and_trips.test.sql`

**Produces:** `profiles`, `trips`, `trip_members`; `create_trip(name, start_date, end_date, currency, budget) returns trips`; `private.is_member(uuid)`, `private.is_owner(uuid)`

- [x] Write pgTAP tests for owner, editor, outsider, removed member and signed-out visitor
- [x] Write the migration; `npx supabase test db` passes

### Task 2: Calculations
**Files:** `src/lib/{dates,money}.ts`, `src/lib/lib.test.ts`

**Produces:** `today(): string`, `tripStatus(start, end, today): string`, `parseMoney(text, currency): number | null`

- [x] Failing tests, then implementation

### Task 3: Sign-in and trips
**Files:** `src/lib/supabase.ts`, `src/features/auth/*`, `src/features/trips/*`, `src/App.tsx`, `e2e/trips.spec.ts`

- [x] Component tests for form validation and sign-in errors
- [x] Browser test: sign up, create, edit, reload, delete; a second person cannot open the first person's trip
- [x] Check at 1440 px and 375 px; commit
