// Bulk-send crons run inside a time limit (maxDuration). If they are cut off
// mid-loop, the people after that point silently get nothing and the run is
// logged as a crash. This helper lets a loop stop cleanly a little before the
// limit and report how many were left, so the next run (which skips people
// already sent to) can pick them up and the admin log shows the shortfall.
export function cronTimeBudget(maxDurationSeconds: number, marginSeconds = 40) {
  const started = Date.now()
  const limitMs = Math.max(10, maxDurationSeconds - marginSeconds) * 1000
  return { outOfTime: () => Date.now() - started > limitMs }
}
