/**
 * What an example's fixture says that its structure does not mean, corrected on load.
 *
 * The fixtures stay as they are: dozens of tests read them. Each fix here is applied to the open
 * model right after the fixture loads, and says what it corrects. They run before the catalogue
 * drops empty cases and states the self-weight rule and the combinations.
 */
import { modelStore } from '../store/model.svelte';
import { gradeById } from './structural-grades';
import { isColdFormedSection } from '../profiles/cold-formed-catalogue';
import { wallFoundation } from '../model/foundation/wall-foundation';
import { looseShells, platesFromShells } from '../store/plates-from-shells';
import { physicalPlates, plateLoadDef } from '../store/physical-plates';
import { syncDefinedLoads } from '../store/defined-loads';
import { designData, patchOwnDesignData } from '../store/design-data';

type Fix = () => void;

const firstCase = (type: string) => modelStore.model.loadCases.find((c) => c.type === type);

/** Members whose section or material name matches. */
function membersWhere(pred: (sectionName: string, materialName: string) => boolean): number[] {
  const out: number[] = [];
  for (const e of modelStore.elements.values()) {
    const s = modelStore.sections.get(e.sectionId)?.name ?? '';
    const m = modelStore.materials.get(e.materialId)?.name ?? '';
    if (pred(s, m)) out.push(e.id);
  }
  return out;
}

/** Cables and stays: they work in tension only. */
function tensionOnly(ids: number[]): void {
  for (const id of ids) modelStore.updateElement(id, { behaviour: 'tensionOnly' } as never);
}

/*
 * The steel grade, declared, with the ultimate strength it states. The fixtures name their
 * steels (Acero A36, S275, S355) but declare no grade and carry no fu, and steel design checks
 * only a declared grade with both strengths: an example opened in PRO had nothing to check. Their
 * yield stress already is the grade's; it is kept, and filled from the grade only when missing.
 */
const GRADE_BY_NAME: Array<[RegExp, string]> = [
  [/\bA36\b/i, 'astm-a36'],
  [/\bS355\b/i, 'en-s355'],
  [/\bS275\b/i, 'en-s275'],
  [/\bF-?24\b/i, 'iram-f24'],
];
export function declareSteelGrades(): void {
  for (const m of modelStore.materials.values()) {
    const own = (m as { gradeId?: string; fu?: number });
    if (own.gradeId && own.fu) continue;
    const id = own.gradeId ?? GRADE_BY_NAME.find(([re]) => re.test(m.name))?.[1];
    const grade = id ? gradeById(id) : undefined;
    if (!id || !grade) continue;
    modelStore.updateMaterial(m.id, { gradeId: id, fu: own.fu ?? grade.fu, fy: m.fy ?? grade.fy } as never);
  }
}

const WELDED_ALL_AROUND = { kind: 'welded', connected: 'all', weld: 'longitudinalAndTransverse' } as const;

/**
 * The library's steel members are joined by welding all around their ends, so the net area of
 * D.3 is the gross one; its single angles are loaded through their longer leg (E.5(a)); its
 * cold-formed members are held against twisting by the sheeting and the sag rods, their joints
 * checked apart. Declared as project data, where the user reads and changes it.
 */
export function declareSteelJoints(): void {
  const d = designData();
  const steel = [...modelStore.elements.values()].some((e) => {
    const m = modelStore.materials.get(e.materialId) as { fy?: number; fu?: number } | undefined;
    return !!m?.fy && m.fy > 80 && !!m.fu;
  });
  if (!steel) return;
  const own = d.steelSheets ?? {};
  if (!own.connections || !own.angles) {
    patchOwnDesignData({ steelSheets: { ...own, connections: own.connections ?? { column: WELDED_ALL_AROUND, beam: WELDED_ALL_AROUND, brace: WELDED_ALL_AROUND }, angles: own.angles ?? { endCondition: 'e5aLong' } } });
  }
  for (const e of modelStore.elements.values()) {
    if (e.coldFormed || !isColdFormedSection(modelStore.sections.get(e.sectionId))) continue;
    modelStore.updateElement(e.id, { coldFormed: { torsionRestrained: true, connectionsChecked: true } });
  }
}

/*
 * CIRSOC 102-2005 on the stands' back façades and the boxes' back, as line loads on their columns,
 * one case along each axis. Buenos Aires, V = 45 m/s; a stadium is category III (I = 1.15); exposure B
 * at the top of the stands (Kz = 0.97, Kd = 0.85): qh = 1.18 kN/m², taken all the way down. G = 0.85 and
 * the walls' Cp: 0.8 facing the wind, -0.5 behind, -0.7 on the sides, each column 6 m of façade wide.
 * A façade faces out from the rectangle the stands' frames radiate from (x ±48, y ±29).
 */
