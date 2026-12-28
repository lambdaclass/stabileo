/** Starting depths of the floors with no rule of their own yet, and the shear a slab takes about its columns. */
import { param, RULES, type KnowledgeCode } from '../rules';
import { framedPanel, slabPanelThickness, type LineSpan } from '../rc-sizing';
import { CONCRETE_UNIT_WEIGHT, hollowCore, HOLLOW_CORE_DEPTHS } from '../../../model/building/slab-catalogue';
import { DEFAULT_RIBS } from '../../../model/building/slab-systems';
import { paramsOf, type BuiltSystem } from './catalogue';

export const GAMMA = CONCRETE_UNIT_WEIGHT;
const RIB = DEFAULT_RIBS;
/** From the face of a slab to the middle of its two layers of bars, m. */
const TO_BARS = 0.035;
/** Strength reduction in shear, and the factors of the combination the live load leads (ACI 318-19 21.2.1 and 5.3.1). */
const PHI_V = 0.75, FACTORS = { dead: 1.2, live: 1.6 };
/** What the moment a column takes from the slab adds to its shear, by position (EN 1992-1-1 6.4.3(6)). */
const UNBALANCED = { interior: 1.15, edge: 1.4, corner: 1.5 } as const;

export type Position = keyof typeof UNBALANCED;
export interface FloorDepth { depthM: number; /** Its own weight, kN/m². */ ownKnM2: number }

const upTo = (v: number, step: number) => Math.round(Math.ceil(v / step - 1e-9) * step * 1000) / 1000;
const byEnds = (p: Readonly<Record<string, number>>, ends: LineSpan['ends']) => (ends === 0 ? p.simpleDivisor! : ends === 1 ? p.oneEndDivisor! : p.continuousDivisor!);

/** Ribs and topping one way or both, over a square metre with no solid zones. */
export const ribbedKnM2 = (h: number, twoWay: boolean): number => GAMMA * (RIB.c + (h - RIB.c) * (twoWay ? 1 - (1 - RIB.rib / RIB.spacing) ** 2 : RIB.rib / RIB.spacing));

export const isEurocode = (code: KnowledgeCode): boolean => code === 'en-1992-1-1';

/** Under EN 1992 a panel is taken by its short span, which two-way action can only help. */
export function solidDepth(s: BuiltSystem, x: readonly LineSpan[], y: readonly LineSpan[], code: KnowledgeCode): FloorDepth | null {
  if (isEurocode(code)) {
    const p = paramsOf(s, code);
    const depthM = upTo(Math.max(p.minDepthM!, ...x.flatMap((a) => y.map((b) => (a.spanM <= b.spanM ? a.spanM / byEnds(p, a.ends) : b.spanM / byEnds(p, b.ends))))), p.stepM!);
    return { depthM, ownKnM2: GAMMA * depthM };
  }
  const all = x.flatMap((a) => y.map((b) => {
    const p = framedPanel(a.spanM, b.spanM, false);
    const cont = (s: LineSpan, spans: readonly LineSpan[]) => [spans.indexOf(s) > 0, spans.indexOf(s) < spans.length - 1] as const;
    const [x0, x1] = cont(a, x), [y0, y1] = cont(b, y);
    return slabPanelThickness({ ...p, continuous: { x0, x1, y0, y1 } }, { code }).thicknessM;
  }));
  if (all.some((t) => t === null)) return null;
  const depthM = Math.max(...all as number[]);
  return { depthM, ownKnM2: GAMMA * depthM };
}

export function joistDepth(s: BuiltSystem, along: readonly LineSpan[], code: KnowledgeCode): FloorDepth | null {
  const p = paramsOf(s, code), depthM = upTo(Math.max(p.minDepthM!, ...along.map((a) => a.spanM / byEnds(p, a.ends) + (p.barsM ?? 0))), p.stepM!);
  return (depthM - RIB.c) / RIB.rib > p.maxRibDepthRatio! + 1e-9 ? null : { depthM, ownKnM2: ribbedKnM2(depthM, false) };
}

/** The shallowest plank of the sheets for the span; its weight is its producer's kind, and the topping's is added to the dead load. */
export function plankDepth(s: BuiltSystem, along: readonly LineSpan[]): FloorDepth | null {
  const need = Math.max(...along.map((a) => a.spanM)) / s.params.maxSpanDepth!;
  const depthM = HOLLOW_CORE_DEPTHS.find((h) => h >= need - 1e-9);
  return depthM === undefined ? null : { depthM, ownKnM2: hollowCore(depthM).weight };
}

