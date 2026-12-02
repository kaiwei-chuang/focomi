# Weekly Study Goals — approved implementation plan

The Human Approval Contract supplied for this Writer step authorizes the Planner handoff's proposed specification and implementation plan. This document preserves that scope before implementation. The original dashboard specification remains in `PLANNER_SPEC.md`.

## Scope and accounting decisions

- Weekly goals are optional, editable positive fractional hours. Accept finite numbers whose conversion produces a safe, positive integer number of milliseconds (round to the nearest millisecond). Reject empty, nonnumeric, nonfinite, nonpositive, and unsafe values without replacing the saved goal.
- Use existing `statistics(records, now).weekMs`: finalized complete and incomplete focus intervals count; active focus counts only after completion or reset. Pauses and breaks do not count. Explain finalization timing in the UI.
- Weeks run from local Monday 00:00 inclusive to the next local Monday 00:00 exclusive, using calendar arithmetic. Preserve history and the target across weeks.
- Apply goal edits immediately. Cap percentage and bar at 100%, floor whole displayed percentages, retain actual studied time, and clamp remaining time to zero. Achievement requires the exact target threshold; a below-target value must never display 100%.
- Add a full-width Weekly Goal panel immediately after statistics cards and before the activity chart. Support existing themes, keyboard operation, and responsive layouts.
- Extend version-1 `study-grove:v1` state with a nullable goal. Normalize legacy missing fields to unset; recover invalid goal-only data with a warning while preserving otherwise valid history, timer, and preferences.

## Acceptance criteria

| ID | Required behavior |
| --- | --- |
| WG-01 | An unset goal never blocks studying. |
| WG-02 | Create and edit positive fractional-hour targets. |
| WG-03 | Reject empty, nonnumeric, nonfinite, nonpositive, and unsafe targets accessibly, including domain validation, without replacing the saved goal. |
| WG-04 | Persist goals across reloads and other application updates. |
| WG-05 | Preserve legacy timer/history/preferences; invalid goal-only data preserves valid existing data; storage failure leaves usable controls and warnings. |
| WG-06 | Weekly studied milliseconds equal existing statistics, including finalized incomplete records and excluding active focus, pauses, and breaks. |
| WG-07 | Completion/reset updates progress; repeated reconciliation, visibility/focus events, and reloads never duplicate credit; retain duplicate-ID storage rejection. |
| WG-08 | Show target hours, studied duration, accessible progress bar, percentage, and max(0, target minus studied) remaining, using existing duration formatting. |
| WG-09 | Empty history shows zero/0%/full remaining; exact/exceeded target shows 100%/zero/achievement; below target never shows 100% or achievement. |
| WG-10 | Clip intervals to the local Monday-start week; Sunday 23:50–Monday 00:10 allocates ten minutes to each week. |
| WG-11 | Update rollover within one second while executing or first reconciliation after resuming, including idle and cross-boundary active timers; preserve records and target. |
| WG-12 | Handle local timezone, month/year boundaries, and DST with calendar arithmetic. |
| WG-13 | Raising/lowering targets recalculates achievement immediately. |
| WG-14 | Provide a labeled keyboard-accessible form, associated errors, named numeric progress, and textual achievement. |
| WG-15 | Both themes remain readable without overflow at 360, 768, and 1440px. |
| WG-16 | Preserve timer, statistics, settings, preferences, music, and friends behavior. |

## Architecture and implementation sequence

1. Add pure validation, conversion, and progress functions with tests in `src/features/goals/model.ts`.
2. Extend existing persistence with the nullable goal, legacy normalization, invalid-goal recovery, and tests.
3. Add a validated goal updater to `useStudy` through existing state/save effects.
4. Add `WeeklyGoalPanel.tsx`; pass the existing statistics `weekMs` to it and wire the goal/callback through App. Use a distinct “Save weekly goal” accessible button name.
5. Update theme-based CSS and explicit mobile grid rows. Cover composition and browser workflows.
6. Update README and provide a reviewable Git diff with verification results.

No persisted progress counter, reset job, deleted history, backend, authentication, external API, new dependency, or unrelated refactor is included. Existing single-tab, local-storage, and device-clock/timezone limitations remain.

## Verification and handoff

Use deterministic Vitest tests for validation/math, zero/exact/exceeded/near-threshold goals, persistence compatibility, calendar boundaries including DST, timer integration, and existing regressions. Use Playwright with controlled clocks and explicit local timezones for create/edit/reload, active-timer edits, completion/reset, break exclusion, duplicate recovery, idle/suspended/cross-session week boundaries, keyboard accessibility, and both themes at all three widths. Inspect screenshots and an actual background-tab return.

Run lint, application and browser TypeScript checks, unit tests, production build, and browser tests. Report results and limitations to the independent Reviewer, who reviews the actual diff. No independent review approval, final human acceptance, commits, pushes, merges, or deployment are implied.
