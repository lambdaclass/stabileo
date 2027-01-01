/**
 * One stair, two representations: the inclined plate the analysis meshes (Model › Shells) and the
 * stair the desk designs as a one-way slab. They were stated apart, with nothing tying a designed
 * stair to the plate that carries its load in the model. A flight built in the model can now be
 * designed as the same stair, and the designed stair says which stair and which of its flights it
 * is (`flightOf`), so that it follows the flight through every mesh, cut and new layout of it, and
 * starts from the flight's own loads.
 */
import { landingDepth } from '../model/building/circulation';
import { modelStore } from './model.svelte';
import { onShellsReplaced } from './shells-replaced';
import { concreteOf, onStairModelRows, saveStairs, saveStair, stairEntries, type StairEntry } from './stairs-pt';
import type { CheckRow } from '../design-contract';
import type { StairSpec } from '../model/stair';
import { findOccupancy } from '../codes/cirsoc101/live-loads';
import { circulationLive, type StoredCirculation } from '../model/building/circulation-on-plan';
import { assignFlights, storedLayout } from '../model/building/circulation-flights';

/** For each flight of a stair laid out again, by index, the desk's stair that was designed from it. */
export type FlightDesigns = ReadonlyArray<StairEntry | undefined>;

/**
 * Design the flight just built as a stair of the desk; returns its id. Its live load the flight's
 * (`live`, kN/m² of plan) or CIRSOC 101's for stairs when that is more, its landings the stair's at its ends (`landings`, plan runs, m; absent, none), ends cast with the beams, finishes 1 kN/m². `reuse`, the
 * stair designed from the same flight before it was laid out again: it is kept, with its name, its
 * bars, finishes, ends and supports and a live load its engineer typed, and given the new flight.
 */
export function designStairFromFlight(spec: StairSpec, width: number, quads: readonly number[], o: { live?: number; stair?: string; flight?: number; reuse?: StairEntry; landings?: [number, number] } = {}): string {
  // Never below CIRSOC 101's for stairs other than a dwelling's own until the engineer types less: the flight's when more.
  const live = Math.max(o.live ?? 0, codeStairLive());
  const link = { analysisQuads: [...quads], ...(o.stair !== undefined && o.flight !== undefined ? { flightOf: { stair: o.stair, flight: o.flight } } : {}) };
  const geometry = { riser: spec.riser, tread: spec.tread, steps: Math.round(spec.steps), waist: spec.waist, width, ...(o.landings ? { landingBottom: o.landings[0], landingTop: o.landings[1] } : {}) };
  if (o.reuse && stairEntries().some((e) => e.id === o.reuse!.id)) {
    const { detached: _d, flightOf: _f, ...kept } = stairEntries().find((e) => e.id === o.reuse!.id)!;
    saveStair({ ...kept, ...geometry, ...link, live: kept.liveEdited ? kept.live : live });
    return kept.id;
  }
  const n = stairEntries().length + 1;
  const taken = new Set(stairEntries().map((e) => e.id)), stamp = `st-${Date.now().toString(36)}`;
  let id = stamp;
  for (let k = 1; taken.has(id); k++) id = `${stamp}-${k}`;
  const names = new Set(stairEntries().map((e) => e.name));
  let name = `E${n}`;
  for (let k = n + 1; names.has(name); k++) name = `E${k}`;
  saveStair({ id, name, landingBottom: 0, landingTop: 0, ...geometry, ends: 'monolithic', finishes: 1, live, ...link });
  return id;
}

/** CIRSOC 101 Tabla 4.1's live load on stairs other than a dwelling's own, kN/m². */
export const codeStairLive = (): number => findOccupancy('escalera_otros')?.uniformKNm2 ?? 5;

/** The groups of the stair `uid` is, and their stored stair. */
function stairGroups(uid: string): { circulation: StoredCirculation; quads: number[] } | null {
  let circulation: StoredCirculation | null = null;
  const quads: number[] = [];
  for (const g of [...modelStore.model.groups.values()].sort((a, b) => a.id - b.id)) {
    const c = (g.data as { circulation?: StoredCirculation } | undefined)?.circulation;
    if (c?.uid !== uid) continue;
    circulation ??= c;
    quads.push(...(g.members.quads ?? []));
  }
  return circulation ? { circulation, quads } : null;
}

