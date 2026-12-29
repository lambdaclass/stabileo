import { t } from '../../i18n';
import { crossWelded, detailId, MEMBER_DETAILS, memberDetail, onNetArea, type MemberFatigue } from '../../model/fatigue';
import { FLOOR_USES } from '../../model/floor-vibration';
import type { SoftKind } from '../../model/seismic-design';
import type { SpecialElementsData } from '../../model/special-elements';
import { NBR7190_CLASSES, nbr7190Class, nbr7190Reference } from '../../engine/codes/brazil/nbr7190/classes';
import type { TimberReference } from '../../engine/design/materials/timber';
import type { CompositeSpec } from '../../engine/design/materials/composite';
import { activeResultSet3D, designCombinationsWithheld } from '../../store/active-results';
import { designData, patchDesignData } from '../../store/design-data';
import { patchFire } from '../../store/fire';
import { fatigueRows, fatigueSettings, setFatigue, setFatigueDetail } from '../../store/fatigue-check';
import { floorSettings, floorVibration, setFloorSettings } from '../../store/floor-vibration';
import { equalizeJointPlates, jointsReport, proposeAllJoints } from '../../store/joint-typology';
import { defaultMasonryChoice, placeInfillStruts, removeInfillStruts, setMasonryChoice } from '../../store/masonry-infill';
import { modelStore } from '../../store/model.svelte';
import { CHECKED_SHEETS, elementRatio, elementStatus, refreshSheets, sheetElements, type CheckedSheet } from '../../store/other-sheets.svelte';
import { steelMembers } from '../../store/composite-members';
import { patchSeismic, seismicSettings } from '../../store/seismic-design.svelte';
import { removeEntry, saveEntry } from '../../store/special-elements';
import { saveDeckProfile, savePlankType, setHead, setSlabSystem } from '../../store/special-floors';
import { setPtPanel, setTendonSystem } from '../../store/stairs-pt';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { timberRegulation } from '../../store/timber-check';
import { usesNbrStability } from '../../store/steel-demand-basis';
import { bool, int, type Kind, list, num, object, oneOf, text } from '../capabilities/changes/kinds';
import { MEMBERS_OF, membersWhere } from './where';
import type { AppCommand, CommandEnd } from './types';

type S = Readonly<Record<string, unknown>>;
const m = num('m', { above: 0 }), mm = num('mm', { above: 0 }), mpa = num('MPa', { above: 0 }), pos = num('', { above: 0 });
const member = int('member id', 1), slab = int('id of the slab\'s group', 1);
const refuse = (error: string): CommandEnd => ({ ok: false, error });
const nothing = () => refuse(t('ai.app.nothingThere')), unsolved = () => refuse(t('ai.app.needsResults'));
/** Changes that keep the results, undone together: `batch` would drop the solve. */
function asOneStep(changes: ReadonlyArray<() => void>): void {
  changes[0]?.();
  modelStore.withoutUndo(() => { for (const f of changes.slice(1)) f(); });
}
const solved = () => !!activeResultSet3D() && !designCombinationsWithheld();

export function sheetReading(sheet: CheckedSheet): CommandEnd {
  if (!refreshSheets()) return unsolved();
  const all = sheetElements(sheet).map((e) => {
    const worst = [...e.rows].sort((a, b) => (b.ratio ?? -1) - (a.ratio ?? -1))[0], stop = e.rows.find((r) => r.status === 'notVerified' || r.status === 'unsupported');
    return {
      element: e.name, status: elementStatus(e), ratio: elementRatio(e),
      ...(worst ? { governs: `${worst.titleKey ? t(worst.titleKey) : worst.title}, ${worst.code} ${worst.clause}` } : {}),
      ...(stop ? { missing: stop.titleKey ? t(stop.titleKey) : stop.title } : {}),
    };
  });
  const of = (s: string) => all.filter((e) => e.status === s).length, verify = of('ok') + of('nearLimit'), bad = { fail: 0, notVerified: 1, unsupported: 1, nearLimit: 2 } as Record<string, number>;
  const worst = [...all].sort((a, b) => (bad[a.status] ?? 3) - (bad[b.status] ?? 3) || (b.ratio ?? 0) - (a.ratio ?? 0)).slice(0, 12);
  return { ok: true, data: { sheet, elements: all.length, verify, fail: of('fail'), notVerified: all.length - verify - of('fail'), worst, testing: t('rcSheets.testingNotice') } };
}

