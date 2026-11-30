# Planner Feature

## Modules
- `components/planner-page.tsx`: Handles planner form, async flows (`useAsyncFlow`), and UI.
- `server/actions.ts`: `generateDailyPlan`, `proposePublicPlanAction`, `createCalendarEvent`, `getPrefillData`.
- `server/idempotency.ts`: Lightweight in-memory guard to prevent duplicate submissions.

## Flow Diagram
```
[PlannerPageContent]
   |-- useAsyncFlow -> generateDailyPlan (with idempotency key)
   |-- Weather + Saved Spots prefill
   |-- Propose Dialog -> proposePublicPlanAction (idempotent)
   '-- createCalendarEvent -> ICS download
```
