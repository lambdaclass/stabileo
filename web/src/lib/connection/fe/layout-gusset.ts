/**
 * The gusset of a brace placed in space for the engine. The plate lies against the brace's
 * connected wall (the web of an I or a channel, the upright leg of an angle, a flat itself) and
 * runs back from the last bolt, at the Whitmore width, to the faces of the members it is welded
 * to: a strip along the brace cut by each of those faces, so its welded edges lie on them.
 */
import { gussetLayout } from '../typology/gusset';
import { sizingBolts, type GussetConnection } from '../../joint-study/connections';
import { MM, add, bolt, connectedWall, cross, depthOf, dot, lapSeam, outOf, sameSection, scale, seam, supportFace, type Draft, type FeJointMember, type SupportFace } from './layout-kit';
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

/**
 * A brace on a gusset: the plate lies on the brace's connected wall, reaches the face of what
 * carries the brace (and of a second member meeting that one, when there is one) and is welded
 * there. The brace is bolted to it along its axis, or welded along the edges that lie on it.
 */
export function layGusset(d: Draft, c: GussetConnection): string | null {
  const main = d.of(c.member), carrier = d.of(c.to), { spec } = d;
  if (!main?.section || !carrier?.section || main === carrier) return 'jointFe.unsupported.support';
  const section = main.section, t = c.plateT * MM;
  const wall = connectedWall(section);
  if (!wall) return 'jointFe.unsupported.mainShape';
  const fastened = sizingBolts(c.join);
  const { pitch, le, L, lw } = gussetLayout({ boltD: fastened.d, rows: fastened.rows });
  if (c.join.by === 'bolts' && wall.clear / 2 < EDGE_DISTANCE * fastened.d * MM) return 'jointFe.unsupported.boltEdge';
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
  const inLine = (a: FeJointMember, b: FeJointMember) => Math.abs(dot(outOf(a), outOf(b))) > 0.95;
  const first = found.find((f) => f.member === carrier) ?? found.find((f) => inLine(f.member, carrier) && sameSection(f.member.section, carrier.section));
  if (!first) return 'jointFe.unsupported.support';
  const second = found.find((f) => !inLine(f.member, first.member) && !d.continues(f.member) && supportFace(first.member, outOf(f.member)));
  const faces = second ? [first, second] : [first];

  const half = depthOf(section) / 2;
  const start = Math.max(...faces.filter((f) => f.along > 0.05).map((f) => (BRACE_GAP + f.face.distance + half * Math.abs(f.over)) / f.along));
  if (!Number.isFinite(start)) return 'jointFe.unsupported.support';
  const end = start + (2 * le + L) * MM, width = lw * MM;
  let outline: Point[] = [[-FAR, line - width / 2], [end, line - width / 2], [end, line + width / 2], [-FAR, line + width / 2]];
  for (const f of faces) outline = clip(outline, f.along, f.over, f.face.distance);
  if (outline.length < 3 || outline.some((q) => q[0] < -FAR + 1e-6)) return 'jointFe.unsupported.support';

  const origin: Vec3 = add(spec.origin, normal, plane);
  const gusset = d.name(c, 'gusset');
  d.plates.push({ id: gusset, origin, u, v: across, outline, thickness: t, steel: d.plateSteel });
  if (c.join.by === 'bolts') {
    const { d: boltD, grade, rows } = c.join;
    const head = add(add(add(spec.origin, u, start + le * MM), across, line), normal, wall.y);
    for (let k = 0; k < rows; k++) d.bolts.push(bolt(d.name(c, `b${k}`), add(head, u, k * pitch * MM), scale(normal, wall.freeSide), boltD, grade));
  } else if (section.shape === 'angle' || section.shape === 'flat') {
    d.seams.push(lapSeam(`m${main.id}/${wall.name}`, gusset, c.join));
  } else {
    d.seams.push(lapSeam(gusset, `m${main.id}/${wall.name}`, c.join));
  }
  d.members.push({ ...d.member(main, start, (2 * le + L) * MM + 1.5 * depthOf(section)), rotationsHeld: true });
  const through = spec.members.filter((m) => m !== main && (m === first.member || (dot(outOf(m), outOf(first.member)) < -0.95 && sameSection(m.section, first.member.section))));
  for (const m of through) d.seams.push(seam(gusset, `m${m.id}`, c.supportWeld));
  d.carry(...through);
  if (second) {
    d.seams.push(seam(gusset, `m${second.member.id}`, c.supportWeld));
    if (!d.held(second.member)) {
      const seat = supportFace(first.member, outOf(second.member))!;
      const away = dot(outOf(second.member), seat.normal);
      const stub = d.stub(second.member);
      d.members.push({ ...stub, offset: seat.distance / away, length: stub.length });
      for (const m of through) d.seams.push({ part: `m${second.member.id}`, to: `m${m.id}`, kind: 'butt' });
    }
  }
  return null;
}
