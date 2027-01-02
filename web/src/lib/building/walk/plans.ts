import { isDate, newId, today, type By } from '../works/records';
import { commitWalk, photosOf, walkData } from './marks';
import { fileOf, keepFile } from './files';
import { changedCells, eitherChanged } from './page-change';
import { greyOfBlob, type ReadPage } from './page-file';
import { widthInMetres } from './places';
import type { Alignment, PlanVersion, SitePlan, WalkData } from './types';

export interface PageDraft { read: ReadPage; number: string; title: string; /** The plan it is a new version of. */ of?: string; label: string; date: string }
const same = (a: string, b: string) => a.trim().toLowerCase().replace(/[-. ]/g, '') === b.trim().toLowerCase().replace(/[-. ]/g, '');
export const latest = (p: SitePlan): PlanVersion => p.versions[p.versions.length - 1]!;
/** A, B, C… Z, AA; 1, 2, 3; 00, 01: the one after the last. */
export function nextLabel(last: string | undefined): string {
  if (!last) return 'A';
  const n = /^(.*?)(\d+)$/.exec(last);
  if (n) return `${n[1]}${String(Number(n[2]) + 1).padStart(n[2]!.length, '0')}`;
  if (!/^[A-Z]+$/.test(last)) return `${last}-2`;
  let i = last.length - 1, out = '';
  while (i >= 0 && last[i] === 'Z') { out = `A${out}`; i--; }
  return i < 0 ? `A${out}` : `${last.slice(0, i)}${String.fromCharCode(last.charCodeAt(i) + 1)}${out}`;
}
/** What each page read looks to be: a new version of the plan that has its number, or a new one. */
export function draftOf(read: ReadPage, plans: readonly SitePlan[] = walkData().plans): PageDraft {
  const had = read.number ? plans.find((p) => same(p.number, read.number)) : plans.find((p) => same(p.title, read.name));
  return { read, number: had?.number ?? read.number, title: had?.title ?? read.name, ...(had ? { of: had.id } : {}), label: nextLabel(had && latest(had).label), date: today() };
}

export type PlanProblem = 'title' | 'date' | 'label' | 'twice' | 'taken' | 'notKept';
export function draftProblem(list: readonly PageDraft[], plans: readonly SitePlan[] = walkData().plans): { at: number; problem: PlanProblem } | null {
  for (const [at, x] of list.entries()) {
    const had = plans.find((p) => p.id === x.of);
    if (!x.title.trim()) return { at, problem: 'title' };
    if (!isDate(x.date)) return { at, problem: 'date' };
    if (!x.label.trim() || had?.versions.some((v) => same(v.label, x.label))) return { at, problem: 'label' };
    if (x.of && list.some((y, i) => i !== at && y.of === x.of)) return { at, problem: 'twice' };
    if (!x.of && x.number.trim() && (plans.some((p) => same(p.number, x.number)) || list.some((y, i) => i < at && !y.of && same(y.number, x.number)))) return { at, problem: 'taken' };
  }
  return null;
}

/** Keeps the files on this device and then adds the plans: none is named that the device does not hold. */
export async function addPlans(list: readonly PageDraft[], by: By): Promise<{ ids: string[] } | { at: number; problem: PlanProblem }> {
  const wrong = draftProblem(list);
  if (wrong) return wrong;
  const files = new Map<File, string>(), made: Array<{ of?: string; number: string; title: string; version: PlanVersion }> = [];
  for (const [at, x] of list.entries()) {
    try {
      const { read } = x, file = files.get(read.file) ?? (await keepFile(read.file, read.file.name));
      files.set(read.file, file);
      const before = x.of ? walkData().plans.find((p) => p.id === x.of) : undefined, last = before && latest(before), was = last && (await fileOf(last.picture));
      const fits = !!last && Math.abs(last.height / last.width - read.height / read.width) < 0.01;
      made.push({
        ...(x.of ? { of: x.of } : {}), number: x.number.trim(), title: x.title.trim(),
        version: {
          id: newId('v'), label: x.label.trim(), date: x.date, at: new Date().toISOString(), by: by.name.trim(), file, name: read.file.name, page: read.page, picture: await keepFile(read.picture, `${read.name}.jpg`), width: read.width, height: read.height,
          ...(fits && last.align ? { align: last.align } : {}), ...(last ? { changed: was && fits ? changedCells(await greyOfBlob(was), read.grey) : 'f'.repeat(16 * Math.ceil((64 * read.height) / read.width)) } : {}),
        },
      });
    } catch { return { at, problem: 'notKept' }; }
  }
  const plans = [...walkData().plans], ids: string[] = [];
  for (const m of made) {
    const i = m.of ? plans.findIndex((p) => p.id === m.of) : -1;
    if (i >= 0) { plans[i] = { ...plans[i]!, versions: [...plans[i]!.versions, m.version] }; ids.push(plans[i]!.id); }
    else { const id = newId('g'); plans.push({ id, number: m.number, title: m.title, versions: [m.version] }); ids.push(id); }
  }
  commitWalk({ plans: plans.sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }) || a.title.localeCompare(b.title)) }, by.name.trim() ? by : undefined);
  return { ids };
}

export function renamePlan(id: string, number: string, title: string): boolean {
  const { plans } = walkData();
  if (!title.trim() || (number.trim() && plans.some((p) => p.id !== id && same(p.number, number)))) return false;
  commitWalk({ plans: plans.map((p) => (p.id === id ? { ...p, number: number.trim(), title: title.trim() } : p)) });
  return true;
}
const patchVersion = (id: string, version: string, patch: (v: PlanVersion) => PlanVersion) => commitWalk({ plans: walkData().plans.map((p) => (p.id === id ? { ...p, versions: p.versions.map((v) => (v.id === version ? patch(v) : v)) } : p)) });
export function alignPlan(id: string, version: string, align: Alignment): boolean {
  const w = widthInMetres(align);
  if (!(w > 0.2 && w < 20_000)) return false;
  patchVersion(id, version, (v) => ({ ...v, align }));
  return true;
}
export const freePlan = (id: string, version: string): void => patchVersion(id, version, ({ align: _a, ...v }) => v);
/** Takes a version out, or the plan with its only one. What has marks on it stays. */
export function removeVersion(id: string, version: string): boolean {
  const d = walkData(), p = d.plans.find((x) => x.id === id);
  if (!p || d.marks.some((m) => m.spot.page?.on === 'plan' && m.spot.page.version === version)) return false;
  const at = p.versions.findIndex((v) => v.id === version), gone = p.versions[at], next = p.versions[at + 1];
  if (!gone) return false;
  const versions = p.versions.filter((v) => v !== gone).map((v) => { if (v !== next) return v; const { changed, ...rest } = v; return at && changed && gone.changed ? { ...rest, changed: eitherChanged(gone.changed, changed) } : rest; });
  commitWalk({ plans: versions.length ? d.plans.map((x) => (x === p ? { ...p, versions } : x)) : d.plans.filter((x) => x !== p) });
  return true;
}

/** Every file the project names. */
export const filesNamed = (d: WalkData = walkData()): Set<string> => new Set([...d.plans.flatMap((p) => p.versions.flatMap((v) => [v.file, v.picture])), ...d.marks.flatMap(photosOf).map((p) => p.id), ...(d.reports ?? []).map((r) => r.file)]);
