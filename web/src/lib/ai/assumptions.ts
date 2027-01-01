import { planAxis, planValue } from '../axes/plan-names';
import { supportNameShown } from '../axes/user-names';
import { i18n, t, tp } from '../i18n';
import { BUILDING_LIMITS, SIZE_RANGES, buildingCounts, type BuildingSpec } from '../pro/ai-building/spec';
import type { PlanBuildingSpec } from '../pro/ai-building/plan-spec';
import type { GeneratedSpec } from './capabilities/parametric';
import { concreteColumnsSaid } from './capabilities/concrete-columns';
import { taperSaid, type TaperedRole } from './capabilities/shed-taper';
import { projectAids } from './project-aids';
import { editedIn, localNumber, roundedAs, said, saidIn, sizesSaid } from './said-units';
import { uiStore } from '../store/ui.svelte';
import { toDisplay, unitLabel } from '../utils/units';
import { FOOT_M, KIP_KN, LBF_KN, TF_KN } from '../utils/unit-atoms';
import type { ShedParams } from '../engine/generators/shed';
import type { TrussParams } from '../engine/generators/truss-topology';
import { FOOTBRIDGE_DEFLECTION_N, FOOTBRIDGE_MIN_FREQUENCY_HZ, type FootbridgeParams } from '../engine/generators/footbridge';
import { readingText, readingsOf, siteCodesOf, SITE_ROLES, withSiteValue, type Site } from './site';
import { loadCodeFor } from '../codes/families';
import { te } from '../i18n/engine-text';
import { regulationsStore } from '../store/regulations.svelte';
import type { PlacedNotes } from './generated-place';
import { TIE_PROFILE, TIE_SPACING_M } from './capabilities/chord-ties';

/** Where a value in a draft came from: the person's own words, the AI's choice, or a rule of the app. */
export type AssumptionSource = 'message' | 'assistant' | 'app';

export type EditableField = 'column.b' | 'column.h' | 'beam.b' | 'beam.h' | 'slabThickness' | 'wallThickness' | 'deadLoad' | 'liveLoad' | `site.${string}`;

export interface EditableValue { field: EditableField; value: number; unit: string; label?: string; /** How many of `unit` make one of what `value` is kept in, when they differ. */ per?: number }

export interface Assumption {
  key: string;
  label: string;
  value: string;
  source: AssumptionSource;
  edit?: EditableValue[];
}

export type AnyBuildingSpec = BuildingSpec | PlanBuildingSpec;

const isPlan = (s: AnyBuildingSpec): s is PlanBuildingSpec => (s as PlanBuildingSpec).kind === 'plan';

export function numbersIn(text: string): number[] {
  return [...text.matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(',', '.'))).filter(Number.isFinite);
}

/** Whether every value appears in the text, in metres, centimetres or millimetres. */
export function mentioned(text: string, ...metres: number[]): boolean {
  const numbers = numbersIn(text);
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b));
  const inches = unitLabel('sectionDim', uiStore.unitSystem) === 'in';
  return metres.every((v) => numbers.some((n) => near(n, v) || near(n, v * 100) || near(n, v * 1000) || (inches && roundedAs(n, v / 0.0254))));
}

const NUM = String.raw`\d+(?:[.,]\d+)?`;
const LENGTH_RUN = new RegExp(String.raw`(${NUM}(?:\s*(?:,|;|\/|-|x|×|y|e|und|et|and|by|por)\s*${NUM})*)\s*(mm|cm|m(?:ts?|etros?|eters?|etres?|ètres?|eter)?|ft|feet|foot|pies?|inch(?:es)?|pulgadas?|"|')(?![a-zà-ÿ²³2])`, 'gi');
const FT = 0.3048, IN = 0.0254;
const UNIT_METRES: Record<string, number> = { mm: 0.001, cm: 0.01, ft: FT, feet: FT, foot: FT, pie: FT, pies: FT, "'": FT, inch: IN, inches: IN, pulgada: IN, pulgadas: IN, '"': IN };
const METRIC = /^(mm|cm|m)/;

