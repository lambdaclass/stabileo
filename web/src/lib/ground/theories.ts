/**
 * The bearing capacity of a footing by the classical closed forms, to set beside the finite
 * element answer: q_ult = c·Nc·sc·dc + q·Nq·sq·dq + ½·γ·B·Nγ·sγ·dγ, with each author's factors.
 * They take the ground as one soil, that of the founding level, and the load as vertical.
 *
 * References: Terzaghi, «Theoretical Soil Mechanics» (1943); Meyerhof, «Some recent research on
 * the bearing capacity of foundations», Can. Geotech. J. 1 (1963); Brinch Hansen, «A revised and
 * extended formula for bearing capacity», Danish Geotech. Inst. Bull. 28 (1970); Vesić, «Analysis
 * of ultimate loads of shallow foundations», J. Soil Mech. Found. Div. ASCE 99 (1973).
 */
import type { FootingLoad, FootingStudy, GroundLayer } from './study';

export type BearingTheory = 'terzaghi' | 'meyerhof' | 'hansen' | 'vesic';
export const BEARING_THEORIES: readonly BearingTheory[] = ['terzaghi', 'meyerhof', 'hansen', 'vesic'];

export interface BearingGround {
  cohesion: number;
  /** Degrees. */
  friction: number;
  /** Weight of the ground below the footing, less that of water where it is under it. */
  unitWeight: number;
  /** Vertical pressure of the ground beside the footing at its founding level. */
  overburden: number;
}

export interface BearingFooting { width: number; depth: number; round: boolean }

const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** Nc, Nq and Nγ of a theory at a friction angle. Terzaghi's Nγ has no closed form: Coduto's fit to his values is used. */
export function bearingFactors(theory: BearingTheory, friction: number): [number, number, number] {
  const phi = rad(friction);
  const tan = Math.tan(phi);
  if (theory === 'terzaghi') {
    const nq = Math.exp(2 * (0.75 * Math.PI - phi / 2) * tan) / (2 * Math.cos(Math.PI / 4 + phi / 2) ** 2);
    return [friction > 0 ? (nq - 1) / tan : 1.5 * Math.PI + 1, nq, friction > 0 ? (2 * (nq + 1) * tan) / (1 + 0.4 * Math.sin(4 * phi)) : 0];
  }
  const nq = Math.exp(Math.PI * tan) * Math.tan(Math.PI / 4 + phi / 2) ** 2;
  const nc = friction > 0 ? (nq - 1) / tan : 2 + Math.PI;
  const ngamma = theory === 'meyerhof' ? (nq - 1) * Math.tan(1.4 * phi) : theory === 'hansen' ? 1.5 * (nq - 1) * tan : 2 * (nq + 1) * tan;
  return [nc, nq, ngamma];
}

/** The pressure at which the ground fails under the footing, by one theory. */
export function ultimatePressure(theory: BearingTheory, ground: BearingGround, footing: BearingFooting): number {
  const [nc, nq, ngamma] = bearingFactors(theory, ground.friction);
  const phi = rad(ground.friction);
  const aspect = footing.round ? 1 : 0;
  const embed = footing.depth / footing.width;
  let shape: [number, number, number];
  let depth: [number, number, number] = [1, 1, 1];
  if (theory === 'terzaghi') {
    shape = footing.round ? [1.3, 1, 0.6] : [1, 1, 1];
  } else if (theory === 'meyerhof') {
    const kp = Math.tan(Math.PI / 4 + phi / 2) ** 2;
    const other = ground.friction > 10 ? 0.1 : 0;
    shape = [1 + 0.2 * kp * aspect, 1 + other * kp * aspect, 1 + other * kp * aspect];
    depth = [1 + 0.2 * Math.sqrt(kp) * embed, 1 + other * Math.sqrt(kp) * embed, 1 + other * Math.sqrt(kp) * embed];
  } else {
    const k = embed <= 1 ? embed : Math.atan(embed);
    shape = [1 + (nq / nc) * aspect, 1 + aspect * (theory === 'hansen' ? Math.sin(phi) : Math.tan(phi)), 1 - 0.4 * aspect];
    depth = [1 + 0.4 * k, 1 + 2 * Math.tan(phi) * (1 - Math.sin(phi)) ** 2 * k, 1];
  }
  return ground.cohesion * nc * shape[0] * depth[0] + ground.overburden * nq * shape[1] * depth[1] + 0.5 * ground.unitWeight * footing.width * ngamma * shape[2] * depth[2];
}

/** The layer a depth falls in, and the vertical pressures of the ground there: total and effective. */
export function groundAt(study: FootingStudy): { layer: GroundLayer; total: number; effective: number; submerged: boolean } {
  const water = study.waterDepth;
  let [top, total, layer] = [0, 0, study.layers[0]!];
  for (let k = 0; k < study.layers.length; k++) {
    layer = study.layers[k]!;
    const bottom = k === study.layers.length - 1 ? Infinity : top + layer.thickness;
    const reach = Math.min(bottom, study.depth);
    if (reach > top) {
      const wet = water === null ? 0 : Math.max(0, reach - Math.max(top, water));
      total += wet * (layer.saturatedUnitWeight ?? layer.unitWeight) + (reach - top - wet) * layer.unitWeight;
    }
    if (study.depth < bottom) break;
    top = bottom;
  }
  const pore = water === null ? 0 : Math.max(0, study.depth - water) * 9.81;
  return { layer, total, effective: total - pore, submerged: water !== null && water <= study.depth };
}

export interface BearingEstimate {
  theory: BearingTheory;
  /** Pressure at failure on the founding level, all included. */
  ultimate: number;
  /** Multiple of the combination's forces at which that pressure is reached. */
  loadFactor: number;
}

/**
 * The closed forms for one combination: the footing bears over the width its moment leaves
 * (B − 2e, Meyerhof's), and what is left of the capacity above the pressure of the ground beside
 * it is what the forces can use. Nothing when the load falls outside the footing.
 */
export function bearingEstimates(study: FootingStudy, load: FootingLoad): BearingEstimate[] {
  const at = groundAt(study);
  const round = study.shape === 'circular';
  const eccentricity = round || load.n === 0 ? 0 : Math.abs(load.m / load.n);
  const width = study.width - 2 * eccentricity;
  if (!(width > 0) || !(load.n > 0)) return [];
  const undrained = at.layer.theory === 'undrainedClay';
  const ground: BearingGround = {
    cohesion: at.layer.cohesion,
    friction: undrained ? 0 : at.layer.friction,
    unitWeight: (at.submerged && !undrained ? (at.layer.saturatedUnitWeight ?? at.layer.unitWeight) - 9.81 : at.layer.unitWeight),
    overburden: undrained ? at.total : at.effective,
  };
  const area = round ? (Math.PI * study.width ** 2) / 4 : width * study.length;
  const applied = load.n / area;
  return BEARING_THEORIES.map((theory) => {
    const ultimate = ultimatePressure(theory, ground, { width, depth: study.depth, round });
    return { theory, ultimate, loadFactor: (ultimate - ground.overburden) / applied };
  });
}
