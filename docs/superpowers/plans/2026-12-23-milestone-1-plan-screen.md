# Milestone 1: Foundation and Plan screen look

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** A tested app skeleton with the Plan screen, using sample data, ready for design feedback.

**Architecture:** Pure functions in `src/lib` hold all calculations. `src/features/plan` renders them. Sample data uses the same `Trip`/`PlanItem` types the database layer will return, so step 3 replaces the source, not the screen.

**Tech Stack:** Vite, React, TypeScript, MapLibre GL, Vitest, Testing Library

**Spec:** `docs/superpowers/specs/2026-12-23-trip-planner-design.md`

Later build steps each get their own plan when reached, so they can absorb feedback.

## Global Constraints
- Money is integer minor units. Calendar dates are `YYYY-MM-DD` strings, never timestamps.
- `dayIndex` is relative to the trip start; `null` means Ideas.
- OpenFreeMap attribution stays visible. Works at 375 px and 1440 px.
- Day colours have at least 6:1 contrast with the dark panel.

## Review Focus
- Item without a location: listed, but skipped by pins and distances (Task 1)
- Trip crossing New Year or a clock change: day dates stay consecutive (Task 1)
- Zero-decimal currency such as JPY: not divided by 100 (Task 1)
- More days than colours: colours repeat (Task 1)
- Map tiles unavailable: the list still works and the map says so (Task 2)

### Task 1: Tooling and calculations
**Files:** root config, `src/lib/{types,dates,geo,money,dayColors}.ts` and matching tests

**Produces:**
- `tripDays(start: string, end: string): string[]`
- `distanceKm(a: Coords, b: Coords): number`
- `legs(items: PlanItem[]): (number | null)[]`: distance from the previous located item; null for the first or unlocated
- `gapHeight(km: number | null): number`: grows with distance, 48 to 138 px
- `formatMoney(minor: number, currency: string): string`
- `dayColor(index: number): string`

- [x] Write failing tests, including the Review Focus cases
- [x] Run `npm test`; expect missing-module failures
- [x] Implement; `npm test` passes; commit

### Task 2: Plan screen
**Files:** `src/features/plan/{PlanScreen,DayLine,TripMap,sampleTrip}.tsx|ts`, `src/styles.css`, `src/App.tsx`, `PlanScreen.test.tsx`

**Consumes:** Task 1 functions.

- [x] Write failing tests: days and Ideas render; selecting a stop marks it selected; focusing a day passes it to the map; phone switch toggles Plan/Map
- [x] Implement; tests, lint, typecheck and build pass
- [x] Check at 1440 px and 375 px in the browser; commit
