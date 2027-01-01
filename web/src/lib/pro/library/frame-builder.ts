import { emitModel } from '../../engine/generators/emit';
import { tallyRoles, type MemberRole } from '../../engine/generators/member-roles';
import type { GenMember, GenNode, GenSupport, Topology } from '../../engine/generators/truss-topology';
import { fragmentFromJSONModel } from '../../model/edit/fragment-code';
import { defaultProfileSpec } from '../../section/profile-spec';
import type { Fragment } from '../../model/edit/fragment';
import type { Load, LoadCase } from '../../store/model.svelte';

const F24 = { name: 'Acero F-24', e: 200000, nu: 0.3, rho: 78.5, fy: 240, fu: 370, gradeId: 'iram-f24' };

type Q = { x?: number; y?: number; z?: number };

/** Bars by role on the profiles given for each role, supports, and loads of the recipe's own, as one fragment. */
export class FrameBuilder {
  private nodes: GenNode[] = [];
  private index = new Map<string, number>();
  private members: GenMember[] = [];
  private supports: GenSupport[] = [];
  private cases: LoadCase[] = [];
  private lines: Array<{ member: number; caseId: number; q: Q }> = [];
  private points: Array<{ node: number; caseId: number; f: Q }> = [];

  node(x: number, y: number, z: number): number {
    const key = [x, y, z].map((v) => Math.round(v * 1e6)).join(',');
    let i = this.index.get(key);
    if (i === undefined) { i = this.nodes.length; this.nodes.push({ i, x, y, z }); this.index.set(key, i); }
    return i;
  }

  member(a: [number, number, number], b: [number, number, number], role: MemberRole, pinned = false): number {
    this.members.push({ a: this.node(...a), b: this.node(...b), role, type: pinned ? 'truss' : 'frame' });
    return this.members.length - 1;
  }

  /** A straight run cut at every point given along it, so the pieces share those nodes. */
  run(points: Array<[number, number, number]>, role: MemberRole, pinned = false): number[] {
    return points.slice(1).map((p, k) => this.member(points[k]!, p, role, pinned));
  }

  support(p: [number, number, number], type: GenSupport['type']): void {
    const node = this.node(...p);
    if (!this.supports.some((s) => s.node === node)) this.supports.push({ node, type });
  }

  loadCase(type: string, name: string, alternatives?: string): number {
    const id = this.cases.length + 1;
    this.cases.push({ id, type, name, axisNamed: true, ...(alternatives ? { alternatives } : {}) } as LoadCase);
    return id;
  }

  line(member: number, caseId: number, q: Q): void { this.lines.push({ member, caseId, q }); }
  nodal(p: [number, number, number], caseId: number, f: Q): void { this.points.push({ node: this.node(...p), caseId, f }); }

  fragment(profiles: Partial<Record<MemberRole, string>>): Fragment {
    const topology: Topology = { nodes: this.nodes, members: this.members, supports: this.supports, counts: tallyRoles(this.members), totalLengthM: 0, slopePercent: null, assumptions: [] };
    const specs = Object.fromEntries(Object.entries(profiles).map(([role, name]) => [role, defaultProfileSpec(name!)]));
    const f = fragmentFromJSONModel(emitModel(topology, { name: 'recipe', profiles: specs, material: F24 }).json);
    const loads: Load[] = [];
    for (const { member, caseId, q } of this.lines) {
      loads.push({ type: 'distributed3d', data: { id: loads.length + 1, elementId: f.elements[member]!.id, qXI: q.x ?? 0, qXJ: q.x ?? 0, qYI: q.y ?? 0, qYJ: q.y ?? 0, qZI: q.z ?? 0, qZJ: q.z ?? 0, frame: 'global', caseId } } as Load);
    }
    for (const { node, caseId, f: p } of this.points) {
      loads.push({ type: 'nodal3d', data: { id: loads.length + 1, nodeId: f.nodes[node]!.id, fx: p.x ?? 0, fy: p.y ?? 0, fz: p.z ?? 0, mx: 0, my: 0, mz: 0, caseId } } as Load);
    }
    return { ...f, loads, loadCases: this.cases };
  }
}
