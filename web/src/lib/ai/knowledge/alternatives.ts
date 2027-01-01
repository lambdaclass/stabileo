import { t, tp } from '../../i18n';
import { generatedSummary, memberCount, parseShed, parseTruss, type GeneratedSpec } from '../capabilities/parametric';
import type { CompareSpec } from '../capabilities/compare';
import { distinctProfiles, overDeflection, passes, type OptionResult, type OptionRow } from '../../review/compare-run';
import { STEEL_SHEET_CODES } from '../../steel-sheets/codes';
import { APP_SHAPE, queryTruss, type AppShape, type AtlasAnswer, type AtlasRow } from './atlas';
import { queryPitched } from './pitched-atlas';
import { depthOfInput, roofRise, shapeInput, shapeName, webName } from './shapes';
import { enlarged, hasStays, optionToUse, startingKgM2, staysSaving, unmodelledConditions, type Adaptation, type Unmodelled } from './option-facts';
import { gradeById } from '../../data/structural-grades';
import { DEFAULT_BASIS, frameSpacing, roofProfiles, trussDepth, type DesignBasis } from './predimension';
import { RULES, param, paramList } from './rules';
import type { KnowledgeBrief, Objective } from './brief';
import { siteInput } from '../site';
import { projectAids } from '../project-aids';

/** One option built from the brief, with where its shape and first profiles came from. */
export interface Alternative {
  label: string;
  spec: GeneratedSpec;
  summary: string;
  members: number;
  source: 'atlas' | 'rules' | 'plain';
  rules: string[];
  /** The studied case its shape and first profiles start from, and what of it was changed to build it. */
  atlas?: AtlasRow;
  adapted?: Adaptation[];
  /** The steel of what it builds at its starting profiles, kg/m² of roof: a weight before any check. */
  startingKgM2?: number;
  /** The generator call that builds it again, for the AI to correct it from. */
  call: { name: 'create_shed' | 'create_roof_truss'; input: Record<string, unknown> };
}

export interface Knowledge {
  atlas: AtlasAnswer;
  alternatives: Alternative[];
  /** Experimental findings that apply to the brief: rule ids, for the card to warn with. */
  warnings: string[];
  /** What the brief asks and the models built do not carry: no option on them stands as verified. */
  unmodelled?: Unmodelled[];
  /** The codes and steel the options were sized for: the project's, read when the brief came in. Absent on a knowledge kept from before, which was sized on the default basis. */
  basis?: DesignBasis;
}

const MAX_ALTERNATIVES = 3;

function baseInput(b: KnowledgeBrief, spacing: number, gradeId?: string): Record<string, unknown> {
  const loads = { dead_load: b.deadKnM2, live_load: b.liveKnM2, ...(gradeId ? { steel_grade: gradeId } : {}) };
  if (b.kind === 'truss') {
    return {
      span_m: b.spanM, spacing_m: spacing, ...loads,
      ...(b.suctionKnM2 ? { wind_suction_kn_m2: b.suctionKnM2 } : {}), ...(b.bottomBracing && b.bottomBracing !== 'each' ? { bottom_chord_bracing: b.bottomBracing } : {}),
      second_order: true,
    };
  }
  const frames = Math.max(2, Math.round((b.lengthM ?? 6 * spacing) / spacing) + 1);
  const bay = Math.round(((b.lengthM ?? spacing * (frames - 1)) / (frames - 1)) * 1000) / 1000;
  return { span_m: b.spanM, bay_m: bay, frames, clear_height_m: b.clearHeightM ?? 6, ...loads, ...(b.site ? { site: siteInput(b.site) } : {}) };
}

type Starting = NonNullable<Parameters<typeof parseShed>[1]>['starting'];

/** The hypothesis every option of the knowledge path is sized on, shown with it wherever it is read. */
export const TUBE_JOINTS = 'tube members welded all around the perimeter at their ends, U = 1 (AISC 360 Table D3.1 case 1), to verify in the detail';

/** What a solid-web portal of the knowledge path is sized on: the books' depths take it, and the stays are not members. */
export const RAFTER_STAYS = 'the inner flange of a solid-web rafter held at every purlin by a stay that is not in the model, to design and detail';

