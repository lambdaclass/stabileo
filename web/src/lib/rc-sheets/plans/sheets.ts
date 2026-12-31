/**
 * The reinforcement drawings as sheets: the drawings of the families and levels asked for (or of
 * one element), each at its scale, composed onto sheets of the chosen A size with the shared sheet
 * set (`sheets/sheet-set.ts`: frame, title block, model-space viewports), and written as DXF 2004
 * (one file per sheet) and one vector PDF. A drawing too large for the sheet at its scale goes on
 * the next larger size; a beam's elevation is cut at its axes instead.
 */
import type { ProjectRevision } from '../../model/project-info';
import { zipSync } from 'fflate';
import { captioned, CAPTION_MM, fitsDense, type DrawingInput } from '../../sheets/compose';
import { fittingScale, formatGeometry, type SheetFormat } from '../../sheets/formats';
import { buildSheetSet, type SetSheet } from '../../sheets/sheet-set';
import { sheetsToPdf } from '../../sheets/to-pdf';
import { dxf2004Bytes, sheetToDxf2004 } from '../../sheets/to-dxf2004';
import type { LineLayout } from '../beam-line';
import type { BeamRow } from '../beam-row';
import type { ColumnRow } from '../column-row';
import type { LevelPlan } from '../slab-plan';
import type { SlabRow } from '../slab-row';
import type { WallRow } from '../wall-row';
import type { SheetCode } from '../types';
import type { Fmt } from '../format';
import { beamPlans } from './beam-elevation';
import { columnPlans } from './column-elevation';
import { slabLevelPlans, stirredJoints } from './slab-level';
import type { PunchingRow } from '../punching-row';
import { wallPlans } from './wall-detail';
import { footingDrawn, footingPlans } from './footing-detail';
import { stairPlans } from './stair-detail';
import { settingOut } from '../fixed-points';
import type { StairRow } from '../stair-row';
import type { FootingRow } from '../footing-types';
import { columnTable } from './column-table';
import { dataTable, type PlanData } from './data-table';
import { levelRange, nameList } from './names';
import type { Tr } from './draw';
import type { GridAxis, StructurePlan } from '../structure-plan';
import { foundationPlanDrawing, foundationTable } from './foundation-plan';
import { settingOutDrawing, structurePlanDrawing } from './structure-plan';
import { replaceName } from './whole-name';

export type PlanFormat = 'A3' | 'A1' | 'A0';
export const PLAN_FORMATS: readonly PlanFormat[] = ['A3', 'A1', 'A0'];
export type PlanFamily = 'beam' | 'vertical' | 'slab' | 'footing' | 'stair';
export const PLAN_FAMILIES: readonly PlanFamily[] = ['beam', 'vertical', 'slab', 'footing', 'stair'];

/** Elevations and sections 1:`elevation`, slab plans 1:`plan`. */
export interface PlanScales { elevation: number; plan: number }
export const DEFAULT_PLAN_SCALES: PlanScales = { elevation: 20, plan: 50 };

/** `structure`: each family's level plans, drawn ahead of its elements when families are asked for. */
export interface PlanRows { line: LineLayout[]; beam: BeamRow[]; column: ColumnRow[]; slab: SlabRow[]; slabPlan: LevelPlan[]; wall: WallRow[]; footing?: FootingRow[]; stair?: StairRow[]; punching?: readonly PunchingRow[]; structure?: readonly StructurePlan[]; levels?: readonly string[];
  /** The grid's axes, and the footings left out for not verifying: the foundation plan shows where they stand. */
  axes?: readonly GridAxis[]; refusedFootings?: readonly FootingRow[];
  /** Keys of hand-set rows drawn although they do not verify: their drawings carry the Not verified mark. */
  unverified?: readonly string[];
  /** Panels drawn without the packages they share with a panel that does not verify. */
  incomplete?: readonly { key: string; name: string; with: readonly string[] }[] }

