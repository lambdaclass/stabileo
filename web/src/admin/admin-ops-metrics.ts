import type { AdminAccount, InsightsSummary } from '../lib/api/admin';
import type { Acquisition } from '../lib/api/marketing-admin';

export interface GrowthVelocity {
  last7: number;
  prev7: number;
  wowPct: number | null;
  perDay: number;
  doublingDays: number | null;
}

const DAY_MS = 86_400_000;

function parseUtcDayMs(day: string): number | null {
  const iso = day.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const ms = Date.parse(`${iso}T00:00:00Z`);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Compute true calendar 7-day vs prior 7-day signup velocity, even when zero-signup
 * days are omitted from the daily series or when the window is shorter than 14 days.
 */
export function computeGrowthVelocity(summary: InsightsSummary): GrowthVelocity {
  const dated = summary.accounts.sign_ups
    .map((d) => ({ ms: parseUtcDayMs(d.day), count: d.count }))
    .filter((d): d is { ms: number; count: number } => d.ms !== null)
    .sort((a, b) => a.ms - b.ms);

  const anchorMs = (() => {
    if (summary.until) {
      const untilMs = Date.parse(summary.until);
      if (Number.isFinite(untilMs)) {
        const endDay = new Date(untilMs - 1).toISOString().slice(0, 10);
        const parsed = parseUtcDayMs(endDay);
        if (parsed !== null) return parsed;
      }
    }
    return dated.length > 0 ? dated[dated.length - 1]!.ms : null;
  })();

  let last7 = 0;
  let prev7 = 0;
  if (anchorMs !== null) {
    const last7Start = anchorMs - 6 * DAY_MS;
    const prev7Start = anchorMs - 13 * DAY_MS;
    for (const row of dated) {
      if (row.ms >= last7Start && row.ms <= anchorMs) {
        last7 += row.count;
      } else if (row.ms >= prev7Start && row.ms < last7Start) {
        prev7 += row.count;
      }
    }
  }

  const spanDays =
    dated.length >= 2 ? Math.round((dated[dated.length - 1]!.ms - dated[0]!.ms) / DAY_MS) + 1 : dated.length;
  const hasFullTwoWeeks = (summary.days ?? 0) >= 14 || spanDays >= 14;
  const wowPct = hasFullTwoWeeks && prev7 > 0 ? Math.round(((last7 - prev7) / prev7) * 100) : null;

  const days = Math.max(1, summary.days || spanDays || 1);
  const perDay = summary.accounts.new / days;

  // Exponential doubling time estimate based on recent period growth rate: ln(2) / ln(total / base) * days
  const base = summary.accounts.total - summary.accounts.new;
  let doublingDays: number | null = null;
  if (base > 0 && summary.accounts.new > 0 && days > 0) {
    const ratio = summary.accounts.total / base;
    if (ratio > 1.001) {
      const est = Math.round((Math.LN2 / Math.log(ratio)) * days);
      if (est >= 1 && est <= 3650) doublingDays = est;
    }
  }

  return { last7, prev7, wowPct, perDay, doublingDays };
}

export function acquisitionMatchesSummary(summary: InsightsSummary, acquisition: Acquisition | null): boolean {
  if (!acquisition) return false;
  if (summary.segment) return false;
  if (!summary.since || !summary.until) return false;
  const sFrom = parseUtcDayMs(summary.since);
  const aFrom = parseUtcDayMs(acquisition.period.from);
  const untilMs = Date.parse(summary.until);
  const sTo = Number.isFinite(untilMs)
    ? parseUtcDayMs(new Date(untilMs - 1).toISOString().slice(0, 10))
    : null;
  const aTo = parseUtcDayMs(acquisition.period.to);
  if (sFrom === null || aFrom === null || sTo === null || aTo === null) return false;
  return Math.abs(sFrom - aFrom) <= DAY_MS && Math.abs(sTo - aTo) <= DAY_MS;
}

const EDU_TLD_RE = /\.(edu(?:\.[a-z]{2})?|ac\.[a-z]{2})$/i;
const EDU_HOST_RE = /(?:@|\.)(uni-[a-z]+\.[a-z]{2}|uba\.ar|puc\.[a-z]{2}|usp\.br|unam\.mx|polimi\.it|ethz\.ch|epfl\.ch|tudelft\.nl|mit\.edu|stanford\.edu)$/i;
const EDU_INST_RE = /\b(?:universi|institut|polytechn|politecn|facultad|college|school|escuela|academia|eth\b|mit\b|tu\s)/i;

export function isAcademicChampion(u: Pick<AdminAccount, 'email' | 'institution'>): boolean {
  if (EDU_TLD_RE.test(u.email) || EDU_HOST_RE.test(u.email)) return true;
  const inst = u.institution?.name ?? '';
  return EDU_INST_RE.test(inst);
}

export function championScore(u: AdminAccount): number {
  let score = (u.project_count ?? 0) * 3;
  if (u.milestones?.first_analysis) score += 2;
  if (u.milestones?.first_save) score += 3;
  if (u.milestones?.first_export) score += 4;
  if (isAcademicChampion(u)) score += 3;
  if (u.category === 'active') score += 3;
  return score;
}

export function rankChampions(accounts: readonly AdminAccount[], limit = 6): AdminAccount[] {
  return accounts
    .filter((u) => u.is_active && !u.is_admin && championScore(u) >= 4)
    .sort((a, b) => championScore(b) - championScore(a) || (b.project_count ?? 0) - (a.project_count ?? 0))
    .slice(0, limit);
}