const COMPOSITE = {
  filled: { fc: mpa }, encased: { fc: mpa, b: m, h: m, rebar: object({ as: num('m²', { above: 0 }), fy: mpa }, ['as', 'fy']) },
  beam: {
    fc: mpa, bEff: m, tc: m, studs: object({ count: int('between zero and largest moment', 1), d: m, fu: mpa }, ['count', 'd', 'fu']),
    deck: object({ hF: m, ribs: oneOf('perpendicular', 'parallel'), perRib: int('studs in a rib', 1) }, ['hF', 'ribs', 'perRib']), construction: oneOf('shored', 'unshored'), asT: num('m²/m of transverse bars', { above: 0 }),
    hogging: object({
      as: num('m² of bars over the support', { above: 0 }), d: m, y: num('m from the shape to the bars', { above: 0 }), studs: int('from the support to zero moment', 1), wk: num('mm', { above: 0 }),
      joint: object({ kind: oneOf('endPlate', 'webAngles', 'finPlate', 'seat'), ha: num('m, support width along the beam', { above: 0 }), betaVm: oneOf(0.85, 0.9, 0.95), loading: oneOf('uniform', 'thirds'), bolts: object({ d: m, grade: oneOf('8.8', '10.9'), rows: int('of two bolts', 1), s: m }, ['d', 'grade', 'rows', 's']), seat: object({ t: m, b: m, fy: mpa, fu: mpa }, ['t', 'b', 'fy', 'fu']) }, ['kind', 'ha', 'betaVm', 'loading']),
    }, ['as', 'd', 'y', 'studs']),
  },
} satisfies Record<CompositeSpec['kind'], Record<string, Kind>>;
const COMPOSITE_NEEDS = { filled: ['fc'], encased: ['fc', 'b', 'h'], beam: ['fc', 'bEff', 'tc'] } as const;

function setComposite(s: S): CommandEnd {
  const steel = new Set(steelMembers().map((e) => e.id)), ids = membersWhere(s.where).filter((id) => steel.has(id));
  if (!ids.length) return nothing();
  const kind = s.as as CompositeSpec['kind'] | 'none';
  const spec = kind === 'none' ? undefined : { kind, ...object(COMPOSITE[kind], COMPOSITE_NEEDS[kind]).read(s.with ?? {}, 'with') } as unknown as CompositeSpec;
  asOneStep(ids.map((id) => () => modelStore.setElementDesign(id, { composite: spec })));
  return { ok: true, data: { members: ids.length } };
}

function setTimber(s: S): CommandEnd {
  const material = [...modelStore.materials.values()].find((x) => x.id === s.material);
  if (s.material !== undefined && !material) return nothing();
  const byClass = timberRegulation().code === 'nbr-7190', grade = nbr7190Class(s.class as string | undefined);
  if (grade && !byClass) return refuse('strength classes are of NBR 7190-1; this project\'s timber code takes values');
  if (material && (grade || s.values)) modelStore.setMaterialDesign(material.id, { timber: grade ? nbr7190Reference(grade, (s.kind as TimberReference['kind']) ?? 'sawn') : { kind: (s.kind as TimberReference['kind']) ?? 'sawn', ...(s.values as object), ...(byClass ? { basis: 'characteristic' as const } : {}) } as TimberReference });
  const service = { ...(s.humidity !== undefined ? { humidity: s.humidity as 1 | 2 | 3 | 4 } : {}), ...(s.wet !== undefined ? { wet: s.wet as boolean } : {}) };
  if (Object.keys(service).length) patchDesignData({ timber: { ...(designData().timber ?? { wet: false }), ...service } });
  return { ok: true, data: { code: timberRegulation().code } };
}

function designJoints(s: S): CommandEnd {
  if (!solved()) return unsolved();
  const { proposed, unresolved } = proposeAllJoints(s.nodes as number[] | undefined, s.again === true);
  const alike = s.equalize === true ? equalizeJointPlates() : 0, all = jointsReport();
  const worst = all.filter((j) => j.worst !== null || j.unresolvedKey).sort((a, b) => (b.worst ?? 9) - (a.worst ?? 9)).slice(0, 12);
  return {
    ok: true,
    data: { joints: all.length, proposed, made_alike: alike, unresolved: unresolved.map((u) => ({ node: u.nodeId, why: t(u.reasonKey) })), worst: worst.map((j) => ({ node: j.nodeId, members: j.elementIds, kind: j.kind, state: j.state, ratio: j.worst })) },
  };
}