export function drawableLevels(rows: PlanRows): Record<PlanFamily, string[]> {
  const levels = (items: ReadonlyArray<{ level?: string }>) => items.map(r => r.level ?? '');
  return {
    beam: levels(rows.line),
    vertical: levels([...rows.column, ...rows.wall]),
    slab: levels(rows.slabPlan.filter(p => p.packages.length || stirredJoints(p.level, rows.punching ?? []).length)),
    footing: levels((rows.footing ?? []).filter(footingDrawn)),
    stair: levels((rows.stair ?? []).filter(r => !!r.design)),
  };
}

/** The families and levels to draw (all levels when `levels` is null), or one element by its row key. */
export interface PlanSelection { families: readonly PlanFamily[]; levels: readonly string[] | null; element?: string }

export interface PlanOptions {
  format: PlanFormat; scales: PlanScales; code: SheetCode; endZones: boolean; slabCover: number; fmt: Fmt; tr: Tr;
  data?: PlanData;
}

const levelOk = (sel: PlanSelection, level: string | undefined) => !sel.levels || sel.levels.includes(level ?? '');

/** The drawings asked for, in family order, and the level each sheet group stands for. */
export function planDrawings(rows: PlanRows, sel: PlanSelection, o: PlanOptions): { drawings: DrawingInput[]; levels: Map<string, string> } {
  const drawings: DrawingInput[] = [], levels = new Map<string, Set<string>>();
  const e = { scale: o.scales.elevation, fmt: o.fmt, tr: o.tr }, p = { scale: o.scales.plan, fmt: o.fmt, tr: o.tr };
  const fam = (f: PlanFamily) => o.tr(`rcSheets.tab.${f}`);
  const group = (f: PlanFamily, level: string | undefined) => {
    const g = fam(f);
    levels.set(g, (levels.get(g) ?? new Set()).add(level || '—'));
    return g;
  };
  const elementLevel = sel.element ? rows.slab.find((r) => r.key === sel.element)?.level : undefined;
  const want = (f: PlanFamily, key: string, level: string | undefined) => (sel.element ? key === sel.element : sel.families.includes(f) && levelOk(sel, level));
  const maxWidth = formatGeometry(o.format).drawable.x1 - formatGeometry(o.format).drawable.x0;
  const flagged = new Set(rows.unverified ?? []);
  const marked = (ds: DrawingInput[], names?: readonly string[]) => ds.map((d) => ({ ...d, title: `${d.title} — ${o.tr('rcSheets.fig.unverified')}${names ? ` (${names.join(', ')})` : ''}` }));
  const mark = (key: string, ds: DrawingInput[]) => (flagged.has(key) ? marked(ds) : ds);
  const markItems = (d: DrawingInput, items: readonly { key: string; name: string; level: string; place?: string }[], at: string) => {
    const failing = [...new Map(items.filter((it) => flagged.has(it.key)).map((it) => [it.key, it])).values()];
    const keysOf = (name: string, level?: string) => new Set(items.filter((it) => it.name === name && (level === undefined || it.level === level)).map((it) => it.key)).size;
    const names = failing.map((it) => {
      const named = it.level !== at || keysOf(it.name) > 1 ? `${it.name} · ${it.level || '—'}` : it.name;
      return keysOf(it.name, it.level) > 1 && it.place ? `${named} ${it.place}` : named;
    });
    return names.length ? marked([d], names)[0]! : d;
  };
  const alikeRows = <R extends { name: string; level?: string }>(list: readonly R[], draw: (row: R) => DrawingInput[]) => alike(list, draw, rows.levels ?? [], (n) => o.tr('rcSheets.plans.eachOf', { n }));
  const structure = (f: PlanFamily) => {
    if (sel.element || !sel.families.includes(f)) return;
    for (const sp of rows.structure ?? []) if (sp.family === f && sp.items.length && levelOk(sel, sp.level)) drawings.push(markItems(onFloor(structurePlanDrawing(sp, { ...p, group: group(f, sp.level) }, f === 'beam' ? rows.slabPlan.find((q) => q.level === sp.level)?.columns ?? [] : []), sp.level), sp.items.map((it) => ({ key: it.key, name: it.name, level: sp.level })), sp.level));
  };
  structure('beam');
  drawings.push(...alikeRows(rows.line.filter((l) => want('beam', l.key, l.level)), (line) => {
    const spans = rows.beam.filter((r) => r.demand.line?.group === line.group);
    return mark(line.key, beamPlans(line, spans, { ...e, code: o.code, maxWidth, group: group('beam', line.level) }));
  }));
  structure('vertical');
  if (!sel.element && sel.families.includes('vertical')) {
    const vertical = (rows.structure ?? []).filter((sp) => sp.family === 'vertical' && sp.items.some((it) => it.kind === 'column'));
    const order = rows.levels ?? [];
    const rank = (l: string) => { const i = order.indexOf(l); return i < 0 ? order.length : i; };
    const lowest = [...vertical].sort((a, b) => rank(a.level) - rank(b.level))[0];
    if (lowest && levelOk(sel, lowest.level)) {
      const axes = lowest.axes.map((a) => (Math.abs(a.a[0] - a.b[0]) < 1e-9 ? { name: a.name, axis: 'x' as const, at: a.a[0] } : { name: a.name, axis: 'y' as const, at: a.a[1] }));
      const so = settingOut(vertical, order, axes);
      const place = new Map(so.flatMap((r) => r.members.map((m) => [m.key, `(${o.fmt(r.x, 3)}; ${o.fmt(r.y, 3)})`] as const)));
      const placed = (it: { key: string; name: string; level: string }) => ({ ...it, ...(place.has(it.key) ? { place: place.get(it.key)! } : {}) });
      drawings.push(markItems(onFloor(settingOutDrawing(lowest, so, { ...p, group: group('vertical', lowest.level) }), lowest.level), [...lowest.items.filter((it) => it.kind === 'column').map((it) => ({ key: it.key, name: it.name, level: lowest.level })), ...so.flatMap((r) => r.members)].map(placed), lowest.level));
    }
  }
  if (!sel.element && sel.families.includes('vertical')) {
    const g = formatGeometry(o.format).drawable, listed = rows.column.filter((r) => levelOk(sel, r.level));
    for (const r of listed) group('vertical', r.level);
    drawings.push(...columnTable(listed, { ...e, code: o.code, endZones: o.endZones, group: fam('vertical'), maxWidth: g.x1 - g.x0, maxHeight: g.y1 - g.y0 - CAPTION_MM, order: rows.levels ?? [], unverified: flagged }));
  }
  drawings.push(...alikeRows(rows.column.filter((r) => want('vertical', r.key, r.level)), (row) => mark(row.key, columnPlans(row, rows.column, { ...e, code: o.code, endZones: o.endZones, group: group('vertical', row.level) }))));
  drawings.push(...alikeRows(rows.wall.filter((r) => want('vertical', r.key, r.level)), (row) => mark(row.key, wallPlans(row, rows.wall, { ...e, code: o.code, group: group('vertical', row.level) }))));
  for (const level of rows.slabPlan) {
    const pick = sel.element ? elementLevel !== undefined && level.level === elementLevel : sel.families.includes('slab') && levelOk(sel, level.level);
    const plan = sel.element ? { ...level, packages: level.packages.filter((p) => p.panels.includes(sel.element!)) } : level;
    const punching = sel.element ? [] : rows.punching ?? [];
    if (!pick || !(plan.packages.length || stirredJoints(plan.level, punching).length)) continue;
    const failing = rows.slab.filter((r) => flagged.has(r.key) && plan.packages.some((pk) => pk.panels.includes(r.key))).map((r) => r.name);
    const ds = slabLevelPlans(plan, { ...p, code: o.code, slabCover: o.slabCover, group: group('slab', plan.level) }, punching);
    const short = (rows.incomplete ?? []).filter((r) => plan.panels.some((q) => q.key === r.key) && (!sel.element || r.key === sel.element)).map((r) => o.tr('rcSheets.incomplete', { name: r.name, with: r.with.join(', ') }));
    const placed = ds.map((d) => onFloor(d, plan.level));
    const titled = short.length ? placed.map((d) => ({ ...d, title: `${d.title} — ${short.join('; ')}` })) : placed;
    drawings.push(...(failing.length ? marked(titled, failing) : titled));
  }
  if (!sel.element && sel.families.includes('footing')) {
    const listed = (rows.footing ?? []).filter((r) => levelOk(sel, r.level)), out = (rows.refusedFootings ?? []).filter((r) => levelOk(sel, r.level));
    for (const r of listed) group('footing', r.level);
    const fo = { ...p, code: o.code, group: fam('footing') }, floors = [...new Set([...listed, ...out].map((r) => r.level || '—'))], g = formatGeometry(o.format).drawable;
    const plan = foundationPlanDrawing(listed, out, rows.axes ?? [], fo);
    const items = listed.map((r) => ({ key: r.key, name: r.name, level: r.level ?? '' }));
    if (plan) drawings.push(markItems({ ...plan, floors }, items, floors.length === 1 ? listed[0]!.level ?? '' : ''), ...foundationTable(listed, flagged, { ...fo, maxHeight: g.y1 - g.y0 - CAPTION_MM }).map((d) => ({ ...d, floors })));
  }
  drawings.push(...alikeRows((rows.footing ?? []).filter((r) => want('footing', r.key, r.level)), (row) => mark(row.key, footingPlans(row, { ...e, code: o.code, group: group('footing', row.level) }))));
  drawings.push(...alikeRows((rows.stair ?? []).filter((r) => want('stair', r.key, r.level)), (row) => mark(row.key, stairPlans(row, { ...e, code: o.code, group: group('stair', row.level) }))));
  if (o.data && !sel.element && drawings.length) {
    const shown = <R extends { level?: string }>(f: PlanFamily, list: readonly R[] | undefined) => (sel.families.includes(f) ? (list ?? []).filter((r) => levelOk(sel, r.level)) : []);
    const table = dataTable({
      line: shown('beam', rows.line), column: shown('vertical', rows.column), wall: shown('vertical', rows.wall),
      slab: shown('slab', rows.slab), footing: shown('footing', rows.footing), stair: shown('stair', rows.stair),
    }, o.data, o.code, o.slabCover, o.tr);
    const lead = drawings.find((x) => x.group)?.group;
    if (table) drawings.unshift({ ...table, ...(lead ? { group: lead } : {}) });
  }
  return { drawings, levels: new Map([...levels].map(([g, at]) => [g, [...at].join(', ')])) };
}

