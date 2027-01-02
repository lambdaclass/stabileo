import { modelStore } from '../../store/model.svelte';
import { sheetsForDocuments } from '../../store/rc-sheets-reinforcement';
import { sheetsSchedule } from '../../store/rc-sheets-schedule';
import { sheetsStateFingerprint } from '../../store/rc-sheets-state';
import type { Building } from '../building';
import { currentBuilding } from '../project';
import { commitWorks, works } from './records';
import type { SteelTaken } from './types';

interface Marked { key: string; name: string; level?: string | undefined }
interface Row { elements: readonly string[]; kg: number }

/**
 * The kilograms of bars of each element of the building, from the bending schedule of PRO's concrete
 * sheets. The schedule names the model's group, and of a column its storey too. The bars of a floor
 * run across all its slabs and are one element there: they go to each slab by its concrete.
 */
export function steelByElement(schedule: { rows: readonly Row[]; marked: readonly Marked[] }, b: Building): { byUid: Record<string, number>; other: number } {
  const kg = new Map<string, number>(), marked = new Map(schedule.marked.map((m) => [m.key, m])), names = new Map(b.levels.map((l) => [l.id, l.name]));
  for (const r of schedule.rows) for (const k of r.elements) kg.set(k, (kg.get(k) ?? 0) + r.kg / r.elements.length);
  const built = b.elements.filter((e) => e.piece && !e.opening), owners = (key: string): typeof built => {
    const m = marked.get(key), level = (e: (typeof built)[number]) => names.get(e.levelId) === m?.level;
    if (key.startsWith('slabplan:')) return built.filter((e) => e.kind === 'slab' && level(e));
    if (key.startsWith('stair:')) return built.filter((e) => (e.kind === 'stair' || e.kind === 'ramp') && e.mark === m?.name).slice(0, 1);
    const group = Number(/^[a-z]+:(\d+)/i.exec(key)?.[1] ?? NaN), mine = built.filter((e) => e.piece!.groupId === group);
    return mine.length > 1 ? mine.filter(level).slice(0, 1) : mine;
  };
  const byUid: Record<string, number> = {};
  let other = 0;
  for (const [key, v] of kg) {
    const to = owners(key), volume = to.reduce((s, e) => s + e.volume, 0);
    if (!to.length || !(volume > 0)) { other += v; continue; }
    for (const e of to) byUid[e.uid] = (byUid[e.uid] ?? 0) + (v * e.volume) / volume;
  }
  return { byUid, other };
}

/** What the sheets say now, or null while the project is not solved and designed. */
export function steelNow(): SteelTaken | null {
  const rows = sheetsForDocuments();
  if (!rows) return null;
  const { byUid, other } = steelByElement(sheetsSchedule(rows), currentBuilding());
  const round = (v: number) => Math.round(v * 100) / 100;
  return { from: sheetsStateFingerprint(), at: new Date().toISOString(), code: rows.code, kg: Object.fromEntries(Object.entries(byUid).map(([k, v]) => [k, round(v)])), ...(other > 0.5 ? { other: round(other) } : {}) };
}

/** Keeps the sheets' bars with the site's records, so that they are there when the project is opened without its results. */
export function takeSteel(): boolean {
  const now = steelNow(), had = works().steel;
  if (!now || (had && had.from === now.from && JSON.stringify(had.kg) === JSON.stringify(now.kg))) return false;
  modelStore.withoutUndo(() => commitWorks({ steel: now }));
  return true;
}
/** Whether the bars that are kept are those of the project as it stands. */
export const steelCurrent = (): boolean => works().steel?.from === sheetsStateFingerprint();