/** The plates of a flight of the stair `uid`, as they are now. */
export function flightPlates(uid: string, flight: number): number[] {
  const st = stairGroups(uid);
  if (!st || st.circulation.asLoads) return [];
  return assignFlights(st.circulation.width, storedLayout(st.circulation), st.quads, { nodes: modelStore.nodes, quads: modelStore.quads }).flights[flight] ?? [];
}

/** The plates of a designed stair that are in the model now: its flight's, or the plates it named that still exist. */
export function stairPlates(e: StairEntry): number[] {
  if (e.detached) return [];
  if (e.flightOf) return flightPlates(e.flightOf.stair, e.flightOf.flight);
  return (e.analysisQuads ?? []).filter((id) => modelStore.quads.has(id));
}

/**
 * How a designed stair stands with the model: `free`, stated on the desk and never built;
 * `linked`, designed from a flight the model has; `detached`, its stair deleted or put as loads;
 * `lost`, a stair of an older project whose plates are all gone, not linked again by guess; or
 * `duplicate`, a second stair of the desk designed from the same flight as an earlier one.
 */
export type StairLink = 'free' | 'linked' | 'detached' | 'lost' | 'duplicate';

export function stairLinks(entries: readonly StairEntry[] = stairEntries()): Map<string, StairLink> {
  const out = new Map<string, StairLink>();
  const claimed = new Map<string, string>();
  for (const e of entries) {
    if (e.detached) { out.set(e.id, 'detached'); continue; }
    if (!e.flightOf && !(e.analysisQuads ?? []).length) { out.set(e.id, 'free'); continue; }
    const plates = stairPlates(e);
    if (!plates.length) { out.set(e.id, e.flightOf ? 'detached' : 'lost'); continue; }
    const keys = e.flightOf ? [`f:${e.flightOf.stair}:${e.flightOf.flight}`] : plates.map((q) => `q:${q}`);
    const quadKeys = plates.map((q) => `q:${q}`);
    if ([...keys, ...quadKeys].some((k) => claimed.has(k))) { out.set(e.id, 'duplicate'); continue; }
    for (const k of [...keys, ...quadKeys]) claimed.set(k, e.id);
    out.set(e.id, 'linked');
  }
  return out;
}

/** The designed stairs of a stair deleted or put as loads (by `uid`, or in older projects by the plates it had) marked as of no stair in the model. */
export function detachDesigns(uid: string | undefined, quads: readonly number[]): void {
  markDetached(designsOfStairIds(uid, quads));
}

/** The designed stairs of the stair `uid` (or in older projects, of its plates `quads`), by the flight each was designed from. */
export function designsOfStair(uid: string | undefined, c: StoredCirculation, quads: readonly number[]): StairEntry[] {
  const layout = storedLayout(c);
  const parts = assignFlights(c.width, layout, quads, { nodes: modelStore.nodes, quads: modelStore.quads }).flights;
  const out: StairEntry[] = [];
  const links = stairLinks();
  for (const e of stairEntries()) {
    // A design of this very stair detached when it went as loads is its own again when it comes back as plates.
    if (links.get(e.id) === 'duplicate' || (e.detached && !(uid !== undefined && e.flightOf?.stair === uid))) continue;
    let k = -1;
    if (uid !== undefined && e.flightOf?.stair === uid) k = e.flightOf.flight;
    else if (!e.flightOf) {
      const mine = stairPlates(e);
      // An older stair takes the flight all its plates are on; plates on two flights say nothing for sure.
      const hits = parts.map((p) => mine.filter((q) => p.includes(q)).length);
      const on = hits.flatMap((h, i) => (h ? [i] : []));
      if (on.length === 1 && hits[on[0]!] === mine.length) k = on[0]!;
    }
    if (k >= 0 && out[k] === undefined) out[k] = e;
  }
  return out;
}

/** The ids of the designed stairs of the stair `uid` (or of its plates `quads`, in older projects). */
export function designsOfStairIds(uid: string | undefined, quads: readonly number[]): string[] {
  const gone = new Set(quads);
  return stairEntries().filter((e) => !e.detached && ((uid !== undefined && e.flightOf?.stair === uid) || (!e.flightOf && (e.analysisQuads ?? []).some((q) => gone.has(q))))).map((e) => e.id);
}

/** Mark designed stairs as of no stair in the model. */
export function markDetached(ids: readonly string[]): void {
  const on = new Set(ids);
  if (!on.size) return;
  saveStairs(stairEntries().map((e) => (on.has(e.id) ? { ...e, detached: true as const } : e)));
}