const onFloor = (d: DrawingInput, level: string | undefined): DrawingInput => ({ ...d, floors: [level || '—'] });

/**
 * Elements whose drawings are the same but for their name and their level drawn once, under all
 * their names and levels (`C1–C3 · N1–N6`). The schedule is each one's, and says so.
 */
function alike<R extends { name: string; level?: string }>(rows: readonly R[], draw: (row: R) => DrawingInput[], order: readonly string[], eachOf: (n: number) => string): DrawingInput[] {
  const groups = new Map<string, { rows: R[]; drawings: DrawingInput[] }>();
  const anon = (d: DrawingInput, name: string) => ({ ...d, key: '', title: replaceName(d.title, name, () => '§'), primitives: d.primitives.map((p) => (p.kind === 'text' ? { ...p, text: replaceName(p.text, name, () => '§') } : p)) });
  for (const row of rows) {
    const ds = draw(row), sig = JSON.stringify(ds.map((d) => anon(d, row.name))), same = groups.get(sig);
    if (same) same.rows.push(row);
    else groups.set(sig, { rows: [row], drawings: ds });
  }
  return [...groups.values()].flatMap((g) => {
    const name = g.rows[0]!.name, floors = [...new Set(g.rows.map((r) => r.level || '—'))];
    const all = nameList(g.rows.map((r) => r.name)), at = `${all} · ${levelRange(floors, order)}`;
    return g.drawings.map((d) => ({
      ...d, floors, title: `${replaceName(d.title, name, (nth) => (nth ? all : at))}${d.paper && g.rows.length > 1 ? ` — ${eachOf(g.rows.length)}` : ''}`,
      primitives: g.rows.length === 1 ? d.primitives : d.primitives.map((p) => (p.kind === 'text' && p.text === name ? { ...p, text: all } : p)),
    }));
  });
}

