import type { Engine } from './engine.svelte';
import type { CodeId, Section, Steel } from './catalog';

export type AxialMember = { section: Section; steel: Steel; length: number; n: number };
export type AxialResult = { ratio: number; mode: 'tension' | 'compression' | 'none' };

const KN = 1000, MPA = 1e6;
/** Resistance factors in tension and compression. CIRSOC 301 A.1 sends welded square tubes to CIRSOC 302, which lowers both. */
const PHI = 0.9;
export const resistance = (code: Exclude<CodeId, 'ec3'>, form: Section['form']): Record<'tension' | 'compression', number> =>
  code === 'aisc360' ? { tension: PHI, compression: PHI } : form === 'square' ? { tension: 0.85, compression: 0.8 } : { tension: PHI, compression: 0.85 };

const plastic = (s: Section) => s.form === 'round'
  ? (s.h ** 3 - (s.h - 2 * s.t) ** 3) / 6
  : (s.h ** 3 - (s.h - 2 * s.t) ** 3) / 4;

/** The width that buckles locally over the wall: D/t of a round tube, (h − 3t)/t of a square one. */
export const wallSlenderness = (s: Section) => (s.form === 'round' ? s.h : s.h - 3 * s.t) / s.t;

export function aiscMember(id: number, { section: s, steel, length }: AxialMember) {
  const z = plastic(s), wall = s.h - 3 * s.t;
  return {
    elementId: id, fy: steel.fy * MPA, fu: steel.fu * MPA, ag: s.a, an: s.a, uFactor: 1,
    lby: length, lbz: length, iy: s.i, iz: s.i, ry: s.r, rz: s.r, zy: z, zz: z, sy: s.w, sz: s.w, j: 2 * s.i, cw: 0,
    lb: length, e: steel.e * MPA, g: steel.e * MPA / 2.6, depth: s.h,
    compressionElements: s.form === 'round' ? [{ kind: 'roundHss', b: s.h, t: s.t }] : [{ kind: 'hssWall', b: wall, t: s.t, count: 4 }],
  };
}

export function ec3SectionClass(s: Section, fy: number): 1 | 2 | 3 | 4 {
  const eps = Math.sqrt(235 / fy), slender = wallSlenderness(s);
  const limits = s.form === 'round' ? [50 * eps * eps, 70 * eps * eps, 90 * eps * eps] : [33 * eps, 38 * eps, 42 * eps];
  return slender <= limits[0] ? 1 : slender <= limits[1] ? 2 : slender <= limits[2] ? 3 : 4;
}

export function ec3Member(id: number, { section: s, steel, length }: AxialMember) {
  const z = plastic(s);
  return {
    elementId: id, fy: steel.fy * MPA, fu: steel.fu * MPA, e: steel.e * MPA, a: s.a, aNet: s.a,
    wplY: z, welY: s.w, wplZ: z, welZ: s.w, iy: s.i, iz: s.i, it: 2 * s.i, iw: 0,
    lcrY: length, lcrZ: length, lb: length, sectionClass: `Class${ec3SectionClass(s, steel.fy)}`,
    bucklingCurveY: 'c', bucklingCurveZ: 'c', bucklingCurveLt: 'd', av: s.a / 2,
    geometry: s.form === 'round' ? { shape: 'CHS', d: s.h, t: s.t } : { shape: 'RHS', h: s.h, b: s.b, t: s.t },
    interaction: { hollow: true },
  };
}

/**
 * Sections the check covers whole: a wall that buckles locally before the bar does is left out of
 * the catalogue, and with it the reduced areas in which AISC 360-22 and CIRSOC 301-2018 differ.
 */
export function wallHolds(code: CodeId, s: Section, steel: Steel): boolean {
  if (code === 'ec3') return ec3SectionClass(s, steel.fy) <= 3;
  return s.form === 'round' ? s.h / s.t <= 0.11 * steel.e / steel.fy : wallSlenderness(s) <= (code === 'cirsoc301' ? 1.3 : 1.4) * Math.sqrt(steel.e / steel.fy);
}

/** Axial strength of welded tubes with both ends held, K = 1, by the engine's member checks; `n` in kN, tension positive. */
export function checkAxial(engine: Pick<Engine, 'checkSteelMembers' | 'checkEc3Members'>, code: CodeId, members: readonly AxialMember[]): AxialResult[] {
  if (!members.length) return [];
  const ec3 = code === 'ec3';
  const answer = ec3
    ? engine.checkEc3Members({ members: members.map((m, k) => ec3Member(k + 1, m)), forces: members.map((m, k) => ({ elementId: k + 1, nEd: m.n * KN, myEd: 0, mzEd: 0, vEd: 0 })) })
    : engine.checkSteelMembers({ members: members.map((m, k) => aiscMember(k + 1, m)), forces: members.map((m, k) => ({ elementId: k + 1, n: m.n * KN, my: 0, mz: 0 })) });
  const byId = new Map((answer as { elementId: number; tensionRatio: number; compressionRatio: number; unevaluated?: unknown[] }[]).map(r => [r.elementId, r]));
  return members.map((m, k) => {
    const r = byId.get(k + 1);
    if (!r) throw new Error(`no check for bar ${k + 1}`);
    if (m.n === 0) return { ratio: 0, mode: 'none' };
    const mode = m.n > 0 ? 'tension' : 'compression';
    const ratio = (mode === 'tension' ? r.tensionRatio : r.compressionRatio) * (code === 'ec3' ? 1 : PHI / resistance(code, m.section.form)[mode]);
    if (!Number.isFinite(ratio) || ratio <= 0) throw new Error(`bar ${k + 1} was not checked`);
    return { ratio, mode };
  });
}
