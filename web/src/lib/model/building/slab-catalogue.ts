/**
 * Generic precast and composite floors, for a slab's type to do something in the analysis and in the
 * drawing when the producer's sheet is not at hand. Every value can be replaced by the producer's.
 *
 * Hollow-core planks, 1.20 m wide unless the slab says another width: self-weight per depth as the median of producers' sheets and the
 * PCI Design Handbook tables (Hanson A150/A200/A300; Quinn 200/400; Tatu 160–300; PCI-DH 2017, 8 in
 * and 12 in sections), and a second moment of area of 0.8 of the solid slab of the same depth, as
 * those PCI tables give for 8 in and 12 in units (0.76–0.86). The cores are sized so the plank weighs
 * what its sheet says.
 *
 * Composite decks: «60» is ArcelorMittal Cofraplus 60 (58 mm ribs, 1035 mm cover in five ribs, so a
 * 207 mm pitch; 0.75 mm sheet, 8.5 daN/m²); «2×12» and «3×12» are the Steel Deck Institute's
 * nominal 2 in and 3 in floor decks at 12 in pitch. The slab's stiffness is the concrete's alone,
 * ribs and topping, which leaves the sheet's share out, on the safe side for deflections.
 */

export const CONCRETE_UNIT_WEIGHT = 25;

export interface HollowCore { depth: number; weight: number; inertiaRatio: number; width: number; cores: number; diameter: number }

const HOLLOW_CORE_WEIGHT: ReadonlyArray<[number, number]> = [[0.15, 2.5], [0.2, 2.8], [0.265, 3.4], [0.3, 3.8], [0.4, 5.0]];
export const HOLLOW_CORE_DEPTHS = HOLLOW_CORE_WEIGHT.map(([h]) => h);

export const HOLLOW_CORE_WIDTH = 1.2;

/** A plank of depth `h` and width `width`, m: its weight interpolated between the sheets' depths, and cores that give it. */
export function hollowCore(h: number, weightOverride?: number, width = HOLLOW_CORE_WIDTH): HollowCore {
  const t = HOLLOW_CORE_WEIGHT;
  let w = t[t.length - 1]![1];
  if (h <= t[0]![0]) w = t[0]![1] * h / t[0]![0];
  else for (let i = 0; i + 1 < t.length; i++) { const [h0, w0] = t[i]!, [h1, w1] = t[i + 1]!; if (h <= h1) { w = w0 + (w1 - w0) * (h - h0) / (h1 - h0); break; } }
  const weight = weightOverride ?? w;
  const cores = Math.max(1, Math.round(((h <= 0.2 ? 6 : h <= 0.3 ? 5 : 4) * width) / HOLLOW_CORE_WIDTH));
  const voidArea = Math.max(0, (1 - weight / (CONCRETE_UNIT_WEIGHT * h)) * h * width);
  const diameter = Math.min(0.85 * h, Math.sqrt((4 * voidArea) / (cores * Math.PI)));
  return { depth: h, weight, inertiaRatio: 0.8, width, cores, diameter };
}

export interface Deck { key: string; height: number; pitch: number; bottom: number; top: number; sheetWeight: number }

export const DECKS: readonly Deck[] = [
  { key: '60', height: 0.058, pitch: 0.207, bottom: 0.062, top: 0.101, sheetWeight: 0.085 },
  { key: '2x12', height: 0.051, pitch: 0.305, bottom: 0.121, top: 0.184, sheetWeight: 0.1 },
  { key: '3x12', height: 0.076, pitch: 0.305, bottom: 0.121, top: 0.184, sheetWeight: 0.11 },
];

export const deckOf = (key: string | undefined): Deck => DECKS.find((d) => d.key === key) ?? DECKS[0]!;

/** A composite slab's concrete per metre of width, `total` deep over the deck: its area, and the depth of solid slab as stiff. */
export function compositeConcrete(d: Deck, total: number): { area: number; equivalent: number } {
  const hc = Math.max(0.01, total - d.height);
  const ribArea = d.height * (d.top + d.bottom) / 2;
  const perPitch = [
    { a: d.pitch * hc, y: d.height + hc / 2, i: (d.pitch * hc ** 3) / 12 },
    { a: ribArea, y: d.height * (d.bottom + 2 * d.top) / (3 * (d.bottom + d.top)), i: (d.height ** 3 * (d.bottom ** 2 + 4 * d.bottom * d.top + d.top ** 2)) / (36 * (d.bottom + d.top)) },
  ];
  const A = perPitch.reduce((s, p) => s + p.a, 0);
  const yc = perPitch.reduce((s, p) => s + p.a * p.y, 0) / A;
  const I = perPitch.reduce((s, p) => s + p.i + p.a * (p.y - yc) ** 2, 0);
  return { area: A / d.pitch, equivalent: Math.cbrt((12 * I) / d.pitch) };
}