const ORDER: readonly SheetFormat[] = ['A3', 'A2', 'A1', 'A0'];

/** Each drawing on the chosen size when it fits there at its scale, else on the smallest larger one that holds it; on A0 at a smaller scale when none does. */
export function fitFormats(drawings: readonly DrawingInput[], format: PlanFormat): { drawings: DrawingInput[]; moved: string[] } {
  const moved: string[] = [];
  const holds = (d: DrawingInput, f: SheetFormat, s: number) => fitsDense(formatGeometry(f), captioned(d, s).w, captioned(d, s).h);
  const out = drawings.map((d) => {
    const s = d.paper ? 1 : d.scale ?? 1;
    if (holds(d, format, s)) return d;
    const larger = ORDER.slice(ORDER.indexOf(format) + 1).find((f) => holds(d, f, s));
    moved.push(d.key);
    if (larger) return { ...d, format: larger };
    const g = formatGeometry('A0').drawable;
    return { ...d, format: 'A0' as SheetFormat, scale: fittingScale(d.width, d.height, g.x1 - g.x0, g.y1 - g.y0 - CAPTION_MM) ?? 500 };
  });
  return { drawings: out, moved };
}

export interface PlanProject { name: string; author: string; licence: string; date: string; client?: string; checker?: string; approver?: string; jobNumber?: string; site?: string; revision?: ProjectRevision }