/** A designed stair whose plate is meshed again or cut names the new plates in place of the old ones. */
export function followRemeshedStairs(before: readonly number[], after: readonly number[]): void {
  const gone = new Set(before);
  const entries = stairEntries();
  if (!gone.size || !entries.some((e) => e.analysisQuads?.some((q) => gone.has(q)))) return;
  saveStairs(entries.map((e) => {
    if (!e.analysisQuads?.some((q) => gone.has(q))) return e;
    const kept = e.analysisQuads.filter((q) => !gone.has(q));
    return { ...e, analysisQuads: [...kept, ...after.filter((q) => !kept.includes(q))] };
  }));
}

/** Where a designed stair's flight is in the model: its stair, which flight of it, and the flight's plates now. */
function flightOfEntry(e: StairEntry): { circulation: StoredCirculation; flight: number; plates: number[] } | null {
  if (e.detached) return null;
  if (e.flightOf) {
    const st = stairGroups(e.flightOf.stair);
    if (!st || st.circulation.asLoads) return null;
    const plates = assignFlights(st.circulation.width, storedLayout(st.circulation), st.quads, { nodes: modelStore.nodes, quads: modelStore.quads }).flights[e.flightOf.flight] ?? [];
    return plates.length ? { circulation: st.circulation, flight: e.flightOf.flight, plates } : null;
  }
  const mine = stairPlates(e);
  if (!mine.length) return null;
  for (const g of modelStore.model.groups.values()) {
    const c = (g.data as { circulation?: StoredCirculation } | undefined)?.circulation;
    if (!c || c.asLoads || !(g.members.quads ?? []).some((q) => mine.includes(q))) continue;
    const quads = [...modelStore.model.groups.values()].filter((x) => JSON.stringify((x.data as { circulation?: StoredCirculation } | undefined)?.circulation?.path) === JSON.stringify(c.path)).flatMap((x) => x.members.quads ?? []);
    const flights = assignFlights(c.width, storedLayout(c), quads, { nodes: modelStore.nodes, quads: modelStore.quads }).flights;
    const k = flights.findIndex((f) => mine.every((q) => f.includes(q)));
    return k >= 0 ? { circulation: c, flight: k, plates: mine } : null;
  }
  return null;
}

export interface StairHypothesis {
  what: 'live' | 'waist' | 'width' | 'riser' | 'tread' | 'steps' | 'landingBottom' | 'landingTop' | 'density';
  sheet: number; model: number; unit: string;
  /** Where the sheet's value comes from, when not the engineer: CIRSOC 101's minimum for stairs. */
  source?: 'code';
  /** `safe`: the sheet asks more of the stair than the model gives it (the stair's design holds; the model carries less onto its supports); `unsafe`, the other way; `differs`, another stair. */
  effect: 'safe' | 'unsafe' | 'differs';
}

/**
 * Where a designed stair's hypotheses are not those of the flight of the model it was designed from:
 * its live load (kN/m² of plan, the model's as the stair was placed), its waist and width, its steps,
 * the landings at its ends and its concrete's weight. Null when no stair of the model says what its
 * flight is: stated on the desk alone, or built from a file's flight.
 */