interface Written { value: number; metric: boolean }
function lengthsWritten(text: string): Written[] {
  const out: Written[] = [];
  for (const m of text.matchAll(LENGTH_RUN)) {
    const unit = m[2]!.toLowerCase(), scale = UNIT_METRES[unit] ?? 1;
    for (const n of numbersIn(m[1]!)) out.push({ value: n * scale, metric: METRIC.test(unit) });
  }
  return out;
}

/** The lengths written with their unit, in metres: "5 m", "3,20 m", "5 y 6 m", "30x50 cm", "20 ft". */
export const lengthsIn = (text: string): number[] => lengthsWritten(text).map((w) => w.value);

/** Whether every length appears in the text with a unit, so a bare "3 storeys" does not count as a 3 m storey. */
export function lengthMentioned(text: string, ...metres: number[]): boolean {
  const written = lengthsWritten(text);
  return metres.every((v) => written.some((n) => (n.metric ? Math.abs(n.value - v) < 1e-6 * Math.max(1, Math.abs(v)) : roundedAs(n.value, v))));
}

const LOAD_UNIT: Record<string, number> = { kn: 1, kpa: 1, kgf: TF_KN / 1000, kg: TF_KN / 1000, tf: TF_KN, t: TF_KN, psf: LBF_KN / FOOT_M ** 2, ksf: KIP_KN / FOOT_M ** 2 };
/** Whether a surface load is written in the text with its unit (kN/m², kPa, kgf/m², psf), so a bare "2 bays" does not count. */
export function loadMentioned(text: string, v: number): boolean {
  return [...text.matchAll(/(\d+(?:[.,]\d+)?)\s*(?:(kn|kgf?|tf?)\s*\/\s*m(?:2|²)|(kpa|psf|ksf))/gi)].some((m) => {
    const n = Number(m[1]!.replace(',', '.')), per = LOAD_UNIT[(m[2] ?? m[3])!.toLowerCase()]!;
    return per === 1 ? Math.abs(n - v) < 1e-6 : roundedAs(n * per, v);
  });
}

const fmt = localNumber;
const by = (text: string, ...values: number[]): AssumptionSource => (mentioned(text, ...values) ? 'message' : 'assistant');

function storeys(levels: Array<{ z: number }>, text: string): Assumption {
  const heights = levels.slice(1).map((l, k) => l.z - levels[k]!.z);
  const same = heights.every((h) => Math.abs(h - heights[0]!) < 1e-6);
  return {
    key: 'storeys',
    label: t('ai.as.storeys'),
    value: same ? tp('ai.as.storeysValue', { n: heights.length, h: fmt(heights[0] ?? 0) }) : levels.slice(1).map((l) => saidIn(l.z, 'm').text).join('; ') + ` ${saidIn(0, 'm').unit}`,
    source: lengthMentioned(text, ...new Set(same ? heights.slice(0, 1) : levels.slice(1).map((l) => l.z))) ? 'message' : 'assistant',
  };
}

function loads(s: AnyBuildingSpec, text: string): Assumption[] {
  return [
    { key: 'dead', label: t('ai.as.dead'), value: said(s.deadLoad, 'kN/m²'), source: loadMentioned(text, s.deadLoad) ? 'message' : 'assistant', edit: [{ field: 'deadLoad', value: s.deadLoad, ...editedIn('kN/m²') }] },
    { key: 'live', label: t('ai.as.live'), value: said(s.liveLoad, 'kN/m²'), source: loadMentioned(text, s.liveLoad) ? 'message' : 'assistant', edit: [{ field: 'liveLoad', value: s.liveLoad, ...editedIn('kN/m²') }] },
    { key: 'selfWeight', label: t('ai.as.selfWeight'), value: t('ai.as.selfWeightValue'), source: 'app' },
  ];
}

