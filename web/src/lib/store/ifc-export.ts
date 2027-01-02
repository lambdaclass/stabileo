/**
 * The project as the IFC export's input: members with their profiles, slabs and walls from the
 * physical groups (or, without them, from the shells by level and by plane), footings, the bars of
 * the detailing, the parts of the designed steel joints, and the design state of each element as
 * properties. Decisions stated once:
 *  · the concrete of a reinforced-concrete frame is the concrete as built (`ifc-physical.ts`):
 *    members cut at their joints, each joint in the body of the member it is attributed to, and
 *    slabs net of the frame, with the column's top against the slab as the project chose;
 *  · any other slab is the outline of its shells with its openings, one for each piece apart; an
 *    inclined one and a stair's flight, at their slope;
 *  · a wall is its base line swept up its height, at its shells' thickness;
 *  · a section the IFC profiles cannot name is written as the rectangle b × h, or as the square of
 *    its area when it has no b and h.
 */
import { slabColumnJointOf } from './analysis-validity-store';
import { modelStore } from './model.svelte';
import { detailingStore } from './detailing.svelte';
import { jointDesignStore } from './joint-design.svelte';
import { steelJoints } from './joint-typology';
import { plateSurfaceOf, plateGeometry } from '../model/physical/plate';
import { plateStatus } from './physical-plates';
import { pieceOf } from '../model/curve-entity';
import type { IfcPrismItem } from '../ifc/ifc-writer';
import { physicalGroups, physicalThickness } from './physical';
import { memoriaInput } from './memoria-inputs';
import { projectVerdict, projectVerdictLines } from './member-verdict';
import { CAUTIOUS_FAMILIES, memoElementState } from '../report/memoria/types';
import { gridFromModel, sortedLevels } from '../model/grid';
import { columnShapeOf } from '../engine/design/shaped-column';
import { samplePath } from '../codes/cirsoc201/bar-geometry';
import { writeIfc, type IfcExportInput, type ProfileSpec, type PropValue, type V3 } from '../ifc/ifc-writer';
import { planePatches, turned, type PlanePatch } from '../ifc/plane-patches';
import { storedCirculations } from '../model/building/circulation-on-plan';
import { assignFlights } from '../model/building/circulation-flights';
import { verificationStore } from './verification.svelte';
import type { SpanRef } from '../engine/design/design-spans';
import { memberOffsetAt } from '../engine/member-offsets';
import { projectPhysicalFrame } from './physical-frame';
import { ifcPhysicalBodies } from './ifc-physical';
import { designData } from './design-data';
import { provenanceLines } from '../export/provenance-attach';
import type { ResultProvenance } from '../provenance/result-provenance';
import { sheetDocuments } from './rc-sheets-documents';
import type { MemoriaElement } from '../report/memoria/types';

/** The `LateralSystem` property of a beam, by the reading its design used (`model/lateral-system.ts`). */
const IFC_LATERAL: Record<'lateral' | 'gravity' | 'undeclared', string> = {
  lateral: 'part of the lateral-force-resisting system (declared)',
  gravity: 'not part of the lateral-force-resisting system (declared)',
  undeclared: 'not declared: designed as part of the lateral-force-resisting system, fy developed at the face (CIRSOC 201-2025 9.7.3.8.2)',
};

/** The project verdict's reasons as the file states them (English, as every other property). */
const IFC_VERDICT: Record<string, string> = {
  'verdict.project.held.analysis': '{n} with the slab joined to the columns at one node (load split not established)',
  'verdict.project.held.detailing': '{n} with detailing conditions open',
  'verdict.project.held.deflection': '{n} with the deflection over the limit',
  'verdict.project.held.refused': '{n} refused by the design',
  'verdict.project.held.seismic': '{n} with seismic checks only as a substitute',
  'verdict.project.failing': '{n} failing their local checks',
  'verdict.project.provisional': '{n} carrying a provisional proposal',
  'verdict.project.stale': '{n} on an outdated baseline',
  'verdict.project.unchecked': '{n} not verified',
};

