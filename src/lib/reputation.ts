export type RatedTask = { status: string; score: number | null };

/** Average of every rating received across all attempted tasks, completed or not. */
export function attemptedAverage(history: RatedTask[]): number | null {
  const scores = history.map(h => h.score).filter((s): s is number => typeof s === "number");
  if (!scores.length) return null;
  return Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10;
}
