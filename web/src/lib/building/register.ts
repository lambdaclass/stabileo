export type ElementKind = 'wall' | 'column' | 'beam' | 'brace' | 'slab' | 'stair' | 'ramp' | 'footing' | 'floor' | 'ceiling' | 'roof' | 'room' | 'door' | 'window' | (string & {});

/** Where an element was last seen: its box in plan and height, m. */
export type Box = [number, number, number, number, number, number];

/** An element of the structure as the model holds it now. `ref` is the model's own handle, which an edit may replace. */
export interface Sighting { ref: string; kind: ElementKind; mark: string; box: Box }

export interface RegisterEntry extends Sighting { uid: string; gone?: true }

const HASH = 0x01000193;
function hash(text: string): string {
  let a = 0x811c9dc5, b = 0x9e3779b9;
  for (let i = 0; i < text.length; i++) { a = Math.imul(a ^ text.charCodeAt(i), HASH); b = Math.imul(b ^ text.charCodeAt(i), 0x85ebca6b) ^ (b >>> 13); }
  return (a >>> 0).toString(36).padStart(7, '0') + (b >>> 0).toString(36).padStart(7, '0');
}

const span = (b: Box, k: 0 | 1 | 2) => Math.max(b[k + 3]! - b[k]!, 0.02);
const shared = (a: Box, b: Box, k: 0 | 1 | 2) => Math.max(0, Math.min(a[k]! + span(a, k), b[k]! + span(b, k)) - Math.max(a[k]!, b[k]!));

/** How much two boxes are the same place: 1 the same, 0 apart. */
export function overlap(a: Box, b: Box): number {
  let both = 1, va = 1, vb = 1;
  for (const k of [0, 1, 2] as const) { both *= shared(a, b, k); va *= span(a, k); vb *= span(b, k); }
  return both / (va + vb - both);
}

const SAME_PLACE = 0.4;
const roundBox = (b: Box): Box => b.map((v) => Math.round(v * 1000) / 1000) as Box;

/**
 * Gives every element of the structure the identity it already had: by its handle while it keeps
 * its kind, else by the place it stands in. What matches nothing is new; what is no longer in the
 * model stays as `gone`, so a record made about it still says what it was.
 */
export function reconcile(before: readonly RegisterEntry[], now: readonly Sighting[]): RegisterEntry[] {
  const byRef = new Map(before.filter((e) => !e.gone).map((e) => [e.ref, e]));
  const taken = new Set<string>();
  const match = new Map<Sighting, RegisterEntry>();
  for (const s of now) {
    const e = byRef.get(s.ref);
    if (e && e.kind === s.kind) { match.set(s, e); taken.add(e.uid); }
  }
  const candidates: Array<{ s: Sighting; e: RegisterEntry; k: number }> = [];
  for (const s of now) {
    if (match.has(s)) continue;
    for (const e of before) {
      if (taken.has(e.uid) || e.kind !== s.kind) continue;
      const k = overlap(e.box, s.box);
      if (k >= SAME_PLACE) candidates.push({ s, e, k });
    }
  }
  candidates.sort((a, b) => b.k - a.k || a.s.ref.localeCompare(b.s.ref) || a.e.uid.localeCompare(b.e.uid));
  for (const c of candidates) if (!match.has(c.s) && !taken.has(c.e.uid)) { match.set(c.s, c.e); taken.add(c.e.uid); }
  const used = new Set(before.map((e) => e.uid));
  const fresh = (s: Sighting): string => {
    for (let n = 0; ; n++) { const uid = `s${hash(`${s.kind}|${s.ref}|${n}`)}`; if (!used.has(uid)) { used.add(uid); return uid; } }
  };
  const live = now.map((s) => ({ uid: match.get(s)?.uid ?? fresh(s), ref: s.ref, kind: s.kind, mark: s.mark, box: roundBox(s.box) }));
  const gone = before.filter((e) => !taken.has(e.uid)).map((e) => ({ ...e, gone: true as const }));
  return [...live, ...gone];
}

export const sameRegister = (a: readonly RegisterEntry[], b: readonly RegisterEntry[]): boolean => JSON.stringify(a) === JSON.stringify(b);