/** The member's state (`memoElementState`): a row not evaluated, or a hold of the member's verdict, is not a pass, whatever its local checks read. */
function stateOfMemo(e: MemoriaElement): { u: number | null; fail: boolean; family: string; open: boolean; heldBy: string[] } {
  const ratios = e.rows.map((r) => r.ratio).filter((x): x is number => x !== null && Number.isFinite(x));
  const st = memoElementState(e);
  return { u: ratios.length ? Math.max(...ratios) : null, fail: st === 'fail', family: e.family, open: st === 'open', heldBy: e.heldBy ?? [] };
}

const TOL = 0.05;
/** The height of the unit normal under which a shell stands upright: 1° off the vertical. */
const UPRIGHT = Math.sin(Math.PI / 180);
/** The height of the unit normal under which an inclined piece is a wall: steeper than 60°. */
const STEEP = 0.5;
type Tr = (key: string, params?: Record<string, string | number>) => string;

export function profileOfSection(s: { shape?: string; a: number; b?: number; h?: number; tw?: number; tf?: number; t?: number } | undefined): ProfileSpec {
  if (!s) return { kind: 'rect', b: 0.3, h: 0.3 };
  const sh = (s.shape ?? '').toUpperCase();
  const circle = columnShapeOf(s as never);
  if (circle?.kind === 'circle') return { kind: 'circle', r: circle.D / 2 };
  if ((sh === 'I' || sh === 'H') && s.b && s.h && s.tw && s.tf) return { kind: 'I', b: s.b, h: s.h, tw: s.tw, tf: s.tf };
  if (sh === 'CHS' && s.h && s.t) return { kind: 'hollowCircle', r: s.h / 2, t: s.t };
  if ((sh === 'RHS' || sh === 'SHS') && s.b && s.h && s.t) return { kind: 'hollowRect', b: s.b, h: s.h, t: s.t };
  if (sh === 'L' && s.b && s.h && (s.t ?? s.tw)) return { kind: 'L', b: s.b, h: s.h, t: (s.t ?? s.tw)! };
  if (s.b && s.h) return { kind: 'rect', b: s.b, h: s.h };
  const side = Math.sqrt(Math.max(s.a, 1e-6));
  return { kind: 'rect', b: side, h: side };
}

function hull(ps: readonly V3[]): V3[] {
  const s = [...ps].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o: V3, a: V3, b: V3) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: V3[] = [], hi: V3[] = [];
  for (const q of s) { while (lo.length >= 2 && cr(lo[lo.length - 2]!, lo[lo.length - 1]!, q) <= 1e-12) lo.pop(); lo.push(q); }
  for (const q of [...s].reverse()) { while (hi.length >= 2 && cr(hi[hi.length - 2]!, hi[hi.length - 1]!, q) <= 1e-12) hi.pop(); hi.push(q); }
  return [...lo.slice(0, -1), ...hi.slice(0, -1)];
}