function stadiumWind(): void {
  const QH = 1.18, G = 0.85, WIDTH = 6;
  const facade: Array<{ id: number; n: [number, number] }> = [];
  for (const e of modelStore.elements.values()) {
    const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
    if (Math.abs(a.x - b.x) > 1e-6 || Math.abs(a.y - b.y) > 1e-6) continue;
    const dx = a.x - Math.max(-48, Math.min(48, a.x)), dy = a.y - Math.max(-29, Math.min(29, a.y));
    const out = Math.hypot(dx, dy);
    if (out > 41.9) facade.push({ id: e.id, n: [dx / out, dy / out] });
    else if (a.y > 56.9 && Math.abs(a.x) <= 48 + 1e-6) facade.push({ id: e.id, n: [0, 1] });
  }
  for (const [name, w] of [['Viento X', [1, 0]], ['Viento Y', [0, 1]]] as const) {
    const caseId = modelStore.addLoadCase(name, 'W');
    modelStore.bulkMutate(() => {
      for (const { id, n } of facade) {
        const facing = n[0] * w[0] + n[1] * w[1];
        const q = QH * G * (facing < -0.3 ? 0.8 : facing > 0.3 ? -0.5 : -0.7) * WIDTH;
        modelStore.addDistributedLoad3D(id, -q * n[1], -q * n[1], 0, 0, undefined, undefined, caseId, { frame: 'global', qXI: -q * n[0], qXJ: -q * n[0] });
      }
    });
  }
}

type Joint = Record<string, unknown>;
const WELDED_ALL: Joint = { kind: 'welded', connected: 'all', weld: 'transverse' };

/** The joints a steel example's members are taken to end in: what the steel sheet reads for net areas (D.3) and end conditions. */
function typicalJoints(connections: Record<'column' | 'beam' | 'brace', Joint>): void {
  patchOwnDesignData({ steelSheets: { ...designData().steelSheets, connections } as never });
}

export const PRO_EXAMPLE_FIXES: Readonly<Record<string, Fix>> = {
  ...(wallFoundation ? { 'pro-edificio-7p': wallFoundation.holdExampleCore } : {}),


  /*
   * The runway beam carried only its own dead load: there was no crane. One case now stands the
   * crane in the middle bay, two wheels a side 4 m apart, 60 kN a wheel on the loaded side with
   * 5 kN of lateral surge and 25 kN on the other. The roof live case was named "Live Load".
   */
  '3d-nave-industrial': () => {
    const lr = firstCase('Lr');
    if (lr) modelStore.updateLoadCase(lr.id, 'Roof live load');
    const crane = modelStore.addLoadCase('Crane', 'L');
    const runway = membersWhere((s) => /IPN\s*500/i.test(s));
    for (const id of runway) {
      const e = modelStore.elements.get(id)!;
      const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
      // The middle bay, x 8–16: the member that starts at x = 8.
      if (Math.abs(Math.min(a.x, b.x) - 8) > 1e-6) continue;
      const loaded = Math.min(a.y, b.y) < 10;
      for (const at of [2, 6]) modelStore.addPointLoadOnElement3D(id, at, loaded ? 5 : 0, loaded ? -60 : -25, crane);
    }
  },

  /*
   * The hangers work in tension only. The main cable stays a member that bends: as a chain of
   * trusses, with no pretension and a linear analysis, it would have no stiffness across itself.
   */
  'suspension-bridge': () => tensionOnly(membersWhere((s, m) => /cable/i.test(m) && !/main/i.test(s))),

  /*
   * The tiers' and the boxes' slabs, made plates with the fixture's 2.4 m mesh as theirs: over 20,000 m²
   * at the default 0.5 m is near a hundred thousand shells. Each carries 1 kN/m² of finishes and the
   * 5 kN/m² of a stadium's stands (CIRSOC 101-2005, table 4.1) on its plan area.
   */
  'la-bombonera': () => {
    // The page reads plates off the shells as soon as they land, before this runs; those it read are not this stadium's.
    for (const p of physicalPlates()) if (p.physical.provenance === 'inferred') modelStore.removeGroup(p.id);
    const ids = platesFromShells(looseShells(), { size: 2.4 });
    const dead = firstCase('D'), live = firstCase('L');
    for (const p of physicalPlates()) {
      if (!ids.includes(p.id)) continue;
      for (const [c, q, perPlanArea] of [[dead, 1, false], [live, 5, true]] as const) {
        if (c) modelStore.addGroup(`${p.group.name} · ${c.type}`, 'floorLoad', {}, { data: { ...plateLoadDef(p.id, c.id, q), ...(perPlanArea ? { perPlanArea } : {}) } as unknown as Record<string, unknown> });
      }
    }
    syncDefinedLoads();
    stadiumWind();
  },

  /*
   * Columns welded all round, beams by their flanges, braces bolted to gussets: the joints its D.3
   * net areas read. Its frame's compression is 16 % of a critical load the members cannot bound, so
   * the moments the steel sheet reads are P-Delta's, combination by combination.
   */
  'pipe-rack': () => {
    modelStore.setAnalysis({ perCombination: 'pdelta' });
    typicalJoints({
      column: { kind: 'welded', connected: 'all', weld: 'longitudinalAndTransverse' },
      beam: { kind: 'welded', connected: 'auto', weld: 'longitudinal', lengthMm: 120 },
      brace: { kind: 'bolted', connected: 'auto', diameterMm: 16, holeKind: 'standard', boltsPerLine: 2, lines: 1, pitchMm: 50 },
    });
  },

  /* Tubular structures: every member welded all round its end (CIRSOC 302, 2.1(1)(a)). */
  'offshore-platform': () => typicalJoints({ column: WELDED_ALL, beam: WELDED_ALL, brace: WELDED_ALL }),
  'xl-diagrid-tower': () => typicalJoints({ column: WELDED_ALL, beam: WELDED_ALL, brace: WELDED_ALL }),

  /* The stays, drawn as trusses, work in tension only. */
  'cable-stayed-bridge': () => tensionOnly(membersWhere((s) => /stay/i.test(s))),
};
