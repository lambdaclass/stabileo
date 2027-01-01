import { shearFy } from '../engine/codes/argentina/cirsoc201-basis';
import { evaluateBeamSections, type BeamSectionQuery, type BeamSectionAnswer } from '../engine/codes/argentina/cirsoc201-beam-kernel';
import { checkSheetFlexure, type ConcreteDesignParams } from '../engine/codes/argentina/cirsoc201';
import { barArea, faceLayout, groupsArea } from './bars';
import { centroidRise } from './moment-axis';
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

/** The engine's answers with φMn about mid-depth, where the sheets take every moment: the engine gives a flanged section's about its centroid. */
export function beamSectionAnswers(queries: readonly BeamSectionQuery[]): BeamSectionAnswer[] | null {
  const answers = evaluateBeamSections(queries);
  return answers && answers.map((r, i) => {
    const q = queries[i]!;
    const shift = q.bf && q.hf && q.NuCompression ? q.NuCompression * centroidRise(q.b, q.h, { bf: q.bf, hf: q.hf }) : 0;
    return shift ? { ...r, phiMn: Math.max(0, r.phiMn + shift) } : r;
  });
}

/** A moment about mid-depth as the engine's design takes it, about the flanged section's centroid, kN·m; `nc` kN, compression positive. */
export function designMoment(mu: number, nc: number, d: { b: number; h: number }, flange?: { bf: number; hf: number }): number {
  const shift = mu > 0 ? nc * centroidRise(d.b, d.h, flange) : 0;
  return shift ? Math.max(0, mu - shift) : mu;
}

/** The engine's flexural design for a moment about mid-depth. */
export const flexureAboutMidDepth = (p: ConcreteDesignParams, mu: number, nc: number, flange?: { bf: number; hf: number }): ReturnType<typeof checkSheetFlexure> =>
  checkSheetFlexure(p, designMoment(mu, nc, p, flange), nc, flange);