function build(b: KnowledgeBrief, input: Record<string, unknown>, starting: Starting, label: string, more: { tubeJoints?: boolean; bottomChord?: string } = {}) {
  const { tubeJoints = true, bottomChord } = more;
  const profiles = { ...starting, ...(bottomChord ? { bottom_chord: bottomChord } : {}) };
  const call = { name: b.kind === 'shed' ? 'create_shed' as const : 'create_roof_truss' as const, input: { ...input, ...(Object.keys(profiles).length ? { profiles } : {}), interpretation: label } };
  const opts = { starting, ...(bottomChord ? { bottomChord } : {}) };
  const parsed = b.kind === 'shed' ? parseShed({ ...input, interpretation: label }, { ...opts, ...(b.site ? { site: b.site } : {}) }) : parseTruss({ ...input, interpretation: label }, opts);
  const spec: GeneratedSpec = tubeJoints ? { ...parsed.spec, tubeJoints: 'perimeter' } : parsed.spec;
  const members = memberCount(parsed.spec, parsed.topology), kg = startingKgM2(spec, parsed.topology);
  return { spec, summary: generatedSummary(parsed.spec, parsed.topology, members), members, call, ...(kg !== null ? { startingKgM2: kg } : {}) };
}

/**
 * Options from the computed table: the lightest typologies the app builds with the very geometry
 * studied, at their best depth. Where the depth is capped or the project's steel is weaker than the
 * study's, the starting profiles grow with the force or the stress: they start the sizing, and the
 * study's own weight is no longer the option's.
 */
function fromAtlas(b: KnowledgeBrief, rows: AtlasRow[], spacing: number, basis: DesignBasis): Alternative[] {
  const out: Alternative[] = [];
  const fy = gradeById(basis.steelGradeId ?? projectAids().steelGrade)?.fy;
  for (const r of rows) {
    const shape = APP_SHAPE[r.typology];
    if (!shape || out.length >= MAX_ALTERNATIVES) continue;
    const best = b.spanM / r.spanOverDepth, capped = b.maxDepthM !== undefined && best > b.maxDepthM;
    const depth = Math.round((capped ? b.maxDepthM! : best) * 100) / 100;
    const truss = capped && shape.pointed ? null : shapeInput(b, shape, depth, r.panels);
    if (!truss) continue;
    const panel = b.spanM / r.panels, slope = (h: number) => Math.hypot(h, panel) / h;
    const weaker = fy ? Math.max(1, r.scenario.fyMPa / fy) : 1;
    const chord = (p: string) => enlarged(p, weaker * (capped ? best / depth : 1));
    const webBar = (p: string) => enlarged(p, weaker * (capped ? slope(depth) / slope(best) : 1));
    const label = `${shapeName(shape)} L/${Math.round((b.spanM / depth) * 10) / 10}`;
    const input = b.kind === 'shed' ? { ...baseInput(b, spacing, basis.steelGradeId), truss } : { ...baseInput(b, spacing, basis.steelGradeId), ...truss };
    const starting = { chord: chord(r.profiles.topChord), diagonal: webBar(r.profiles.web), post: webBar(r.profiles.post ?? r.profiles.web) };
    const built = build(b, input, starting, label, { bottomChord: chord(r.profiles.bottomChord) });
    const adapted: Adaptation[] = [...(capped ? ['depth' as const] : []), ...(fy !== r.scenario.fyMPa ? ['steel' as const] : []), ...(r.interpolated || r.equivalent ? ['interpolated' as const] : [])];
    out.push({ label, ...built, source: 'atlas', rules: capped ? [RULES.trussTransportDepth.id] : [], atlas: r, adapted });
  }
  return out;
}

const portalLabel = (stays: boolean) => t(stays ? 'knowledge.alt.portalStayed' : 'knowledge.alt.portal');

