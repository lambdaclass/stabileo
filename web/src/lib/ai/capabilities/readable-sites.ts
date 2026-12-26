import { readableSite, type SiteCodes } from '../site';
import { isPlainObject } from './actions';

const readable = (o: unknown, codes: SiteCodes): unknown => {
  if (!isPlainObject(o) || !('site' in o)) return o;
  const { site, ...rest } = o;
  const read = readableSite(site, codes);
  return read === undefined ? rest : { ...rest, site: read };
};

/**
 * A corrected call with each site it carries (a shed's, a brief's, the ones of a comparison) down to
 * the values its codes can read: a value the assistant could not give twice leaves out the loads
 * that read it, which say so, and never the structure.
 */
export function withReadableSites(input: unknown, codes: SiteCodes): unknown {
  const own = readable(input, codes);
  if (!isPlainObject(own)) return own;
  const base = isPlainObject(own.base) ? own.base : null;
  const option = (o: unknown) => {
    if (!isPlainObject(o) || !isPlainObject(o.changes) || !isPlainObject(o.changes.site)) return o;
    return { ...o, changes: readable({ ...o.changes, site: { ...(isPlainObject(base?.site) ? base.site : {}), ...o.changes.site } }, codes) };
  };
  return {
    ...own,
    ...(base ? { base: readable(base, codes) } : {}),
    ...(Array.isArray(own.options) ? { options: own.options.map(option) } : {}),
  };
}
