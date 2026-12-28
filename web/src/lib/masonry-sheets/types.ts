import type { E070Tie, E070Unit } from '../engine/design/masonry/e070';
import type { ConfiningElement, MasonryUnit, MortarType } from '../engine/design/masonry/confined-masonry';

export type MasonrySheetCode = 'inpres-cirsoc-103-iii' | 'e070';
export const MASONRY_SHEET_CODES: Record<MasonrySheetCode, { name: string; country: 'AR' | 'PE' }> = {
  'inpres-cirsoc-103-iii': { name: 'INPRES-CIRSOC 103-III 2018', country: 'AR' },
  e070: { name: 'E.070 Albañilería 2006', country: 'PE' },
};

/** What the person adopts for one wall; anything absent is proposed. */
export interface MasonryAdopted {
  column?: Partial<E070Tie & ConfiningElement>; beam?: Partial<ConfiningElement & { d: number }>;
  horizontal?: { bars: number; barDia: number; s: number };
  vertical?: { endBars: number; endDia: number; dia: number; s: number };
}

export interface MasonrySheetData {
  code?: MasonrySheetCode;
  zone: 1 | 2 | 3 | 4;
  kind: 'confined' | 'joints' | 'reinforced';
  /** INPRES-CIRSOC 103: Tablas 2.4 and 2.5. */
  unit: MasonryUnit; mortar: MortarType;
  /** E.070: Tabla 9. */
  peUnit: E070Unit;
  /** f'm and shear strength from tests, MPa. */
  fm?: number; vm?: number;
  fc: number; fy: number;
  /** E.070: use and soil factors, the R the model's earthquake was reduced by, C1 of a panel, and the share of the live load that weighs in the earthquake. */
  u: number; soil: number; r: number; c1: number; liveShare: number;
  walls: Record<string, MasonryAdopted>;
}

export const defaultMasonrySheet = (): MasonrySheetData => ({
  zone: 3, kind: 'confined', unit: 'solidBrick', mortar: 'I', peUnit: 'kingKongIndustrial', fc: 20, fy: 420,
  u: 1, soil: 1.05, r: 3, c1: 0.9, liveShare: 0.25, walls: {},
});

const within = (v: unknown, lo: number, hi: number): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : undefined);
const pick = <T extends string>(v: unknown, of: readonly T[]): T | undefined => (of as readonly unknown[]).includes(v) ? v as T : undefined;
const ADOPTED_LIMITS: Record<string, readonly [number, number]> = {
  b: [0.05, 2], h: [0.05, 2], d: [0.05, 2], bars: [1, 40], barDia: [4, 40], fy: [200, 700], tieDia: [4, 16], tieFy: [200, 700], sNormal: [0.02, 1], sCritical: [0.02, 1], s: [0.02, 2],
  endBars: [1, 40], endDia: [4, 40], dia: [4, 40],
};
function limited(raw: unknown): Record<string, number> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out = Object.fromEntries(Object.entries(raw).flatMap(([k, v]) => { const l = ADOPTED_LIMITS[k], n = l && within(v, l[0], l[1]); return n === undefined ? [] : [[k, n]]; }));
  return Object.keys(out).length ? out : undefined;
}

/** A stored sheet with every value inside its range, the default in place of any that is not. */
export function readMasonrySheet(raw: unknown, peUnits: readonly E070Unit[]): MasonrySheetData {
  const d = defaultMasonrySheet(), r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const code = pick(r.code, Object.keys(MASONRY_SHEET_CODES) as MasonrySheetCode[]);
  const fm = within(r.fm, 0.1, 60), vm = within(r.vm, 0.01, 5);
  const walls: Record<string, MasonryAdopted> = {};
  for (const [key, a] of Object.entries((r.walls && typeof r.walls === 'object' ? r.walls : {}) as Record<string, Record<string, unknown>>)) {
    const one: Record<string, unknown> = {};
    for (const part of ['column', 'beam', 'horizontal', 'vertical'] as const) {
      const v = limited(a?.[part]);
      const whole = part === 'horizontal' ? ['bars', 'barDia', 's'] : part === 'vertical' ? ['endBars', 'endDia', 'dia', 's'] : [];
      if (v && whole.every((k) => k in v)) one[part] = v;
    }
    if (Object.keys(one).length) walls[key] = one as MasonryAdopted;
  }
  return {
    ...(code ? { code } : {}), zone: (pick(String(r.zone), ['1', '2', '3', '4']) ? Number(r.zone) : d.zone) as MasonrySheetData['zone'],
    kind: pick(r.kind, ['confined', 'joints', 'reinforced']) ?? d.kind, unit: pick(r.unit, ['solidBrick', 'hollowCeramic', 'hollowConcrete']) ?? d.unit,
    mortar: pick(r.mortar, ['E', 'I', 'N', 'NA']) ?? d.mortar, peUnit: pick(r.peUnit, peUnits) ?? d.peUnit, ...(fm ? { fm } : {}), ...(vm ? { vm } : {}),
    fc: within(r.fc, 10, 60) ?? d.fc, fy: within(r.fy, 200, 700) ?? d.fy, u: within(r.u, 0.5, 2) ?? d.u, soil: within(r.soil, 0.5, 3) ?? d.soil, r: within(r.r, 1, 8) ?? d.r,
    c1: within(r.c1, 0.1, 5) ?? d.c1, liveShare: within(r.liveShare, 0, 1) ?? d.liveShare, walls,
  };
}
