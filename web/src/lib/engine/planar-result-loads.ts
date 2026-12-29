import type { SelfWeightLoad } from './analysis-settings';
import type { AnalysisResults } from './types';

interface LoadBasis {
  weights: readonly SelfWeightLoad[];
  factors?: ReadonlyMap<number, number>;
}

const basis = Symbol('planarResultLoads');

export function planarLoadBasis(result: AnalysisResults): LoadBasis | undefined {
  return (result as AnalysisResults & { [basis]?: LoadBasis })[basis];
}

export function withPlanarLoads(result: AnalysisResults, loads: LoadBasis | undefined): AnalysisResults {
  if (loads) Object.defineProperty(result, basis, { value: loads, configurable: true });
  return result;
}