/** What a drafted building assumes, each with where it came from; `concrete` is the material the draft used. */
export function buildingAssumptions(s: AnyBuildingSpec, text: string, concrete: string): Assumption[] {
  const common: Assumption[] = [
    { key: 'concrete', label: t('ai.as.concrete'), value: concrete, source: text.toLowerCase().includes(concrete.toLowerCase()) ? 'message' : 'app' },
    { key: 'base', label: t('ai.as.base'), value: t('ai.as.baseFixed'), source: 'app' },
  ];
  if (isPlan(s)) {
    return [
      { key: 'drawing', label: t('ai.as.drawing'), value: tp('ai.as.drawingValue', { columns: s.columns.length, beams: s.beams.length, slabs: s.slabs.length, walls: s.walls.length }), source: 'assistant' },
      storeys(s.levels, text),
      ...common,
      ...loads(s, text),
    ];
  }
  const n = buildingCounts(s), along = (v: number) => saidIn(v, 'm').text;
  const out: Assumption[] = [
    {
      key: 'grid',
      label: t('ai.as.grid'),
      value: `${planAxis('x')} ${s.axesX.map((v) => along(planValue('x', v))).join('; ')} · ${planAxis('y')} ${s.axesY.map((v) => along(planValue('y', v))).join('; ')} ${saidIn(0, 'm').unit}`,
      source: lengthMentioned(text, ...spacings(s.axesX), ...spacings(s.axesY)) ? 'message' : 'assistant',
    },
    storeys(s.levels, text),
  ];
  if (n.columns) out.push({ key: 'column', label: t('ai.as.column'), value: sizesSaid(s.column.b, s.column.h), source: by(text, s.column.b, s.column.h), edit: [{ field: 'column.b', value: s.column.b * 100, ...editedIn('cm') }, { field: 'column.h', value: s.column.h * 100, ...editedIn('cm') }] });
  if (n.beams) out.push({ key: 'beam', label: t('ai.as.beam'), value: sizesSaid(s.beam.b, s.beam.h), source: by(text, s.beam.b, s.beam.h), edit: [{ field: 'beam.b', value: s.beam.b * 100, ...editedIn('cm') }, { field: 'beam.h', value: s.beam.h * 100, ...editedIn('cm') }] });
  if (n.slabs) out.push({ key: 'slab', label: t('ai.as.slab'), value: sizesSaid(s.slabThickness), source: by(text, s.slabThickness), edit: [{ field: 'slabThickness', value: s.slabThickness * 100, ...editedIn('cm') }] });
  if (n.walls) out.push({ key: 'wall', label: t('ai.as.wall'), value: sizesSaid(s.wallThickness), source: by(text, s.wallThickness), edit: [{ field: 'wallThickness', value: s.wallThickness * 100, ...editedIn('cm') }] });
  return [...out, ...common, ...loads(s, text)];
}

function spacings(axes: number[]): number[] {
  return [...new Set(axes.slice(1).map((v, k) => Math.round((v - axes[k]!) * 1000) / 1000))];
}

const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v));

/** The spec with the values the person changed, kept inside the ranges a drafted building accepts. */
export function withEdits<S extends AnyBuildingSpec>(s: S, edits: Partial<Record<EditableField, number>>): S {
  const m = (field: EditableField) => (edits[field] === undefined ? undefined : edits[field]! / 100);
  const load = (v: number | undefined, was: number) => (v === undefined || !Number.isFinite(v) ? was : clamp(v, [0, BUILDING_LIMITS.maxLoad]));
  const out = { ...s, deadLoad: load(edits.deadLoad, s.deadLoad), liveLoad: load(edits.liveLoad, s.liveLoad) };
  if (isPlan(out)) return out as S;
  const size = (field: EditableField, range: readonly [number, number], was: number) => {
    const v = m(field);
    return v === undefined || !Number.isFinite(v) ? was : clamp(v, range);
  };
  return {
    ...out,
    column: { b: size('column.b', SIZE_RANGES['column.b'], out.column.b), h: size('column.h', SIZE_RANGES['column.h'], out.column.h) },
    beam: { b: size('beam.b', SIZE_RANGES['beam.b'], out.beam.b), h: size('beam.h', SIZE_RANGES['beam.h'], out.beam.h) },
    slabThickness: size('slabThickness', SIZE_RANGES.slab_thickness, out.slabThickness),
    wallThickness: size('wallThickness', SIZE_RANGES.wall_thickness, out.wallThickness),
  } as S;
}

type Pair<T> = [number, T];

