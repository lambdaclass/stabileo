import type { Importance, PeriodStructure, Region, Soil, Zone } from './inputs';

export const ZONES: readonly Zone[] = ['I', 'II', 'III', 'IV', 'V', 'VI'];
/** Tabla 1. Zone VI is Z ≥ 0.50: 0.50 unless the project states more. */
export const ZONE_Z: Readonly<Record<Zone, number>> = { I: 0.15, II: 0.25, III: 0.3, IV: 0.35, V: 0.4, VI: 0.5 };

type SiteSoil = Exclude<Soil, 'F'>;
/** Tablas 3, 4 and 5, by soil and zone I to VI. */
export const FA: Readonly<Record<SiteSoil, readonly number[]>> = {
  A: [0.9, 0.9, 0.9, 0.9, 0.9, 0.9], B: [1, 1, 1, 1, 1, 1], C: [1.4, 1.3, 1.25, 1.23, 1.2, 1.18],
  D: [1.6, 1.4, 1.3, 1.25, 1.2, 1.12], E: [1.8, 1.4, 1.25, 1.1, 1.0, 0.85],
};
export const FD: Readonly<Record<SiteSoil, readonly number[]>> = {
  A: [0.9, 0.9, 0.9, 0.9, 0.9, 0.9], B: [1, 1, 1, 1, 1, 1], C: [1.36, 1.28, 1.19, 1.15, 1.11, 1.06],
  D: [1.62, 1.45, 1.36, 1.28, 1.19, 1.11], E: [2.1, 1.75, 1.7, 1.65, 1.6, 1.5],
};
export const FS: Readonly<Record<SiteSoil, readonly number[]>> = {
  A: [0.75, 0.75, 0.75, 0.75, 0.75, 0.75], B: [0.75, 0.75, 0.75, 0.75, 0.75, 0.75], C: [0.85, 0.94, 1.02, 1.06, 1.11, 1.23],
  D: [1.02, 1.06, 1.11, 1.19, 1.28, 1.4], E: [1.5, 1.6, 1.7, 1.8, 1.9, 2],
};
/** §3.3.1: η by region (Costa except Esmeraldas 1.80; Sierra, Esmeraldas and Galápagos 2.48; Oriente 2.60). */
export const ETA: Readonly<Record<Region, number>> = { coast: 1.8, sierra: 2.48, east: 2.6 };

export interface NecSpectrum { z: number; eta: number; fa: number; fd: number; fs: number; r: number; tc: number; t0: number; tl: number }

export function necSpectrum(zone: Zone, region: Region, soil: SiteSoil, zVI?: number): NecSpectrum {
  const k = ZONES.indexOf(zone);
  const z = zone === 'VI' && zVI !== undefined && zVI > ZONE_Z.VI ? zVI : ZONE_Z[zone];
  const fa = FA[soil][k]!, fd = FD[soil][k]!, fs = FS[soil][k]!;
  const tl = soil === 'D' || soil === 'E' ? Math.min(2.4 * fd, 4) : 2.4 * fd;
  return { z, eta: ETA[region], fa, fd, fs, r: soil === 'E' ? 1.5 : 1, tc: (0.55 * fs * fd) / fa, t0: (0.1 * fs * fd) / fa, tl };
}

/** §3.3.1: Sa = η Z Fa up to Tc, η Z Fa (Tc/T)^r beyond; the static method reads the plateau, not the ramp below T0. */
export function sa(s: NecSpectrum, t: number): number {
  const top = s.eta * s.z * s.fa;
  return t <= s.tc ? top : top * (s.tc / t) ** s.r;
}

/** §6.3.3 a, Ct and α by type of structure. */
export const PERIOD: Readonly<Record<PeriodStructure, { ct: number; alpha: number }>> = {
  steelUnbraced: { ct: 0.072, alpha: 0.8 },
  steelBraced: { ct: 0.073, alpha: 0.75 },
  rcFrame: { ct: 0.055, alpha: 0.9 },
  rcWalls: { ct: 0.055, alpha: 0.75 },
};

export interface SystemRow { key: string; r: number; ductile: boolean; maxStoreys?: number }
/** Tabla 15 (ductile) and Tabla 16 (limited ductility). */
export const SYSTEMS: readonly SystemRow[] = [
  { key: 'dualRcDropped', r: 8, ductile: true },
  { key: 'dualSteel', r: 8, ductile: true },
  { key: 'dualRcColumnsSteelBeams', r: 8, ductile: true },
  { key: 'dualRcBand', r: 7, ductile: true },
  { key: 'rcSmfDropped', r: 8, ductile: true },
  { key: 'steelSmf', r: 8, ductile: true },
  { key: 'rcColumnsSteelBeams', r: 8, ductile: true },
  { key: 'rcWallsDuctile', r: 5, ductile: true },
  { key: 'rcSmfBand', r: 5, ductile: true },
  { key: 'rcFrameLimited', r: 3, ductile: false, maxStoreys: 2 },
  { key: 'rcFrameWelded', r: 2.5, ductile: false },
  { key: 'lightFrame', r: 2.5, ductile: false, maxStoreys: 2 },
  { key: 'masonryUnreinforced', r: 1, ductile: false, maxStoreys: 1 },
  { key: 'masonryReinforced', r: 3, ductile: false, maxStoreys: 2 },
  { key: 'masonryConfined', r: 3, ductile: false, maxStoreys: 2 },
  { key: 'rcWallsLimited', r: 3, ductile: false, maxStoreys: 4 },
];
export const findSystem = (key: string | undefined) => SYSTEMS.find((s) => s.key === key);

/** §6.3.4 e: limited ductility is not used above its storeys, nor with I > 1. */
export function systemRefusal(s: SystemRow, storeys: number, importance: Importance): 'storeys' | 'importance' | null {
  if (s.ductile) return null;
  if (importance > 1) return 'importance';
  if (s.maxStoreys !== undefined && storeys > s.maxStoreys) return 'storeys';
  return null;
}

/** §6.3.5: k by the period. */
export function distributionK(t: number): number {
  return t <= 0.5 ? 1 : t <= 2.5 ? 0.75 + 0.5 * t : 2;
}

/** §6.3.5: Fx = wx hx^k / Σ wi hi^k · V. */
export function storeyForces(levels: ReadonlyArray<{ h: number; w: number }>, v: number, k: number): number[] {
  const terms = levels.map((l) => l.w * l.h ** k);
  const sum = terms.reduce((a, b) => a + b, 0);
  return terms.map((x) => (sum > 0 ? (x / sum) * v : 0));
}
