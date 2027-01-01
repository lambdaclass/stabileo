/** The model's SHA-256 over what the analysis reads, in a fixed key order: two calls that build the same structure give the same fingerprint, whatever bookkeeping the store adds. */
import { sha256Hex } from '../provenance/sha256';

const STRUCTURAL = ['nodes', 'materials', 'sections', 'elements', 'supports', 'loads', 'loadCases', 'combinations', 'plates', 'quads', 'constraints', 'connectors', 'localAxisConvention', 'analysis', 'massSource'] as const;

function canonical(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v as object).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined).map((k) => [k, canonical((v as Record<string, unknown>)[k])]));
  return v;
}

export function modelFingerprint(snapshot: unknown): string {
  const s = (snapshot ?? {}) as Record<string, unknown>;
  const spectra = (s.dynamics as { spectra?: unknown[] } | undefined)?.spectra;
  const picked = { ...Object.fromEntries(STRUCTURAL.map((k) => [k, canonical(s[k] ?? null)])), ...(spectra?.length ? { spectra: canonical(spectra) } : {}) };
  return sha256Hex(new TextEncoder().encode(JSON.stringify(picked)));
}

const known = new WeakMap<object, string>();

/** The fingerprint of a snapshot the session holds: never changed in place, so computed once. */
export function fingerprintOf(snapshot: object): string {
  let f = known.get(snapshot);
  if (!f) { f = modelFingerprint(snapshot); known.set(snapshot, f); }
  return f;
}