/** What a model the AI wrote member by member assumes: its materials, sections, supports and loads. */
interface SaidSection { name: string; a: number; iy?: number; iz: number; declared?: boolean }
const big = (v: number) => v.toLocaleString(i18n.locale, { maximumSignificantDigits: 4, useGrouping: false });
/** A section property at a section's scale: cm² and cm⁴, or the project's units. */
const small = (v: number, q: 'area' | 'inertia') => { const us = uiStore.unitSystem; return us === 'SI' ? `${big(v * (q === 'area' ? 1e4 : 1e8))} ${q === 'area' ? 'cm²' : 'cm⁴'}` : `${big(toDisplay(v, q, us))} ${unitLabel(q, us)}`; };
/** A section by its name, and by its numbers when those are all there is of it: no shape stands behind them. */
const sectionSaid = (s: SaidSection) => (s.declared ? `${s.name}: A = ${small(s.a, 'area')}, Iy = ${small(s.iy ?? s.iz, 'inertia')}, Iz = ${small(s.iz, 'inertia')}` : s.name);

const SUPPORT_NAME: Readonly<Record<string, string>> = {
  fixed: 'selEntity.supFixed', pinned: 'selEntity.supPinned', rollerX: 'selEntity.supRoller', rollerY: 'selEntity.supRoller', rollerZ: 'selEntity.supRoller', spring: 'selEntity.supSpring',
  fixed3d: 'selEntity.supFixed3d', pinned3d: 'selEntity.supPinned3d', rollerXZ: 'selEntity.supRollerXZ', rollerXY: 'selEntity.supRollerXY', rollerYZ: 'selEntity.supRollerYZ', spring3d: 'selEntity.supSpring3d', custom3d: 'selEntity.supCustom3d',
};

/** What a drafted model assumes. `before`: the model a change was asked on, so only what is not from there is listed. */
export function snapshotAssumptions(snap: Record<string, unknown>, text: string, before?: Record<string, unknown> | null): Assumption[] {
  const entries = <T>(from: Record<string, unknown> | null | undefined, k: string) => ((from?.[k] as Array<Pair<T>> | undefined) ?? []).map(([, v]) => v);
  const saidBy = (name: string) => (text.toLowerCase().includes(name.toLowerCase()) ? 'message' : 'assistant');
  const out: Assumption[] = [];
  const materialSaid = (m: { name: string; e: number }) => `${m.name} · E = ${said(m.e, 'MPa')}`;
  const had = new Set(entries<{ name: string; e: number }>(before, 'materials').map(materialSaid));
  for (const m of entries<{ name: string; e: number }>(snap, 'materials')) {
    if (!had.has(materialSaid(m))) out.push({ key: `material-${m.name}`, label: t('ai.as.material'), value: materialSaid(m), source: saidBy(m.name) });
  }
  const old = new Set(entries<SaidSection>(before, 'sections').map(sectionSaid));
  const sections = entries<SaidSection>(snap, 'sections').filter((s) => !old.has(sectionSaid(s)));
  if (sections.length) {
    out.push({ key: 'sections', label: t('ai.as.sections'), value: [...new Set(sections.map(sectionSaid))].join('; '), source: sections.every((x) => saidBy(x.name) === 'message') ? 'message' : 'assistant' });
  }
  const held = (from: Record<string, unknown> | null | undefined) => {
    const byType = new Map<string, number>();
    for (const sp of entries<{ type: string }>(from, 'supports')) byType.set(sp.type, (byType.get(sp.type) ?? 0) + 1);
    return [...byType].map(([type, k]) => `${k} × ${SUPPORT_NAME[type] ? supportNameShown(type, t(SUPPORT_NAME[type]), true) : type}`).join(', ');
  };
  const supports = held(snap);
  if (supports && supports !== held(before)) out.push({ key: 'supports', label: t('ai.as.supports'), value: supports, source: 'assistant' });
  const loadsIn = (from: Record<string, unknown> | null | undefined) => (from?.loads as Array<{ data?: { caseId?: number } }> | undefined) ?? [];
  const loadList = loadsIn(snap);
  if (loadList.length && (!before || JSON.stringify(loadList) !== JSON.stringify(loadsIn(before)))) {
    const cases = new Set(loadList.map((l) => l.data?.caseId ?? 0));
    out.push({ key: 'loads', label: t('ai.as.loads'), value: tp('ai.as.loadsValue', { n: loadList.length, cases: cases.size }), source: 'assistant' });
  }
  return out;
}

