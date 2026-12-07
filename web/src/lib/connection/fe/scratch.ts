/**
 * A joint modelled from scratch: the smallest frame that has it. The member the connection is
 * detailed for is a stub from the joint to a free tip, loaded at the tip so that its end forces at
 * the joint are the ones typed, in the frame's own sign convention; what carries it is held at its
 * far end. The stubs are weightless and the frame is statically determinate, so the solve returns
 * those forces exactly and the joint then goes the way of any joint of a model.
 */
import { computeLocalAxes3D } from '../../engine/local-axes-3d';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import type { JSONModel } from '../../templates/load-fixture';
import type { Typology } from '../typology/types';

export const SCRATCH_KINDS = ['beamColumn', 'knee', 'apex', 'splice', 'base', 'brace'] as const;
export type ScratchKind = (typeof SCRATCH_KINDS)[number];

/** N, Vy, Vz, Mx, My, Mz of the connected member at the joint, kN and kN·m, as the frame reports them at a member's start. */
export type ScratchForces = [number, number, number, number, number, number];

export interface ScratchSpec {
  kind: ScratchKind;
  /** The profile of the member the connection is detailed for: the beam, the rafter, the brace, the column of a base. */
  member: string;
  /** The profile of what carries it, where the kind has one: the column. */
  support: string;
  /** Degrees above the horizontal of a rafter or a brace. */
  slope: number;
  /** A base that holds the column's rotation. */
  fixed: boolean;
  /** Yield and ultimate stress, MPa. */
  fy: number;
  fu: number;
  cases: { name: string; forces: ScratchForces }[];
}

export const SCRATCH_TYPOLOGY: Record<ScratchKind, (spec: Pick<ScratchSpec, 'fixed'>) => Typology> = {
  beamColumn: () => 'endPlate', knee: () => 'knee', apex: () => 'apex', splice: () => 'splice', brace: () => 'gusset',
  base: (s) => (s.fixed ? 'baseFixed' : 'basePinned'),
};

export const scratchDefaults = (kind: ScratchKind): ScratchSpec => ({
  kind, fixed: true, fy: 235, fu: 370,
  member: kind === 'brace' ? 'L 100x100x10' : kind === 'base' ? 'HEB 200' : 'IPE 300',
  support: 'HEB 200',
  slope: kind === 'knee' || kind === 'apex' ? 10 : kind === 'brace' ? 45 : 0,
  cases: [{ name: 'C1', forces: kind === 'brace' ? [60, 0, 0, 0, 0, 0] : kind === 'base' ? [-300, 0, 20, 0, 20, 0] : [0, 0, 30, 0, 50, 0] }],
});

const STUB = 1;
const HEIGHT = 3;

export interface ScratchModel {
  json: JSONModel;
  /** The node of the joint and the member the connection is detailed for, as numbered in `json`. */
  joint: number;
  member: number;
}

/** The frame of the joint, or the key of what is missing to build it. */
export function scratchJointModel(spec: ScratchSpec): ScratchModel | { problemKey: string } {
  const main = profileByName(spec.member), carrier = profileByName(spec.support);
  if (!main || (!carrier && (spec.kind === 'beamColumn' || spec.kind === 'knee' || spec.kind === 'brace'))) return { problemKey: 'jointFe.scratch.noProfile' };
  if (spec.cases.length === 0) return { problemKey: 'jointFe.scratch.noCases' };
  if (spec.cases.some((c) => c.forces.some((f) => !Number.isFinite(f)))) return { problemKey: 'jointFe.scratch.badForces' };
  const slope = (spec.slope * Math.PI) / 180, c = Math.cos(slope), s = Math.sin(slope);
  const at = spec.kind === 'base' ? 0 : HEIGHT;
  const nodes: JSONModel['nodes'] = [{ id: 1, x: 0, y: 0, z: at }];
  const elements: JSONModel['elements'] = [];
  const supports: JSONModel['supports'] = [];
  const sections: JSONModel['sections'] = [{ id: 1, name: main.name, profileFamily: main.family, ...profileToSectionFull(main) }];
  if (carrier && carrier.name !== main.name) sections.push({ id: 2, name: carrier.name, profileFamily: carrier.family, ...profileToSectionFull(carrier) });
  const carrierSection = carrier && carrier.name !== main.name ? 2 : 1;
  const node = (x: number, z: number) => { nodes.push({ id: nodes.length + 1, x, y: 0, z }); return nodes.length; };
  const bar = (i: number, j: number, section: number) => { elements.push({ id: elements.length + 1, type: 'frame', nodeI: i, nodeJ: j, materialId: 1, sectionId: section }); return elements.length; };
  const hold = (n: number, type = 'fixed3d') => supports.push({ id: supports.length + 1, nodeId: n, type });

  let tip: number;
  switch (spec.kind) {
    case 'beamColumn': case 'knee': case 'brace': {
      const foot = node(0, 0);
      bar(foot, 1, carrierSection);
      hold(foot);
      if (spec.kind !== 'knee') bar(1, node(0, at + HEIGHT), carrierSection);
      if (spec.kind === 'brace') bar(1, node(STUB, at), carrierSection);
      tip = spec.kind === 'beamColumn' ? node(STUB, at) : node(STUB * c, at + STUB * s);
      break;
    }
    case 'apex': case 'splice': {
      const down = spec.kind === 'apex' ? STUB * s : 0, out = spec.kind === 'apex' ? STUB * c : STUB;
      tip = node(out, at - down);
      break;
    }
    case 'base':
      hold(1, spec.fixed ? 'fixed3d' : 'pinned3d');
      tip = node(0, STUB);
      break;
  }
  const member = bar(1, tip, 1);
  if (spec.kind === 'apex' || spec.kind === 'splice') {
    const b = nodes[tip - 1]!, far = node(-b.x, b.z);
    bar(far, 1, 1);
    hold(far);
  }
  const a = nodes[0]!, b = nodes[tip - 1]!;
  const axes = computeLocalAxes3D({ id: a.id, x: a.x, y: a.y, z: a.z }, { id: b.id, x: b.x, y: b.y, z: b.z }, undefined, undefined, false);
  const world = (v: [number, number, number]) => [0, 1, 2].map((k) => v[0] * axes.ex[k]! + v[1] * axes.ey[k]! + v[2] * axes.ez[k]!) as [number, number, number];
  const loads: JSONModel['loads'] = [];
  spec.cases.forEach(({ forces: [n, vy, vz, mx, my, mz] }, k) => {
    const f = world([n, -vy, -vz]), m = world([-mx, -my - STUB * vz, -mz + STUB * vy]);
    loads.push({ type: 'nodal3d', data: { id: k + 1, nodeId: tip, fx: f[0], fy: f[1], fz: f[2], mx: m[0], my: m[1], mz: m[2], caseId: k + 1 } });
  });
  return {
    joint: 1, member,
    json: {
      name: main.name, nodes, elements, supports, sections, loads, plates: [], quads: [], constraints: [],
      materials: [{ id: 1, name: `fy ${spec.fy}`, e: 200000, nu: 0.3, rho: 0, fy: spec.fy, fu: spec.fu }],
      loadCases: spec.cases.map((x, k) => ({ id: k + 1, type: k === 0 ? 'D' : 'L', name: x.name })),
      combinations: spec.cases.map((x, k) => ({ id: k + 1, name: x.name, factors: [{ caseId: k + 1, factor: 1 }] })),
    },
  };
}