async function floorWalking(s: S): Promise<CommandEnd> {
  if (!usesNbrStability()) return refuse('floor vibration under walking is read by NBR 8800 Annex I, with Brazil\'s codes in force');
  if (!solved()) return unsolved();
  if (!steelSheets.sheet || steelSheets.outOfDate) await steelSheets.verify();
  const pieces = steelSheets.sheet?.pieces ?? [];
  const levels = [...new Set(floorVibration(pieces).map((r) => r.level))];
  if (!levels.length) return nothing();
  if (s.settings) for (const l of levels) if (s.level === undefined || l === s.level) setFloorSettings(l, s.settings as object);
  const rows = floorVibration(pieces).filter((r) => s.level === undefined || r.level === s.level);
  return { ok: true, data: { levels: levels.map((l) => ({ level: l, use: floorSettings(l).use })), bays: rows.slice(0, 20).map((r) => ({ level: r.level, span: r.bay.Lb, spacing: r.bay.b, mass: r.mass, frequency: r.governing?.f0, ratio: r.governing?.ratio, verdict: r.verdict, ...(r.missing ? { missing: r.missing } : {}) })) } };
}

async function fatigue(s: S): Promise<CommandEnd> {
  if (!usesNbrStability()) return refuse('fatigue is read by NBR 8800 Annex H, with Brazil\'s codes in force');
  if (!solved()) return unsolved();
  const known = new Set(modelStore.loadCases.map((c) => c.id)), cases = s.cases as number[] | undefined;
  if (cases?.some((c) => !known.has(c))) return nothing();
  if (s.detail !== undefined && s.where === undefined) return refuse('say which members have the detail');
  const d = memberDetail((s.detail as string | undefined) ?? '');
  if (d && onNetArea(d) && s.net === undefined) return refuse('this detail needs net, the net over the gross area');
  if (d && crossWelded(d) && !s.weld) return refuse('this detail needs weld');
  if (!steelSheets.sheet || steelSheets.outOfDate) await steelSheets.verify();
  const pieces = steelSheets.sheet?.pieces ?? [];
  if (d) {
    const wanted = new Set(membersWhere(s.where)), ids = pieces.flatMap((p) => p.elementIds).filter((id) => wanted.has(id));
    if (!ids.length) return nothing();
    setFatigueDetail(ids, { detail: s.detail as string, ...(onNetArea(d) ? { net: s.net as number } : {}), ...(crossWelded(d) ? { weld: s.weld as unknown as MemberFatigue['weld'] } : {}) } as MemberFatigue);
  }
  const patch = { ...(s.cycles !== undefined ? { cycles: s.cycles as number } : {}), ...(cases ? { cases } : {}), ...(s.exclusive !== undefined ? { exclusive: s.exclusive as boolean } : {}) };
  if (Object.keys(patch).length) setFatigue(patch);
  const rows = fatigueRows(pieces), state = fatigueSettings();
  return { ok: true, data: { cycles: state.cycles, cases: state.cases, pieces: rows.length, fail: rows.filter((r) => r.verdict === 'fail').length, missing: rows.filter((r) => r.verdict === 'missing').length, worst: rows.slice(0, 12).map((r) => ({ members: r.piece.elementIds, detail: r.detail, range: r.range, admissible: r.admissible, ratio: r.ratio, verdict: r.verdict, ...(r.missing ? { missing: r.missing } : {}) })) } };
}