/** Options from the predimensioning rules when the table does not apply: pitched, flat, and a portal for short spans. */
function fromRules(b: KnowledgeBrief, spacing: number, basis: DesignBasis): Alternative[] {
  const code = basis.steelCode;
  const c = { spanM: b.spanM, bayM: spacing, heightM: b.clearHeightM ?? 6, deadKnM2: b.deadKnM2, liveKnM2: b.liveKnM2 };
  const flat = trussDepth(b.spanM, b.maxDepthM, code);
  const web = (b.suctionKnM2 ?? 0) >= param(RULES.trussSuctionTypology, 'suctionKnM2', code) ? 'warrenPosts' as const : 'pratt' as const, name = webName(web);
  const rise = roofRise(b), endDepth = Math.max(param(RULES.trussPitchedRise, 'endDepthMinM', code), b.spanM / param(RULES.trussPitchedRise, 'endDepthDivisor', code));
  const sloped = rise > 0 ? { rise_m: Math.round(rise * 1000) / 1000 } : {};
  const shapes: Array<{ label: string; truss: Record<string, unknown>; columns?: Record<string, unknown>; kind: 'flat' | 'pitched' | 'rolled'; depthM?: number }> = [
    { label: tp('knowledge.alt.trapezoidal', { web: name }), truss: { kind: 'trapezoidal', web, ...sloped }, kind: 'pitched', depthM: endDepth + (rise || b.spanM / param(RULES.trussPitchedRise, 'riseDivisor', code)) },
    ...(rise > 0 ? [] : [{ label: tp('knowledge.alt.flat', { web: name, ratio: Math.round(b.spanM / flat.value.depthM) }), truss: { kind: 'pratt', web, depth_m: flat.value.depthM, panels_per_half: flat.value.panels / 2 }, kind: 'flat' as const, depthM: flat.value.depthM }]),
    ...(b.kind === 'shed' && b.spanM <= param(RULES.shedPortalOrTruss, 'portalCompareMaxSpanM', code) ? [false, true].map((stays) => ({ label: portalLabel(stays), truss: { kind: 'rolledPortal', ...(stays ? { flange_stays: true } : {}), ...sloped }, columns: { kind: 'solid' }, kind: 'rolled' as const })) : []),
  ];
  return shapes.map((s) => {
    const sized = roofProfiles(c, { truss: s.kind, basis, ...(s.depthM ? { depthM: s.depthM } : {}) });
    const input = b.kind === 'shed' ? { ...baseInput(b, spacing, basis.steelGradeId), truss: s.truss, ...(s.columns ? { columns: s.columns } : {}) } : { ...baseInput(b, spacing, basis.steelGradeId), ...s.truss };
    return { label: s.label, ...build(b, input, sized.value, s.label), source: 'rules' as const, rules: [...new Set([...sized.rules, ...(s.kind === 'flat' ? flat.rules : [])])] };
  });
}

/** A flat truss at the depth the books use, sized by the rules, for the computed lightest to be weighed against. */
function usualDepth(b: KnowledgeBrief, spacing: number, web: AppShape['web'], basis: DesignBasis): Alternative {
  const code = basis.steelCode;
  const c = { spanM: b.spanM, bayM: spacing, heightM: b.clearHeightM ?? 6, deadKnM2: b.deadKnM2, liveKnM2: b.liveKnM2 };
  const flat = trussDepth(b.spanM, b.maxDepthM, code);
  const label = tp('knowledge.alt.usual', { web: webName(web), ratio: Math.round(b.spanM / flat.value.depthM) });
  const truss = { kind: 'pratt', web, depth_m: flat.value.depthM, panels_per_half: flat.value.panels / 2 };
  const sized = roofProfiles(c, { truss: 'flat', depthM: flat.value.depthM, basis });
  const input = b.kind === 'shed' ? { ...baseInput(b, spacing, basis.steelGradeId), truss } : { ...baseInput(b, spacing, basis.steelGradeId), ...truss };
  return { label, ...build(b, input, sized.value, label), source: 'rules', rules: [...new Set([...flat.rules, RULES.trussCostDepth.id, ...sized.rules])] };
}

function portal(b: KnowledgeBrief, spacing: number, basis: DesignBasis, stays: boolean): Alternative {
  const c = { spanM: b.spanM, bayM: spacing, heightM: b.clearHeightM ?? 6, deadKnM2: b.deadKnM2, liveKnM2: b.liveKnM2 };
  const sized = roofProfiles(c, { truss: 'rolled', basis });
  const label = portalLabel(stays);
  return { label, ...build(b, { ...baseInput(b, spacing, basis.steelGradeId), truss: { kind: 'rolledPortal', ...(stays ? { flange_stays: true } : {}), ...(b.roofSlopeDeg ? { rise_m: Math.round(roofRise(b) * 1000) / 1000 } : {}) }, columns: { kind: 'solid' } }, sized.value, label), source: 'rules', rules: [...new Set([RULES.shedPortalOrTruss.id, ...sized.rules])] };
}

