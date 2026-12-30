import { columnAxialRange } from './seismic';
import { seismicFrameChecks, type FrameMember } from '../engine/design/seismic/frame-checks';
import type { SeismicDesignSettings } from '../model/seismic-design';
import type { BarGroup } from './types';
import { groupsArea } from './bars';
import type { BeamRow } from './beam-row';
import { columnBars, type ColumnRow } from './column-row';
import type { Fmt } from './format';
import { check, ratioOf, type CheckLine } from './types';

export interface JointContext { fc: (r: ColumnRow) => number; beamFc: (b: BeamRow) => number; fy: number; cover: (r: ColumnRow) => number; beamCover: (b: BeamRow) => number; settings: SeismicDesignSettings; clauses?: { strongColumn: string; shear: string }; effectiveJoint?: boolean }
type P = { id: number; x: number; y: number; z?: number };

const layers = (g: readonly BarGroup[]) => g.filter((x) => x.count > 0).map((x, row) => ({ count: x.count, diameter: x.dia, row }));

/** The side of the square of a round column's area, m: the joint it makes with its beams, as NTC 2023 §6.9.7 reads it; ACI 318 names no other. */
const equalSquare = (D: number): number => (D * Math.sqrt(Math.PI)) / 2;

/** The section a column row brings to its joints, with the axial range its strength is read under. */
export function columnJointSection(r: ColumnRow, fc: number, fy: number, cover: number): { section: { outline: { kind: 'rect'; b: number; h: number } | { kind: 'circle'; D: number }; bars: ReturnType<typeof columnBars> }; axial?: { min: number; max: number } } {
  const a = r.adopted;
  return {
    section: { outline: r.demand.round ? { kind: 'circle', D: r.b } : { kind: 'rect', b: r.b, h: r.h }, bars: columnBars(r.demand, a, { mat: { fc, fy }, cover, tieDia: a.tieDia, diameters: [], aggregate: r.aggregate }) },
    axial: columnAxialRange(r.demand.cases),
  };
}

/** The bottom bars of the beam's section that holds most: the frame checks take one bottom face, and more steel there asks more of the column and the joint. */
export function mostBottom(at: (s: 'start' | 'span' | 'end') => { top: BarGroup[]; bottom: BarGroup[] }): BarGroup[] {
  return (['start', 'span', 'end'] as const).map((s) => at(s).bottom).reduce((w, x) => (groupsArea(x) > groupsArea(w) + 1e-12 ? x : w));
}

/** The frame's joints as the frame checks read them, and each column row's member id among them. */
export function frameJoints(columns: ColumnRow[], beams: BeamRow[], nodes: ReadonlyMap<number, P>, c: JointContext): { joints: ReturnType<typeof seismicFrameChecks>['joints']; columnId: Map<ColumnRow, number> } {
  const members: FrameMember[] = [];
  const columnId = new Map<ColumnRow, number>();
  beams.forEach((b, i) => {
    const line = b.demand.line;
    if (!line) return;
    const at = (s: 'start' | 'span' | 'end') => b.adopted.at?.[s] ?? { top: b.adopted.top, bottom: b.adopted.bottom };
    const st = b.adopted.stirrups, stirrups = { diameter: st.dia, legs: st.legs, spacing: st.spacing };
    members.push({
      id: -(i + 1), kind: 'beam', role: 'primary', nodeI: line.startNode, nodeJ: line.endNode, L: b.length,
      b: b.b, h: b.h, cover: c.beamCover(b), fc: c.beamFc(b), fy: c.fy, stirrupDia: st.dia,
      r: { regions: { topStartLayers: layers(at('start').top), topEndLayers: layers(at('end').top), bottomSpanLayers: layers(mostBottom(at)), stirrupsSupport: stirrups }, stirrups },
      ...(b.demand.faces ? { faceHalf: [b.demand.faces.start, b.demand.faces.end] as [number, number] } : {}),
    });
  });
  columns.forEach((r, i) => {
    const n = r.demand.nodes;
    if (!n) return;
    const fc = c.fc(r), a = r.adopted, side = r.demand.round ? equalSquare(r.b) : undefined;
    columnId.set(r, i + 1);
    members.push({
      id: i + 1, kind: 'column', role: 'primary', nodeI: n.bottom, nodeJ: n.top, L: r.demand.length,
      b: side ?? r.b, h: side ?? r.h, cover: c.cover(r), fc, fy: c.fy, stirrupDia: a.tieDia,
      r: { column: { cornerDia: a.corner, faceDia: Math.max(a.dx, a.dy), nBottom: a.nx, nTop: a.nx, nLeft: a.ny, nRight: a.ny }, stirrups: { diameter: a.tieDia, legs: 2 + (r.checks.crossties.confined?.x ?? r.checks.crossties.x), spacing: a.tieSpacing } },
      ...columnJointSection(r, fc, c.fy, c.cover(r)),
      vu: Math.max(0, ...r.demand.cases.map((k) => Math.max(k.vx ?? 0, k.vy ?? 0))),
    });
  });
  return { joints: seismicFrameChecks({ nodes, members, settings: c.settings, ...(c.effectiveJoint ? { effectiveJoint: true } : {}) }).joints, columnId };
}

