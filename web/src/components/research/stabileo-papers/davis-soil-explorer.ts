import type { PaperLocale } from './types';

const DEG = Math.PI / 180;

export const FRICTION_DEG = Math.atan(3 / 4) / DEG;
export const DIP_DEG = Math.atan(5 / 12) / DEG;
export const TRUE_LOAD = 31 / 15;
export const ASSOCIATIVE_LOAD = 131 / 51;
export const DAVIS_CASES = [0, Math.atan(7 / 24) / DEG, DIP_DEG] as const;

export function associativeLoad(mu: number): number {
  return 1 + (5 * (12 * mu - 5)) / (12 + 10 * mu - 12 * mu * mu);
}

export function davisFriction(psiDeg: number): number {
  const psi = psiDeg * DEG;
  return (3 * Math.cos(psi)) / (5 - 3 * Math.sin(psi));
}

export function davisLoad(psiDeg: number): number {
  return associativeLoad(davisFriction(psiDeg));
}

export const UNSAFE_FROM_DEG = (() => {
  let lo = 0;
  let hi = DIP_DEG;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (davisLoad(mid) < TRUE_LOAD) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
})();

export function trueLoad(psiDeg: number): number {
  return psiDeg <= DIP_DEG + 1e-9 ? TRUE_LOAD : ASSOCIATIVE_LOAD;
}

export function davisReadout(psiDeg: number) {
  const davis = davisLoad(psiDeg);
  const real = trueLoad(psiDeg);
  const belowDip = psiDeg <= DIP_DEG + 1e-9;
  return {
    davis,
    real,
    belowDip,
    davisGap: (davis / real - 1) * 100,
    associativeGap: (ASSOCIATIVE_LOAD / real - 1) * 100,
    unsafe: davis > real + 1e-12,
  };
}

export type DavisStrings = {
  label: string;
  psi: string;
  presets: string;
  xAxis: string;
  yAxis: string;
  davis: string;
  real: string;
  realComputed: string;
  associative: string;
  unsafeBand: string;
  davisLoad: string;
  realLoad: string;
  davisGap: string;
  associativeGap: string;
  unsafe: string;
  safe: string;
  certified: string;
  computed: string;
  dip: string;
  note: string;
};

export const davisStrings: Record<PaperLocale, DavisStrings> = {
  en: {
    label: 'Collapse load multiplier of the two-block slope against the dilation angle: true load, Davis’s 1968 reduction and associative plasticity',
    psi: 'Dilation angle ψ',
    presets: 'Jump to',
    xAxis: 'Dilation angle ψ (degrees); friction angle φ = 36.87°',
    yAxis: 'Collapse load λ',
    davis: 'Davis (1968) reduced strength',
    real: 'True non-associative load (certified)',
    realComputed: 'True load above the dip (solver sweep)',
    associative: 'Associative plasticity, ψ = φ',
    unsafeBand: 'Davis unsafe',
    davisLoad: 'Davis load',
    realLoad: 'True load',
    davisGap: 'Davis against the true load',
    associativeGap: 'Associative against the true load',
    unsafe: 'Davis is unsafe here: it promises more load than the slope can carry',
    safe: 'Davis is on the safe side here',
    certified: '31/15: certified at 0° and 16.26°; Lean proves it is never higher up to the dip',
    computed: '131/51 above the dip: computed by the solver sweep, not certified',
    dip: 'seam dip',
    note: 'Two rigid blocks on a rock seam dipping at 22.62°, friction angle 36.87°, no cohesion. Davis’s curve uses the closed form proved in Lean for this assembly.',
  },
  es: {
    label: 'Multiplicador de la carga de colapso del talud de dos bloques contra el ángulo de dilatancia: carga real, reducción de Davis de 1968 y plasticidad asociada',
    psi: 'Ángulo de dilatancia ψ',
    presets: 'Ir a',
    xAxis: 'Ángulo de dilatancia ψ (grados); ángulo de fricción φ = 36,87°',
    yAxis: 'Carga de colapso λ',
    davis: 'Resistencia reducida de Davis (1968)',
    real: 'Carga real no asociada (certificada)',
    realComputed: 'Carga real por encima del buzamiento (barrido del solver)',
    associative: 'Plasticidad asociada, ψ = φ',
    unsafeBand: 'Davis inseguro',
    davisLoad: 'Carga de Davis',
    realLoad: 'Carga real',
    davisGap: 'Davis respecto de la carga real',
    associativeGap: 'Asociada respecto de la carga real',
    unsafe: 'Acá Davis es inseguro: promete más carga de la que el talud resiste',
    safe: 'Acá Davis queda del lado seguro',
    certified: '31/15: certificada en 0° y en 16,26°; Lean demuestra que nunca es mayor hasta el buzamiento',
    computed: '131/51 por encima del buzamiento: calculada con el barrido del solver, sin certificar',
    dip: 'buzamiento',
    note: 'Dos bloques rígidos sobre una veta de roca que buza 22,62°, ángulo de fricción 36,87°, sin cohesión. La curva de Davis usa la forma cerrada demostrada en Lean para este conjunto.',
  },
  pt: {
    label: 'Multiplicador da carga de colapso do talude de dois blocos contra o ângulo de dilatância: carga real, redução de Davis de 1968 e plasticidade associada',
    psi: 'Ângulo de dilatância ψ',
    presets: 'Ir para',
    xAxis: 'Ângulo de dilatância ψ (graus); ângulo de atrito φ = 36,87°',
    yAxis: 'Carga de colapso λ',
    davis: 'Resistência reduzida de Davis (1968)',
    real: 'Carga real não associada (certificada)',
    realComputed: 'Carga real acima do mergulho (varredura do solver)',
    associative: 'Plasticidade associada, ψ = φ',
    unsafeBand: 'Davis inseguro',
    davisLoad: 'Carga de Davis',
    realLoad: 'Carga real',
    davisGap: 'Davis em relação à carga real',
    associativeGap: 'Associada em relação à carga real',
    unsafe: 'Aqui Davis é inseguro: promete mais carga do que o talude suporta',
    safe: 'Aqui Davis fica do lado seguro',
    certified: '31/15: certificada em 0° e em 16,26°; o Lean prova que nunca é maior até o mergulho',
    computed: '131/51 acima do mergulho: calculada pela varredura do solver, sem certificado',
    dip: 'mergulho',
    note: 'Dois blocos rígidos sobre um veio de rocha com mergulho de 22,62°, ângulo de atrito 36,87°, sem coesão. A curva de Davis usa a forma fechada provada em Lean para este conjunto.',
  },
};
