# Milestone 3: Stops

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** People add places to a trip, order them by dragging, and record how they travel and what each stop needs.

**Architecture:** `planOps.ts` holds pure list operations. A `PlanEditor` interface exposes them to the screen: the example trip applies them in memory, a real trip applies them to the query cache first and then saves. The database repeats the ordering rule under a lock, so two people reordering cannot corrupt it.

**Tech Stack:** adds dnd-kit

**Spec:** `docs/superpowers/specs/2026-12-23-trip-planner-design.md`

## Global Constraints
- Search: Photon, 350 ms debounce, at least 3 characters, stale requests cancelled, results cached. Only the typed text and a rough position (one decimal) are sent.
- `dayIndex` null means Ideas. Positions within a day are 0, 1, 2 and so on.
- Links are http or https only, in the app and the database.
- Everything dragging does can also be done with buttons and menus.

## Review Focus
- Shortening a trip: stops on removed days move to Ideas, never disappear (Tasks 1, 3)
- Search service down: a place can still be typed in or pinned (Tasks 2, 3)
- Saving fails: the change is undone on screen and the person is told (Task 3)
- `javascript:` link pasted into a stop: refused (Tasks 1, 3)
- Stop dropped where it already was: nothing saved (Task 2)

### Done: Task 1: Items table
**Files:** `supabase/migrations/20261223200000_items.sql`, `supabase/tests/items.test.sql`

**Produces:** `items`; `move_item(item uuid, to_day int, before_item uuid)`; triggers that append new items and send items on removed days to Ideas

### Done: Task 2: List operations and search
**Files:** `src/features/plan/planOps.ts`, `src/services/places.ts`, tests

**Produces:** `moveItem(items, id, toDay, beforeId)`, `addItem`, `updateItem`, `removeItem`, `suggestMode(from, to)`; `parsePlaces(json): Place[]`, `searchPlaces(query, near, signal)`

### Done: Task 3: Editing
**Files:** `src/features/plan/{editor.ts,AddPlace,ItemForm,DayLine,PlanScreen,TripMap,ExampleScreen}.tsx`, `src/features/trips/{itemsApi.ts,useTripEditor.ts,TripScreen.tsx,TripForm.tsx}`, tests, `e2e/stops.spec.ts`
