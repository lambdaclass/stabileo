import type { Side } from '../engine/detailing/punching-moment';
import type { PlanPoint } from '../engine/detailing/punching-cut';
import { planAxis } from '../axes/plan-names';
import { checkSlabJointPunching, jointPosition, type AdjoiningShell, type JointPositionResult, type SlabColumnJoint, type SlabPunchingResult } from './slab-punching';
import type { EdgeDistances } from '../engine/detailing/slab-free-edge';
import type { Fmt } from './format';
import { check, ratioOf, type CheckLine, type ComboTable, type RowStatus, type StepGroup } from './types';

/** A slab–column joint with no beams framing into it: where a flat slab punches. */
export interface PunchingDemand {
  key: string; name: string; level?: string;
  joint: SlabColumnJoint;
  adjoining: AdjoiningShell[];
  /** The slab's elements at the joint, by kind: its concrete is theirs, not the column's. */
  slab?: ReadonlyArray<{ kind: 'quad' | 'plate'; id: number }>;
  /** m. */
  thickness: number;
}

export interface PunchingContext {
  fc: number; fy: number; cover: number; topBarDia: number;
  /** The bottom bars the level's slab plan carries continuous through the column core, each way, against those §8.7.4.2.2 asks. */
  integrity?: { x: number; y: number; required: number; dia: number; /** Those an opening cuts within a lap of the column, each way. */ cut?: { x: number; y: number } };
}

/** §8.7.4.2.2: bottom bars of the column strip, each way, through the region the column's bars enclose. */
export const INTEGRITY_BARS = 2;

export interface PunchingRow {
  family: 'punching';
  key: string; name: string; level?: string;
  demand: PunchingDemand;
  position: string;
  vu: number; phiVc: number; utilization: number;
  verifications: CheckLine[];
  combos: ComboTable;
  status: RowStatus;
  steps: StepGroup[];
  isAdopted: true;
  /** What the plan of the joint draws: the column, the code's control perimeter at `offset` from its faces, the free edges and any stirrup lines. */
  figure?: PunchingFigure;
}

export interface PunchingFigure {
  b: number; h: number; d: number;
  /** Distance of the control perimeter from the column faces, m, rounded at the corners or not; its length, m, and the clause. */
  offset: number; rounded: boolean; bo: number; clause: string;
  position: 'interior' | 'edge' | 'corner';
  /** Bearing the free edge faces, degrees CCW from +x; null inside a slab. */
  openBearingDeg: number | null;
  /** How far from the column's centre the slab ends on each side the perimeter runs out on, m; absent, at the column's faces. */
  open?: EdgeDistances;
  reinforcement?: { legDiameter: number; legs: number; spacing: number; lines: number; extent: number; overCeiling: boolean; clause: string };
  /** Bottom bars drawn through the column, each way, and their diameter. */
  integrity?: { x: number; y: number; dia: number };
  /** The share of the control perimeter openings within `reach` (m) of the column make ineffective, what they leave of it and the openings themselves, about the column's centre (`punching-openings.ts`). */
  opening?: { share: number; reach: number; left: Side[]; outlines: PlanPoint[][] };
}

/** The governing shear as the check compares it, stresses on the critical section with the moment's share in them; the forces where no section was read. */
function stresses(r: Pick<SlabPunchingResult, 'Vu' | 'phiVc' | 'utilization' | 'perimeter'>, fmt: Fmt, unsupported: boolean): { demand: string; capacity: string } {
  const area = r.perimeter ? r.perimeter.bo * r.perimeter.d * 1000 : 0;
  if (unsupported || !(area > 0)) return { demand: `${fmt(r.Vu)} kN`, capacity: `${fmt(r.phiVc)} kN` };
  return { demand: `vu = ${fmt((r.utilization * r.phiVc) / area, 2)} MPa`, capacity: `φvc = ${fmt(r.phiVc / area, 2)} MPa` };
}