/** One line per assumption, in words, for where the model's provenance is kept. */
export function assumptionLines(list: readonly Assumption[]): string[] {
  return list.map((a) => `${a.label}: ${a.value} (${t(`ai.src.${a.source}`)})`);
}

/** What a generated structure assumes (a shed, a truss, a vault…), each with where it came from. */
export function generatedAssumptions(g: GeneratedSpec, text: string, material: string, pro = true, notes: PlacedNotes = { leftOut: [], toCheck: [] }): Assumption[] {
  const out: Assumption[] = [];
  const truss = (p: Omit<TrussParams, 'spanM'>) => tp('ai.as.trussValue', {
    kind: t(`generator.truss.${p.kind}`), web: t(`generator.webPattern.${p.webPattern}`),
    rise: fmt(p.riseM), panels: p.panelsPerHalf,
  });
  const tapered = (name: string, role: TaperedRole) => (g.varying?.[role] ? `${name} · ${taperSaid(role, g.varying[role]!)}` : name);
  if (g.generator === 'shed') {
    const p = g.params as ShedParams;
    out.push(
      { key: 'shed', label: t('ai.as.shed'), value: tp('ai.as.shedValue', { span: fmt(p.spanM), length: fmt(p.bayM * (p.frames - 1)), frames: p.frames, bay: fmt(p.bayM) }), source: lengthMentioned(text, p.spanM, p.bayM) ? 'message' : 'assistant' },
      { key: 'height', label: t('ai.as.height'), value: said(p.clearHeightM, 'm'), source: lengthMentioned(text, p.clearHeightM) ? 'message' : 'assistant' },
      { key: 'truss', label: t('ai.as.truss'), value: p.truss.kind === 'rolledPortal' ? tapered(t('generator.truss.rolledPortal'), 'rafter') : truss(p.truss), source: 'assistant' },
      { key: 'columns', label: t('ai.as.columns'), value: g.concrete ? concreteColumnsSaid(g.concrete) : p.columnKind === 'solid' ? tapered(t('generator.ui.columnSolid'), 'column') : tp('ai.as.latticeValue', { width: fmt(p.column.widthM) }), source: 'assistant' },
      { key: 'bracing', label: t('ai.as.bracing'), value: [p.purlins && t('generator.ui.purlins'), p.wallBracing && t('ai.as.bracingWalls'), p.roofBracing && t('ai.as.bracingRoof'), p.trussBracing && t('ai.as.bracingTrusses')].filter(Boolean).join(' · ') || t('generator.sum.none'), source: 'app' },
      { key: 'base', label: t('ai.as.base'), value: p.fixedBase ? t('ai.as.baseFixed') : t('ai.as.basePinned'), source: 'app' },
      { key: 'asBuilt', label: t('ai.as.asBuilt'), value: tp('ai.as.asBuiltValue', { tie: TIE_PROFILE, spacing: TIE_SPACING_M, brace: g.profiles.bracing ?? '—' }), source: 'app' },
    );
  } else if (g.generator === 'truss') {
    const p = g.params as TrussParams;
    out.push(
      { key: 'truss', label: t('ai.as.truss'), value: `${said(p.spanM, 'm')} · ${p.kind === 'rolledPortal' ? tapered(t('generator.truss.rolledPortal'), 'rafter') : truss(p)}`, source: lengthMentioned(text, p.spanM) ? 'message' : 'assistant' },
      { key: 'spacing', label: t('ai.as.spacing'), value: said(g.spacingM ?? 5, 'm'), source: lengthMentioned(text, g.spacingM ?? 5) ? 'message' : 'assistant' },
    );
  } else if (g.generator === 'footbridge') {
    const p = g.params as FootbridgeParams;
    out.push(
      { key: 'footbridge', label: t('ai.as.footbridge'), value: tp('ai.as.footbridgeValue', { span: fmt(p.spanM), width: fmt(p.widthM), depth: fmt(p.depthM), panels: p.panels, web: t(`generator.webPattern.${p.web}`) }), source: lengthMentioned(text, p.spanM) ? 'message' : 'assistant' },
      { key: 'deck', label: t('ai.as.deck'), value: t(`ai.gen.deck.${p.deck}`), source: 'assistant' },
      { key: 'bracing', label: t('ai.as.footbridgeBracingLabel'), value: t(`ai.as.footbridgeBracing.${p.deck}`), source: 'app' },
      { key: 'supports', label: t('ai.as.supports'), value: t('ai.as.footbridgeSupports'), source: 'app' },
    );
  } else {
    out.push({ key: 'structure', label: t('ai.as.structure'), value: t(`generator.structure.${g.generator}`), source: 'assistant' });
  }
  const names = [...new Set(Object.entries(g.profiles).flatMap(([role, name]) => ((g.concrete && role === 'column') || g.varying?.[role as TaperedRole] ? [] : [name])).concat(g.bottomChord ?? []))];
  out.push({ key: 'profiles', label: t('ai.as.profiles'), value: names.join(', '), source: g.profilesGiven.length ? 'assistant' : 'app' });
  out.push({ key: 'material', label: t('ai.as.material'), value: material, source: material && text.toLowerCase().includes(material.toLowerCase()) ? 'message' : g.gradeId !== projectAids().steelGrade ? 'assistant' : 'app' });
  out.push({ key: 'connections', label: t('ai.as.connections'), value: t('ai.as.connectionsValue'), source: 'app' });
  if (g.generator === 'footbridge' && g.deadLoad !== null && g.liveLoad !== null) {
    out.push(
      { key: 'dead', label: t('ai.as.deckDead'), value: said(g.deadLoad, 'kN/m²'), source: loadMentioned(text, g.deadLoad) ? 'message' : 'assistant', edit: [{ field: 'deadLoad', value: g.deadLoad, ...editedIn('kN/m²') }] },
      { key: 'live', label: t('ai.as.pedestrian'), value: said(g.liveLoad, 'kN/m²'), source: loadMentioned(text, g.liveLoad) ? 'message' : 'assistant', edit: [{ field: 'liveLoad', value: g.liveLoad, ...editedIn('kN/m²') }] },
      { key: 'selfWeight', label: t('ai.as.selfWeight'), value: t('ai.as.selfWeightValue'), source: 'app' },
      { key: 'lateral', label: t('ai.as.lateral'), value: t('ai.as.footbridgeNoLateral'), source: 'app' },
      { key: 'checks', label: t('ai.as.footbridgeChecks'), value: tp('ai.as.footbridgeChecksValue', { n: FOOTBRIDGE_DEFLECTION_N, hz: FOOTBRIDGE_MIN_FREQUENCY_HZ }), source: 'app' },
    );
  } else if (g.deadLoad !== null && g.liveLoad !== null) {
    const suction = pro ? g.suctionKnM2 : undefined;
    out.push(
      { key: 'dead', label: t('ai.as.roofDead'), value: said(g.deadLoad, 'kN/m²'), source: loadMentioned(text, g.deadLoad) ? 'message' : 'assistant', edit: [{ field: 'deadLoad', value: g.deadLoad, ...editedIn('kN/m²') }] },
      { key: 'live', label: t('ai.as.roofLive'), value: said(g.liveLoad, 'kN/m²'), source: loadMentioned(text, g.liveLoad) ? 'message' : 'assistant', edit: [{ field: 'liveLoad', value: g.liveLoad, ...editedIn('kN/m²') }] },
      { key: 'selfWeight', label: t('ai.as.selfWeight'), value: t('ai.as.selfWeightValue'), source: 'app' },
      ...(g.generator === 'shed' && pro ? siteAssumptions((g.params as ShedParams).purlins === false ? null : g.site, text) : [{ key: 'wind', label: t('ai.as.wind'), value: suction ? `${fmt(suction)} kN/m²` : t('ai.as.windValue'), source: suction && loadMentioned(text, suction) ? 'message' as const : suction ? 'assistant' as const : 'app' as const }]),
      ...(g.bottomBracing ? [{ key: 'bottomChord', label: t('ai.as.bottomChord'), value: t(`ai.as.bottomChordHeld.${g.bottomBracing}`), source: 'assistant' as const }] : []),
      ...(g.secondOrder ? [{ key: 'analysis', label: t('ai.as.analysis'), value: t('knowledge.secondOrder'), source: 'app' as const }] : []),
    );
  } else {
    out.push({ key: 'loads', label: t('ai.as.loads'), value: t('ai.as.noLoads'), source: 'app' });
  }
  const note = (label: string) => (m: Parameters<typeof te>[0], k: number): Assumption => ({ key: `${label}-${k}`, label: t(`ai.as.${label}`), value: te(m), source: 'app' });
  out.push(...notes.leftOut.map(note('leftOut')), ...notes.toCheck.map(note('toCheck')));
  for (const r of g.replaced) out.push({ key: `replaced-${r.role}`, label: t('ai.as.profileReplaced'), value: tp('ai.as.profileReplacedValue', { asked: r.asked, used: r.used }), source: 'app' });
  return out;
}

