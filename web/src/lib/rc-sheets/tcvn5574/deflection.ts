import { combinedStates, courseSteps, loadsStep, methodStep, mm, noService, resolved, sectionStiffness, serviceChecks, type DeflectionCode, type DeflectionMechanics } from '../deflection';
import { check, type Step } from '../types';
import { ES, tcvnMat } from './basis';

/** φb,cr of Table 11 and εb1,red of Table 9 for a humidity of 40 to 75 %. */
const CREEP: ReadonlyArray<readonly [number, number]> = [[10, 3.9], [15, 3.4], [20, 2.8], [25, 2.5], [30, 2.3], [35, 2.1], [40, 1.9], [45, 1.8], [50, 1.6], [55, 1.5], [60, 1.4]];
const STRAIN = { short: 0.0015, long: 0.0028 };

/** The least vertical deflection limit by span, ℓ/n, linear between the spans of the loads code's table. */
const LIMITS: ReadonlyArray<readonly [number, number]> = [[1, 120], [3, 150], [6, 200], [24, 250], [36, 300]];

function between(points: ReadonlyArray<readonly [number, number]>, x: number): number {
  const first = points[0]!, last = points.at(-1)!;
  if (x <= first[0]) return first[1];
  if (x >= last[0]) return last[1];
  const i = points.findIndex((p) => p[0] >= x), [x1, y1] = points[i]!, [x0, y0] = points[i - 1]!;
  return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
}

export const creepOf = (b: number): number => between(CREEP, b);
export const limitRatio = (span: number): number => between(LIMITS, span);

/**
 * 8.2.3: f = f1 − f2 + f3, the whole load short-term, the sustained load short-term and long-term. Up to
 * Mcrc = 1.3·W·Rbt,ser the whole section on 0.85·Eb, or Eb/(1 + φb,cr); past it the cracked one on
 * Eb,red = Rb,ser/εb1,red with the bars' Es/ψs, ψs = 1 − 0.8·Mcrc/M.
 */
export function tcvn5574Deflection(mech: Pick<DeflectionMechanics, 'crackedInertia'>): DeflectionCode {
  return serviceChecks((x, f) => {
    const s = resolved(x.settings, x.service), sec = x.section;
    const depthStep: Step = { label: 'rcSheets.tcvn5574.s.deflNoTable', value: '' };
    if (!x.service) return noService('rcSheets.v.deflectionNoService', '8.2.3', [depthStep], x.refusal);
    const st = combinedStates(x.service, s.sustained);
    const t = tcvnMat({ fc: x.fc, fy: x.fy }), creep = x.settings?.creep ?? creepOf(x.fc);
    const stiffness = (moment: number, long: boolean, cracking = moment) => {
      const e1 = t.eb * (long ? 1 / (1 + creep) : 0.85), ered = t.rbSer / (long ? STRAIN.long : STRAIN.short);
      const whole = sectionStiffness(sec, ES / e1, moment, 1.3 * t.rbtSer * 1000, mech);
      const m = Math.abs(cracking), d0 = e1 * 1000 * whole.Ig;
      if (m <= whole.Mcr + 1e-12) return { d: d0, mcrc: whole.Mcr, psi: 1 };
      const psi = Math.max(0.2, 1 - 0.8 * whole.Mcr / Math.max(Math.abs(moment), whole.Mcr));
      const back = (y: number) => y * psi;
      const reverse = moment < 0;
      const cracked = sectionStiffness({ ...sec, As: reverse ? back(sec.As) : sec.As, AsPrime: reverse ? sec.AsPrime : back(sec.AsPrime) }, ES / psi / ered, moment, t.rbtSer * 1000, mech);
      return { d: Math.min(d0, ered * 1000 * cracked.Icr), mcrc: whole.Mcr, psi };
    };
    const total = stiffness(st.total.m, false), short = stiffness(st.sustained.m, false, st.total.m), long = stiffness(st.sustained.m, true, st.total.m);
    const dead = stiffness(st.dead.m, false);
    const f1 = st.total.k / total.d, f2 = st.sustained.k / short.d, f3 = st.sustained.k / long.d;
    const deflection = Math.abs(f1 - f2 + f3), ratio = limitRatio(x.L), limit = x.L / ratio, ok = deflection <= limit + 1e-9;
    const unit = x.member === 'slab' ? '/m' : '', kn = (v: number) => f(v, 0);
    const steps: Step[] = [
      depthStep, methodStep(x), loadsStep(x, s, f),
      { label: 'rcSheets.s.defl.mcr', formula: 'Mcrc = 1.3·W·Rbt,ser (8.2.2)', value: `${f(total.mcrc, 1)} kN·m${unit}` },
      { label: 'rcSheets.tcvn5574.s.deflStiff', formula: 'D = Eb1·Ired; M > Mcrc: Eb1 = Rb,ser/εb1,red, Es/ψs, ψs = 1 − 0.8·Mcrc/M (8.2.3)', value: `D1 = ${kn(total.d)} · D2 = ${kn(short.d)} · D3 = ${kn(long.d)} kN·m²; φb,cr = ${f(creep, 1)}` },
      { label: 'rcSheets.s.defl.immediate', formula: 'f = K/D', value: `f1 = ${mm(f, f1)}; f2 = ${mm(f, f2)}; f3 = ${mm(f, f3)}` },
      { label: 'rcSheets.v.deflection', formula: `f = f1 − f2 + f3 ≤ ℓ/${f(ratio, 0)} (TCVN 2737)`, value: `${mm(f, deflection)} ≤ ${mm(f, limit)}`, ok },
      ...courseSteps(st.dead.k / dead.d, f2, f),
    ];
    return {
      line: check('rcSheets.v.deflection', ok, { clause: '8.2.3', demand: `f = ${mm(f, deflection)}`, capacity: `≤ ℓ/${f(ratio, 0)} = ${mm(f, limit)}`, ratio: deflection / limit }),
      group: { title: 'rcSheets.g.deflection', steps }, ok, computed: true,
    };
  });
}
