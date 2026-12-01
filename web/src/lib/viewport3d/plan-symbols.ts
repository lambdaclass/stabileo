/**
 * Everything the plan view of a storey draws over the model, as a plan of formwork: the slabs of
 * its ceiling (each drawn as its type is built, `slab-symbols.ts`), the beams' released ends and the loads drawn there, the
 * boundaries dashed, the concrete columns and walls cut through hatched (a composite one with its steel profile inside), each column and beam named with its size (a
 * steel one with its profile), and the stairs that start on its floor or arrive at it, as a plan draws them (`stair-plan.ts`).
 */
import * as THREE from 'three';
import { modelStore } from '../store/model.svelte';
import { physicalGroups } from '../store/physical';
import { physicalPlates } from '../store/physical-plates';
import { t } from '../i18n';
import { buildSlabSymbols, type SlabSymbol } from '../three/slab-symbols';
import { buildPlanMarks, type PlanLabel } from '../three/plan-marks';
import { releasedEnds, beamShape } from '../model/building/edit-physical';
import { planLoadSymbols } from '../model/building/load-on-plan';
import { supportsAtLevel, supportCorners } from '../model/building/plan-supports';
import { familyOfMaterial } from '../model/building/typology-defaults';
import { slabOutlines } from '../model/building/slab-outlines';
import { spanAngleOf } from '../model/building/slab-span';
import { profileOutline } from '../model/building/catalogue-section';
import { boundariesAt } from '../model/building/boundary-on-plan';
import { storedCirculations } from '../model/building/circulation-on-plan';
import type { P2 } from '../model/building/draw-on-plan';
import { insideFootprint, stairPlan, STAIR_CUT_M } from '../model/building/stair-plan';

const COLOR = { concrete: '#b8c2ca', steel: '#8fb6e6', timber: '#d1a878', other: '#b8c2ca' } as const;
const cm = (m: number) => Math.round(m * 100);

function slabsAt(z: number): SlabSymbol[] {
  return slabOutlines().filter((o) => Math.abs(o.z - z) < 1e-6).map((o) => {
    const data = modelStore.model.groups.get(o.id)?.data;
    const d = data as { ribs?: { spacing: number; rib?: number }; hollowCore?: { width?: number }; deck?: { pitch?: number }; surface?: { zones?: Array<{ outline: Array<[number, number]> }> } } | undefined;
    const angle = spanAngleOf(data);
    return {
      outline: o.pts, holes: o.holes, z: z + o.rise, ...(o.typology ? { typology: o.typology } : {}), ...(o.rise ? { rise: o.rise } : {}),
      ...(d?.ribs ? { ribs: { spacing: d.ribs.spacing, ...(d.ribs.rib ? { rib: d.ribs.rib } : {}) } } : {}),
      ...(angle !== null ? { angle } : {}), ...(d?.hollowCore?.width ? { plankWidth: d.hollowCore.width } : {}), ...(d?.deck?.pitch ? { deckPitch: d.deck.pitch } : {}),
      ...(d?.surface?.zones?.length ? { solid: d.surface.zones.map((zn) => zn.outline.map(([x, y]) => ({ x, y }))) } : {}),
    };
  });
}

const familyOf = (materialId: number | undefined) => {
  const m = materialId !== undefined ? modelStore.materials.get(materialId) : undefined;
  return (m ? familyOfMaterial(m) : null) ?? 'other';
};

