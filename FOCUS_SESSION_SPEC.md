# Focus Session Goals & Reflection

Approved by the user on November 18, 2026 after Writer identified the missing Human Plan Review approval. This extends the original dashboard specification in PLANNER_SPEC.md.

## Approved behavior

- Before a focus session, offer an optional goal of up to 140 characters. Trim it on Start; whitespace-only means no goal. Goals are editable only while the focus timer is ready and remain visible while running or paused. Preserve ready goals when changing durations; Reset clears them.
- Finalize focus sessions automatically at their original deadline, without blocking the next timer phase. Goal outcome is separate from timer completion.
- Completed sessions have pending reviews that survive refresh and later sessions. Saving a goal-bearing review requires an explicit choice: Completed, Partially Completed, or Not Completed. A reflection of up to 500 characters is optional. Sessions without goals allow reflection-only reviews and display No goal set. Unsaved review form edits need not survive refresh.
- Show completed history newest first, initially 10 records, with Show older and retention of all records. Include goal, duration, completion status, reflection, and timestamp. Legacy records appear without retroactive review prompts. Exclude incomplete Reset records from completed history and reviews while preserving their existing statistical accounting.
- Use the existing version-1 localStorage key and architecture. Add optional goal to Timer and StudyRecord, optional completedAt at the final interval end, and optional review metadata: absent for legacy records, null for pending reviews, an object for saved reviews. Update reviews by stable record ID; never append records when saving a review.
- Keep timestamp accounting, explicit next-phase Start, background recovery, statistics definitions, storage-failure fallback, themes, accessibility, and responsive layouts. No new backend, dependencies, deletion, or multi-tab synchronization.

## Acceptance criteria

1. FGR-01: Optional bounded goal creation and whitespace handling.
2. FGR-02: Active goals remain visible and immutable through pause, settings changes, and refresh.
3. FGR-03: Exactly one completed record with ID, goal, duration, and deadline timestamp.
4. FGR-04: Three exact outcome labels and explicit selection for goal-bearing reviews.
5. FGR-05: Persist optional reflections and support sessions without goals.
6. FGR-06: Newest-first completed history with metadata, empty state, and access to older records.
7. FGR-07: Recover closed/background completion and multiple pending reviews.
8. FGR-08: Cancelled, untouched, and break sessions never become completed history or pending reviews; incomplete accounting stays intact.
9. FGR-09: Repeated callbacks, refreshes, and submissions do not create duplicate records.
10. FGR-10: Preserve legacy version-1 data without retroactive review prompts.
11. FGR-11: Preserve timer, calendar, and statistics behavior regardless of goal outcome.
12. FGR-12: Keyboard accessibility, both themes, usability at 360/768/1440px, and persistence-failure fallback.

## Implementation and verification

Extend src/features/timer/model.ts and its tests; extend src/lib/storage validation and compatibility/recovery tests; update TimerPanel; add SessionReview and SessionHistoryPanel under src/features/sessions; compose them in App; extend styles, dashboard/statistics tests, browser workflows, and README. Keep useStudy reconciliation unchanged unless integration requires it.

Run lint, application and browser TypeScript checks, unit/composition tests, production build, browser workflows, six viewport/theme inspections, keyboard checks, and an actual background-tab smoke test where supported. Document any unavailable verification. No commit, push, merge, deployment, or independent review approval is authorized.