const RIB = object({ h: m, c: m, spacingX: m, spacingY: m, ribBottom: m, ribTop: m, filler: oneOf('permanent', 'removable') }, ['h', 'c', 'spacingX', 'ribBottom', 'filler']);
const PLANK = object({ name: text(), depth: m, width: m, selfWeight: num('kN/m²', { above: 0 }), phiMn: num('kN·m', { above: 0 }), phiVn: num('kN', { above: 0 }), ei: pos }, ['name', 'depth', 'width', 'selfWeight', 'phiMn', 'phiVn']);
const DECK = object({ name: text(), hr: m, t: m, as: num('m²/m', { above: 0 }), ycg: m, fy: mpa, ribWidth: m, ribSpacing: m, weight: num('kN/m²', { above: 0 }), phiMnDeck: num('kN·m/m', { above: 0 }), i: pos, bond: object({ m: pos, k: num() }, ['m', 'k']), mesh: pos }, ['name', 'hr', 't', 'as', 'ycg', 'fy', 'ribWidth', 'ribSpacing', 'weight', 'phiMnDeck']);
const TENDONS = object({ fpu: mpa, fpy: mpa, eps: mpa, aps: num('mm²', { above: 0 }), jackRatio: num('', { above: 0, max: 1 }), mu: num('', { min: 0 }), k: num('1/m', { min: 0 }), seating: num('mm', { min: 0 }), longTermLoss: num('MPa', { min: 0 }), fci: mpa, liveEnds: oneOf('one', 'both') }, ['fpu', 'fpy', 'eps', 'aps', 'jackRatio', 'mu', 'k', 'seating', 'longTermLoss', 'fci', 'liveEnds']);
const LAYOUT = object({ count: int('tendons', 1), yLeft: m, yLow: m, yRight: m, banded: bool() }, ['count', 'yLeft', 'yLow', 'yRight']);

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'own';

function slabSystem(s: S): CommandEnd {
  const group = s.slab as number, key = `S${group}`;
  const g = s.slab === undefined ? undefined : modelStore.model.groups?.get(group);
  if ((s.slab !== undefined && !g) || (s.head && !modelStore.nodes.has((s.head as { node: number }).node))) return nothing();
  if (s.slab === undefined && (s.ribbed || s.plank || s.deck || s.tendons_x || s.tendons_y)) return refuse('name the slab, by the id of its group');
  const changes: Array<() => void> = [];
  if (s.tendon_system) changes.push(() => setTendonSystem(s.tendon_system as never));
  if (s.head) { const { node, ...head } = s.head as { node: number }; changes.push(() => setHead(node, head)); }
  if (s.ribbed) changes.push(() => setSlabSystem(key, { ribbed: s.ribbed as never }));
  for (const [spec, save, id] of [[s.plank, savePlankType, 'plankId'], [s.deck, saveDeckProfile, 'deckId']] as const) {
    if (!spec) continue;
    const own = { ...(spec as { name: string }), id: slug((spec as { name: string }).name) };
    changes.push(() => (save as (p: unknown) => void)(own), () => setSlabSystem(key, { [id]: own.id }));
  }
  if (s.tendons_x || s.tendons_y) changes.push(() => setPtPanel(key, { ...(designData().postTension?.panels?.[key] ?? {}), ...(s.tendons_x ? { x: s.tendons_x as never } : {}), ...(s.tendons_y ? { y: s.tendons_y as never } : {}) }));
  if (!changes.length) return refuse('say what the slab is made of');
  asOneStep(changes);
  return { ok: true };
}

const END = object({ elementId: member, end: oneOf('i', 'j') }, ['elementId', 'end']);
const ENTRIES = {
  corbels: object({ name: text(), bw: m, h: m, d: m, av: m, hEdge: m, vu: num('kN'), nuc: num('kN'), monolithic: bool(), from: END, ascProvided: pos, ahProvided: pos }, ['name', 'bw', 'h', 'd', 'av'], { monolithic: true }),
  openings: object({ elementId: member, x: num('m from its start', { min: 0 }), lo: m, ho: m, offset: num('m') }, ['elementId', 'x', 'lo', 'ho']),
  infills: object({ name: text(), columns: list(member, { exact: 2 }), beam: member, t: m, em: mpa, strength: mpa }, ['name', 'columns', 'beam', 't', 'em', 'strength']),
  hss: object({ nodeId: int('node id', 1), joint: oneOf('T', 'Y', 'X', 'K'), gap: num('m'), e: num('m') }, ['nodeId']),
  tubeLoads: object({ elementId: member, kind: oneOf('transverse', 'longitudinal', 'cap'), x: num('m', { min: 0 }), P: num('kN'), t1: mm, N: mm, b1: mm, Fy1: mpa, opposed: bool(), walls: oneOf(1, 2), side: bool() }, ['elementId', 'kind', 'x', 'P', 't1', 'N']),
} satisfies Partial<Record<keyof SpecialElementsData, Kind<Record<string, unknown>>>>;
type EntryKind = keyof typeof ENTRIES;
const ENTRY_KINDS = Object.keys(ENTRIES) as EntryKind[];