export function planSheets(drawings: readonly DrawingInput[], levels: ReadonlyMap<string, string>, format: PlanFormat, project: PlanProject, tr: Tr): SetSheet[] {
  const L = (k: string) => tr(`rcSheets.plans.tb.${k}`), whose = [project.client, project.site].filter(Boolean).join(' · ').replace(/[{}]/g, '');
  return buildSheetSet({
    drawings: fitFormats(drawings, format).drawings, settings: { format, prefix: 'E-', start: 0 }, label: (k) => tr(k), dense: true,
    project: { project: project.name, status: tr('rcSheets.testingNotice'), ...(project.client ? { client: project.client } : {}), designer: project.author, ...(project.checker ? { checker: project.checker } : {}), ...(project.approver ? { approver: project.approver } : {}), ...(project.jobNumber ? { jobNumber: project.jobNumber } : {}), ...(project.site ? { site: project.site } : {}) },
    ...(project.revision ? { projectRevision: project.revision } : {}),
    titleBlock: {
      layout: 'standard',
      lines: [...(whose ? [`${L('level')}: {planta} · ${L('date')}: {fecha}`, whose] : [`${L('level')}: {planta}`, `${L('date')}: {fecha}`]), `${L('author')}: {profesional} · ${L('licence')}: {matricula}`],
      values: { obra: project.name, profesional: project.author, matricula: project.licence, fecha: project.date },
    },
    floorOf: (g) => (g === undefined ? undefined : levels.get(g) || '—'),
  }).slice(1);
}

export interface PlanFile { name: string; data: Uint8Array }

export function planFiles(sheets: readonly SetSheet[], kinds: { dxf: boolean; pdf: boolean }, base: string, title: string): PlanFile[] {
  const out: PlanFile[] = [];
  if (kinds.dxf) for (const s of sheets) out.push({ name: `${base}-${s.number}.dxf`, data: dxf2004Bytes(sheetToDxf2004(s)) });
  if (kinds.pdf && sheets.length) out.push({ name: `${base}.pdf`, data: sheetsToPdf(sheets.map((s) => ({ width: s.width, height: s.height, primitives: s.primitives })), title) });
  return out;
}

/** One file as it is, several in one zip. */
export function planDownload(files: readonly PlanFile[], base: string): { name: string; data: Uint8Array; mime: string } | null {
  if (!files.length) return null;
  if (files.length === 1) { const f = files[0]!; return { ...f, mime: f.name.endsWith('.pdf') ? 'application/pdf' : 'application/dxf' }; }
  return { name: `${base}.zip`, data: zipSync(Object.fromEntries(files.map((f) => [f.name, f.data]))), mime: 'application/zip' };
}
