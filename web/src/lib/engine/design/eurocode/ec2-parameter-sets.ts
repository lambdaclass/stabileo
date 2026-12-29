import { ec2ParamsOf } from '../../../code-profiles/adapters/ec2';
import { rcProfile } from '../../../code-profiles/registry';
import type { Ec2Params } from './ec2-params';

export const EC2_RECOMMENDED: Ec2Params = {
  code: 'en-1992-1-1',
  gammaC: 1.5, gammaS: 1.15,
  alphaCC: 1.0, alphaCCShear: 1.0, alphaCT: 1.0,
  crdc: 0.18 / 1.5, k1: 0.15, vminCoeff: 0.035,
  cotThetaMin: 1, cotThetaMax: 2.5, cotThetaMaxTension: 2.5,
  nu1Factor: 1, shearFckMax: 90,
  xuLimitLow: 0.45, xuLimitHigh: 0.35,
  beamMinFctm: 0.26, beamMinAbs: 0.0013, beamMaxRatio: 0.04,
  linkMinCoeff: 0.08, linkMaxSpacing: 0.75,
  colMinN: 0.1, colMinAbs: 0.002, colMaxRatio: 0.04,
  lambdaLimCoeff: 20,
  es: 200000,
};

export const EC2_UK: Ec2Params = { ...EC2_RECOMMENDED, code: 'bs-en-1992-1-1', alphaCC: 0.85, alphaCCShear: 1.0 };
export const EC2_ES = ec2ParamsOf(rcProfile('ce-anejo-19'));
export const EC2_IT = ec2ParamsOf(rcProfile('ntc-2018-concrete'));