/** What the check could not establish, said for what it is: the joint's geometry, the slab's or column's dimensions, the column's forces, or the shear itself. */
export function unsupportedLabel(keys: readonly string[]): string {
  const has = (k: string) => keys.includes(`detailing.slabPunching.${k}`);
  if (has('missingGeometry')) return 'rcSheets.v.punchingNoDimensions';
  if (has('noColumnForces')) return 'rcSheets.v.punchingNoForces';
  if (has('columnShape')) return 'rcSheets.v.punchingShape';
  if (has('askewEdge')) return 'rcSheets.v.punchingAskew';
  if (has('openingSide')) return 'rcSheets.v.punchingOpeningSide';
  if (has('upliftNotEstablished') || has('residualNotEstablished')) return 'rcSheets.v.punchingNotEstablished';
  return 'rcSheets.v.punchingUnsupported';
}

/** Why a joint whose section is none the check covers is not verified. */
export const uncoveredLabel = (position: Pick<JointPositionResult, 'pattern'>): string => (position.pattern === 'columnShape' ? 'rcSheets.v.punchingShape' : position.pattern === 'askewEdge' ? 'rcSheets.v.punchingAskew' : position.pattern === 'openingSide' ? 'rcSheets.v.punchingOpeningSide' : 'rcSheets.v.punchingUnsupported');

/** How far from the column's centre the slab ends on the sides the perimeter runs out on. */
export function edgeStep(open: EdgeDistances | undefined, fmt: Fmt): StepGroup['steps'] {
  const ends = Object.values(open ?? {});
  return ends.length ? [{ label: 'rcSheets.s.punchEdge', formula: 'e', value: `${ends.map((e) => fmt(e * 100, 1)).join(' · ')} cm` }] : [];
}

