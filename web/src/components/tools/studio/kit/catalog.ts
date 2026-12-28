export type CodeId = 'cirsoc301' | 'aisc360' | 'ec3';
export const CODES: readonly CodeId[] = ['cirsoc301', 'aisc360', 'ec3'];
export const CODE_NAMES: Record<CodeId, string> = { cirsoc301: 'CIRSOC 301', aisc360: 'AISC 360', ec3: 'Eurocode 3' };

export type Form = 'round' | 'square' | 'beam';

/** Name, depth, width and wall or flange (mm), area (cm²), strong-axis inertia (cm⁴), mass (kg/m), and the web of an I (mm). */
export type CatalogRow = [name: string, h: number, b: number, t: number, a: number, i: number, mass: number, web?: number];
export type CatalogFile = Record<CodeId, Record<Form, CatalogRow[]>>;

/** A steel section in m, m², m⁴ and kg/m. */
export type Section = { name: string; form: Form; h: number; b: number; t: number; a: number; i: number; r: number; w: number; mass: number; web: number };

export type Steel = { grade: string; fy: number; fu: number; e: number };

export const STEEL: Record<CodeId, Record<Form, Steel>> = {
  cirsoc301: {
    round: { grade: 'F-24', fy: 240, fu: 370, e: 200000 },
    square: { grade: 'F-24', fy: 240, fu: 370, e: 200000 },
    beam: { grade: 'F-24', fy: 240, fu: 370, e: 200000 },
  },
  aisc360: {
    round: { grade: 'A500 Gr. C', fy: 317, fu: 427, e: 200000 },
    square: { grade: 'A500 Gr. C', fy: 345, fu: 427, e: 200000 },
    beam: { grade: 'A992', fy: 345, fu: 450, e: 200000 },
  },
  ec3: {
    round: { grade: 'S235', fy: 235, fu: 360, e: 210000 },
    square: { grade: 'S235', fy: 235, fu: 360, e: 210000 },
    beam: { grade: 'S235', fy: 235, fu: 360, e: 210000 },
  },
};

/** Factored gravity combinations as [dead, live]; the first is the one that governs with live load. */
export const FACTORS: Record<CodeId, readonly (readonly [number, number])[]> = {
  cirsoc301: [[1.2, 1.6], [1.4, 0]],
  aisc360: [[1.2, 1.6], [1.4, 0]],
  ec3: [[1.35, 1.5]],
};

/** `1.2 D + 1.6 L` */
export const combinationName = (factors: readonly [number, number]) => factors.flatMap((f, k) => (f ? [`${f} ${'DL'[k]}`] : [])).join(' + ');

const EUROCODE = new Set(['ES', 'FR', 'DE', 'IT', 'PT', 'NL', 'BE', 'PL', 'HU', 'AT', 'GB', 'IE', 'TR', 'RU', 'CH', 'CZ', 'SK', 'RO', 'BG', 'GR', 'SE', 'DK', 'FI', 'NO', 'HR', 'SI', 'EE', 'LV', 'LT', 'LU']);

/** The steel code whose method and sections the reader's country is closest to. */
export function codeOfCountry(country: string): CodeId {
  if (country === 'AR') return 'cirsoc301';
  return EUROCODE.has(country) ? 'ec3' : 'aisc360';
}

export function sectionOf([name, h, b, t, a, i, mass, web = t]: CatalogRow, form: Form): Section {
  const A = a * 1e-4, I = i * 1e-8, H = h / 1000;
  return { name, form, h: H, b: b / 1000, t: t / 1000, a: A, i: I, r: Math.sqrt(I / A), w: I / (H / 2), mass, web: web / 1000 };
}

let file: Promise<CatalogFile> | null = null;
export async function loadSections(code: CodeId, form: Form): Promise<Section[]> {
  file ??= import('./catalog.json').then(m => m.default as unknown as CatalogFile, error => { file = null; throw error; });
  return (await file)[code][form].map(row => sectionOf(row, form));
}

/** A section's name without the catalogue it comes from. */
export const shortName = (s: Pick<Section, 'name'>) => s.name.replace(/^(AISC|CF) /, '');
