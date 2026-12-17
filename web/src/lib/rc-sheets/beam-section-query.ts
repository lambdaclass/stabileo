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

/** One cage with fixed width, cover and stirrup diameter. Only the bar layout is shared
 * between stations. Each query carries its own axial load and compression flange. */
export function sectionQueries(c: Context, d: Section, stirrupDia: number) {
  const faces = new Map<BarGroup[], Face>();
  function face(groups: BarGroup[]) {
    let result = faces.get(groups);
    if (!result) {
      result = sectionFace(groups, d.b, c.cover, stirrupDia);
      faces.set(groups, result);
    }
    return result;
  }
  return (tension: BarGroup[], compression: BarGroup[], nc = 0, shear?: Stirrups, sagging = false) =>
    queryFromFaces(c, d, face(tension), face(compression), nc, shear, sagging);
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