export function punchingRow(d: PunchingDemand, c: PunchingContext, fmt: Fmt): PunchingRow {
  const position = jointPosition(d.joint, d.adjoining, (d.thickness - c.cover - c.topBarDia / 1000) / 2);
  const r = checkSlabJointPunching({ panelId: d.key, joint: d.joint, position, thickness: d.thickness, cover: c.cover, topBarDiameterMm: c.topBarDia, fc: c.fc, fy: c.fy, qu: 0, staleAnalysis: false });
  const unsupported = r.status === 'UNSUPPORTED' || r.unsupported.length > 0;
  const verifications: CheckLine[] = [
    check(unsupported ? unsupportedLabel(r.unsupported.map((m) => m.key)) : 'rcSheets.v.punching', !unsupported && r.status === 'OK', { clause: '§22.6', ...stresses(r, fmt, unsupported), ratio: unsupported ? undefined : r.utilization }),
    ...(c.integrity ? [check('rcSheets.v.punchingIntegrity', c.integrity.x >= c.integrity.required && c.integrity.y >= c.integrity.required, { clause: '§8.7.4.2.2', demand: `≥ ${c.integrity.required} (${planAxis('x')}) · ≥ ${c.integrity.required} (${planAxis('y')})`, capacity: `${c.integrity.x} (${planAxis('x')}) · ${c.integrity.y} (${planAxis('y')})` })] : []),
    ...(r.reinforcement ? [check('rcSheets.v.punchingStirrups', !r.reinforcement.overCeiling, { clause: '§22.6.7', demand: `${r.reinforcement.lines} × Ø${r.reinforcement.legDiameter} c/${fmt(r.reinforcement.spacing * 100, 1)} (${r.reinforcement.legs})`, capacity: r.reinforcement.overCeiling ? "> 0.5·√f'c" : `${fmt(r.reinforcement.extent * 100, 0)} cm` })] : []),
  ];
  const combos: ComboTable = {
    headers: ['ΔN', 'Mu', 'Vu'],
    rows: r.contributions.map((k) => ({ combo: k.combinationName, values: [fmt(k.axialStep, 1), fmt(k.unbalancedMoment, 1), fmt(k.Vu, 1)], ratio: k.utilization, ok: k.status === 'OK' })),
  };
  const p = r.perimeter;
  const integrity = c.integrity ? { x: c.integrity.x, y: c.integrity.y, dia: c.integrity.dia } : undefined;
  const integrityRequired = c.integrity?.required ?? INTEGRITY_BARS;
  const steps: StepGroup[] = [{
    title: 'rcSheets.g.punching',
    steps: [
      position.position ? { label: `rcSheets.punchPos.${position.position}`, formula: '', value: `${fmt(position.coverageDeg, 0)}°` } : { label: 'rcSheets.s.punchPosition', formula: '', value: '—' },
      { label: 'rcSheets.s.punchSection', formula: 'c1 × c2 · h', value: `${fmt(d.joint.b * 100, 0)} × ${fmt(d.joint.h * 100, 0)} cm · ${fmt(d.thickness * 100, 0)} cm` },
      ...edgeStep(position.open, fmt),
      ...(p ? [
        { label: 'rcSheets.s.punchPerimeter', formula: 'bo (d/2) · β · d', value: `${fmt(p.bo)} m · ${fmt(p.beta)} · ${fmt(p.d * 100, 1)} cm` },
        { label: 'rcSheets.s.punchVc', formula: "φvc = φ·min(0.33; 0.17(1 + 2/β); 0.083(2 + αs·d/bo))·λs·√f'c", value: `φVc = ${fmt(r.phiVc)} kN` },
      ] : []),
      { label: 'rcSheets.s.punchVu', formula: 'Vu = ΔN − q·A; vu = Vu/(bo·d) + γv·Mu·c/Jc', value: `${fmt(r.Vu)} kN (${r.governingCombination ?? ''})`, ok: r.status === 'OK' },
      { label: 'rcSheets.s.punchIntegrity', formula: `${integrityRequired} Ø${integrity?.dia ?? c.topBarDia} (${planAxis('x')}) · ${integrityRequired} Ø${integrity?.dia ?? c.topBarDia} (${planAxis('y')}) (§8.7.4.2.2)`, value: c.integrity ? `${c.integrity.x} (${planAxis('x')}) · ${c.integrity.y} (${planAxis('y')})` : '', ...(c.integrity ? { ok: c.integrity.x >= c.integrity.required && c.integrity.y >= c.integrity.required } : {}) },
      ...(c.integrity?.cut ? [{ label: 'rcSheets.s.punchIntegrityCut', value: `${c.integrity.cut.x} (${planAxis('x')}) · ${c.integrity.cut.y} (${planAxis('y')})` }] : []),
      { label: 'rcSheets.s.punchScope', value: '' },
    ],
  }];
  return {
    family: 'punching', key: d.key, name: d.name, level: d.level, demand: d, position: position.position ?? '—',
    // The engine's ratio carries the moment transfer's stress (§8.4.4.2); Vu/φVc alone reads lower than what decides.
    vu: r.Vu, phiVc: r.phiVc, utilization: Number.isFinite(r.utilization) ? r.utilization : ratioOf(r.Vu, r.phiVc), verifications, combos,
    status: unsupported ? 'none' : verifications.every((v) => v.ok) ? 'ok' : 'fail', steps, isAdopted: true,
    ...(p && position.position ? { figure: {
      b: d.joint.b, h: d.joint.h, d: p.d, offset: p.halfX - d.joint.b / 2, rounded: false, bo: p.bo, clause: '§22.6.4.1',
      position: position.position, openBearingDeg: position.openBearingDeg, ...(position.open ? { open: position.open } : {}), ...(integrity ? { integrity } : {}),
      ...(r.reinforcement ? { reinforcement: { legDiameter: r.reinforcement.legDiameter, legs: r.reinforcement.legs, spacing: r.reinforcement.spacing, lines: r.reinforcement.lines, extent: r.reinforcement.extent, overCeiling: r.reinforcement.overCeiling, clause: '§22.6.7' } } : {}),
    } satisfies PunchingFigure } : {}),
  };
}