/**
 * The table's lightest options beside what the books advise: a truss at their usual depth, which
 * weighs more than the lightest and is often cheaper to make, and a solid-web portal for a shed
 * short enough that the books prefer it to a truss or weigh one against the other. The portal comes
 * as it stands and, beside it, counting on stays, which are the engineer's to accept.
 */
function withBooks(b: KnowledgeBrief, atlas: Alternative[], spacing: number, basis: DesignBasis): Alternative[] {
  const code = basis.steelCode;
  if (!atlas.length) return atlas;
  const depthOf = (a: Alternative) => depthOfInput((b.kind === 'shed' ? a.call.input.truss : a.call.input) as Record<string, unknown>);
  const shallowest = Math.max(...atlas.map((a) => b.spanM / depthOf(a)));
  const books: Alternative[] = [];
  if (b.kind === 'shed' && b.spanM <= param(RULES.shedPortalOrTruss, 'portalCompareMaxSpanM', code)) books.push(portal(b, spacing, basis, false));
  if (!b.roofSlopeDeg && shallowest < param(RULES.trussCostDepth, 'shallowerThanDivisor')) books.push(usualDepth(b, spacing, APP_SHAPE[atlas[0]!.atlas!.typology]?.web ?? 'pratt', basis));
  return [...atlas.slice(0, Math.max(1, MAX_ALTERNATIVES - books.length)), ...books].slice(0, MAX_ALTERNATIVES)
    .flatMap((a) => (a.rules.includes(RULES.shedPortalOrTruss.id) ? [a, portal(b, spacing, basis, true)] : [a]));
}

/** What the app knows for a brief: the table's answer and two or three options to build, size and compare. */
export function knowledgeFor(b: KnowledgeBrief, basis: DesignBasis = DEFAULT_BASIS, inPro = true): Knowledge {
  const code = basis.steelCode;
  const spacing = b.spacingM ?? (b.kind === 'shed' ? frameSpacing(b.spanM, code).value : param(RULES.frameSpacing, 'trussDefaultM', code));
  const asked = {
    spanM: b.spanM, liveKnM2: b.liveKnM2, deflection: b.deflection, spacingM: b.kind === 'shed' ? Number(baseInput(b, spacing).bay_m) : spacing, deadKnM2: b.deadKnM2,
    ...(b.suctionKnM2 !== undefined ? { suctionKnM2: b.suctionKnM2 } : {}), ...(b.bottomBracing ? { bottomBracing: b.bottomBracing } : {}),
    ...(b.maxDepthM !== undefined ? { maxDepthM: b.maxDepthM } : {}), lateral: !!b.site && b.suctionKnM2 === undefined,
  };
  const atlas = b.roofSlopeDeg ? queryPitched({ ...asked, slopeDeg: b.roofSlopeDeg }) : queryTruss(asked);
  const alternatives = atlas.inDomain ? withBooks(b, fromAtlas(b, atlas.rows, spacing, basis), spacing, basis) : fromRules(b, spacing, basis);
  const warnings = [
    ...(b.bottomBracing === 'supports' ? [RULES.trussBottomBracing.id] : []),
    ...((b.suctionKnM2 ?? 0) >= param(RULES.trussSuctionTypology, 'suctionKnM2', code) ? [RULES.trussSuctionTypology.id] : []),
    ...(b.maxDepthM !== undefined && b.spanM / param(RULES.trussFlatDepth, 'depthDivisor', code) > b.maxDepthM ? [RULES.trussTransportDepth.id] : []),
    ...(b.kind === 'shed' && (b.lengthM ?? 0) > param(RULES.shedJoints, 'maxLengthM') ? [RULES.shedJoints.id] : []),
  ];
  const unmodelled = unmodelledConditions(b, inPro);
  return { atlas, alternatives: alternatives.length ? alternatives : fromRules(b, spacing, basis), warnings, ...(unmodelled.length ? { unmodelled } : {}), basis };
}

