export interface DayCounts {
  day: string;
  signups: number;
  active: number;
  visits: number;
  solving: number;
}

export const WEEKLY_AFTER = 120;

/**
 * Past `weeklyAfter` days the chart shows weeks. What happened during a week is added up; the
 * active accounts are a level, so a week shows the one of its last day.
 */
export function chartBuckets(days: DayCounts[], weeklyAfter = WEEKLY_AFTER): { buckets: DayCounts[]; weekly: boolean } {
  if (days.length <= weeklyAfter) return { buckets: days, weekly: false };
  const weeks: DayCounts[] = [];
  for (let i = 0; i < days.length; i += 7) {
    const chunk = days.slice(i, i + 7);
    const sum = (key: 'signups' | 'visits' | 'solving') => chunk.reduce((a, d) => a + d[key], 0);
    weeks.push({ day: chunk[0].day, signups: sum('signups'), visits: sum('visits'), solving: sum('solving'), active: chunk[chunk.length - 1].active });
  }
  return { buckets: weeks, weekly: true };
}

/** Each day of the span, with zeros where nothing was counted. */
export function fillDays(first: string, last: string, known: Map<string, Partial<DayCounts>>): DayCounts[] {
  const start = Date.parse(`${first}T00:00:00Z`);
  const n = Math.max(1, Math.round((Date.parse(`${last}T00:00:00Z`) - start) / 86_400_000) + 1);
  return Array.from({ length: n }, (_, i) => {
    const day = new Date(start + i * 86_400_000).toISOString().slice(0, 10);
    return { day, signups: 0, active: 0, visits: 0, solving: 0, ...known.get(day) };
  });
}
