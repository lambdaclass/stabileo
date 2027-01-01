import type { Edition103 } from '../../codes/inpres103/basis';
import { beamRhoLeast, beamRhoMost, beamShearMost, beamVc, diagonalFrom } from '../../codes/inpres103/beam';
import { ash103, axialMost, columnOverstrength, columnVc, dynamicFactor, hoopRule, type Frame103 } from '../../codes/inpres103/column';
import { pileRhoLeast } from '../../codes/inpres103/foundation';
import { jointShear103, jointStressMost, jointWidth } from '../../codes/inpres103/joint';
import { couplingDiagonal, criticalAxis, criticalThickness, wallAsh, wallDynamic, wallHinge, wallShearMost, wallVc } from '../../codes/inpres103/wall';
import type { BankCase, Observed } from '../compare';

type Inputs = Record<string, number>;
const mm = (v: number): number => v / 1000;

const RULES: Record<string, (e: Edition103, i: Inputs, frame: Frame103) => Observed> = {
  beam: (edition, i) => ({
    'seismic.beam.steel-most': beamRhoMost(i.fc_MPa, i.fy_MPa),
    'seismic.beam.steel-least': beamRhoLeast(edition, i.fc_MPa, i.fy_MPa),
    'seismic.beam.steel-least-flange': beamRhoLeast(edition, i.fc_MPa, i.fy_MPa, { flangeInTension: true }),
    'seismic.beam.vc': beamVc({ edition, ductility: 'full' }, { fc: i.fc_MPa, rho: i.rho, aggregate: i.aggregate_mm, hinge: false }),
    'seismic.beam.shear-most': beamShearMost(i.fc_MPa, mm(i.b_mm), mm(i.d_mm)),
    'seismic.beam.diagonal-from': diagonalFrom(i.fc_MPa, mm(i.b_mm), mm(i.d_mm), i.reverse),
  }),
  omega: (_, i, frame) => ({ 'seismic.column.omega': dynamicFactor(frame, i.period_s) }),
  column: (edition, i) => {
    const s = { edition, ductility: 'full' } as const, ag = mm(i.b_mm) * mm(i.h_mm), nu = i.force_kN / (i.fc_MPa * 1000 * ag), core = mm(i.core_mm);
    const shear = { fc: i.fc_MPa, nu, rhoEf: i.rho_effective, aggregate: i.aggregate_mm };
    const held = { fc: i.fc_MPa, fy: i.fy_MPa, fyt: i.fyt_MPa, rhoT: i.steel_mm2 / (ag * 1e6), nuPhi: nu, coreRatio: ag / core ** 2 };
    const hoops = (plastic: boolean) => ash103(held, hoopRule(s, { plastic, critical: true, whole: false }), core, mm(i.spacing_mm));
    return {
      'seismic.column.vc-critical': columnVc(s, shear, true), 'seismic.column.vc-normal': columnVc(s, shear, false),
      'seismic.column.axial-most': axialMost(i.fc_MPa, i.fy_MPa, ag, i.steel_mm2 / 100, 1), 'seismic.column.overstrength': columnOverstrength(nu),
      'seismic.column.hoops-hinging': hoops(true), 'seismic.column.hoops-elastic': hoops(false),
    };
  },
  joint: (edition, i) => ({
    'seismic.joint.width': jointWidth(mm(i.bc_mm), mm(i.hc_mm), mm(i.bw_mm)) * 1000,
    'seismic.joint.shear': jointShear103(i.fy_MPa, i.steel_mm2 / 100, i.column_shear_kN),
    'seismic.joint.stress-plane': jointStressMost(edition, i.fc_MPa, 'plane'), 'seismic.joint.stress-space': jointStressMost(edition, i.fc_MPa, 'space'),
  }),
  wall: (edition, i) => {
    const s = { edition, ductility: 'full', r: i.reduction } as const, lw = mm(i.lw_mm), hw = mm(i.hw_mm);
    const web = { fc: i.fc_MPa, pu: i.stress_MPa * 1000, ag: 1, lw, mu: i.moment_kNm, vu: i.shear_kN };
    return {
      'seismic.wall.thickness': criticalThickness(s, { lw, hw, ln: mm(i.ln_mm), rhoEnd: i.end_ratio, fc: i.fc_MPa, fy: i.fy_MPa, oneCurtain: false }).value * 1000,
      'seismic.wall.hinge': wallHinge(edition, lw, hw) * 1000, 'seismic.wall.critical-axis': criticalAxis(s, i.overstrength, lw) * 1000,
      'seismic.wall.hoops': wallAsh(s, { c: mm(i.axis_mm), lw, ratio: i.core_ratio, fc: i.fc_MPa, fyt: i.fyt_MPa }), 'seismic.wall.dynamic': wallDynamic(i.storeys),
      'seismic.wall.stress-most': wallShearMost(s, i.fc_MPa, { hinge: true, phi: i.overstrength }).value,
      'seismic.wall.vc-hinge': wallVc(s, web, true), 'seismic.wall.vc-elastic': wallVc(s, web, false),
    };
  },
  coupling: (_, i) => ({ 'seismic.coupling.diagonal': couplingDiagonal(i.shear_kN, i.fy_MPa, Math.sin((i.angle_deg * Math.PI) / 180)) }),
  pile: (_, i) => ({ 'seismic.pile.steel-least': pileRhoLeast(i.area_mm2 / 1e6, i.fy_MPa) }),
};

export function runInpres103(c: BankCase): Observed {
  const { rule, edition, frame } = c.inputs as unknown as { rule: string; edition: Edition103; frame: Frame103 };
  return RULES[rule](edition, c.inputs as unknown as Inputs, frame);
}
