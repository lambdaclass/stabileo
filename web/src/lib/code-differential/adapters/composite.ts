import { beamStrength, type BeamSpec } from '../../engine/codes/brazil/nbr8800/composite-beam';
import { hoggingMoment } from '../../engine/codes/brazil/nbr8800/composite-hogging';
import type { SteelShape } from '../../engine/design/materials/composite';
import type { BankCase, Observed } from '../compare';

interface CompositeInputs {
  shape: { h_mm: number; b_mm: number; tf_mm: number; tw_mm: number; fy_MPa: number };
  slab: { fck_MPa: number; width_mm: number; thickness_mm: number };
  studs?: { count: number; dia_mm: number; fu_MPa: number };
  bars?: { area_mm2: number; height_mm: number; dia_mm: number };
}

export function runComposite(c: BankCase): Observed {
  const { shape: p, slab, studs, bars } = c.inputs as unknown as CompositeInputs;
  const h = p.h_mm / 1e3, b = p.b_mm / 1e3, tf = p.tf_mm / 1e3, tw = p.tw_mm / 1e3, web = h - 2 * tf;
  const shape: SteelShape = {
    kind: 'I', h, b, tf, tw, fy: p.fy_MPa, a: 2 * b * tf + web * tw,
    iy: (b * h ** 3 - (b - tw) * web ** 3) / 12, iz: (2 * tf * b ** 3 + web * tw ** 3) / 12,
  };
  if (bars) return { 'composite.hogging.capacity': hoggingMoment(shape, { as: bars.area_mm2 / 1e6, d: bars.dia_mm / 1e3, y: bars.height_mm / 1e3, studs: 0 }).M };
  const spec: BeamSpec = {
    kind: 'beam', fc: slab.fck_MPa, bEff: slab.width_mm / 1e3, tc: slab.thickness_mm / 1e3,
    ...(studs ? { studs: { count: studs.count, d: studs.dia_mm / 1e3, fu: studs.fu_MPa } } : {}),
  };
  const r = beamStrength(shape, spec);
  return { 'composite.sagging.capacity': r.Mrd, 'composite.interaction': r.eta };
}
