/**
 * A steel member by ABNT NBR 8800:2024: 5.2 to 5.5 with Annexes D and E, from the section itself.
 * It answers in the shape of the CIRSOC 301 engine, so the member service reads both alike.
 */
import type { EngineMessage } from '../../../../codes/message';
import { steelShapeOf, type SteelDesignParams } from '../../argentina/cirsoc301';
import type { EngineCheck, EngineForces, EngineMemberResult } from '../../argentina/cirsoc301-kernel';
import { angleCompression, compressionStrength, doubleAngleCompression, type CompressionStrength, type Refusal } from './compression';
import { angleFlexure, doubleAngleFlexure, flexureStrength, type FlexureStrength } from './flexure';
import { GAMMA_A1, GAMMA_A2, line, nbrSection, note, round, type NbrSection, type Steps } from './section';
import { angleShear, shearStrength, torsionStrength, type ShearStrength } from './shear';

export const NBR8800_2024 = 'nbr8800-2024';

const TINY = 1e-6;
const refused = (r: Refusal | object): r is Refusal => 'refused' in r;

function outcome(what: string, demand: number, capacity: number, clause: string, values: Record<string, number>, steps: Steps): EngineCheck {
  const ratio = capacity > 0 ? demand / capacity : demand > 0 ? Infinity : 0;
  return { demand, capacity, ratio, pass: ratio <= 1, clause, values, steps: [...steps, note('demand', { what, value: round(demand, 2), ratio: round(ratio) })] };
}

/** A strength that cannot be given: held under load, and nothing to say without it. */
function held(demand: number, reason: EngineMessage, clause: string, steps: Steps = [], values: Record<string, number> = {}): EngineCheck {
  const idle = demand <= TINY;
  return { demand, capacity: 0, ratio: idle ? 0 : Infinity, pass: idle, clause, notEvaluated: reason, values, steps: [...steps, { key: 'nbr88.notEvaluated', params: { reason } }] };
}

function tensionCheck(p: SteelDesignParams, N: number): EngineCheck {
  const steps: Steps = [], gross = p.A * p.Fy * 1e3 / GAMMA_A1, tc = p.tensionConnection;
  steps.push(line('Nt,Rd', 'Ag·fy/γa1', gross, 'kN', 1));
  const Ae = tc?.resolved?.Ae ?? (tc?.An !== undefined && tc.U !== undefined ? tc.An * tc.U : undefined);
  if (Ae === undefined) {
    if (N > gross) return outcome('Nt,Sd', N, gross, '5.2.2', { phiPnYield: gross }, steps);
    return held(N, tc?.refusedMessage ?? note('refuse.ends'), '5.2.3', steps, { phiPnYield: gross });
  }
  steps.push(...(tc?.resolved?.messages ?? []));
  const net = Ae * p.Fu * 1e3 / GAMMA_A2;
  steps.push(line('Nt,Rd', `Ae·fu/γa2, Ae = ${round(Ae * 1e6, 0)} mm²`, net, 'kN', 1));
  return outcome('Nt,Sd', N, Math.min(gross, net), net < gross ? '5.2.2-b' : '5.2.2-a', { phiPnYield: gross, phiPnRupture: net }, steps);
}

function axialStrength(p: SteelDesignParams, s: NbrSection | null, steps: Steps): CompressionStrength | Refusal {
  if (p.shape === 'L') return angleCompression(p, steps);
  if (p.shape === '2L') return doubleAngleCompression(p, steps);
  return s ? compressionStrength(p, s, steps) : { refused: note('refuse.dimensions'), clause: '5.3.2' };
}

function compressionCheck(p: SteelDesignParams, s: NbrSection | null, N: number): EngineCheck {
  const steps: Steps = [], c = axialStrength(p, s, steps);
  if (refused(c)) return held(N, c.refused, c.clause, steps);
  const Fe = c.Ne * 1e3 / c.Ag, values = { KLr: c.slenderness, Fe, Fcr: c.Nrd * GAMMA_A1 * 1e3 / c.Ag, Q: c.Aef / c.Ag, chi: c.chi, lambda0: c.lambda0, phiPn: c.Nrd };
  return outcome('Nc,Sd', N, c.Nrd, c.clause, values, steps);
}