export interface ColumnShear { position: Position; sideM: number; tributaryM2: number }

/** Demand over capacity in shear about a square column, with no shear reinforcement: at d/2 with vc = 0.33 λs √f'c (ACI 318-19 22.6.5.2, 22.5.5.1.3), or at 2d and at its face by EN 1992-1-1. */
export function punchingRatio(c: ColumnShear, depthM: number, load: { dead: number; live: number }, fcMPa: number, code: KnowledgeCode): number {
  const d = depthM - TO_BARS;
  if (isEurocode(code)) return eurocodePunching(c, d, load, fcMPa);
  const across = c.sideM + d, short = c.sideM + d / 2;
  const [bo, inside] = c.position === 'interior' ? [4 * across, across ** 2] : c.position === 'edge' ? [2 * short + across, short * across] : [2 * short, short ** 2];
  const q = FACTORS.dead * load.dead + FACTORS.live * load.live;
  const size = Math.min(1, Math.sqrt(2 / (1 + 4 * d)));
  return (UNBALANCED[c.position] * q * (c.tributaryM2 - inside)) / (PHI_V * 0.33 * size * Math.sqrt(fcMPa) * 1000 * bo * d);
}

/** EN 1992-1-1: the factors of 6.10, the partial factor of concrete and half a percent of bars each way over the column. */
const EC = { dead: 1.35, live: 1.5, gammaC: 1.5, bars: 0.005 };
/** The sides of a column its perimeter runs along when its outer faces are flush with the slab's edge. */
const FACES = { interior: 4, edge: 3, corner: 2 } as const, QUARTERS = { interior: 4, edge: 2, corner: 1 } as const;

function eurocodePunching(c: ColumnShear, d: number, load: { dead: number; live: number }, fck: number): number {
  const faces = FACES[c.position], quarters = QUARTERS[c.position], r = 2 * d, side = c.sideM;
  const u1 = faces * side + (quarters * Math.PI * r) / 2, inside = side ** 2 + faces * side * r + (quarters * Math.PI * r ** 2) / 4;
  const u0 = c.position === 'interior' ? 4 * side : c.position === 'edge' ? Math.min(side + 3 * d, 3 * side) : Math.min(3 * d, 2 * side);
  const k = Math.min(2, 1 + Math.sqrt(0.2 / d)), shear = UNBALANCED[c.position] * (EC.dead * load.dead + EC.live * load.live);
  const vRdc = Math.max((0.18 / EC.gammaC) * k * Math.cbrt(100 * EC.bars * fck), 0.035 * k ** 1.5 * Math.sqrt(fck));
  const vMax = 0.4 * 0.6 * (1 - fck / 250) * (fck / EC.gammaC);
  return Math.max((shear * (c.tributaryM2 - inside)) / (1000 * vRdc * u1 * d), (shear * (c.tributaryM2 - side ** 2)) / (1000 * vMax * u0 * d));
}

/** The depths a beamless floor is tried at, from what its deflection asks for to the deepest its system goes. */
export function beamlessDepths(s: BuiltSystem, x: readonly LineSpan[], y: readonly LineSpan[], sideM: number, code: KnowledgeCode): FloorDepth[] {
  const p = paramsOf(s, code), waffle = s.slab === 'waffle';
  const least = Math.max(p.minDepthM!, ...[...x, ...y].map((a) => (p.divisor ? a.spanM / p.divisor : (a.spanM - sideM) / (a.ends === 2 ? p.innerDivisor! : p.edgeDivisor!))));
  const out: FloorDepth[] = [];
  for (let h = upTo(least, p.stepM!); h <= p.maxDepthM! + 1e-9; h = upTo(h + p.stepM!, p.stepM!)) {
    if (waffle && (h - RIB.c) / RIB.rib > p.maxRibDepthRatio! + 1e-9) break;
    out.push({ depthM: h, ownKnM2: waffle ? ribbedKnM2(h, true) + solidHeadsKnM2(h, x, y) : GAMMA * h });
  }
  return out;
}

/** What the solid heads add to a waffle, spread over the floor: a sixth of the span each way about every column. */
function solidHeadsKnM2(h: number, x: readonly LineSpan[], y: readonly LineSpan[]): number {
  const reach = (spans: readonly LineSpan[]) => spans.reduce((n, a) => n + a.spanM / 3, 0) / spans.reduce((n, a) => n + a.spanM, 0);
  return reach(x) * reach(y) * (GAMMA * h - ribbedKnM2(h, true));
}

export const concreteFc = (code: KnowledgeCode): number => param(RULES.rcColumnArea, 'fcMPa', code);