/** The columns and walls standing up to `ceiling`, and the beams on it: hatch for the concrete ones, the steel profile of a steel or composite column, a label for each. */
function cutAndNamed(ceiling: number, clear: readonly P2[][] = []): { hatch: P2[][]; labels: PlanLabel[]; profiles: P2[][] } {
  const hatch: P2[][] = [], labels: PlanLabel[] = [], profiles: P2[][] = [];
  const groups = new Map(physicalGroups().map((g) => [g.name, g]));
  for (const s of supportsAtLevel(ceiling)) {
    if (s.kind === 'beam') continue;
    const g = s.name ? groups.get(s.name) : undefined;
    const el = g?.members.elements?.[0] !== undefined ? modelStore.elements.get(g.members.elements[0]) : undefined;
    const fam = s.kind === 'wall' ? 'concrete' : familyOf(el?.materialId);
    if (fam === 'concrete') hatch.push(supportCorners(s));
    if (s.kind !== 'column' || !s.name) continue;
    const sec = el ? modelStore.sections.get(el.sectionId) : undefined;
    const steel = sec?.composite ? profileOutline(sec.composite.profile) : fam === 'steel' && sec ? profileOutline(sec.name) ?? [[-s.hu, -s.hv], [s.hu, -s.hv], [s.hu, s.hv], [-s.hu, s.hv]] : null;
    if (steel) { const v = { x: -s.u.y, y: s.u.x }; profiles.push(steel.map(([x, y]) => ({ x: s.center.x + s.u.x * x + v.x * y, y: s.center.y + s.u.y * x + v.y * y }))); }
    const size = fam === 'steel' ? sec?.name ?? '' : `${cm(s.hu * 2)}×${cm(s.hv * 2)}`;
    labels.push({ at: { x: s.center.x + s.hu + 0.25, y: s.center.y + s.hv + 0.2 }, text: `${s.name} ${size}`.trim(), color: COLOR[fam] });
  }
  for (const g of physicalGroups()) {
    if (g.physical.kind !== 'beam') continue;
    const sh = beamShape(g);
    if (!sh || Math.abs(sh.z - ceiling) > 1e-6) continue;
    const L = Math.hypot(sh.b.x - sh.a.x, sh.b.y - sh.a.y) || 1;
    const v = { x: -(sh.b.y - sh.a.y) / L, y: (sh.b.x - sh.a.x) / L };
    const fam = familyOf(sh.materialId);
    const size = fam === 'steel' ? modelStore.sections.get(sh.sectionId)?.name ?? '' : `${cm(sh.width)}×${cm(sh.height)}`;
    const off = sh.width / 2 + 0.2;
    // A beam over several spans is named in the middle of its longest, clear of the columns between them.
    let mid = { x: (sh.a.x + sh.b.x) / 2, y: (sh.a.y + sh.b.y) / 2 }, longest = -1;
    for (const id of g.members.elements ?? []) {
      const e = modelStore.elements.get(id), i = e && modelStore.nodes.get(e.nodeI), j = e && modelStore.nodes.get(e.nodeJ);
      if (!i || !j) continue;
      const len = Math.hypot(j.x - i.x, j.y - i.y);
      if (len > longest) { longest = len; mid = { x: (i.x + j.x) / 2, y: (i.y + j.y) / 2 }; }
    }
    // On the side clear of a stair's plan, so its name and the stair's do not overlap.
    const side = insideFootprint({ x: mid.x + v.x * off, y: mid.y + v.y * off }, clear) ? -1 : 1;
    labels.push({ at: { x: mid.x + v.x * off * side, y: mid.y + v.y * off * side }, text: `${g.name} ${size}`.trim(), color: COLOR[fam] });
  }
  return { hatch, labels, profiles };
}

/** The stairs and ramps that start on `floor`, and those that arrive at it from the storey below, as the plan draws them. */
function stairsAt(floor: number): Array<{ id: number; arriving: boolean; plan: ReturnType<typeof stairPlan> }> {
  return storedCirculations().flatMap((s) => {
    const c = s.circulation;
    const departing = Math.abs(c.zFrom - floor) < 1e-6, arriving = Math.abs(c.zTo - floor) < 1e-6;
    return departing || arriving ? [{ id: s.id, arriving: !departing, plan: stairPlan(s.layout, c.width, c.zFrom + STAIR_CUT_M, c.path) }] : [];
  });
}

/** The wall standing up to `ceiling` whose cut on the plan holds `p`: seen from above, a ray only grazes its plate. */
export function wallAt(p: P2, ceiling: number): number | null {
  const byName = new Map(physicalGroups().filter((g) => g.physical.kind === 'wall').map((g) => [g.name, g.id]));
  for (const s of supportsAtLevel(ceiling)) if (s.kind === 'wall' && s.name && insideFootprint(p, [supportCorners(s)])) return byName.get(s.name) ?? null;
  return null;
}

/** The stair or ramp starting on `floor` whose plan holds `p`, which a click on the plan takes. */
export function stairAt(p: P2, floor: number): number | null {
  return stairsAt(floor).find((s) => !s.arriving && insideFootprint(p, s.plan.footprint))?.id ?? null;
}

/** The plan view's symbols for the storey from `floor` to `ceiling` (the same level on the top one). */
export function planSymbols(floor: number, ceiling: number, selected: ReadonlySet<number> = new Set()): THREE.Group | null {
  const group = new THREE.Group();
  group.name = 'planSymbols';
  group.userData.noPick = true;
  const slabs = buildSlabSymbols(slabsAt(ceiling), releasedEnds().filter((r) => Math.abs(r.z - ceiling) < 1e-6), planLoadSymbols(ceiling), ceiling);
  if (slabs) group.add(slabs);
  const stairs = stairsAt(floor);
  const named = cutAndNamed(ceiling, stairs.flatMap((st) => st.plan.footprint));
  const drops = physicalPlates().filter((e) => Math.abs((modelStore.nodes.get(e.group.members.nodes?.[0] ?? -1)?.z ?? NaN) - ceiling) < 1e-6).flatMap((e) => (e.surface.zones ?? []).map((z) => z.outline.map(([x, y]) => ({ x, y }))));
  const dashed = boundariesAt(ceiling).flatMap((b) => { const [p, q] = b.nodes.map((n) => modelStore.nodes.get(n)); return p && q ? [[{ x: p.x, y: p.y }, { x: q.x, y: q.y }] as [P2, P2]] : []; });
  const text = { up: t('planMarks.up'), down: t('planMarks.down') };
  const marks = buildPlanMarks({ ...named, stairs: stairs.map((st) => ({ plan: st.plan, z: floor + 0.02, arriving: st.arriving, selected: selected.has(st.id), text })), dashed, drops, z: ceiling - 0.004 });
  if (marks) group.add(marks);
  return group.children.length ? group : null;
}