function bending(p: SteelDesignParams, s: NbrSection | null, axis: 'strong' | 'weak', steps: Steps): FlexureStrength | Refusal {
  if (p.shape === 'L') return angleFlexure(p, axis, steps);
  if (p.shape === '2L') return doubleAngleFlexure(p, axis, steps);
  return s ? flexureStrength(p, s, axis, steps) : { refused: note('refuse.dimensions'), clause: '5.4.2' };
}

function flexureCheck(p: SteelDesignParams, s: NbrSection | null, M: number, axis: 'strong' | 'weak'): EngineCheck {
  const steps: Steps = [], f = bending(p, s, axis, steps);
  if (refused(f)) return held(M, f.refused, f.clause, steps);
  return outcome(axis === 'strong' ? 'Mx,Sd' : 'My,Sd', M, f.Mrd, f.clause, { Mp: f.Mpl, Mn: f.Mn, Lp: f.Lp, Lr: f.Lr, phiMn: f.Mrd }, steps);
}

function shearOf(p: SteelDesignParams, s: NbrSection | null, axis: 'strong' | 'weak', steps: Steps): ShearStrength | null {
  return p.shape === 'L' || p.shape === '2L' ? angleShear(p, steps) : s && shearStrength(p, s, axis, steps);
}

function shearCheck(p: SteelDesignParams, s: NbrSection | null, V: number, axis: 'strong' | 'weak'): EngineCheck {
  const steps: Steps = [], r = shearOf(p, s, axis, steps);
  if (!r) return held(V, note('refuse.dimensions'), '5.4.3', steps);
  return outcome('VSd', V, r.Vrd, r.clause, { Cv: r.Cv, phiVn: r.Vrd }, steps);
}

/** 5.5.1.2, and with a tube twisted past 20 % of TRd the sum of 5.5.2.2. */
function interactionCheck(p: SteelDesignParams, s: NbrSection | null, axial: EngineCheck | undefined, mx: EngineCheck, my: EngineCheck | undefined, shear: EngineCheck, T: number): EngineCheck | undefined {
  const tube = !!s && (s.family === 'CHS' || s.family === 'RHS'), steps: Steps = [];
  const parts = [axial, mx, my].filter((c): c is EngineCheck => !!c && c.demand > TINY), twisted = tube && T > TINY;
  if (parts.length < 2 && !twisted) return undefined;
  const missing = [...parts, ...(twisted ? [shear] : [])].find((c) => c.notEvaluated);
  if (missing) return { ...held(1, missing.notEvaluated!, '5.5.1.2'), demand: 0, pass: false };
  const n = axial?.ratio ?? 0, m = mx.ratio + (my?.ratio ?? 0);
  if (twisted) {
    const TRd = torsionStrength(p, s!, steps);
    if (TRd === null) return { ...held(1, note('refuse.torsionWall'), '5.5.2.1.3', steps), demand: 0, pass: false };
    const t = T / TRd;
    if (t > 0.2) {
      const value = n + m + (shear.ratio + t) ** 2;
      steps.push(line('(N/NRd + M/MRd) + (V/VRd + T/TRd)²', `(${round(n)} + ${round(m)}) + (${round(shear.ratio)} + ${round(t)})²`, value));
      return { ...outcome('5.5.2.2', value, 1, '5.5.2.2', { value, axialRatio: n, torsionRatio: t }, steps) };
    }
    steps.push(note('i.torsionSmall', { t: round(t) }));
    if (parts.length < 2) return { ...outcome('TSd', T, TRd, '5.5.2.1', { value: t, axialRatio: n, torsionRatio: t }, steps) };
  }
  const heavy = n >= 0.2, value = heavy ? n + 8 / 9 * m : n / 2 + m;
  steps.push(line(heavy ? 'N/NRd + (8/9)·(Mx/Mx,Rd + My/My,Rd)' : 'N/(2·NRd) + (Mx/Mx,Rd + My/My,Rd)', `N/NRd = ${round(n)}; ${round(mx.ratio)} + ${round(my?.ratio ?? 0)}`, value));
  return outcome('5.5.1.2', value, 1, heavy ? '5.5.1.2-a' : '5.5.1.2-b', { value, axialRatio: n }, steps);
}

