import type { SteelDesignParams, SteelSpec } from '../codes/argentina/cirsoc301';

const DESIGN_WALL = 0.93;

/**
 * The tubes each code reads with their whole wall: ÇYTHYE 5.4.2 takes 0.93·t of welded ones, so not of hot-finished
 * EN 10210, and SNI 1729 B4.2 takes it of all but ASTM A1065 and A1085. AISC tables already give the design wall.
 */
const WHOLE_WALL: Partial<Record<SteelSpec, RegExp>> = { 'cythye-2018': /^(HF|AISC)/, 'sni1729-2020': /^AISC/ };

/** Area, inertias and moduli go with the wall, less than 1 % under those of the thinner tube. */
export function withDesignWall(p: SteelDesignParams, spec: SteelSpec | undefined, family: string | undefined): SteelDesignParams {
  const whole = spec && WHOLE_WALL[spec];
  if (!whole || !['CHS', 'RHS'].includes(p.shape ?? '') || whole.test(family ?? '')) return p;
  const scaled = Object.fromEntries((['A', 'Iz', 'Iy', 'Zx', 'Zy', 'Sx', 'Sy', 'J', 'tw', 'tf'] as const).flatMap((k) => (p[k] === undefined ? [] : [[k, p[k] * DESIGN_WALL]])));
  const tc = p.tensionConnection, resolved = tc?.resolved;
  return { ...p, ...scaled, ...(tc && resolved ? { tensionConnection: { ...tc, resolved: { ...resolved, Ae: resolved.Ae * DESIGN_WALL } } } : {}) };
}