/** A shed's place and what each of the project's codes reads off it, or that no action of the place is there; null for a roof with no purlins to take them. */
function siteAssumptions(site: Site | undefined | null, text: string): Assumption[] {
  if (!site) return [{ key: 'lateral', label: t('ai.as.lateral'), value: t(site === null ? 'ai.as.noPurlins' : 'ai.as.noSite'), source: 'app' }];
  const named = text.toLowerCase().includes(site.place.split(',')[0]!.trim().toLowerCase());
  const speeds = [...text.matchAll(/(\d+(?:[.,]\d+)?)\s*m\s*\/\s*s/gi)].map((m) => Number(m[1]!.replace(',', '.')));
  const rows = SITE_ROLES.flatMap((role): Assumption[] => {
    const id = Object.keys(site.codes).find((x) => loadCodeFor(x)?.role === role) ?? siteCodesOf(regulationsStore.roles)[role];
    const readings = id ? readingsOf(site, id) : [];
    if (!id || !readings.length) return [];
    const value = id === 'inpres103-2018' && site.codes[id]?.zone === 0 ? t('ai.as.seismicZone0') : [
      ...readings.map((r) => readingText(r, fmt)),
      ...(role === 'wind' ? [t(`ai.as.enclosure.${site.enclosure}`)] : []),
    ].join(' · ');
    const edit = readings.filter((r) => r.editable).map((r): EditableValue => ({ field: `site.${r.param}`, value: r.value as number, unit: r.unit, label: r.label }));
    return [{
      key: `${role}Site`, label: tp(`ai.as.siteBy.${role}`, { code: loadCodeFor(id)?.title ?? '' }), value,
      source: role === 'wind' && readings.some((r) => r.param === 'wind_speed_m_s' && speeds.includes(r.value as number)) ? 'message' : readings.every((r) => r.fromTable) ? 'app' : 'assistant',
      ...(edit.length ? { edit } : {}),
    }];
  });
  return [{ key: 'site', label: t('ai.as.site'), value: site.place, source: named ? 'message' : 'assistant' }, ...rows];
}

/** The generated spec with the roof loads and the site values the person changed. */
export function generatedWithEdits(g: GeneratedSpec, edits: Partial<Record<EditableField, number>>): GeneratedSpec {
  const load = (v: number | undefined, was: number | null) => (was === null || v === undefined || !Number.isFinite(v) ? was : clamp(v, [0, 20]));
  const out = { ...g, deadLoad: load(edits.deadLoad, g.deadLoad), liveLoad: load(edits.liveLoad, g.liveLoad) };
  if (!g.site) return out;
  const site = Object.entries(edits).reduce((acc, [field, v]) => (field.startsWith('site.') && typeof v === 'number' && Number.isFinite(v) ? withSiteValue(acc, field.slice(5), v) : acc), g.site);
  return { ...out, site };
}
