# Milestone 4: Stays and tickets

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** People keep hotels and tickets, with their files, inside the trip and see them on the right days.

**Architecture:** Bookings are their own table, not stops. They have real dates, so moving or reordering the plan never changes a flight. The screen talks to a `BookingEditor`; the example trip implements it in memory, a real trip through Supabase.

**Spec:** `docs/superpowers/specs/2026-12-23-trip-planner-design.md`

## Global Constraints
- Files: PDF, JPEG, PNG, WebP or HEIC, at most 10 MB, in a private bucket. Opened through links that expire after 5 minutes.
- Only active members of the trip can list, open, add or delete its files.
- Deleting a booking or a trip deletes its files first.
- Times are local to each place, so no journey length is calculated.

## Review Focus
- File too large or of another kind: refused before upload, the rest of the form kept (Tasks 1, 2)
- Booking saved but a file fails: the booking stays and the person is told which file (Task 2)
- Greek or odd file names: shown as they were, never used as the storage path (Task 2)
- Booking outside the trip dates: still listed and marked (Task 2)
- Overnight flight: shown on both the day it leaves and the day it lands (Task 2)

### Done: Task 1: Tables, bucket and access rules
**Files:** `supabase/migrations/20261223220000_bookings.sql`, `supabase/tests/bookings.test.sql`

### Done: Task 2: Screens
**Files:** `src/features/bookings/*`, `src/features/plan/{PlanScreen,DayLine,TripMap,ExampleScreen}.tsx`, `src/features/trips/{TripScreen.tsx,api.ts}`, `e2e/bookings.spec.ts`
