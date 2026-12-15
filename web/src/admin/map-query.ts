import type { MapBasis, UserMapParams } from '../lib/api/admin';
import { activityParams, activitySearch, parseQuery, type ListQuery } from './list-query';

export type MapQuery = Pick<ListQuery, 'search' | 'status' | 'channel' | 'activeWithin' | 'inactiveFor' | 'institution'> & { basis: MapBasis };

export function readMapQuery(search: string): MapQuery {
  const q = parseQuery(search);
  const basis = new URLSearchParams(search).get('basis') === 'signup' ? 'signup' : 'last';
  return { search: q.search, status: q.status, channel: q.channel, activeWithin: q.activeWithin, inactiveFor: q.inactiveFor, institution: q.institution, basis };
}

export function mapSearch(q: MapQuery): string {
  const qs = new URLSearchParams();
  if (q.search.trim()) qs.set('q', q.search.trim());
  if (q.status !== 'all') qs.set('status', q.status);
  if (q.channel !== 'all') qs.set('channel', q.channel);
  activitySearch(q, qs);
  if (q.institution) qs.set('inst', q.institution);
  if (q.basis === 'signup') qs.set('basis', 'signup');
  const out = qs.toString();
  return out ? `?${out}` : '';
}

export function mapParams(q: MapQuery): UserMapParams {
  return {
    search: q.search.trim() || undefined,
    status: q.status,
    channel: q.channel === 'all' ? undefined : q.channel,
    institution: q.institution ?? undefined,
    basis: q.basis,
    ...activityParams(q),
  };
}

export function hasListFilters(q: MapQuery): boolean {
  return q.search.trim() !== '' || q.status !== 'all' || q.channel !== 'all' || q.institution !== null;
}
