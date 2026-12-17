import type { CategoryBasis, ListUsersParams, SortBy, SortDir, StatusFilter } from '../lib/api/admin';
import { LIFECYCLE_CATEGORIES } from '../lib/api/marketing-admin';

export const PAGE_SIZE = 50;

export interface ListQuery {
  search: string;
  status: StatusFilter;
  sortBy: SortBy;
  sortDir: SortDir;
  page: number;
  user: string | null;
  channel: string;
  activeWithin: number | null;
  inactiveFor: number | null;
  institution: string | null;
  category: string;
}

export const DEFAULT_QUERY: ListQuery = {
  search: '',
  status: 'all',
  sortBy: 'inserted_at',
  sortDir: 'desc',
  page: 1,
  user: null,
  channel: 'all',
  activeWithin: null,
  inactiveFor: null,
  institution: null,
  category: 'all',
};

export const MAX_DAYS = 3650;

const STATUSES: readonly StatusFilter[] = ['all', 'active', 'disabled'];
const SORTS: readonly SortBy[] = ['inserted_at', 'last_sign_in_at', 'last_active_at', 'email', 'name'];
const DIRS: readonly SortDir[] = ['asc', 'desc'];
export const CHANNELS = ['all', 'google', 'meta', 'tiktok', 'x', 'search', 'social', 'referral', 'email', 'direct', 'other', 'unknown'] as const;

export const CATEGORIES = ['all', ...LIFECYCLE_CATEGORIES] as const;

export function days(value: string | number | null | undefined): number | null {
  const n = typeof value === 'number' ? value : Number.parseInt(value ?? '', 10);
  if (!Number.isInteger(n) || n < 1 || String(n) !== String(value).trim()) return null;
  return Math.min(n, MAX_DAYS);
}

function oneOf<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T {
  return value !== null && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

export function parseQuery(search: string): ListQuery {
  const qs = new URLSearchParams(search);
  const page = Number.parseInt(qs.get('page') ?? '', 10);
  return {
    search: qs.get('q') ?? '',
    status: oneOf(qs.get('status'), STATUSES, DEFAULT_QUERY.status),
    sortBy: oneOf(qs.get('sort'), SORTS, DEFAULT_QUERY.sortBy),
    sortDir: oneOf(qs.get('dir'), DIRS, DEFAULT_QUERY.sortDir),
    page: Number.isFinite(page) && page >= 1 ? page : 1,
    user: qs.get('user') || null,
    channel: oneOf(qs.get('channel'), CHANNELS, 'all'),
    ...activity(qs),
    institution: qs.get('inst') || null,
    category: oneOf(qs.get('cat'), CATEGORIES, 'all'),
  };
}

function activity(qs: URLSearchParams): Pick<ListQuery, 'activeWithin' | 'inactiveFor'> {
  const activeWithin = days(qs.get('active'));
  return { activeWithin, inactiveFor: activeWithin ? null : days(qs.get('idle')) };
}

export function activitySearch(q: Pick<ListQuery, 'activeWithin' | 'inactiveFor'>, qs: URLSearchParams): void {
  if (q.activeWithin) qs.set('active', String(q.activeWithin));
  else if (q.inactiveFor) qs.set('idle', String(q.inactiveFor));
}

export function activityParams(q: Pick<ListQuery, 'activeWithin' | 'inactiveFor'>): { active_within?: number; inactive_for?: number } {
  if (q.activeWithin) return { active_within: q.activeWithin };
  if (q.inactiveFor) return { inactive_for: q.inactiveFor };
  return {};
}

export function toSearch(q: ListQuery): string {
  const qs = new URLSearchParams();
  if (q.search.trim()) qs.set('q', q.search.trim());
  if (q.status !== DEFAULT_QUERY.status) qs.set('status', q.status);
  if (q.sortBy !== DEFAULT_QUERY.sortBy) qs.set('sort', q.sortBy);
  if (q.sortDir !== DEFAULT_QUERY.sortDir) qs.set('dir', q.sortDir);
  if (q.page > 1) qs.set('page', String(q.page));
  if (q.channel !== 'all') qs.set('channel', q.channel);
  activitySearch(q, qs);
  if (q.institution) qs.set('inst', q.institution);
  if (q.category !== 'all') qs.set('cat', q.category);
  if (q.user) qs.set('user', q.user);
  const out = qs.toString();
  return out ? `?${out}` : '';
}

/** `basis` is the definition of active each row's category, and the category filter, are worked out with. */
export function toParams(q: ListQuery, basis: CategoryBasis = {}): ListUsersParams {
  return {
    search: q.search.trim() || undefined,
    status: q.status,
    channel: q.channel === 'all' ? undefined : q.channel,
    ...activityParams(q),
    institution: q.institution ?? undefined,
    category: q.category === 'all' ? undefined : q.category,
    ...basis,
    sort_by: q.sortBy,
    sort_dir: q.sortDir,
    limit: PAGE_SIZE,
    offset: (q.page - 1) * PAGE_SIZE,
  };
}

export function pageCount(total: number, limit = PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / limit));
}

export function toggleSort(q: ListQuery, column: SortBy): ListQuery {
  if (q.sortBy === column) return { ...q, sortDir: q.sortDir === 'asc' ? 'desc' : 'asc', page: 1 };
  const textual = column === 'email' || column === 'name';
  return { ...q, sortBy: column, sortDir: textual ? 'asc' : 'desc', page: 1 };
}