export function projectIfcInput(tr: Tr, locale: string, projectName: string): IfcExportInput {
  const m = modelStore.model, nodes = m.nodes;
  const P = (id: number): V3 | null => { const n = nodes.get(id); return n ? [n.x, n.y, n.z ?? 0] : null; };
  const g = m.grid ?? gridFromModel(m.nodes.values(), m.elements.values());
  const storeys = sortedLevels(g).map((l) => ({ name: l.name, z: l.z }));
  if (!storeys.some((s) => Math.abs(s.z) < TOL)) storeys.unshift({ name: tr('ifc.export.ground'), z: 0 });

  // The design state of each element, read from the memoria's rows.
  const memo = memoriaInput(tr, locale);
  const state = new Map<number, { u: number | null; fail: boolean; family: string; open: boolean; heldBy: string[] }>();
  for (const e of memo.elements) {
    const id = Number(/^[esm](\d+)$/.exec(e.id)?.[1]);
    if (Number.isFinite(id)) state.set(id, stateOfMemo(e));
  }
  const sheets = __PUBLIC_FEATURES__.proRcSheets ? sheetDocuments?.ifc(memo.elements, state, stateOfMemo) : null;
  // Bars generated from an earlier model say so, on the assembly and on the members they belong to.
  const outdated = detailingStore.modelStale;
  const detailed = new Set(detailingStore.assemblies.flatMap((a) => a.elementIds));
  const propsOf = (id: number, section: string): Record<string, string | number> => {
    const s = state.get(id);
    // Steel is calculated, never stated as satisfying a code (`steel-never-verified`).
    const label = !s ? 'not designed'
      : CAUTIOUS_FAMILIES.has(s.family) ? (s.fail ? 'exceeds' : s.open ? 'not fully checked' : 'within limit')
        : s.fail ? 'fails' : s.open ? 'not fully verified' : 'satisfies';
    /*
     * A refused member says which refusal: a section a code bound rules out for every
     * reinforcement (with the bound and its numbers), or no arrangement among the implemented
     * ones verifying, which proves nothing about the section. «fails» alone read the same for both.
     */
    const o = verificationStore.outcomeFor(id);
    const refusal: Record<string, string> = o?.outcome === 'SECTION_INADEQUATE' && o.insufficiency
      ? { DesignOutcome: 'section inadequate', DesignReason: `${o.insufficiency.bound} §${o.insufficiency.clause}: ${o.insufficiency.demand} > ${o.insufficiency.capacity} ${o.insufficiency.unit}` }
      : o?.outcome === 'SEARCH_EXHAUSTED'
        ? { DesignOutcome: o.exhaustion?.scope === 'budget' ? 'search stopped by its budget, insufficiency not shown' : 'implemented alternatives exhausted, insufficiency not shown', DesignReason: `limiting: ${o.limiting.join(', ')}` }
        : {};
    return {
      // `Utilization` is the worst LOCAL check; `DesignState` the member's verdict, `HeldBy` what holds it.
      Section: section, ...(s?.u !== null && s?.u !== undefined ? { Utilization: Math.round(s.u * 1000) / 1000, UtilizationScope: 'worst local check of the section' } : {}), DesignState: label,
      ...(s?.heldBy.length ? { HeldBy: s.heldBy.join('; ') } : {}), ...refusal,
      ...(sheets?.members.has(id) ? { ReinforcementSheet: sheets.members.get(id)!.row, Reinforcement: sheets.members.get(id)!.bars } : {}),
      ...(detailed.has(id) ? { DetailingState: outdated ? 'outdated: the model changed after the detailing' : 'current' } : {}),
      // A beam's role in the lateral system as its design read it (§9.7.3.8.2): an undeclared one
      // was designed as part of it, and the file says so.
      ...(verificationStore.contextFor(id)?.elementType === 'beam' ? { LateralSystem: IFC_LATERAL[verificationStore.contextFor(id)?.lateral?.role ?? 'undeclared'] } : {}),
      // A member on a floor whose slab is joined to the columns at one node: the split of the
      // slab's load between beams and columns its forces come from is not established.
      ...(slabColumnJointOf(id)?.verdict === 'pointJoint' ? { SlabColumnJoint: `one node, load split between beams and columns not established: ${tr(slabColumnJointOf(id)!.reasonKey!, slabColumnJointOf(id)!.params)}` } : {}),
    };
  };

  /*
   * A beam the slab mesh cut into pieces is one beam per span, as it was designed and detailed
   * (`design-spans.ts`): one IfcBeam from the span's first node to its last, not one per piece.
   */
  const bodies = ifcPhysicalBodies(projectPhysicalFrame(), designData().exchange?.ifcColumnTop ?? 'slabTop');
  const spanOf = new Map<number, SpanRef>();
  for (const c of verificationStore.contexts.values()) if (c.span) spanOf.set(c.elementId, c.span);
  const members: IfcExportInput['members'] = [];
  const startOf = __PUBLIC_FEATURES__.proRcSheets ? new Map<string, number>() : undefined;
  for (const e of m.elements.values()) {
    const sp = spanOf.get(e.id);
    if (sp && sp.representative !== e.id) continue;
    const na = P(sp ? sp.start : e.nodeI), nb = P(sp ? sp.end : e.nodeJ);
    if (!na || !nb) continue;
    // The solid on the member's axis, the nodes plus its declared insertion (`memberOffsetAt`), as
    // the analysis, the viewport and the bars place it: a top-flush beam exported on its nodes
    // stood half its depth above the bars it carries in the same file.
    const axisAt = (p: V3, nodeId: number): V3 => {
      const piece = sp ? sp.elements.map((id) => m.elements.get(id)).find((x) => !!x && (x.nodeI === nodeId || x.nodeJ === nodeId)) ?? e : e;
      const o = memberOffsetAt(piece, nodeId, nodes, m.sections);
      return [p[0] + o.x, p[1] + o.y, p[2] + o.z];
    };
    const a = axisAt(na, sp ? sp.start : e.nodeI), b = axisAt(nb, sp ? sp.end : e.nodeJ);
    startOf?.set(sp ? sp.key : String(e.id), sp ? sp.start : e.nodeI);
    const s = m.sections.get(e.sectionId);
    const vertical = Math.hypot(b[0] - a[0], b[1] - a[1]) < TOL, level = Math.abs(b[2] - a[2]) < TOL;
    // Cut at the joints where every piece of it was cut; the joints it owns in its body.
    const piece = sp ? sp.elements : [e.id];
    const segments = piece.map((id) => bodies.segment(id));
    const prisms = piece.flatMap((id) => bodies.prisms(id));
    members.push({
      ...(segments.every((g) => g) ? { segments: segments as Array<{ a: V3; b: V3 }> } : {}),
      ...(prisms.length ? { prisms } : {}),
      id: sp ? sp.key : String(e.id), kind: vertical ? 'column' : level ? 'beam' : 'member', name: sp?.label ?? (e.name || `${vertical ? 'C' : level ? 'V' : 'D'}${e.id}`),
      a, b, profile: profileOfSection(s), ...(s?.name ? { profileName: s.name } : {}),
      ...((e as { rollAngle?: number }).rollAngle ? { rollDeg: (e as { rollAngle?: number }).rollAngle } : {}),
      ...(m.materials.get(e.materialId)?.name ? { material: m.materials.get(e.materialId)!.name } : {}),
      props: { ...propsOf(e.id, s?.name ?? '—'), ...(e.arc ? arcProps(e.id, e.arc.id) : {}) },
    });
  }

  // Slabs and walls: physical groups first, the shells left over by level (slabs) or plane (walls).
  const slabs: IfcExportInput['slabs'] = [], walls: IfcExportInput['walls'] = [], sloped: NonNullable<IfcExportInput['sloped']> = [];
  const used = new Set<string>();
  const shells = [...[...m.quads.values()].map((q) => ({ key: `q${q.id}`, nodes: [...q.nodes], t: q.thickness, mat: q.materialId })), ...[...m.plates.values()].map((q) => ({ key: `p${q.id}`, nodes: [...q.nodes], t: q.thickness, mat: q.materialId }))];
  const groups: Array<{ name: string; kind: 'slab' | 'wall'; keys: string[]; t?: number; plate?: ReturnType<typeof physicalGroups>[number] }> = [];
  for (const gr of physicalGroups()) {
    if (gr.physical.kind !== 'slab' && gr.physical.kind !== 'wall') continue;
    const keys = [...(gr.members.quads ?? []).map((q) => `q${q}`), ...(gr.members.plates ?? []).map((p) => `p${p}`)];
    keys.forEach((k) => used.add(k));
    const surf = plateSurfaceOf(gr);
    groups.push({ name: gr.name, kind: gr.physical.kind === 'slab' ? 'slab' : 'wall', keys, t: surf?.thickness ?? physicalThickness(gr) ?? undefined, ...(surf ? { plate: gr } : {}) });
  }
  const loose = new Map<string, { kind: 'slab' | 'wall'; keys: string[] }>(), leaning: PlanePatch[] = [];
  const shellBy = new Map(shells.map((s) => [s.key, s]));
  // The shells of each flight of steps; a ramp on the way is an inclined slab.
  const stairs = storedCirculations().filter((c) => c.kind === 'stair').map((c) => {
    const parts = assignFlights(c.circulation.width, c.layout, c.quads, m).flights;
    return { id: c.id, name: m.groups.get(c.id)?.name ?? '', flights: c.layout.flights.map((f, i) => ({ riser: f.riser, quads: f.kind === 'stairs' ? parts[i]! : [] })) };
  });
  const flightOf = new Map<string, { stair: number; flight: { riser?: number } }>();
  for (const s of stairs) for (const f of s.flights) for (const q of f.quads) flightOf.set(`q${q}`, { stair: s.id, flight: f });
  for (const patch of patchesOf(shells.filter((s) => !used.has(s.key)), P, (key) => flightOf.get(key)?.flight)) {
    const upright = patch.normal[2] <= UPRIGHT;
    if (!upright && heightOf(patch.outer) >= TOL) { leaning.push(patch); continue; }
    for (const k of patch.keys) {
      const pts = shellBy.get(k)!.nodes.map(P).filter((p): p is V3 => !!p);
      let key: string;
      if (!upright) key = `slab|${pts[0]![2].toFixed(2)}`;
      else {
        const d = [pts[1]![0] - pts[0]![0], pts[1]![1] - pts[0]![1]], L = Math.hypot(d[0]!, d[1]!) || 1, nx = -d[1]! / L, ny = d[0]! / L;
        key = `wall|${Math.abs(nx).toFixed(2)}|${Math.abs(ny).toFixed(2)}|${(Math.abs(nx * pts[0]![0] + ny * pts[0]![1])).toFixed(2)}`;
      }
      const gr = loose.get(key) ?? { kind: upright ? 'wall' as const : 'slab' as const, keys: [] };
      gr.keys.push(k); loose.set(key, gr);
    }
  }
  let ns = 0, nw = 0;
  for (const gr of loose.values()) groups.push({ name: gr.kind === 'slab' ? `L${++ns}` : `T${++nw}`, ...gr });
  const lean = (as: 'plate' | 'flight', id: string, name: string, patches: readonly PlanePatch[], props: (p: PlanePatch) => Record<string, PropValue> = () => ({}), of: { t?: number; mat?: number } = {}) => patches.forEach((p, k) => {
    const nth = patches.length > 1 ? k + 1 : 0, own = shellBy.get(p.keys[0] ?? ''), t = of.t ?? own?.t, mat = of.mat ?? own?.mat;
    if (t === undefined) return;
    const material = mat === undefined ? undefined : m.materials.get(mat)?.name;
    sloped.push({ id: nth ? `${id}-${nth}` : id, name: nth ? `${name}.${nth}` : name, kind: as === 'flight' ? as : p.normal[2] < STEEP ? 'wall' : 'slab', outer: p.outer, holes: p.holes, normal: p.normal, thickness: t, ...(material ? { material } : {}), props: props(p) });
  });
  const flightAt = (p: PlanePatch) => flightOf.get(p.keys[0]!);
  for (const s of stairs) lean('flight', `stair-${s.id}`, s.name, leaning.filter((p) => flightAt(p)?.stair === s.id), (p): Record<string, PropValue> => { const riser = flightAt(p)!.flight.riser; return riser ? { RiserHeight: riser } : {}; });
  for (const p of leaning) if (!flightAt(p)) { const name = `L${++ns}`; lean('plate', `slab-${name}`, name, [p]); }
  for (const gr of groups) {
    const ss = gr.keys.map((k) => shellBy.get(k)).filter((x): x is NonNullable<typeof x> => !!x);
    const surf = gr.plate ? plateSurfaceOf(gr.plate) : null, geo = surf ? plateGeometry(modelStore, gr.plate!) : null;
    const patches = geo ? [drawnPatch(geo)] : patchesOf(ss, P);
    if (patches.some((p) => p.normal[2] > UPRIGHT && heightOf(p.outer) > TOL)) {
      const props = sheets?.surfaceProps(gr.kind, gr.name);
      lean('plate', `${gr.kind}-${gr.name}`, gr.name, patches, () => props ?? {}, { t: gr.t, mat: surf?.materialId });
      continue;
    }
    // A physical plate lying flat: its own outline and holes, curved sides drawn in 5° steps, mesh
    // or not; net of the frame when its mesh gives that body.
    const flatPlate = gr.plate && gr.kind === 'slab' ? plateIfcSlab(gr.plate, gr.keys.map((k) => bodies.slab(k))) : null;
    if (flatPlate) { slabs.push({ ...flatPlate, id: `slab-${gr.name}`, name: gr.name, ...(sheets ? { props: { ...flatPlate.props, ...sheets.surfaceProps('slab', gr.name) } } : {}) }); continue; }
    if (!ss.length) continue;
    const pts = ss.flatMap((s) => s.nodes.map(P)).filter((p): p is V3 => !!p);
    const t = gr.t ?? ss[0]!.t, material = m.materials.get(ss[0]!.mat)?.name;
    if (gr.kind === 'slab') {
      const z = pts.reduce((a, p) => a + p[2], 0) / pts.length;
      const net = gr.keys.map((k) => bodies.slab(k)), rest = { thickness: t, ...(material ? { material } : {}), ...(sheets && Object.keys(sheets.surfaceProps('slab', gr.name)).length ? { props: sheets.surfaceProps('slab', gr.name) } : {}) };
      if (net.every((x) => x)) { slabs.push({ id: `slab-${gr.name}`, name: gr.name, outline: hull(pts).map((p) => [p[0], p[1], z] as V3), ...rest, prisms: net.flatMap((x) => x!) }); continue; }
      const flat = (r: V3[]) => r.map((p) => [p[0], p[1]] as [number, number]);
      patches.forEach((p, k) => {
        const nth = patches.length > 1 ? `-${k + 1}` : '', own = shellBy.get(p.keys[0] ?? ''), depth = gr.t ?? own?.t ?? t, made = m.materials.get(own?.mat ?? ss[0]!.mat)?.name;
        slabs.push({ id: `slab-${gr.name}${nth}`, name: gr.name + nth.replace('-', '.'), outline: p.outer.map((q) => [q[0], q[1], z] as V3), ...rest, thickness: depth, ...(made ? { material: made } : {}), prisms: [{ z0: z - depth / 2, depth, outer: flat(p.outer), ...(p.holes.length ? { holes: p.holes.map(flat) } : {}) }] });
      });
    } else {
      const z0 = Math.min(...pts.map((p) => p[2])), z1 = Math.max(...pts.map((p) => p[2]));
      let a = pts[0]!, b = pts[0]!, d = -1;
      for (const p of pts) for (const q of pts) { const e = Math.hypot(p[0] - q[0], p[1] - q[1]); if (e > d) { d = e; a = p; b = q; } }
      walls.push({ id: `wall-${gr.name}`, name: gr.name, a: [a[0], a[1], z0], b: [b[0], b[1], z0], height: z1 - z0, thickness: t, ...(material ? { material } : {}),
        ...(sheets && Object.keys(sheets.surfaceProps('wall', gr.name)).length ? { props: sheets.surfaceProps('wall', gr.name) } : {}) });
    }
  }

  const footings: IfcExportInput['footings'] = [...m.footings.values()].map((f, k) => {
    const n = nodes.get(f.nodeId);
    return { id: `footing-${f.id}`, name: `Z${k + 1}`, centre: [(n?.x ?? 0) + (f.eccentricityB ?? 0), (n?.y ?? 0) + (f.eccentricityL ?? 0), f.foundingElevation], B: f.B, L: f.L, thickness: f.thickness, rotDeg: f.rotationDeg ?? 0, material: tr('ifc.export.concrete') };
  });

  const detailedBars: IfcExportInput['bars'] = detailingStore.assemblies.flatMap((a) => {
    const mark = new Map(a.marks.flatMap((mk) => mk.barIds.map((id) => [id, mk.mark] as const)));
    return a.bars.map((b) => ({
      id: `${a.id}:${b.id}`, mark: mark.get(b.id) ?? b.id, diameter: b.diameterMm / 1000, role: b.role === 'transverse' ? 'ligature' as const : 'main' as const,
      assembly: outdated ? `${a.id} (OUTDATED)` : a.id, length: b.cuttingLength, points: samplePath(b, 0.02).map((p) => [p.x, p.y, p.z] as V3),
    }));
  });
  const bars = __PUBLIC_FEATURES__.proRcSheets && sheets ? detailedBars.concat(sheets.bars()) : detailedBars;

  const parts: IfcExportInput['parts'] = steelJoints().flatMap((j) => (jointDesignStore.designFor(j.nodeId, j.elementIds).typology?.parts ?? []).map((p, k) => ({
    id: `${j.nodeId}:${k}`, kind: p.kind, joint: `N${j.nodeId}`, center: [p.center.x, p.center.y, p.center.z] as V3, u: [p.u.x, p.u.y, p.u.z] as V3, v: [p.v.x, p.v.y, p.v.z] as V3, size: p.size, material: 'F-24',
  })));

  // The project's verdict over its concrete design members (`member-verdict.ts`), on the building:
  // no member's «satisfies» and no favourable local ratio reads as the project's approval.
  const pv = projectVerdict();
  const rebarKg = sheets?.mass() ?? 0;
  const buildingProps: Record<string, string | number> = pv.state === 'empty' ? (rebarKg > 0 ? { ReinforcementMassKg: Math.round(rebarKg * 10) / 10 } : {}) : {
    ...(rebarKg > 0 ? { ReinforcementMassKg: Math.round(rebarKg * 10) / 10 } : {}),
    ProjectDesignState: pv.state === 'conforms' ? 'every concrete design member satisfies' : `not approved: ${pv.conforming} of ${pv.total} concrete design members satisfy`,
    ...(pv.state === 'held' ? { ProjectHeldBy: projectVerdictLines(pv, (k, p) => IFC_VERDICT[k]?.replace(/\{n\}/g, String(p?.n ?? '')) ?? k).reasons.join('; ') } : {}),
  };
  if (startOf) sheetDocuments?.columnFixedPoints(members, startOf);
  return { project: { name: projectName, time: new Date().toISOString().slice(0, 19), app: 'Stabileo' }, buildingProps, storeys, members, slabs, walls, ...(sloped.length ? { sloped } : {}), footings, bars, parts };
}