/** Strong column–weak beam (18.7.3.2) and joint shear (18.8.4) at the top joint of each column storey, through the frame checks the design runs. */
export function jointChecks(columns: ColumnRow[], beams: BeamRow[], nodes: ReadonlyMap<number, P>, fmt: Fmt, c: JointContext): ColumnRow[] {
  const { joints, columnId } = frameJoints(columns, beams, nodes, c);
  const columnNames = new Map([...columnId].map(([r, id]) => [id, r.name]));
  return columns.map((r) => {
    const top = r.demand.nodes?.top, id = columnId.get(r);
    const mine = joints.filter((j) => j.nodeId === top && id !== undefined && j.columns.includes(id));
    if (!mine.length) return r;
    const assessed = mine.filter(j => !j.missingColumns);
    const missing = mine.flatMap(j => j.missingColumns ?? []);
    const below = assessed.filter((j) => !j.strongColumn.roof);
    const scwb = below.length ? below.reduce((w, j) => (j.strongColumn.utilization > w.strongColumn.utilization ? j : w)) : null;
    const shear = assessed.length ? assessed.reduce((w, j) => (j.shear.utilization > w.shear.utilization ? j : w)) : undefined;
    const extra: CheckLine[] = [
      ...(missing.length ? [check('seisDes.issue.jointUnassessed', false, { demand: [...new Set(missing)].map(id => columnNames.get(id)).join(', ') })] : []),
      ...(scwb ? [check('rcSheets.v.seisScwb', scwb.strongColumn.ok, { clause: c.clauses?.strongColumn ?? '§18.7.3.2', demand: `${fmt(c.settings.strongColumn)}·ΣMnb = ${fmt(scwb.strongColumn.required)} kN·m`, capacity: `ΣMnc = ${fmt(scwb.strongColumn.sumColumns)} kN·m`, ratio: scwb.strongColumn.utilization })] : []),
      ...(shear ? [check('rcSheets.v.seisJoint', shear.shear.utilization <= 1 + 1e-6, { clause: c.clauses?.shear ?? '§18.8.4', demand: `Vj = ${fmt(shear.shear.vj)} kN`, capacity: `${fmt(shear.shear.phiVn)} kN`, ratio: ratioOf(shear.shear.vj, shear.shear.phiVn) })] : []),
    ];
    const fail = extra.some((x) => !x.ok);
    return { ...r, verifications: [...r.verifications, ...extra], status: fail ? 'fail' : r.status, checks: { ...r.checks, ok: r.checks.ok && !fail } };
  });
}
