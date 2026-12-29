/** SAF 2.1's header units (saf.guide, annex "Units"), as factors to Stabileo's SI: m, kN, MPa, kN/m³. */
export interface SafUnits {
  length: number;
  small: number;
  modulus: number;
  mass: number;
  force: number;
  line: number;
  area: number;
  stiffness: number;
  rotational: number;
  imperial: boolean;
}

const G = 9.80665;

export const METRIC: SafUnits = {
  length: 1, small: 0.001, modulus: 1, mass: G / 1000, force: 1, line: 1, area: 1,
  stiffness: 1000, rotational: 1000, imperial: false,
};

const FT = 0.3048, IN = 0.0254, KIP = 4.4482216;

export const IMPERIAL: SafUnits = {
  length: FT, small: IN, modulus: 6.894757, mass: (0.45359237 / FT ** 3) * (G / 1000), force: KIP,
  line: KIP / FT, area: KIP / FT ** 2, stiffness: KIP / FT, rotational: (KIP * FT * 180) / Math.PI, imperial: true,
};