const heightOf = (ring: readonly V3[]) => Math.max(...ring.map((p) => p[2])) - Math.min(...ring.map((p) => p[2]));
/** The flat pieces of some shells: those of one thickness, one material and one `part` in each. */
function patchesOf(shells: ReadonlyArray<{ key: string; nodes: number[]; t: number; mat: number }>, at: (node: number) => V3 | null, part: (key: string) => unknown = () => undefined): PlanePatch[] {
  const parts = new Map<unknown, number>();
  return planePatches(shells.map((s) => { const own = part(s.key); if (!parts.has(own)) parts.set(own, parts.size); return { key: s.key, nodes: s.nodes, body: `${s.t}|${s.mat}|${parts.get(own)}` }; }), at);
}

/** A plate's own outline and openings, turned about its upward normal. */
function drawnPatch(geo: NonNullable<ReturnType<typeof plateGeometry>>): PlanePatch {
  const n = geo.frame.n as V3, normal: V3 = n[2] < 0 ? [-n[0], -n[1], -n[2]] : [...n];
  return { keys: [], normal, outer: turned(geo.outer as V3[], normal, 1), holes: (geo.holes as V3[][]).map((h) => turned(h, normal, -1)).filter((h) => h.length > 2) };
}

/** What the building covers in plan, a metre past it, for the axes to cross it. */
function planExtent(): { x0: number; x1: number; y0: number; y1: number } {
  const ns = [...modelStore.nodes.values()];
  if (!ns.length) return { x0: -1, x1: 1, y0: -1, y1: 1 };
  return { x0: Math.min(...ns.map((n) => n.x)) - 1, x1: Math.max(...ns.map((n) => n.x)) + 1, y0: Math.min(...ns.map((n) => n.y)) - 1, y1: Math.max(...ns.map((n) => n.y)) + 1 };
}