/** The brief built with the generator's own defaults, no table and no rules: "generate without studied configurations". */
export function plainAlternative(b: KnowledgeBrief): Alternative {
  const spacing = b.spacingM ?? (b.kind === 'shed' ? 6 : 5);
  const label = t('knowledge.alt.plain');
  const sloped = b.roofSlopeDeg ? { kind: 'trapezoidal', rise_m: Math.round(roofRise(b) * 1000) / 1000 } : null, base = baseInput(b, spacing);
  return { label, ...build(b, !sloped ? base : b.kind === 'shed' ? { ...base, truss: sloped } : { ...base, ...sloped }, {}, label, { tubeJoints: false }), source: 'plain', rules: [] };
}

/** "Optimize the proposal": the option the first button builds at the depths of its band, or a flatless shape at other frame spacings. */
export function optimizeAlternatives(b: KnowledgeBrief, k: Knowledge): Alternative[] {
  const code = (k.basis ?? DEFAULT_BASIS).steelCode;
  const first = k.alternatives[optionToUse(k.alternatives, b.objective).index]!;
  const input = first.call.input;
  const truss = (b.kind === 'shed' ? input.truss : input) as Record<string, unknown>;
  const { bottom_chord: bottomChord, ...starting } = (input.profiles ?? {}) as NonNullable<Starting> & { bottom_chord?: string };
  const { interpretation: _, profiles: __, ...base } = input;
  const studied = first.atlas && APP_SHAPE[first.atlas.typology];
  if ((truss.kind === 'pratt' && typeof truss.depth_m === 'number') || (studied && !studied.pointed)) {
    const fd = RULES.trussFlatDepth;
    const shallowest = b.maxDepthM ? Math.ceil((b.spanM / b.maxDepthM) * 10) / 10 : 0;
    const ratios = (first.atlas ? [first.atlas.band[0], first.atlas.spanOverDepth, first.atlas.band[1]] : [param(fd, 'maxDivisor', code), param(fd, 'depthDivisor', code), param(fd, 'minDivisor', code)]).map((r) => Math.max(r, shallowest));
    return [...new Set(ratios)].flatMap((r) => {
      const depth = Math.round((b.spanM / r) * 100) / 100;
      const shaped = truss.kind === 'pratt' ? { ...truss, depth_m: depth } : shapeInput(b, studied!, depth, 2 * Number(truss.panels_per_half));
      if (!shaped) return [];
      const label = `${first.label.split(' L/')[0]} L/${r}`;
      return [{ ...first, label, ...build(b, b.kind === 'shed' ? { ...base, truss: shaped } : { ...base, ...shaped }, starting, label, bottomChord ? { bottomChord } : {}) }];
    });
  }
  if (b.kind !== 'shed') return [first];
  const bay = Number(base.bay_m);
  const fs = RULES.frameSpacing;
  return paramList(fs, 'altBayOffsetsM', code).map((d) => bay + d).filter((v) => v >= param(fs, 'altMinM', code) && v <= param(fs, 'altMaxM', code)).map((v) => {
    const frames = Math.max(2, Math.round((b.lengthM ?? bay * (Number(base.frames) - 1)) / v) + 1);
    const spacing = Math.round(((b.lengthM ?? v * (frames - 1)) / (frames - 1)) * 1000) / 1000;
    const label = `${first.label}, ${spacing} m`;
    return { ...first, label, ...build(b, { ...base, bay_m: spacing, frames }, starting, label) };
  });
}

export const asCompareSpec = (alts: readonly Alternative[], deflectionLimit = 0): CompareSpec => ({ options: alts.map((a) => ({ label: a.label, spec: a.spec, summary: a.summary })), ...(deflectionLimit > 0 ? { deflectionLimit } : {}) });

export interface Ranked { index: number; kg: number; profiles: number; joints: number; deflectionN: number | null; sound: boolean }

/**
 * The options ordered by the objective. One the steel sheet did not verify whole, over the
 * deflection asked for, or built without a condition of the brief is not sound, and goes last
 * whatever it weighs; of those, the ones that count on stays nobody has designed come after the rest.
 */
export function rankResults(results: readonly OptionResult[], objective: Objective, unmodelled: readonly Unmodelled[] = []): Ranked[] {
  return rankRows(results.map((r) => ({ ...r, joints: r.snapshot.nodes.length, profiles: distinctProfiles(r.snapshot) })), objective, unmodelled);
}

