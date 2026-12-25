import { generateSectionName, type ShapeType } from './section-shapes';

/** The concrete sections offered ready-made: sizes built everywhere, of no country's code. */
export interface CommonConcreteSection { shapeType: ShapeType; params: Record<string, number> }

const cm = (v: number) => v / 100;
const SQUARES = [20, 25, 30, 35, 40, 45, 50, 60, 70, 80];
const RECTS: ReadonlyArray<readonly [b: number, h: number]> = [
  [20, 30], [20, 40], [20, 50], [20, 60], [25, 40], [25, 50], [25, 60], [30, 40], [30, 50], [30, 60], [30, 70], [40, 60], [40, 70], [40, 80], [50, 80], [50, 100],
];
const CIRCLES = [30, 40, 50, 60, 80, 100];

export const COMMON_CONCRETE_SECTIONS: readonly CommonConcreteSection[] = [
  ...SQUARES.map((a) => ({ shapeType: 'concrete-square' as const, params: { a: cm(a) } })),
  ...RECTS.map(([b, h]) => ({ shapeType: 'concrete-rect' as const, params: { b: cm(b), h: cm(h) } })),
  ...CIRCLES.map((d) => ({ shapeType: 'concrete-circular' as const, params: { d: cm(d) } })),
];

export const commonOfShape = (shapeType: ShapeType): CommonConcreteSection[] => COMMON_CONCRETE_SECTIONS.filter((s) => s.shapeType === shapeType);
export const commonLabel = ({ params }: CommonConcreteSection): string =>
  (params.d !== undefined ? `⌀${Math.round(params.d * 100)}` : `${Math.round((params.b ?? params.a)! * 100)}×${Math.round((params.h ?? params.a)! * 100)}`);

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/×/g, 'x').replace(/(\d),(\d)/g, '$1.$2');
const CONCRETE_WORD = /\b(h\.? ?a\b\.?|ha|c\.? ?a\b\.?|r\.? ?c\b\.?|rcc|b\.? ?a\b\.?|stb|hormigon|concreto|concrete|(?:stahl)?beton\w*|calcestruzzo|cemento|betao)/;
const CIRCLE_WORD = /⌀|ø|\b(circ\w*|round|redond\w*|rund\w*|diam\w*)/;
const SQUARE_WORD = /\b(cuad\w*|quad\w*|square|carre\w*)/;
const PAIR = /(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\s*(mm|cm|m)?\b/;
const SIDE = /(?<![\w/.-])(\d+(?:\.\d+)?)()\s*(mm|cm|m)\b/;
const BARE_SIDE = /(?<![\w/.-])(\d+(?:\.\d+)?)()()(?![\w/.])/;

/** The size a concrete section's name states, "H.A. Cuad 30 cm" or "Concrete 300x500 mm": cm unless it says so, mm from 150 up. A lone number is a grade, "HA 25", unless a unit or a shape says it is a side. */
export function concreteSectionNamed(name: string): CommonConcreteSection | null {
  const s = fold(name);
  const exact = COMMON_CONCRETE_SECTIONS.find((c) => fold(generateSectionName(c.shapeType, c.params)) === s);
  if (exact) return exact;
  if (!CONCRETE_WORD.test(s)) return null;
  const size = PAIR.exec(s) ?? SIDE.exec(s) ?? (CIRCLE_WORD.test(s) || SQUARE_WORD.test(s) ? BARE_SIDE.exec(s) : null);
  if (!size) return null;
  const first = Number(size[1]), second = size[2] ? Number(size[2]) : undefined;
  const unit = (size[3] || undefined) ?? (Math.max(first, second ?? 0) >= 150 ? 'mm' : 'cm');
  const toM = (v: number) => (unit === 'm' ? v : unit === 'mm' ? v / 1000 : v / 100);
  const [a, b] = [toM(first), second === undefined ? undefined : toM(second)];
  if (!(a >= 0.05 && a <= 5) || (b !== undefined && !(b >= 0.05 && b <= 5))) return null;
  if (CIRCLE_WORD.test(s)) return { shapeType: 'concrete-circular', params: { d: a } };
  return b === undefined || b === a ? { shapeType: 'concrete-square', params: { a } } : { shapeType: 'concrete-rect', params: { b: a, h: b } };
}
