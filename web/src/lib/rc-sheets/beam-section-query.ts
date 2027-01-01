import { shearFy } from '../engine/codes/argentina/cirsoc201-basis';
import type { BeamSectionQuery, BeamSectionAnswer } from '../engine/codes/argentina/cirsoc201-beam-kernel';
import { barArea, faceLayout, groupsArea } from './bars';
import type { BarGroup, Stirrups } from './types';

type Context = { mat: { fc: number; fy: number }; cover: number };
type Section = { b: number; h: number; flange?: { bf: number; hf: number } };

function sectionFace(groups: BarGroup[], b: number, cover: number, stirrupDia: number) {
  const { centroidFromFace } = faceLayout(groups, b, cover, stirrupDia);
  return { centroidFromFace, area: groupsArea(groups) };
}

type Face = ReturnType<typeof sectionFace>;

/** The kernel query for one section: `tension` bars against the moment, `compression` on the other face; the flange counts only when sagging. */
export function sectionQuery(c: Context, d: Section, tension: BarGroup[], compression: BarGroup[], stirrupDia: number, nc = 0, shear?: Stirrups, sagging = false): BeamSectionQuery {
  const t = sectionFace(tension, d.b, c.cover, stirrupDia);
  const k = sectionFace(compression, d.b, c.cover, stirrupDia);
  return queryFromFaces(c, d, t, k, nc, shear, sagging);
}

function sameBars(groups: BarGroup[], previous: BarGroup[]) {
  if (groups.length !== previous.length) return false;
  for (let i = 0; i < groups.length; i++) {
    if (!Object.is(groups[i]!.count, previous[i]!.count) || !Object.is(groups[i]!.dia, previous[i]!.dia)) return false;
  }
  return true;
}

/** Share face layouts within a batch. Bar groups can be edited in place, so array
 * identity only locates a candidate. Check every layout input before reusing it. */
export function sectionQueries(c: Context, d: Section) {
  const faces = new Map<BarGroup[], { b: number; cover: number; sd: number; bars: BarGroup[]; face: Face }>();
  function face(groups: BarGroup[], sd: number) {
    const cached = faces.get(groups);
    if (cached && Object.is(cached.b, d.b) && Object.is(cached.cover, c.cover)
      && Object.is(cached.sd, sd) && sameBars(groups, cached.bars)) return cached.face;
    const result = sectionFace(groups, d.b, c.cover, sd);
    faces.set(groups, { b: d.b, cover: c.cover, sd, bars: groups.map(({ count, dia }) => ({ count, dia })), face: result });
    return result;
  }
  return (tension: BarGroup[], compression: BarGroup[], stirrupDia: number, nc = 0, shear?: Stirrups, sagging = false) =>
    queryFromFaces(c, d, face(tension, stirrupDia), face(compression, stirrupDia), nc, shear, sagging);
}

function queryFromFaces(c: Context, d: Section, t: Face, k: Face, nc: number, shear: Stirrups | undefined, sagging: boolean): BeamSectionQuery {
  return {
    edition: '2025', fc: c.mat.fc * 1e6, fy: c.mat.fy * 1e6, b: d.b, h: d.h, d: d.h - t.centroidFromFace,
    As: t.area * 1e-4, AsComp: k.area * 1e-4, dPrime: k.centroidFromFace,
    Ag: d.b * d.h, NuCompression: nc * 1e3,
    ...(shear ? { Av: shear.legs * barArea(shear.dia) * 1e-4, s: shear.spacing, fyt: shearFy(c.mat.fy) * 1e6 } : {}),
    ...(sagging && d.flange ? { bf: d.flange.bf, hf: d.flange.hf } : {}),
  };
}

/** φMn of a kernel answer, kN·m; 0 where the section gave none. */
export const phiMnOf = (r: BeamSectionAnswer | undefined): number =>
  (r && r.flexureValid && Number.isFinite(r.phiMn) ? r.phiMn / 1e3 : 0);