function freeId(kind: EntryKind): string {
  const taken = new Set((designData().specialElements?.[kind] ?? []).map((e) => e.id));
  let n = taken.size + 1;
  while (taken.has(`ai-${kind}-${n}`)) n++;
  return `ai-${kind}-${n}`;
}

function particularElement(s: S): CommandEnd {
  const kind = s.kind as EntryKind, id = (s.id as string | undefined) ?? freeId(kind);
  if (s.remove === true) {
    if (!designData().specialElements?.[kind]?.some((e) => e.id === id)) return nothing();
    if (kind === 'infills') removeInfillStruts(id);
    removeEntry(kind, id);
    return { ok: true, data: { removed: id } };
  }
  if (!s.entry) return refuse(`${kind} takes entry ${ENTRIES[kind].doc}`);
  const entry = ENTRIES[kind].read(s.entry, 'entry');
  const members = [entry.elementId, (entry.from as { elementId?: number } | undefined)?.elementId, entry.beam, ...((entry.columns as number[] | undefined) ?? [])].filter((x): x is number => typeof x === 'number');
  if (members.some((x) => !modelStore.elements.has(x)) || (entry.nodeId !== undefined && !modelStore.nodes.has(entry.nodeId as number))) return nothing();
  saveEntry(kind, { ...entry, id } as never);
  const struts = kind === 'infills' && s.struts === true ? placeInfillStruts(id).length : 0;
  return { ok: true, data: { id, ...(struts ? { struts, next: 'solve again: the struts changed the model' } : {}) } };
}

function masonryWall(s: S): CommandEnd {
  if (!modelStore.model.groups?.has(s.wall as number)) return nothing();
  const base = designData().specialElements?.masonry?.[`W${s.wall}`] ?? defaultMasonryChoice('simple', 'hollowCeramic', 'I');
  const { wall, ...over } = s;
  setMasonryChoice(`W${wall}`, { ...(over.kind && over.kind !== base.kind ? defaultMasonryChoice(over.kind as never, base.unit, base.mortar ?? 'I') : base), ...over } as never);
  return { ok: true };
}

function setFire(s: S): CommandEnd {
  const { exposure, method, ...rest } = s;
  const steel = { ...designData().fire?.steel, ...(exposure ? { exposure: exposure as 3 | 4 } : {}), ...(method ? { method: method as 'contour' | 'box' } : {}) };
  patchFire({ ...rest, ...(Object.keys(steel).length ? { steel } : {}) });
  return { ok: true };
}

function softStoreys(s: S): CommandEnd {
  const soft = seismicSettings().softStoreys, by = s.factor as number | undefined, all = (o: Record<SoftKind, number>) => (by ? { column: by, beam: by, wall: by } : o);
  patchSeismic({ softStoreys: { levels: s.levels as number[], shear: all(soft.shear), moment: all(soft.moment) } });
  return { ok: true, data: { amplifies: 'the seismic forces the concrete sheets design for' } };
}