/** A single angle by 5.5.2.3: elastic stresses add at a corner, without the 8/9 of 5.5.1.2. */
function angleInteraction(axial: EngineCheck | undefined, mx: EngineCheck, my: EngineCheck | undefined): EngineCheck | undefined {
  const parts = [axial, mx, my].filter((c): c is EngineCheck => !!c && c.demand > TINY);
  if (parts.length < 2) return undefined;
  const missing = parts.find((c) => c.notEvaluated);
  if (missing) return { ...held(1, missing.notEvaluated!, '5.5.2.3'), demand: 0, pass: false };
  const value = parts.reduce((a, c) => a + c.ratio, 0);
  return outcome('5.5.2.3', value, 1, '5.5.2.3', { value, axialRatio: axial?.ratio ?? 0 }, [line('N/NRd + Mx/Mx,Rd + My/My,Rd', parts.map((c) => round(c.ratio)).join(' + '), value)]);
}

/** `forces` as the engine takes them: N positive in compression, kN and kN·m. */
export function checkNbr8800Member(p: SteelDesignParams, forces: Omit<EngineForces, 'elementId'>, elementId = 0, trace = true): EngineMemberResult {
  const { Nu, Muz, Muy, Vu, Tu = 0 } = forces, family = steelShapeOf(p.shape);
  const base = { elementId, nu: Nu, muStrong: Muz, muWeak: Muy, vu: Vu };
  const angle = family === 'L' || family === '2L';
  const s = family && !angle ? nbrSection(p, family) : null;
  const usable = !!family && (angle ? !!p.angle && p.Fy > 0 && p.Fu > 0 && p.E > 0 : !!s);
  const guard = (demand: number, clause: string, run: () => EngineCheck): EngineCheck =>
    usable ? run() : held(demand, family ? note('refuse.dimensions') : note('refuse.shape', { shape: p.shape ?? '—' }), clause);
  const q = angle ? { ...p, shape: family! } : p;
  const tension = Nu < 0 ? guard(-Nu, '5.2.2', () => tensionCheck(q, -Nu)) : undefined;
  const compression = Nu > 0 ? guard(Nu, '5.3.2', () => compressionCheck(q, s, Nu)) : undefined;
  const flexureStrong = guard(Math.abs(Muz), '5.4.2', () => flexureCheck(q, s, Math.abs(Muz), 'strong'));
  const flexureWeak = Math.abs(Muy) > TINY ? guard(Math.abs(Muy), '5.4.2', () => flexureCheck(q, s, Math.abs(Muy), 'weak')) : undefined;
  const shear = guard(Math.abs(Vu), '5.4.3', () => shearCheck(q, s, Math.abs(Vu), 'strong'));
  const interaction = family === 'L' ? angleInteraction(tension ?? compression, flexureStrong, flexureWeak)
    : interactionCheck(q, s, tension ?? compression, flexureStrong, flexureWeak, shear, Math.abs(Tu));
  const named = { flexureStrong, shear, tension, compression, flexureWeak, interaction };
  const list = Object.entries(named).filter((e): e is [string, EngineCheck] => !!e[1]);
  if (!trace) for (const [, c] of list) c.steps = [];
  const [governingCheck, worst] = list.reduce((a, b) => (b[1].ratio > a[1].ratio ? b : a));
  const finite = [Nu, Muz, Muy, Vu, Tu].every(Number.isFinite);
  return {
    ...base, flexureStrong, shear, ...(tension ? { tension } : {}), ...(compression ? { compression } : {}), ...(flexureWeak ? { flexureWeak } : {}), ...(interaction ? { interaction } : {}),
    unityRatio: worst.ratio, governingCheck: worst.ratio > 0 ? governingCheck : 'none',
    pass: finite && list.every(([, c]) => c.pass && Number.isFinite(c.ratio)),
    unevaluated: [...list.filter(([, c]) => c.notEvaluated && !c.pass).map(([k]) => k), ...(finite ? [] : ['demand'])],
  };
}

type Member = SteelDesignParams & { elementId: number };

export function checkNbr8800Members(members: readonly object[], forces: readonly EngineForces[], opts: { steps?: boolean } = {}): EngineMemberResult[] {
  const byId = new Map((members as readonly Member[]).map((m) => [m.elementId, m]));
  return forces.flatMap((f) => { const m = byId.get(f.elementId); return m ? [checkNbr8800Member(m, f, f.elementId, opts.steps ?? true)] : []; });
}

/** Shear along the weak axis, which the member service asks for apart; null for a shape that takes both shears on one area. */
export function nbr8800WeakShear(p: SteelDesignParams, V: number): EngineCheck | null {
  const family = steelShapeOf(p.shape);
  if (family !== 'I' && family !== 'U' && family !== 'RHS' && family !== 'box') return null;
  return shearCheck(p, nbrSection(p, family), Math.abs(V), 'weak');
}
