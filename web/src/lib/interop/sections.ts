import { profileByName, profileToSectionFull, type SteelProfile } from '../data/steel-profiles';
import type { XSection, XShape } from './exchange';
import { geometricShearAreas } from '../section/shear-areas';

export type CatalogueTable = 'american' | 'european' | 'british' | 'indian' | 'australian' | 'japanese' | 'chinese' | 'any';

const PREFIX: Record<CatalogueTable, string[]> = {
  american: ['AISC ', ''],
  european: [''],
  british: ['UK', ''],
  indian: [''],
  australian: ['AU', ''],
  japanese: ['JIS ', ''],
  chinese: ['GB ', ''],
  any: ['AISC ', ''],
};

/** The catalogue profile a program's name for it names: IPE300, HE300B, W14X90, UB305X165X40, ISMB300. */
export function catalogueProfile(raw: string, table: CatalogueTable = 'any'): SteelProfile | null {
  const name = raw.trim().replace(/\s+/g, '');
  if (!name) return null;
  const variants = [name, name.replace(/^([A-Z]+)(\d)/i, '$1 $2')];
  for (const prefix of PREFIX[table]) {
    for (const v of variants) {
      const p = profileByName(prefix + v);
      if (p) return p;
    }
  }
  return null;
}

const SHAPE: Record<string, XShape> = { I: 'I', H: 'H', U: 'U', C: 'U', L: 'L', T: 'T', RHS: 'RHS', CHS: 'CHS', rect: 'rect' };

export function catalogueSection(id: string, p: SteelProfile): XSection {
  const s = profileToSectionFull(p);
  return {
    id, name: p.name, catalogue: p.name, shape: SHAPE[s.shape] ?? 'generic',
    a: s.a, iy: s.iy, iz: s.iz, ...(s.j !== undefined ? { j: s.j } : {}),
    b: s.b, h: s.h, ...(s.tw !== undefined ? { tw: s.tw } : {}), ...(s.tf !== undefined ? { tf: s.tf } : {}), ...(s.t !== undefined ? { t: s.t } : {}),
  };
}

/** Saint-Venant J of a solid rectangle, the series' standard approximation (`engine/torsion-flow.ts`). */
export function rectangleJ(b: number, h: number): number {
  const a = Math.max(b, h), c = Math.min(b, h), r = c / a;
  return a * c ** 3 * (1 / 3 - 0.21 * r * (1 - r ** 4 / 12));
}

/** A solid rectangle `b` wide along local y and `h` deep along local z, metres. */
export function rectangleSection(id: string, b: number, h: number, name?: string): XSection {
  return {
    id, name: name ?? `R ${round(b * 1000)}x${round(h * 1000)}`, shape: 'rect',
    a: b * h, iy: (b * h ** 3) / 12, iz: (h * b ** 3) / 12, j: rectangleJ(b, h), b, h,
  };
}

export function circleSection(id: string, d: number, name?: string): XSection {
  const i = (Math.PI * d ** 4) / 64;
  return { id, name: name ?? `D ${round(d * 1000)}`, shape: 'circle', a: (Math.PI * d * d) / 4, iy: i, iz: i, j: 2 * i, b: d, h: d };
}

export function pipeSection(id: string, d: number, t: number, name?: string): XSection {
  const di = d - 2 * t;
  const i = (Math.PI * (d ** 4 - di ** 4)) / 64;
  return { id, name: name ?? `CHS ${round(d * 1000)}x${round(t * 1000, 1)}`, shape: 'CHS', a: (Math.PI * (d * d - di * di)) / 4, iy: i, iz: i, j: 2 * i, b: d, h: d, t };
}

export function tubeSection(id: string, h: number, b: number, t: number, name?: string): XSection {
  const hi = h - 2 * t, bi = b - 2 * t;
  const j = (2 * t * (b - t) ** 2 * (h - t) ** 2) / (b + h - 2 * t);
  return {
    id, name: name ?? `RHS ${round(h * 1000)}x${round(b * 1000)}x${round(t * 1000, 1)}`, shape: 'RHS',
    a: b * h - bi * hi, iy: (b * h ** 3 - bi * hi ** 3) / 12, iz: (h * b ** 3 - hi * bi ** 3) / 12, j, b, h, t,
  };
}

/** A doubly symmetric I of flanges `b`×`tf` and web `tw` on depth `h`, ignoring root fillets. */
export function iSection(id: string, h: number, b: number, tf: number, tw: number, name?: string): XSection {
  const hw = h - 2 * tf;
  return {
    id, name: name ?? `I ${round(h * 1000)}x${round(b * 1000)}`, shape: 'I',
    a: 2 * b * tf + hw * tw,
    iy: (b * h ** 3 - (b - tw) * hw ** 3) / 12,
    iz: (2 * tf * b ** 3 + hw * tw ** 3) / 12,
    j: (2 * b * tf ** 3 + (h - tf) * tw ** 3) / 3,
    b, h, tf, tw,
  };
}

export function propertySection(id: string, name: string, p: { a: number; iy: number; iz: number; j?: number; b?: number; h?: number }): XSection {
  return { id, name, shape: 'generic', a: p.a, iy: p.iy, iz: p.iz, ...(p.j ? { j: p.j } : {}), ...(p.b ? { b: p.b } : {}), ...(p.h ? { h: p.h } : {}) };
}

function round(v: number, digits = 0): number {
  const k = 10 ** digits;
  return Math.round(v * k) / k;
}

/** A section made of rectangles, centred at (y, z) with sides `w` along y and `h` along z: thin-walled J as the sum of b·t³/3. */
export function rectanglesSection(id: string, name: string, shape: XShape, parts: ReadonlyArray<{ y: number; z: number; w: number; h: number }>, dims: { b: number; h: number; tw?: number; tf?: number; t?: number }): XSection {
  const a = parts.reduce((s, p) => s + p.w * p.h, 0);
  const yc = parts.reduce((s, p) => s + p.w * p.h * p.y, 0) / a;
  const zc = parts.reduce((s, p) => s + p.w * p.h * p.z, 0) / a;
  const iy = parts.reduce((s, p) => s + (p.w * p.h ** 3) / 12 + p.w * p.h * (p.z - zc) ** 2, 0);
  const iz = parts.reduce((s, p) => s + (p.h * p.w ** 3) / 12 + p.w * p.h * (p.y - yc) ** 2, 0);
  const j = parts.reduce((s, p) => s + (Math.max(p.w, p.h) * Math.min(p.w, p.h) ** 3) / 3, 0);
  return { id, name, shape, a, iy, iz, j, ...dims };
}

/** Times the section's area, a shear area large enough to leave shear deformation out of that plane. */
export const RIGID_IN_SHEAR = 1e6;

/** The shear areas a frame program gives a section of this shape and these dimensions, paired with `iy` and `iz`, m². */
export function shapeShearAreas(s: XSection): { asy: number; asz: number } | null {
  if (!s.shape || s.shape === 'generic') return null;
  const g = geometricShearAreas({ shape: s.shape === 'circle' ? 'CHS' : s.shape, a: s.a, b: s.b, h: s.h, tw: s.tw, tf: s.tf, t: s.t } as never);
  return g && g.asY > 0 && g.asZ > 0 ? { asy: g.asY, asz: g.asZ } : null;
}