/** What each design sheet reads and does besides the steel and concrete runs, for the assistant. */
export const sheetCommands = (): AppCommand[] => [
  { id: 'check_sheet', label: t('otherSheet.cmd'), says: 'read a design sheet: what fails and why; composite holds the composite members and deck slabs, elements the corbels, coupling beams, openings, masonry, infills and tubes', takes: { sheet: oneOf(...CHECKED_SHEETS) }, needs: ['sheet'], onModel: true, run: (s) => sheetReading(s.sheet as CheckedSheet) },
  { id: 'design_joints', label: t('desk.tab.joint'), says: 'propose, size and check the steel joints', takes: { nodes: list(int('node id', 1)), again: bool('size again the ones already chosen'), equalize: bool('one plate for joints alike') }, onModel: true, run: designJoints },
  { id: 'check_floor_vibration', label: t('vib.title'), says: 'steel floors under walking, NBR 8800 Annex I', takes: { level: text(), settings: object({ use: oneOf(...FLOOR_USES), criterion: oneOf('peak', 'response'), ceiling: bool(), partitions: bool(), openPlan: bool(), light: bool('lightweight concrete'), tc: num('m', { min: 0.03, max: 1 }), hF: num('m', { min: 0, max: 0.5 }), mass: num('kg/m²', { min: 20, max: 5000 }) }) }, onModel: true, run: floorWalking },
  { id: 'check_fatigue', label: t('fat.title'), says: 'fatigue of steel members, NBR 8800 Annex H: give members a detail of Table H.1, the cycles and the load cases that repeat, and read the result', takes: { where: MEMBERS_OF, detail: oneOf(...MEMBER_DETAILS.map(detailId)), net: num('net over gross area', { min: 0.1, max: 1 }), weld: object({ tp: num('mm', { min: 1, max: 200 }), w: num('mm', { min: 0, max: 100 }), root: num('mm unwelded', { min: 0 }) }, ['tp', 'w']), cycles: num('', { min: 1, max: 1e10 }), cases: list(int('load case id', 1)), exclusive: bool('the cases never act together') }, onModel: true, run: fatigue },
  { id: 'set_composite', label: t('mat.composite.title'), says: `make steel members composite; with takes filled ${object(COMPOSITE.filled, ['fc']).doc}, encased ${object(COMPOSITE.encased, COMPOSITE_NEEDS.encased).doc}, beam ${object(COMPOSITE.beam, COMPOSITE_NEEDS.beam).doc}`, takes: { where: MEMBERS_OF, as: oneOf('filled', 'encased', 'beam', 'none'), with: { doc: 'as said', read: (v) => v } }, needs: ['where', 'as'], onModel: true, run: setComposite },
  { id: 'set_timber', label: t('mat.timber.title'), says: 'the timber of a material, by its strength class (Brazil) or its reference values, and the service condition', takes: { material: int('material id', 1), class: oneOf(...NBR7190_CLASSES.map((c) => c.id)), kind: oneOf('sawn', 'glulam'), values: object({ fb: mpa, ft: mpa, fc: mpa, fv: mpa, e: mpa, emin: mpa, kind: oneOf('sawn', 'glulam') }, ['fb', 'ft', 'fc', 'fv', 'e']), humidity: oneOf(1, 2, 3, 4), wet: bool() }, onModel: true, run: setTimber },
  { id: 'set_slab_system', label: t('desk.tab.special'), says: 'what a ribbed, hollow-core, composite-deck or post-tensioned slab is made of, and the drop or capital over a column', takes: { slab, ribbed: RIB, plank: PLANK, deck: DECK, tendon_system: TENDONS, tendons_x: LAYOUT, tendons_y: LAYOUT, head: object({ node: int('node id', 1), drop: object({ bx: m, by: m, depth: m }, ['bx', 'by', 'depth']), capital: m }, ['node']) }, onModel: true, run: slabSystem },
  { id: 'set_element', label: t('desk.tab.elements'), says: `add, replace or remove a particular element; entry by kind: ${ENTRY_KINDS.map((k) => `${k} ${ENTRIES[k].doc}`).join(', ')}`, takes: { kind: oneOf(...ENTRY_KINDS), id: text(), entry: { doc: 'as said', read: (v) => v }, remove: bool(), struts: bool('put the infill\'s struts in the model') }, needs: ['kind'], onModel: true, run: particularElement },
  { id: 'set_masonry_wall', label: t('sel.masonry'), says: 'what a masonry wall is built of', takes: { wall: int('id of the wall\'s group', 1), kind: oneOf('simple', 'armada', 'reforzada'), unit: oneOf('solidBrick', 'hollowCeramic', 'hollowConcrete'), mortar: oneOf('E', 'I', 'N', 'NA'), zone: oneOf(1, 2, 3, 4), storiesAbove: int(), fm: mpa, fv: mpa, edges: oneOf('twoHorizontal', 'threeOrMore') }, needs: ['wall'], onModel: true, run: masonryWall },
  { id: 'set_fire', label: t('desk.tab.fire'), says: 'the fire rating and the steel\'s exposure', takes: { rMinutes: num('minutes', { above: 0, max: 360 }), psi: num('on the live load', { min: 0, max: 1 }), exposure: oneOf(3, 4), method: oneOf('contour', 'box') }, onModel: true, run: setFire },
  { id: 'set_soft_storeys', label: t('desk.tab.seismic'), says: 'the storeys designed as soft, by their top elevation, and the factor on their seismic forces', takes: { levels: list(num('m')), factor: num('', { min: 1, max: 10 }) }, needs: ['levels'], onModel: true, run: softStoreys },
];