export function stairHypotheses(e: StairEntry): StairHypothesis[] | null {
  const at = flightOfEntry(e);
  if (!at) return null;
  const layout = storedLayout(at.circulation);
  const f = layout.flights[at.flight];
  if (!f) return null;
  const out: StairHypothesis[] = [];
  const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol;
  const groups = [...modelStore.model.groups.values()].filter((g) => g.members.quads?.some((q) => at.plates.includes(q))).map((g) => g.id);
  const live = circulationLive({ circulation: at.circulation, quads: at.plates, groups });
  if (!near(e.live, live)) out.push({ what: 'live', sheet: e.live, model: live, unit: 'kN/m²', effect: e.live > live ? 'safe' : 'unsafe', ...(!e.liveEdited && near(e.live, codeStairLive()) ? { source: 'code' as const } : {}) });
  const shells = at.plates.map((q) => modelStore.quads.get(q)).filter((q): q is NonNullable<typeof q> => !!q);
  const waist = shells.length ? Math.min(...shells.map((q) => q.thickness)) : e.waist;
  if (!near(e.waist, waist, 1e-4)) out.push({ what: 'waist', sheet: e.waist, model: waist, unit: 'm', effect: 'differs' });
  if (!near(e.width, at.circulation.width, 1e-4)) out.push({ what: 'width', sheet: e.width, model: at.circulation.width, unit: 'm', effect: 'differs' });
  if (f.riser !== undefined && !near(e.riser, f.riser, 1e-4)) out.push({ what: 'riser', sheet: e.riser, model: f.riser, unit: 'm', effect: 'differs' });
  if (f.tread !== undefined && !near(e.tread, f.tread, 1e-4)) out.push({ what: 'tread', sheet: e.tread, model: f.tread, unit: 'm', effect: 'differs' });
  if (f.risers !== undefined && e.steps !== f.risers) out.push({ what: 'steps', sheet: e.steps, model: f.risers, unit: '', effect: 'differs' });
  const depth = (l: (typeof layout.landings)[number] | undefined) => (l ? landingDepth(f, l) : 0);
  const below = depth(layout.landings[at.flight - 1]), above = depth(layout.landings[at.flight]);
  if (!near(e.landingBottom, below, 1e-3)) out.push({ what: 'landingBottom', sheet: e.landingBottom, model: below, unit: 'm', effect: 'differs' });
  if (!near(e.landingTop, above, 1e-3)) out.push({ what: 'landingTop', sheet: e.landingTop, model: above, unit: 'm', effect: 'differs' });
  const rho = shells[0] ? modelStore.materials.get(shells[0].materialId)?.rho : undefined;
  const sheetRho = concreteOf().density;
  if (rho !== undefined && rho > 0 && !near(sheetRho, rho, 1e-6)) out.push({ what: 'density', sheet: sheetRho, model: rho, unit: 'kN/m³', effect: sheetRho > rho ? 'safe' : 'unsafe' });
  return out;
}

const LINK_TEXT: Record<Exclude<StairLink, 'free' | 'linked'>, string> = {
  detached: 'the stair of the model it was designed from was deleted, or put on its supports as loads: this design is not that of anything the model has',
  lost: 'the plates it was designed from are no longer in the model, and this older project does not say which flight it was: it is not linked again by guess',
  duplicate: 'an earlier stair of the desk is designed from the same flight of the model: this one repeats it',
};

/** The rows that say how each designed stair stands with the model: linked, its hypotheses against the flight's; else why it is not the model's. */
function modelRows(entries: readonly StairEntry[]): Map<string, CheckRow[]> {
  const links = stairLinks(entries);
  const out = new Map<string, CheckRow[]>();
  for (const e of entries) {
    const link = links.get(e.id) ?? 'free';
    if (link === 'free') continue;
    if (link !== 'linked') {
      out.set(e.id, [{ code: 'model', title: 'Designed from a flight of the model', titleKey: 'check.stair.link', formula: 'its flight is in the model', inputs: [], ratio: null, status: 'notVerified', derivation: [LINK_TEXT[link]] }]);
      continue;
    }
    const h = stairHypotheses(e);
    if (!h) continue;
    const holds = h.every((x) => x.effect === 'safe');
    const fmt = (v: number, u: string) => `${+v.toFixed(3)}${u ? ` ${u}` : ''}`;
    const effect = { safe: 'the sheet asks more of the stair: its design holds, and the model carries less onto the stair\'s supports than the sheet\'s reactions', unsafe: 'the sheet asks less of the stair than the model: its design does not hold for the stair the model solves', differs: 'the sheet designs another stair than the model solves' };
    out.set(e.id, [{
      code: 'model', title: 'Hypotheses as the flight of the model', titleKey: 'check.stair.model', formula: 'sheet = flight of the model', inputs: h.map((x) => ({ symbol: x.what, value: `${fmt(x.sheet, x.unit)} / ${fmt(x.model, x.unit)}` })),
      ratio: null, status: holds ? 'ok' : 'notVerified',
      derivation: h.length ? h.map((x) => `${x.what}: sheet ${fmt(x.sheet, x.unit)}${x.source === 'code' ? ' (CIRSOC 101, Tabla 4.1, stairs other than a dwelling\'s own)' : ''}, model ${fmt(x.model, x.unit)}: ${effect[x.effect]}`) : ['live load, waist, width, steps, landings and concrete as the flight of the model'],
    }]);
  }
  return out;
}

/** Whether the model carries a designed stair itself, as plates or as loads: its reactions put on beams as well would load it twice. */
function carriedByModel(e: StairEntry): boolean {
  if (e.flightOf && stairGroups(e.flightOf.stair)) return true;
  return stairPlates(e).length > 0;
}

onStairModelRows(modelRows, carriedByModel);
onShellsReplaced(followRemeshedStairs);
