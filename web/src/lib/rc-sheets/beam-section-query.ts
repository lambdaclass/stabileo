import { shearFy } from '../engine/codes/argentina/cirsoc201-basis';
import type { BeamSectionQuery, BeamSectionAnswer } from '../engine/codes/argentina/cirsoc201-beam-kernel';
import { barArea, faceLayout, groupsArea } from './bars';
import type { BarGroup, Stirrups } from './types';

/** The kernel query for one section: `tension` bars against the moment, `compression` on the other face; the flange counts only when sagging. */
export function sectionQuery(c: { mat: { fc: number; fy: number }; cover: number }, d: { b: number; h: number; flange?: { bf: number; hf: number } }, tension: BarGroup[], compression: BarGroup[], stirrupDia: number, nc = 0, shear?: Stirrups, sagging = false): BeamSectionQuery {
  const t = faceLayout(tension, d.b, c.cover, stirrupDia);
  const k = faceLayout(compression, d.b, c.cover, stirrupDia);
  return {
    edition: '2025', fc: c.mat.fc * 1e6, fy: c.mat.fy * 1e6, b: d.b, h: d.h, d: d.h - t.centroidFromFace,
    As: groupsArea(tension) * 1e-4, AsComp: groupsArea(compression) * 1e-4, dPrime: k.centroidFromFace,
    Ag: d.b * d.h, NuCompression: nc * 1e3,
    ...(shear ? { Av: shear.legs * barArea(shear.dia) * 1e-4, s: shear.spacing, fyt: shearFy(c.mat.fy) * 1e6 } : {}),
    ...(sagging && d.flange ? { bf: d.flange.bf, hf: d.flange.hf } : {}),
  };
}

/** φMn of a kernel answer, kN·m; 0 where the section gave none. */
export const phiMnOf = (r: BeamSectionAnswer | undefined): number =>
  (r && r.flexureValid && Number.isFinite(r.phiMn) ? r.phiMn / 1e3 : 0);
