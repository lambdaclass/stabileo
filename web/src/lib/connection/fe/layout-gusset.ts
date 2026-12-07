/**
 * The gusset of a brace placed in space for the engine. The plate lies against the brace's
 * connected wall (the web of an I or a channel, the upright leg of an angle, a flat itself) and
 * runs back from the last bolt, at the Whitmore width, to the faces of the members it is welded
 * to: a strip along the brace cut by each of those faces, so its welded edges lie on them.
 */
import { gussetLayout } from '../typology/gusset';
import { MM, add, bolt, connectedWall, cross, depthOf, dot, lowest, outOf, sameSection, scale, supportFace, type Draft, type FeJointMember, type SupportFace } from './layout-kit';
import type { Vec3 } from './types';

const BRACE_GAP = 0.015;
const WALL_CLEARANCE = 0.005;
const EDGE_DISTANCE = 1.25;
const FAR = 5;

type Point = [number, number];

/** The part of a convex polygon where `ka·a + kb·b ≥ limit`. */
function clip(polygon: Point[], ka: number, kb: number, limit: number): Point[] {
  const side = (p: Point) => ka * p[0] + kb * p[1] - limit;
  const out: Point[] = [];
  polygon.forEach((p, i) => {
    const q = polygon[(i + 1) % polygon.length]!;
    const sp = side(p), sq = side(q);
    if (sp >= 0) out.push(p);
    if ((sp > 0 && sq < 0) || (sp < 0 && sq > 0)) {
      const s = sp / (sp - sq);
      out.push([p[0] + s * (q[0] - p[0]), p[1] + s * (q[1] - p[1])]);
    }
  });
  return out;
}

export function layGusset(d: Draft): string | null {
  const { main, spec, t } = d, p = spec.params, section = main.section!;
  const wall = connectedWall(section);
  if (!wall) return 'jointFe.unsupported.mainShape';
  const { pitch, le, L, lw } = gussetLayout(p);
  if (wall.clear / 2 < EDGE_DISTANCE * p.boltD * MM) return 'jointFe.unsupported.boltEdge';
  const room = section.shape === 'i' || section.shape === 'tee' ? wall.clear - 2 * WALL_CLEARANCE : Infinity;
  if (lw * MM > room) return 'jointFe.unsupported.webClearance';
  const u = outOf(main), normal = main.axes[1];
  const across = cross(normal, u);
  const line = dot(main.axes[2], across) * wall.middle;
  const plane = wall.y + wall.freeSide * (wall.thickness / 2 + t / 2);

  type Carrier = { member: FeJointMember; face: SupportFace; along: number; over: number };
  const found: Carrier[] = [];
  for (const m of spec.members) {
    if (m === main || m.kind === 'brace') continue;
    const face = supportFace(m, u);
    if (!face) continue;
    if (Math.abs(dot(face.normal, normal)) > 0.1) return 'jointFe.unsupported.skew';
    found.push({ member: m, face, along: dot(face.normal, u), over: dot(face.normal, across) });
  }
  const first = found.find((f) => d.continues(f.member)) ?? found[0];
  if (!first) return 'jointFe.unsupported.support';
  const inLine = (m: FeJointMember) => Math.abs(dot(outOf(m), outOf(first.member))) > 0.95;
  const second = found.find((f) => !inLine(f.member) && !d.continues(f.member) && supportFace(first.member, outOf(f.member)));
  const faces = second ? [first, second] : [first];

  const half = depthOf(section) / 2;
  const start = Math.max(...faces.filter((f) => f.along > 0.05).map((f) => (BRACE_GAP + f.face.distance + half * Math.abs(f.over)) / f.along));
  if (!Number.isFinite(start)) return 'jointFe.unsupported.support';
  const end = start + (2 * le + L) * MM, width = lw * MM;
  let outline: Point[] = [[-FAR, line - width / 2], [end, line - width / 2], [end, line + width / 2], [-FAR, line + width / 2]];
  for (const f of faces) outline = clip(outline, f.along, f.over, f.face.distance);
  if (outline.length < 3 || outline.some((q) => q[0] < -FAR + 1e-6)) return 'jointFe.unsupported.support';

  const origin: Vec3 = add(spec.origin, normal, plane);
  d.plates.push({ id: 'gusset', origin, u, v: across, outline, thickness: t, steel: d.plateSteel });
  const head = add(add(add(spec.origin, u, start + le * MM), across, line), normal, wall.y);
  for (let k = 0; k < p.rows; k++) d.bolts.push(bolt(`b${k}`, add(head, u, k * pitch * MM), scale(normal, wall.freeSide), p.boltD, p.boltGrade));
  d.members.push({ ...d.member(main, start, (2 * le + L) * MM + 1.5 * depthOf(section)), rotationsHeld: true });
  const through = spec.members.filter((m) => m !== main && (m === first.member || (dot(outOf(m), outOf(first.member)) < -0.95 && sameSection(m.section, first.member.section))));
  for (const m of through) d.members.push(d.stub(m));
  if (second) {
    const seat = supportFace(first.member, outOf(second.member))!;
    const away = dot(outOf(second.member), seat.normal);
    const stub = d.stub(second.member);
    d.members.push({ ...stub, offset: seat.distance / away, length: stub.length });
    for (const m of through) d.seams.push({ part: `m${second.member.id}`, to: `m${m.id}`, kind: 'butt' });
  }
  d.bearing = `m${lowest(through).id}`;
  return null;
}
