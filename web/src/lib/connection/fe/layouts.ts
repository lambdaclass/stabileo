/**
 * Each typology placed in space for the engine, with the dimensions the typology already has
 * (`endPlateLayout`, `shearTabLayout`, `spliceLayout`, `basePlateLayout`). A layout fills the
 * draft and answers null, or the key of why the joint cannot be laid out.
 */
import { basePlateLayout } from '../typology/base';
import { endPlateLayout } from '../typology/end-plate';
import { shearTabLayout } from '../typology/shear-tab';
import { spliceLayout } from '../typology/splice';
import { MM, MPA, add, anchor, bolt, connectedWall, cross, depthOf, dot, lowest, neg, outOf, outlineCentre, rectangle, sameSection, scale, sized, sub, supportFace, unit, type Draft, type FeJointMember, type SupportFace } from './layout-kit';
import type { Vec3 } from './types';

const BEAM_GAP = 0.01;

function supportOf(d: Draft, dir: Vec3): { support: FeJointMember; face: SupportFace } | null {
  const others = d.spec.members.filter((m) => m !== d.main);
  for (const m of [...others.filter((o) => o.kind === 'column'), ...others.filter((o) => o.kind !== 'column')]) {
    const face = supportFace(m, dir);
    if (face) return { support: m, face };
  }
  return null;
}

const alongWith = (d: Draft, support: FeJointMember) => d.spec.members.filter((m) => m !== d.main && (m === support || (dot(outOf(m), outOf(support)) < -0.95 && sameSection(m.section, support.section))));

/**
 * An end plate on the face of a support, or between two rafters at an apex. The plate lies on the
 * face (on the plane between the rafters), so a member that arrives inclined is cut by it and the
 * plate and its rows stretch with the cut.
 */
export function layEndPlate(d: Draft, kind: 'endPlate' | 'knee' | 'apex'): string | null {
  const { main, spec, t } = d, p = spec.params, section = main.section!;
  if (section.shape === 'angle' || section.shape === 'flat' || (kind === 'apex' && section.shape !== 'i')) return 'jointFe.unsupported.mainShape';
  const dir = outOf(main);
  const mate = kind === 'apex' ? spec.members.find((m) => m !== main && m.kind !== 'column' && m.section?.shape === 'i') ?? null : null;
  const held = kind === 'apex' ? null : supportOf(d, dir);
  if (kind === 'apex' ? !mate : !held) return 'jointFe.unsupported.support';
  const n = mate ? unit(sub(dir, outOf(mate))) : held!.face.normal;
  const distance = held?.face.distance ?? 0;
  const cos = dot(dir, n);
  const up = unit(add(main.axes[2], n, -dot(main.axes[2], n))), lat = cross(up, n);
  const stretch = dot(main.axes[2], up), skew = Math.abs(dot(main.axes[1], lat));
  if (cos < 0.5 || stretch < 0.5 || skew < 0.98) return 'jointFe.unsupported.skew';
  const { g, bp, hp, rowsZ } = endPlateLayout(sized(section), p);
  const width = (bp * MM) / skew, height = (hp * MM) / stretch;
  if (held?.face.web && Math.max(width, section.b / skew) > held.face.clear) return 'jointFe.unsupported.webClearance';

  const [offY, offZ] = outlineCentre(section);
  const centre = add(add(add(spec.origin, main.axes[1], offY), main.axes[2], offZ), dir, (distance + t / 2) / cos);
  const corner = (c: Vec3) => add(add(c, lat, -width / 2), up, -height / 2);
  d.plate('endPlate', corner(centre), lat, up, width, height);
  rowsZ.forEach((z, r) => [-g / 2, g / 2].forEach((x, c) => d.bolts.push(bolt(`b${r}${c}`, add(add(centre, lat, x * MM), up, (z * MM) / stretch), n, p.boltD, p.boltGrade))));
  const square = cos > 1 - 1e-9;
  d.members.push(d.member(main, (distance + t) / cos, 1.5 * depthOf(section), square ? undefined : [add(centre, n, t / 2), n]));

  if (mate) {
    const mdir = outOf(mate), mcos = -dot(mdir, n);
    if (mcos < 0.5) return 'jointFe.unsupported.skew';
    const mcentre = add(spec.origin, mdir, t / 2 / mcos);
    d.plate('endPlate2', corner(mcentre), lat, up, width, height);
    d.members.push(d.member(mate, t / mcos, 1.5 * depthOf(mate.section!), [add(mcentre, n, -t / 2), neg(n)]));
    d.bearing = `m${mate.id}`;
    return null;
  }

  const { support, face } = held!;
  const carriers = alongWith(d, support);
  for (const c of carriers) d.members.push(d.stub(c));
  const c = support.section!, along = support.axes[0];
  if (p.stiffeners && !face.web && c.shape === 'i' && Math.abs(dot(up, along)) > 0.99) {
    const { d: depth, tf } = sized(section);
    const mid = dot(sub(centre, spec.origin), along), level = ((depth - tf) * MM) / 2 / stretch;
    [level, -level].forEach((z, k) => [1, -1].forEach((side, j) => {
      const start = add(add(add(spec.origin, along, mid + dot(up, along) * z), support.axes[1], (side * c.tw) / 2), support.axes[2], -(c.h / 2 - c.tf));
      d.plates.push({ id: `stiffener${k}${j}`, origin: start, u: scale(support.axes[1], side), v: support.axes[2], outline: rectangle((c.b - c.tw) / 2, c.h - 2 * c.tf), thickness: tf * MM, steel: d.plateSteel });
    }));
  }
  d.bearing = `m${lowest(carriers).id}`;
  return null;
}

/**
 * A shear tab welded to the face of the support and bolted to the beam's web. On the web of an I
 * the tab is long enough for the beam to begin clear of the support's flanges.
 */
