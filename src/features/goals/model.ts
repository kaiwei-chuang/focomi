const HOUR_MS = 3_600_000;

export function goalTargetMs(hours: unknown): number | null {
  if (typeof hours !== 'number' || !Number.isFinite(hours) || hours <= 0) return null;
  const milliseconds = Math.round(hours * HOUR_MS);
  return Number.isSafeInteger(milliseconds) && milliseconds > 0 ? milliseconds : null;
}

export function validGoalHours(hours: unknown): hours is number {
  return goalTargetMs(hours) !== null;
}

export function weeklyGoalProgress(hours: number | null, studiedMs: number) {
  const targetMs = goalTargetMs(hours);
  if (targetMs === null) return null;
  const achieved = studiedMs >= targetMs;
  return {
    targetMs,
    studiedMs,
    remainingMs: Math.max(0, targetMs - studiedMs),
    // Floating-point division must never round a below-target total up to 100%.
    percentage: achieved ? 100 : Math.min(99, Math.floor(studiedMs / targetMs * 100)),
    achieved,
  };
}
