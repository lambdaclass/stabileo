import { barArea, barRows, faceBars, faceLayout, groupsArea } from '../bars';
import type { SectionName } from '../beam-row';
import type { BarGroup, BeamAdopted } from '../types';
import { momentCapacity, xuLimit, type Layer, type Mat, type Shape } from './basis';
import type { Ec2Params } from '../../engine/design/eurocode/ec2-params';

/** The face's rows as they are laid out and drawn, whatever groups name the bars. */
export const faceLayers = (groups: readonly BarGroup[], b: number, cover: number, sd: number): Array<{ depth: number; area: number }> => {
  const bars = faceBars(groups.map((g) => ({ ...g, count: Math.ceil(g.count) })), b, cover, sd), whole = bars.reduce((s, x) => s + barArea(x.dia), 0);
  const share = groups.every((g) => Number.isInteger(g.count)) || !(whole > 0) ? 1 : groupsArea([...groups]) / whole;
  return barRows(bars).map((row) => {
    const area = row.reduce((s, x) => s + barArea(x.dia), 0);
    return { depth: row.reduce((s, x) => s + barArea(x.dia) * x.depth, 0) / area, area: area * share * 1e-4 };
  });
};

export interface BeamGeom { b: number; h: number; flange?: { bf: number; hf: number } }

/** `feasible`: some neutral axis carries the axial force; a section that cannot has no capacity at all. */
export interface SectionRead { mrd: number; x: number; d: number; xd: number; epsS: number; epsMin: number; ductile: boolean; feasible: boolean }

export function beamCapacity(g: BeamGeom, cover: number, sd: number, tension: readonly BarGroup[], compression: readonly BarGroup[], sagging: boolean, N: number, m: Mat, p: Ec2Params): SectionRead {
  const t = faceLayers(tension, g.b, cover, sd), k = faceLayers(compression, g.b, cover, sd);
  const layers: Layer[] = [...t.map((l) => ({ y: g.h - l.depth, area: l.area })), ...k.map((l) => ({ y: l.depth, area: l.area }))];
  const shape: Shape = { b: g.b, h: g.h, ...(sagging && g.flange ? { bf: g.flange.bf, hf: g.flange.hf } : {}) };
  const at = t.reduce((s, l) => s + l.area, 0);
  const d = g.h - (at > 0 ? t.reduce((s, l) => s + l.area * l.depth, 0) / at : faceLayout([...tension], g.b, cover, sd).centroidFromFace);
  const xl = xuLimit(m.fck, p);
  const epsMin = (m.ecu3 * (1 - xl)) / xl;
  const r = at > 0 ? momentCapacity(N, shape, layers, m) : null;
  if (!r) return { mrd: 0, x: 0, d, xd: 0, epsS: 0, epsMin, ductile: true, feasible: false };
  const epsS = (m.ecu3 * (d - r.x)) / r.x;
  return { mrd: Math.max(0, r.mrd), x: r.x, d, xd: r.x / d, epsS, epsMin, ductile: r.x / d <= xl + 1e-9, feasible: true };
}

export function tensionWidth(g: BeamGeom, flangeInTension: boolean): number {
  if (!flangeInTension || !g.flange || g.flange.bf <= g.b) return g.b;
  const { bf, hf } = g.flange;
  const area = bf * hf + g.b * (g.h - hf);
  const ybar = (bf * hf * hf / 2 + g.b * (g.h - hf) * (hf + (g.h - hf) / 2)) / area;
  return (bf * Math.min(hf, ybar) + g.b * Math.max(0, ybar - hf)) / ybar;
}

export const barsAt = (a: BeamAdopted, s: SectionName) => a.at?.[s] ?? { top: a.top, bottom: a.bottom };
export const hoopPerimeter = (d: { b: number; h: number }, c: { cover: number }, sd: number) => 2 * ((d.b - 2 * c.cover - sd / 1000) + (d.h - 2 * c.cover - sd / 1000));
export const geomOf = (d: BeamGeom): BeamGeom => ({ b: d.b, h: d.h, ...(d.flange ? { flange: d.flange } : {}) });