/** The rows of a finished comparison ordered by another objective: nothing is built, solved or asked again. */
export function rankRows(from: readonly OptionRow[], objective: Objective, unmodelled: readonly Unmodelled[] = []): Ranked[] {
  const rows = from.map((r, index) => ({
    index, kg: r.kg, profiles: r.profiles ?? Infinity, joints: r.joints ?? Infinity,
    deflectionN: r.deflection?.n ?? null, sound: !unmodelled.length && passes(r),
  }));
  const conditional = (r: Ranked) => Number(!r.sound && !!from[r.index]!.onStays);
  const key = (r: Ranked) => objective === 'profiles' ? r.profiles : objective === 'joints' ? r.joints : objective === 'deflection' ? -(r.deflectionN ?? 0) : r.kg;
  return rows.sort((a, b) => Number(b.sound) - Number(a.sound) || conditional(a) - conditional(b) || key(a) - key(b) || a.kg - b.kg);
}

/** Seconds a comparison takes on this device, roughly: each option is solved and sized by the steel sheet round by round. */
export function estimateSeconds(alts: readonly Alternative[]): number {
  return Math.max(5, Math.round(alts.reduce((s, a) => s + 4 + a.members / 40, 0)));
}

const UNMODELLED_SAID: Record<Unmodelled, string> = { suction: 'the wind suction asked for', bottomBracing: 'a bottom chord braced at fewer nodes than all' };

function verdictText(res: OptionResult, sound: boolean): string {
  if (sound) return '';
  if (res.unsized) return `, not sized by the steel sheet (${res.unsized}): not verified`;
  const parts = [res.unresolved.length ? 'does not pass the steel sheet' : !res.converged ? 'not verified by the steel sheet' : '', res.pending ? `${res.pending} steel members the sheet could not verify` : '', overDeflection(res) ? `over the deflection limit asked for (L/${res.deflection!.limit})` : res.deflectionUnread ? 'deflection not read against the limit asked for' : ''].filter(Boolean);
  return parts.length ? `, ${parts.join(', ')}` : ', not verified by the steel sheet';
}

/** The comparison in numbers, for the AI to explain and nothing to recompute. */
export function rankedDigest(alts: readonly Alternative[], results: readonly OptionResult[], ranked: readonly Ranked[], objective: Objective, areaM2: number | null = null, unmodelled: readonly Unmodelled[] = []): string {
  const lines = ranked.map((r, k) => {
    const a = alts[r.index]!, res = results[r.index]!;
    return `${k + 1}. ${a.label}: ${(r.kg / 1000).toFixed(2)} t${res.perM2 ?? (areaM2 ? r.kg / areaM2 : null) ? `, ${(res.perM2 ?? r.kg / areaM2!).toFixed(1)} kg/m²` : ''}, ${r.profiles} profiles, ${r.joints} joints, deflection ${r.deflectionN ? `L/${r.deflectionN}` : 'n/a'}${res.worst !== null ? `, worst ratio ${res.worst.toFixed(2)}` : ''}${verdictText(res, r.sound)} (${a.source}${a.rules.length ? `: ${a.rules.join(', ')}` : ''})`;
  });
  const taken = [...(alts.some((a) => a.spec.tubeJoints) ? [TUBE_JOINTS] : []), ...(alts.some((a) => hasStays(a.spec)) ? [RAFTER_STAYS] : [])];
  const hypothesis = taken.length ? `\nHypothes${taken.length > 1 ? 'e' : 'i'}s: ${taken.join('; ')}.` : '';
  const saving = staysSaving(alts, results);
  const stays = saving ? `\nThe stays take the portal from ${saving.from.toFixed(1)} to ${saving.to.toFixed(1)} kg/m²: conditional on designing them, so never the recommendation until the person accepts it.` : '';
  const missing = unmodelled.length ? `\nNot on these models, so none is verified for the brief: ${unmodelled.map((u) => UNMODELLED_SAID[u]).join('; ')}.` : '';
  const code = results.map((x) => x.code).find((c) => c);
  return `Options built, ${code ? `sized and checked with the steel sheet (${STEEL_SHEET_CODES[code].name})` : 'not sized: the steel sheet could not run on them, their profiles are the generator\'s and unverified'}, and ranked by ${objective}:\n${lines.join('\n')}${hypothesis}${stays}${missing}`;
}