export function layShearTab(d: Draft): string | null {
  const { main, spec, t } = d, p = spec.params, section = main.section!;
  const web = section.shape === 'i' || section.shape === 'channel' ? connectedWall(section) : null;
  if (!web) return 'jointFe.unsupported.mainShape';
  const dir = outOf(main), lat = main.axes[1], up = main.axes[2];
  const held = supportOf(d, dir);
  if (!held) return 'jointFe.unsupported.support';
  const { support, face } = held;
  if (dot(dir, face.normal) < 0.999) return 'jointFe.unsupported.skew';
  const { pitch, le, h, w } = shearTabLayout(p);
  const s = support.section!;
  const start = face.web && s.shape === 'i' ? Math.max(face.distance, s.b / 2) + BEAM_GAP : face.distance + BEAM_GAP;
  const width = start - BEAM_GAP - face.distance + w * MM;
  if (face.web && Math.abs(dot(up, support.axes[2])) > 0.9 && h * MM > face.clear) return 'jointFe.unsupported.webClearance';
  const side = web.y + web.freeSide * (web.thickness / 2 + t / 2);
  d.plate('tab', add(add(add(spec.origin, dir, face.distance), lat, side), up, (-h * MM) / 2), dir, up, width, h * MM);
  for (let k = 0; k < p.rows; k++) d.bolts.push(bolt(`b${k}`, add(add(add(spec.origin, dir, face.distance + width - le * MM), lat, web.y), up, (k - (p.rows - 1) / 2) * pitch * MM), lat, p.boltD, p.boltGrade));
  d.members.push(d.member(main, start, 1.5 * depthOf(section)));
  const carriers = alongWith(d, support);
  for (const o of carriers) d.members.push(d.stub(o));
  d.bearing = `m${lowest(carriers).id}`;
  return null;
}

/** A column on its base plate, the concrete under it and the anchors through it. */
export function layBase(d: Draft): string | null {
  const { main, spec, t } = d, p = spec.params, section = main.section!;
  if (section.shape === 'flat') return 'jointFe.unsupported.mainShape';
  const dir = outOf(main), lat = main.axes[1], up = main.axes[2];
  const { N, B, anchors } = basePlateLayout(sized(section), p);
  const [offY, offZ] = outlineCentre(section);
  const middle = add(add(spec.origin, lat, offY), up, offZ);
  d.plate('basePlate', add(add(add(middle, dir, -t / 2), up, (-N * MM) / 2), lat, (-B * MM) / 2), up, lat, N * MM, B * MM);
  anchors.forEach(([x, y], k) => d.bolts.push(anchor(`a${k}`, add(add(middle, up, x * MM), lat, y * MM), neg(dir), p.anchorD ?? 20)));
  const ec = 4700 * Math.sqrt(spec.concreteFc ?? 25) * MPA;
  d.foundation = { plate: 'basePlate', normal: dir, modulus: ec / (1.275 * Math.sqrt(N * MM * B * MM)) };
  d.members.push(d.member(main, 0, 1.5 * depthOf(section)));
  return null;
}

/**
 * A bolted splice of two members in line: a cover plate outside each flange with two lines of
 * bolts each side of the cut, and a plate on each side of the web with a pair of bolts each side
 * of the cut, in double shear.
 */
export function laySplice(d: Draft): string | null {
  const { main, spec, t } = d, p = spec.params, section = main.section!;
  if (section.shape !== 'i') return 'jointFe.unsupported.mainShape';
  const dir = outOf(main), lat = main.axes[1], up = main.axes[2];
  const mate = spec.members.find((m) => m !== main && dot(outOf(m), dir) < -0.99);
  if (!mate?.section || mate.section.shape !== 'i') return 'jointFe.unsupported.support';
  if (Math.abs(mate.section.h - section.h) > 1e-6 || Math.abs(mate.section.tw - section.tw) > 1e-6 || Math.abs(dot(mate.axes[2], up)) < 0.999) return 'jointFe.unsupported.spliceSections';
  const { pitch, le, L, xs, gauge, webH, gap } = spliceLayout(sized(section), p);
  const length = L * MM, start = add(spec.origin, dir, -length / 2);
  const flange = Math.min(section.b, mate.section.b);
  [1, -1].forEach((sgn, k) => {
    d.plate(k === 0 ? 'coverTop' : 'coverBottom', add(add(start, up, sgn * (section.h / 2 + t / 2)), lat, -flange / 2), dir, lat, length, flange);
    xs.forEach((x, i) => [-1, 1].forEach((g, j) => d.bolts.push(bolt(`f${k}${i}${j}`, add(add(add(spec.origin, dir, x * MM), up, sgn * (section.h / 2)), lat, (g * gauge * MM) / 2), up, p.boltD, p.boltGrade))));
  });
  [1, -1].forEach((sgn, k) => d.plate(`webPlate${k + 1}`, add(add(start, lat, sgn * (section.tw / 2 + t / 2)), up, (-webH * MM) / 2), dir, up, length, webH * MM));
  const first = xs.filter((x) => Math.abs(x) === Math.min(...xs.map(Math.abs)));
  const webPitch = Math.min(pitch, webH - 2 * le) * MM;
  first.forEach((x, i) => [-1, 1].forEach((z, j) => d.bolts.push(bolt(`w${i}${j}`, add(add(spec.origin, dir, x * MM), up, (z * webPitch) / 2), lat, p.boltD, p.boltGrade))));
  d.members.push(d.member(main, (gap * MM) / 2, 1.5 * section.h + length / 2));
  d.members.push(d.member(mate, (gap * MM) / 2, 1.5 * section.h + length / 2));
  d.bearing = `m${mate.id}`;
  return null;
}