/**
 * The IFC of the project. With the results' provenance (`export/provenance-attach.ts`), the building
 * carries it as properties, the status line (STALE or current) first, as every export of results
 * carries it: the members' utilizations and design states are read from those results.
 */
export function exportProjectIfc(tr: Tr, locale: string, projectName: string, provenance?: ResultProvenance): string {
  const input = projectIfcInput(tr, locale, projectName);
  if (provenance) {
    const lines = provenanceLines(provenance);
    input.buildingProps = { ...input.buildingProps, ...Object.fromEntries(lines.map(([k, v], i) => [`Provenance_${String(i + 1).padStart(2, '0')}_${k.replace(/[^\w]+/g, '_')}`, v])) };
  }
  const step = writeIfc(input);
  return __PUBLIC_FEATURES__.proRcSheets && sheetDocuments ? sheetDocuments.withIfcGrid(step, modelStore.grid?.axes ?? [], planExtent()) : step;
}

/** A member of a curved member: which arc, and which of its analysis segments. */
function arcProps(elementId: number, arcId: number): Record<string, string> {
  const p = pieceOf(modelStore.model as never, elementId);
  const k = p ? p.segments.findIndex((x) => x.elementId === elementId) : -1;
  return { CurvedMember: `arc ${arcId}`, CurvedMemberSegment: p && k >= 0 ? `${k + 1} of ${p.segments.length}, a straight analysis segment of the arc` : 'a straight analysis segment of the arc' };
}

