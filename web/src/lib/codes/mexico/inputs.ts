import type { LoadPlanInput } from '../../engine/loads/load-plan';

export const MX_ADAPTER = {
  basis: 'ntc23-basis', loads: 'ntc23-loads', wind: 'ntc23-wind', snow: 'ntc23-hail', seismic: 'ntc23-seismic',
} as const;

export interface Axes { x: boolean; y: boolean }

export type Group = 'A' | 'B' | 'temporary';
export interface NtcBasisInput { group?: Group }
export const BASIS_DEFAULTS = { group: 'B' as Group };

export type Roughness = 'R1' | 'R2' | 'R3' | 'R4';
export type Topography = 'T1' | 'T2' | 'T3' | 'T4' | 'T5a' | 'T5b';
export interface NtcWindInput { vr?: number; roughness?: Roughness; topography?: Topography; directions?: Axes }
export const WIND_DEFAULTS = { roughness: 'R3' as Roughness, topography: 'T3' as Topography };

export type SeismicZone = 'A' | 'B' | 'C';
export type Material = 'concreteSteel' | 'masonry' | 'wood';
export type Redundancy = 0.8 | 1 | 1.25;
export interface NtcSeismicInput {
  zone?: SeismicZone; a0?: number; c?: number; ta?: number; tb?: number; k?: number;
  q?: number; material?: Material; k1?: Redundancy; irregular?: boolean; directions?: Axes;
}
export const SEISMIC_DEFAULTS = { q: 2, material: 'concreteSteel' as Material, k1: 1 as Redundancy };

export function codeInput<T>(input: Pick<LoadPlanInput, 'codeInputs'>, adapterId: string): T {
  return ((input.codeInputs?.[adapterId] as T | undefined) ?? {}) as T;
}

export function groupOf(input?: Pick<LoadPlanInput, 'codeInputs'>): Group {
  return (input ? codeInput<NtcBasisInput>(input, MX_ADAPTER.basis).group : undefined) ?? BASIS_DEFAULTS.group;
}
