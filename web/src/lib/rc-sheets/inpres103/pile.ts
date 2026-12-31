import { clauses103, type Settings103 } from '../../codes/inpres103/basis';
import { CORE_RATIO_MOST, alpha1, columnHingeLength, columnHoops103, columnRho, hoopRule, rhoSpiral, type HoopRule103 } from '../../codes/inpres103/column';
import { pileNormalZone, pileRestHoops, pileRhoLeast } from '../../codes/inpres103/foundation';
import { barArea, roundDown } from '../bars';
import type { CapPiles } from '../footing-types';
import type { Fmt } from '../format';
import { check, ratioOf, type CheckLine } from '../types';

const PHI = 0.9;
/** Of a tied section's strength, what an axial force may take (§22.4.2.1). */
const TIED = 0.8;
const APART = 0.2;
const STEP = 0.01, LEAST_PITCH = 0.06;
const HOOPS = [8, 10, 12];
const disc = (x: number) => (Math.PI * x * x) / 4;

export interface Pile103 { D: number; cover: number; pu: number; fc: number; fy: number; settings: Settings103 }
/** A stretch of a pile from its head down, m, with the widest hoops of `dia` that hold it. */
interface Zone { length: number; reach: number; rhoNeed: number }

const coreOf = (p: Pick<Pile103, 'D' | 'cover'>, dia: number) => p.D - 2 * p.cover - dia / 1000;

/** What the head of a pile and the stretch under it ask of hoops of `dia`, as a column's hinge zone and its normal one. */
function zones(p: Pile103, bars: CapPiles['bars'], dia: number): { head: Zone; next: Zone } {
  const core = coreOf(p, dia), ast = bars.count * barArea(bars.dia), nuPhi = Math.max(0, p.pu) / (PHI * p.fc * 1000 * disc(p.D)), fyt = Math.min(p.fy, 500);
  const confined = { fc: p.fc, fy: p.fy, fyt, rhoT: (ast * 1e-4) / disc(p.D), nuPhi, coreRatio: disc(p.D) / disc(core) };
  const length = columnHingeLength(p.D, 0, nuPhi).value;
  const of = (rule: HoopRule103, l: number): Zone => {
    const need = rhoSpiral(confined, rule, core, ast, bars.dia), by = columnHoops103(rule, p.D, bars.dia, true).value;
    return { length: l, rhoNeed: need, reach: Math.min(by, need > 0 ? (4 * barArea(dia) * 1e-4) / (core * need) : Infinity) };
  };
  const now = (critical: boolean) => hoopRule(p.settings, { plastic: true, critical, whole: false });
  return { head: of(now(true), length), next: of(now(false), pileNormalZone(p.D, length)) };
}

/** The least steel of a pile, cm², and how far apart its bars may stand round its ring, m. */
export const pileSteel103 = (p: Pick<Pile103, 'D' | 'fy' | 'settings'>): { least: number; most: number; apart: number } =>
  ({ least: pileRhoLeast(disc(p.D), p.fy) * disc(p.D) * 1e4, most: columnRho(p.fy).most * disc(p.D) * 1e4, apart: Math.max(APART, p.D / (p.settings.ductility === 'full' ? 4 : 3)) });

const tidy = (x: number) => Math.round(x * 1000) / 1000;

/** The hoops of a pile whose head is armed as a column's hinge zone, the first diameter that needs none closer than 6 cm. */
export function pileHoops103(p: Pile103, bars: CapPiles['bars'], own: CapPiles['hoop']): CapPiles['hoop'] {
  const made = HOOPS.filter((dia) => dia >= own.dia).map((dia) => {
    const z = zones(p, bars, dia), rest = Math.min(own.spacing, roundDown(pileRestHoops(p.settings.edition, p.D, bars.dia).value));
    const at = (x: Zone, most: number) => ({ length: tidy(Math.ceil(x.length / 0.05 - 1e-9) * 0.05), spacing: Math.min(most, Math.max(LEAST_PITCH, roundDown(x.reach, STEP))) });
    const next = at(z.next, rest);
    return { ok: z.head.reach >= LEAST_PITCH - 1e-9, hoop: { dia, spacing: rest, zones: [at(z.head, next.spacing), next] } };
  });
  return (made.find((x) => x.ok) ?? made[made.length - 1])!.hoop;
}

/** A pile against 6.6.2, its hoops from its head down. */
export function pileChecks103(p: Pile103, a: Pick<CapPiles, 'bars' | 'hoop'>, fmt: Fmt): CheckLine[] {
  const steel = pileSteel103(p), as = a.bars.count * barArea(a.bars.dia), cl = clauses103(p.settings), z = zones(p, a.bars, a.hoop.dia), rest = pileRestHoops(p.settings.edition, p.D, a.bars.dia);
  const cm = (x: number) => `${fmt(x * 100, 1)} cm`, cm2 = (x: number) => `${fmt(x)} cm²`;
  const ring = p.D - 2 * p.cover - (2 * a.hoop.dia + a.bars.dia) / 1000, apart = ring * Math.sin(Math.PI / a.bars.count);
  /** The widest pitch the hoops have down to `depth`. */
  const widest = (depth: number): number => {
    let from = 0, most = 0;
    for (const s of [...(a.hoop.zones ?? []), { length: Infinity, spacing: a.hoop.spacing }]) { if (from < depth - 1e-9) most = Math.max(most, s.spacing); from += s.length; }
    return most;
  };
  const zone = (label: string, x: Zone, depth: number, clause: string) => {
    const s = widest(depth);
    return check(label, s <= x.reach + 1e-9, { clause, demand: `Ø${a.hoop.dia} c/${cm(s)} · ${fmt(depth, 2)} m`, capacity: `≤ ${cm(x.reach)}`, ratio: ratioOf(s, x.reach) });
  };
  const core = disc(coreOf(p, a.hoop.dia)), alone = TIED * (alpha1(p.fc) * p.fc * (core - as * 1e-4) + p.fy * as * 1e-4) * 1000;
  return [
    ...(disc(p.D) / core >= CORE_RATIO_MOST ? [check('rcSheets.inpres.v.pileCore', p.pu <= alone + 1e-6, { clause: '6.6.2.3 (a), 2.3.7.3', demand: `${fmt(p.pu, 0)} kN`, capacity: `${fmt(alone, 0)} kN`, ratio: ratioOf(p.pu, alone) })] : []),
    check('rcSheets.inpres.v.pileSteel', as >= steel.least - 1e-6 && as <= steel.most + 1e-6, { clause: '6.6.2.1, 6.6.2.2', demand: cm2(steel.least), capacity: `${cm2(as)} ≤ ${cm2(steel.most)}`, ratio: ratioOf(steel.least, as) }),
    check('rcSheets.inpres.v.apart', apart <= steel.apart + 1e-6, { clause: `6.6.2.2, ${cl.column.pattern}`, demand: cm(apart), capacity: `≤ ${cm(steel.apart)}` }),
    zone('rcSheets.inpres.v.pileHead', z.head, z.head.length, `6.6.1, 6.6.2.3 (a), ${cl.column.ash}`),
    zone('rcSheets.inpres.v.pileNext', z.next, z.head.length + z.next.length, `6.6.2.3 (b), ${cl.column.ashOut}`),
    check('rcSheets.inpres.v.pileRest', a.hoop.spacing <= rest.value + 1e-9, { clause: '6.6.2.3 (c)', demand: cm(a.hoop.spacing), capacity: `≤ ${rest.name} = ${cm(rest.value)}` }),
  ];
}