/**
 * A flat physical plate as an IFC slab (`store/physical-plates.ts`): its outline and holes at its
 * mid-plane, swept through its thickness, or net of the frame when its mesh gives that body. Null
 * for a plate that does not lie flat (a wall is written as one).
 */
function plateIfcSlab(g: ReturnType<typeof physicalGroups>[number], net: Array<IfcPrismItem[] | null>): Omit<IfcExportInput['slabs'][number], 'id' | 'name'> | null {
  const surf = plateSurfaceOf(g);
  const geo = surf ? plateGeometry(modelStore, g) : null;
  if (!surf || !geo || Math.abs(geo.frame.n[2]) < 0.999) return null;
  const z = geo.outer.reduce((a, p) => a + p[2], 0) / geo.outer.length;
  const ring = (l: V3[], ccw: boolean) => { const r = l.map((p) => [p[0], p[1]] as [number, number]); const a = r.reduce((s, q, i) => { const b = r[(i + 1) % r.length]!; return s + q[0] * b[1] - b[0] * q[1]; }, 0); return (a > 0) === ccw ? r : r.reverse(); };
  const own: IfcPrismItem = { z0: z - surf.thickness / 2, depth: surf.thickness, outer: ring(geo.outer, true), ...(geo.holes.length ? { holes: geo.holes.map((h) => ring(h, false)) } : {}) };
  const material = modelStore.materials.get(surf.materialId)?.name;
  const curved = surf.arcMids?.length ?? 0;
  return {
    outline: geo.outer.map((p) => [p[0], p[1], z] as V3), thickness: surf.thickness, ...(material ? { material } : {}),
    prisms: net.length && net.every((x) => x) ? net.flatMap((x) => x!) : [own],
    props: {
      PhysicalPlate: g.name, Holes: geo.holes.length, MeshState: plateStatus(g.id),
      ...(curved ? { CurvedSides: `${curved}, written as straight pieces of at most 5°` } : {}),
    },
  };
}
