# Weekly Study Goals — Writer handoff

Implementation follows `WEEKLY_GOALS_SPEC.md`, saved from the Planner handoff under the user's Human Approval Contract before implementation. The original dashboard specification and handoff are preserved. No applicable AGENTS.md was found in the repository or its ancestors. No independent review approval is claimed. No commits, pushes, merges, or deployments were performed.

## Result and changed files

Weekly goals are optional, editable fractional hours persisted alongside the existing app state. The panel reuses `statistics(records, now).weekMs`, so only finalized focus intervals count, including partial resets. There is no persisted progress counter or history mutation on rollover. Existing local-calendar calculations and reconciliation events handle Monday boundaries. Invalid goal-only saves recover without discarding valid history or preferences.

| Files | Change |
| --- | --- |
| `WEEKLY_GOALS_SPEC.md` | Preserves approved scope, WG-01–WG-16, architecture, and verification plan |
| `src/features/goals/model.ts` | Validates finite positive hours with safe positive millisecond conversion; derives capped/floored progress, remaining time, and exact achievement |
| `src/features/goals/WeeklyGoalPanel.tsx` | Optional create/edit form, associated errors, accessible progress, totals, achievement, accounting explanation |
| `src/lib/storage/index.ts` | Nullable `weeklyGoalHours` in canonical version-1 state; legacy normalization; goal-only recovery warning |
| `src/app/useStudy.ts`, `src/app/App.tsx` | Validated goal updater and existing persistence/composition integration |
| `src/features/statistics/StatisticsPanel.tsx` | Supplies the existing weekly total to the goal panel after metric cards, before activity |
| `src/styles.css` | Theme-based panel/form/progress styles, wrapping totals, mobile row adjustments |
| `src/features/goals/model.test.ts` | Validation/math, timer/statistics/storage integration, thresholds, DST, year/week boundaries |
| `src/lib/storage/storage.test.ts`, `src/app/App.test.tsx` | Persistence compatibility/recovery, creation/editing, restored achievement and panel placement |
| `tests/goals.spec.ts` | 25 deterministic browser workflows, including six theme/viewport screenshot cases |
| `README.md`, `review/WEEKLY_GOALS_HANDOFF.md` | Behavior, setup, verification, review evidence |

No package manifest, dependency lockfile, timer model, or statistics model changes were needed.

## Acceptance evidence

| Criteria | Implementation and verification |
| --- | --- |
| WG-01–WG-03 | Unset target renders usable timer controls; fractional create/edit; model rejects nonnumeric/nonfinite/nonpositive/unsafe/sub-resolution values; form associates errors with its labeled input and preserves saved target. Browser tests exercise empty, zero, negative, exponent overflow, tiny, and incomplete numeric input. Both form and hook validate. |
| WG-04–WG-05 | Goal round trips and edits survive timer/settings/theme/music updates and reloads. Legacy saves normalize to null without data loss; invalid goal-only data preserves timer/history/preferences with warning. Malformed base state and duplicate IDs remain rejected. Unavailable/quota-failed storage leaves in-memory goals and timer usable with warnings. |
| WG-06–WG-07 | Panel consumes the same weekly total as existing statistics. Integration/browser tests cover completion, paused partial reset, break completion, active-focus exclusion, repeated reset/reconciliation, focus/visibility events, and reload recovery without duplicate credit. Existing timer/storage regression tests remain. |
| WG-08–WG-09 | Target hours, actual studied duration, numeric named progress bar, floored/capped percentage, clamped remaining time, and achievement text. Unit tests cover empty, exact, exceeded, near-threshold, and large safe targets; browser tests cover zero/exact/exceeded goals. |
| WG-10–WG-12 | Existing statistics tests retain exact Sunday 23:50–Monday 00:10 clipping. New integration tests cover cross-boundary finalization, spring/fall DST, and year boundaries. Browser clocks cover idle midnight updates within one second, active focus crossing midnight, and suspended idle/active recovery via focus, visibility, and reload. Explicit America/New_York and Asia/Taipei browser zones confirm local Monday behavior. History and target are preserved. |
| WG-13–WG-14 | Lowering/raising targets updates achievement immediately. Keyboard submission, explicit label, associated error text, named numeric progress, and textual status are verified in the browser. |
| WG-15 | Both themes tested at 360, 768, and 1440px with overflow and vertical placement assertions. Six goal-panel screenshots and representative full dashboard screenshots were visually inspected for readability and layout. |
| WG-16 | All original 32 unit/composition tests and 15 browser workflows continue to pass, covering timer/statistics/settings/preferences/music/friends behavior. |

## Verification

| Command/check | Result |
| --- | --- |
| `npm ci` | Pass; package manifest/lockfile unchanged |
| `npx playwright install chromium` | Pass |
| `npm run lint` | Pass |
| `npm run typecheck` | Pass |
| `npm run typecheck:e2e` | Pass |
| `npm test` | Pass: 75 tests in five files (43 added, 32 original) |
| `npm run build` | Pass |
| `npm run test:e2e -- --workers=4` | Pass: 40 tests (25 added, 15 original) |
| `npm run check` (final complete run) | Pass: lint, both TypeScript checks, 75 unit/composition tests, build, and 40 browser tests |
| Real background-tab smoke | Pass; details below |
| `git diff --check` | Pass |

The actual background-tab check launched headed Chromium with a temporary profile through its native executable and used raw CDP to switch real tabs. This avoids Playwright's focus emulation, which kept documents reported as visible in preliminary attempts. No synthetic visibility/focus events or fake clock were used for this smoke test. A seeded one-minute running focus session with five seconds left was hidden behind a second tab for six real seconds, then brought back. Observed result: `{"passed":true,"realVisibilityEvents":["hidden","visible"],"studiedMs":60000,"records":1,"percentage":"100"}`. The temporary browser/profile were removed. Deterministic suspended execution and week rollover are covered separately in the checked-in browser tests.

Generated screenshots remain in ignored `test-results/goals-weekly-goal-at-*/` directories. Run the browser suite to regenerate the six `weekly-goal-<width>-<theme>.png` images and full dashboard screenshots. This Writer visual inspection is not an independent review.

## Git change set and review procedure

Baseline: `fa57cc7` (`chore: initialize study app`). All work is uncommitted and unstaged in the shared worktree: eight tracked modifications and six new files. Review `git diff HEAD` for tracked changes, then inspect the six new files reported by `git ls-files --others --exclude-standard` (or diff each against `/dev/null` using `git diff --no-index`). The changed-file table above lists the complete feature change set. The original dashboard patch/manifest is historical and was not regenerated; use the actual current worktree for this review.

Reviewer should read the actual diff first, compare against `WEEKLY_GOALS_SPEC.md`, and verify the implementation and tests. Reproduce checks with `npm run check` after dependencies/Chromium setup (or limit Playwright workers if needed). Return actionable findings to Writer. Final human acceptance follows independent review; it has not occurred.

## Known limitations

- Existing single-tab, local-only storage and device-clock/timezone limitations remain. No synchronization, backend, authentication, dependency, or reset job was introduced.
- Target conversion rounds to the nearest millisecond and rejects zero/unsafe converted values. Duration labels retain existing minute-floor formatting, including `<1 min`; achievement and percentages use exact converted milliseconds.
- Browser verification was performed in Chromium; Firefox and WebKit were not tested.
- Dependency installation reports 17 audit findings in the existing pinned dependency tree. No dependencies changed; dependency remediation is outside this feature's scope.
