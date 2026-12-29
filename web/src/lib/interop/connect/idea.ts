import { stabileoAxes, sub, unit } from '../axes';
import { Findings, type Finding } from '../report';
import type { ExchangeModel, Vec3 } from '../exchange';
import type { AnalysisResults3D } from '../../engine/types-3d';

/**
 * What Stabileo Connect turns into IDEA StatiCa's open model (`connect/src/Stabileo.Connect.Idea`):
 * the frame members with their own axes, the joints where two or more meet, and each chosen
 * combination's internal forces at both ends of every member, Stabileo's sign convention, kN and
 * kN·m. The C# classes in `Stabileo.Connect.Protocol/IdeaRequest.cs` mirror it.
 */
export interface IdeaRequest {
  schema: 'stabileo.idea';
  version: 1;
  project: string;
  code: 'ECEN' | 'American';
  nodes: Array<{ id: string; at: Vec3 }>;
  materials: Array<{ id: string; name: string; e: number; nu: number; rho: number; fy?: number; fu?: number }>;
  sections: Array<{ id: string; name: string; catalogue?: string; material: string; b?: number; h?: number }>;
  members: Array<{ id: string; name: string; i: string; j: string; section: string; ey: Vec3; ez: Vec3 }>;
  connections: string[];
  combinations: Array<{ name: string; forces: Array<{ member: string; start: number[]; end: number[] }> }>;
}

/** A Stabileo catalogue name as IDEA StatiCa's library names it: IPE 300 → IPE300, AISC W12x26 → W12X26. */
export function ideaProfileName(catalogue: string): string {
  return catalogue.replace(/^AISC\s+/, '').replace(/\s+/g, '').toUpperCase();
}

/**
 * The request for the model `x` (as `exchangeFromModel` gives it) and the combinations' results.
 * A member whose section is neither a catalogue profile nor a rectangle is left out, and said.
 */
export function ideaRequest(x: ExchangeModel, combinations: ReadonlyArray<{ name: string; results: AnalysisResults3D }>): { request: IdeaRequest; findings: Finding[] } {
  const f = new Findings();
  const at = new Map(x.nodes.map((n) => [n.id, [n.x, n.y, n.z] as Vec3]));
  const sections = new Map(x.sections.map((s) => [s.id, s]));
  const usable = x.members.filter((m) => {
    const s = sections.get(m.section);
    const ok = m.kind === 'frame' && !!s && (!!s.catalogue || (s.shape === 'rect' && !!s.b && !!s.h));
    if (!ok) f.on('skipped', 'ideaOut.section', 'member', m.id);
    return ok;
  });
  const usedSections = new Set(usable.map((m) => m.section));
  const usedMaterials = new Set(usable.map((m) => m.material));
  const used = new Set(usable.flatMap((m) => [m.i, m.j]));
  const degree = new Map<string, number>();
  for (const m of usable) for (const n of [m.i, m.j]) degree.set(n, (degree.get(n) ?? 0) + 1);
  const american = usable.some((m) => /^AISC /.test(sections.get(m.section)!.catalogue ?? ''));
  const ids = new Set(usable.map((m) => m.id));
  const request: IdeaRequest = {
    schema: 'stabileo.idea', version: 1, project: x.name || 'Stabileo', code: american ? 'American' : 'ECEN',
    nodes: x.nodes.filter((n) => used.has(n.id)).map((n) => ({ id: n.id, at: [n.x, n.y, n.z] })),
    materials: x.materials.filter((m) => usedMaterials.has(m.id)).map((m) => ({ id: m.id, name: m.name, e: m.e, nu: m.nu, rho: m.rho, ...(m.fy ? { fy: m.fy } : {}), ...(m.fu ? { fu: m.fu } : {}) })),
    sections: [...usedSections].map((id) => {
      const s = sections.get(id)!;
      const material = usable.find((m) => m.section === id)!.material;
      return s.catalogue ? { id, name: s.name, catalogue: ideaProfileName(s.catalogue), material } : { id, name: s.name, material, b: s.b!, h: s.h! };
    }),
    members: usable.map((m) => {
      const { ey, ez } = stabileoAxes(unit(sub(at.get(m.j)!, at.get(m.i)!)), m.roll ?? 0);
      return { id: m.id, name: m.name ?? m.id, i: m.i, j: m.j, section: m.section, ey, ez };
    }),
    connections: [...degree].filter(([, n]) => n >= 2).map(([id]) => id),
    combinations: combinations.map((c) => ({
      name: c.name,
      forces: c.results.elementForces.filter((e) => ids.has(String(e.elementId))).map((e) => ({
        member: String(e.elementId),
        start: [e.nStart, e.vyStart, e.vzStart, e.mxStart, e.myStart, e.mzStart],
        end: [e.nEnd, e.vyEnd, e.vzEnd, e.mxEnd, e.myEnd, e.mzEnd],
      })),
    })),
  };
  return { request, findings: f.list };
}
