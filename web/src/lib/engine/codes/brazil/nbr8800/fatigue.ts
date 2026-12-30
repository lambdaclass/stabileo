/** Fatigue by NBR 8800:2024 Annex H: the admissible stress range of each detail of Table H.1 for a number of cycles. MPa, mm. */
export type FatigueCategory = 'A' | 'B' | "B'" | 'C' | 'D' | 'E' | "E'" | 'F' | 'G' | "C'" | "C''";

interface Constants { Cf: number; threshold: number }
/** Cf and σTH of Table H.1. */
export const CATEGORIES: Readonly<Record<Exclude<FatigueCategory, "C'" | "C''">, Constants>> = {
  A: { Cf: 250e8, threshold: 165 }, B: { Cf: 120e8, threshold: 110 }, "B'": { Cf: 61e8, threshold: 83 }, C: { Cf: 44e8, threshold: 69 },
  D: { Cf: 22e8, threshold: 48 }, E: { Cf: 11e8, threshold: 31 }, "E'": { Cf: 3.9e8, threshold: 18 }, F: { Cf: 160e10, threshold: 55 }, G: { Cf: 3.9e8, threshold: 48 },
};

/** H.2.6: fewer cycles need no check. */
export const FEWEST_CYCLES = 20000;

/** A tension plate welded across its end (H.4-c): its thickness, the leg of the fillets and, with partial penetration, the unwelded face of the root. */
export interface CrossWeld { tp: number; w: number; root?: number }

/** RPJP or RFIL of H.4-c. */
export function weldReduction({ tp, w, root }: CrossWeld): number {
  const k = root === undefined ? 0.103 + 1.24 * w / tp : 1.12 - 1.01 * root / tp + 1.24 * w / tp;
  return Math.min(1, Math.max(0, k) / tp ** 0.167);
}

const life = (n: number) => (14.4e11 / n) ** 0.333;

/** σSR of H.4 and H.5. */
export function admissibleRange(category: FatigueCategory, cycles: number, weld?: CrossWeld): number {
  if (category === "C'" || category === "C''") {
    const toe = Math.max(life(cycles), CATEGORIES.C.threshold), R = weld ? weldReduction(weld) : 0;
    return R >= 1 ? toe : Math.min(toe, R * life(cycles));
  }
  const { Cf, threshold } = CATEGORIES[category];
  return Math.max(category === 'F' ? (11e4 * Cf / cycles) ** 0.167 : (329 * Cf / cycles) ** 0.333, threshold);
}

/** The effective net area of a threaded part, H.5-b, mm². */
export const threadArea = (db: number, pitch: number): number => Math.PI / 4 * (db - 0.9382 * pitch) ** 2;

export interface FatigueDetail { case: string; category: FatigueCategory; choice?: string }
/** Table H.1, one entry for each category a case can take; `choice` names the condition. */
export const FATIGUE_DETAILS: readonly FatigueDetail[] = [
  { case: '1.1', category: 'A' }, { case: '1.2', category: 'B' }, { case: '1.3', category: 'C', choice: 'ground' }, { case: '1.3', category: "E'", choice: 'asCut' },
  { case: '1.4', category: 'C', choice: 'ground' }, { case: '1.4', category: "E'", choice: 'asCut' }, { case: '1.5', category: 'C', choice: 'pretensioned' }, { case: '1.5', category: 'D', choice: 'open' },
  { case: '2.1', category: 'B' }, { case: '2.2', category: 'B' }, { case: '2.3', category: 'C' }, { case: '2.4', category: 'E' },
  { case: '3.1', category: 'B' }, { case: '3.2', category: "B'" }, { case: '3.3', category: 'D', choice: 'ground' }, { case: '3.3', category: "E'", choice: 'asCut' }, { case: '3.4', category: 'E' },
  { case: '3.5', category: 'E', choice: 'tf≤20' }, { case: '3.5', category: "E'", choice: 'tf>20' }, { case: '3.6', category: 'E', choice: 'tf≤20' }, { case: '3.6', category: "E'", choice: 'tf>20' }, { case: '3.7', category: "E'" },
  { case: '4.1', category: 'E', choice: 't≤12.7' }, { case: '4.1', category: "E'", choice: 't>12.7' },
  { case: '5.1', category: 'B' }, { case: '5.2', category: 'B' }, { case: '5.3', category: 'B' }, { case: '5.4', category: 'C' }, { case: '5.5', category: 'D', choice: 'tackInside' }, { case: '5.5', category: 'E', choice: 'tackOutside' },
  { case: '5.6', category: "C'" }, { case: '5.7', category: "C''" }, { case: '5.8', category: 'C' },
  { case: '6.1', category: 'B', choice: 'R≥600' }, { case: '6.1', category: 'C', choice: 'R≥150' }, { case: '6.1', category: 'D', choice: 'R≥50' }, { case: '6.1', category: 'E', choice: 'R<50' },
  { case: '6.2', category: 'B', choice: 'flush, R≥600' }, { case: '6.2', category: 'C', choice: 'flush, R≥150' }, { case: '6.2', category: 'D', choice: 'flush, R≥50' }, { case: '6.2', category: 'E', choice: 'flush, R<50' },
  { case: '6.2', category: 'C', choice: 'R≥150' }, { case: '6.2', category: 'D', choice: 'R≥50' }, { case: '6.2', category: 'E', choice: 'R<50' }, { case: '6.3', category: 'D', choice: 'flush, R>50' }, { case: '6.3', category: 'E', choice: 'R≤50' },
  { case: '6.4', category: 'D', choice: 'R>50' }, { case: '6.4', category: 'E', choice: 'R≤50' },
  { case: '7.1', category: 'C', choice: 'a<50' }, { case: '7.1', category: 'D', choice: 'a≤12b' }, { case: '7.1', category: 'E', choice: 'a>12b' }, { case: '7.1', category: "E'", choice: 'b>20' },
  { case: '7.2', category: 'D', choice: 'R>50' }, { case: '7.2', category: 'E', choice: 'R≤50' },
  { case: '8.1', category: 'C' }, { case: '8.2', category: 'F' }, { case: '8.3', category: 'E' }, { case: '8.4', category: 'F' }, { case: '8.5', category: 'G' },
];
