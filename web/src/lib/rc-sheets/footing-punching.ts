import type { PressureField } from '../engine/foundation/pressure-field';
import { PHI_SHEAR, sqrtFcCapped } from '../engine/detailing/punching-shear';
import { barArea } from './bars';
import { cageLegs, legsCrossed, legsFor } from './footing-cage';
import { plainOf, positionOfSides, sectionReading, sectionReadings, sectionsTold, worstSection, type CriticalSection, type Punching, type SectionReading, type SectionTold, type VcOf } from './footing-critical';
import { ceilTo, clip, columnRect, grow, r3, type FootingPlan, type Rect } from './footing-mechanics';
import type { OtherLoad } from './footing-shared-sections';
import type { FootingAction, PunchingCage, PunchingDrop, PunchingFix, PunchingSection } from './footing-types';

/** One combination as a column punches its footing: the soil under the whole base, the column's action at its node and the other loads on the footing. */
export interface PunchingCase { f: PressureField; a: FootingAction; combo: string; others?: readonly OtherLoad[] }

/**
 * Where a column punches its footing: the footing's plan with the column in it, d, from the node
 * down to the footing's top (`stub`), concrete and steel, MPa, thickness and cover, and how far a
 * drop may run past the column's faces before it meets another column, m.
 */
export interface PunchingSite { plan: FootingPlan; d: number; stub: number; fc: number; fy: number; h: number; cover: number; reach: number; held?: boolean }

export interface PunchingReading {
  vu: number; phiVc: number; utilization: number; bo: number; position: 'interior' | 'edge' | 'corner'; combo: string; sectionChecked: boolean;
  sections: PunchingSection[];
  /** With stirrups: vs on the section that governs, the ceiling of §22.6.6.3 and the largest stress of any section against it, MPa, and the legs on the line that has fewest. */
  fix?: PunchingFix; vs?: number; ceiling?: number; peak?: number; legs?: number;
  /** The sections round the column in the combination that governs, as the sheet tells them. */
  told: () => SectionTold[];
}

/** Leg diameters stirrups for punching are chosen from, mm. */
export const LEG_DIAMETERS: readonly number[] = [10, 12, 16, 20];
/** Legs no closer than this along a line, m: room to place them and pour between. */
const MIN_GAP = 0.1;
const MAX_LINES = 40, MAX_DROP = 1.5, STEP = 0.05;

/** A drop's plan, m from the footing's centroid: the column's grown by `w`, within the footing. */
export const dropRect = (p: FootingPlan, drop: PunchingDrop): Rect => clip(grow(columnRect(p), drop.w), p.B / 2, p.L / 2);

const actingIn = (k: PunchingCase, s: PunchingSite): Punching => ({ f: k.f, p: s.plan, a: k.a, stub: s.stub, held: !!s.held, ...(k.others ? { others: k.others } : {}) });

/** A section `dist` past a loaded area's faces (the column's, or a drop's), read in every combination: the worst against φ·vc, vc given by `vcOf`. */
function outerReading(cases: readonly PunchingCase[], s: PunchingSite, area: Rect, dist: number, d: number, at: PunchingSection['at'], vcOf: VcOf): PunchingSection | null {
  let worst: PunchingSection | null = null;
  for (const k of cases) {
    const r = worstSection(sectionReadings(area, dist, d, actingIn(k, s), vcOf, 'beyond'));
    if (r && (!worst || r.vu / r.phiVc > worst.vu / worst.phiV)) worst = { at, vu: r.vu, phiV: r.phiVc, bo: r.bo, d, combo: k.combo };
  }
  return worst;
}

/**
 * Punching at a column in every combination, with what carries it where it has one: stirrups
 * (vc = 0,17·√f'c plus vs = Av·fyt/(bo·s), vu ≤ φ·0,5·√f'c, §22.6.6.1, §22.6.6.3, §22.6.7.2, and
 * the section d/2 past the outermost line with 0,17·√f'c, §22.6.4.2), or a drop under it (the
 * section d/2 from the column on the drop's depth, and on the base's where it leaves the drop, and
 * the one d/2 past its edges on the base's, §22.6.4.1).
 */
export function punchingReading(cases: readonly PunchingCase[], s: PunchingSite, fix?: PunchingFix): PunchingReading | null {
  if (!cases.length) return null;
  const p = s.plan, root = sqrtFcCapped(s.fc);
  const hd = fix?.drop?.hd ?? 0;
  const dIn = hd > 0 && fix!.drop!.w >= (s.d + hd) / 2 - 1e-9 ? s.d + hd : s.d;
  const under = dIn > s.d ? { within: dropRect(p, fix!.drop!), d: s.d } : undefined;
  const area = columnRect(p), cage = fix?.cage, lines = cage ? cageLegs(p, s.d, s.cover, cage) : [];
  const outermost = lines.reduce((last, l, k) => (l.length ? k : last), -1);
  const legsOf = (c: CriticalSection) => legsCrossed(p, s.d, cage!, lines, c), vsOf = (c: CriticalSection, bo: number) => (legsOf(c) * barArea(cage!.dia) * 100 * s.fy) / (bo * 1000 * cage!.spacing * 1000);
  const vcOf: VcOf = cage ? (c, bo) => 0.17 * root + vsOf(c, bo) : plainOf(s.fc, area);
  const all = cases.flatMap((k) => sectionReadings(area, dIn / 2, dIn, actingIn(k, s), vcOf, 'column', under).map((r) => ({ ...r, combo: k.combo })));
  const c: SectionReading & { combo: string } = worstSection(all) ?? { section: { sides: [], rect: area }, vu: 0, Vu: 0, phiVc: 0, vc: 0, bo: 0, combo: cases[0]!.combo };
  const at = positionOfSides(c.section.sides), phiV = c.phiVc, ceiling = cage ? PHI_SHEAR * 0.5 * root : undefined;
  const sections: PunchingSection[] = [];
  sections.push({ at: 'column', vu: c.vu, phiV, bo: c.bo, d: dIn, combo: c.combo });
  if (fix?.cage && outermost >= 0) {
    const o = outerReading(cases, s, area, fix.cage.first + outermost * fix.cage.spacing + s.d / 2, s.d, 'outer', () => 0.17 * root);
    if (o) sections.push(o);
  }
  if (fix?.drop) {
    const drop = dropRect(p, fix.drop);
    const o = outerReading(cases, s, drop, s.d / 2, s.d, 'drop', plainOf(s.fc, drop));
    if (o) sections.push(o);
  }
  const peak = Math.max(0, ...all.map((x) => x.vu)), placed = lines.filter((l) => l.length);
  const utilization = Math.max(...sections.map((x) => (x.phiV > 0 ? x.vu / x.phiV : 0)), ceiling ? peak / ceiling : 0);
  return {
    vu: c.vu, phiVc: phiV, utilization, bo: c.bo, position: at.position, combo: c.combo, sectionChecked: at.read, sections, told: () => { const k = cases.find((y) => y.combo === c.combo)!; return sectionsTold(area, dIn / 2, p, (x) => sectionReading(x, dIn, actingIn(k, s), vcOf, under), k.others); },
    ...(fix ? { fix } : {}), ...(cage ? { vs: vsOf(c.section, c.bo), ceiling, peak, legs: placed.length ? Math.min(...placed.map((l) => l.length)) : 0 } : {}),
  };
}

/**
 * Stirrups for punching where they carry it (§22.6.7): only where d ≥ 150 mm and 16 leg
 * diameters (§22.6.7.1) and vu ≤ φ·0,5·√f'c (§22.6.6.3); lines no more than d/2 apart, the first
 * at half that from the faces (§8.7.6.3); the widest spacing and then the thinnest legs that fit
 * no closer than 10 cm, and as many lines as the section past them needs. Null where none does.
 */
export function designCage(cases: readonly PunchingCase[], s: PunchingSite): PunchingCage | null {
  const plain = punchingReading(cases, s);
  if (!plain || plain.utilization <= 1 + 1e-9) return null;
  const root = sqrtFcCapped(s.fc);
  const all = cases.flatMap((k) => sectionReadings(columnRect(s.plan), s.d / 2, s.d, actingIn(k, s), () => 0.17 * root));
  if (all.some((r) => r.vu > PHI_SHEAR * 0.5 * root + 1e-9) || s.d < 0.15 - 1e-9) return null;
  const top = Math.floor(s.d / 2 / 0.025 + 1e-9) * 0.025;
  for (let sp = top; sp >= 0.1 - 1e-9; sp = r3(sp - 0.025)) {
    const needs = all.map((r) => ({ section: r.section, area: (Math.max(0, r.vu / PHI_SHEAR - 0.17 * root) * r.bo * sp / s.fy) * 1e6 }));
    for (const dia of LEG_DIAMETERS) {
      if (s.d < (16 * dia) / 1000 - 1e-9) continue;
      const placed = { dia, spacing: r3(sp), first: r3(sp / 2) }, { total, legs } = legsFor(s.plan, s.d, s.cover, placed, needs), cage: PunchingCage = { ...placed, lines: 1, legs };
      if (total / legs < MIN_GAP - 1e-9) continue;
      const first = cageLegs(s.plan, s.d, s.cover, cage)[0] ?? [];
      if (!first.length || total / first.length < MIN_GAP - 1e-9) continue;
      for (let n = 1; n <= MAX_LINES; n++) {
        const c = { ...cage, lines: n };
        const rd = punchingReading(cases, s, { cage: c });
        if (rd && rd.utilization <= 1 + 1e-9) return c;
        if (rd && rd.sections.every((x) => x.at !== 'outer')) break;
      }
      break;
    }
  }
  return null;
}

/**
 * A drop under the column where nothing else carries it (§22.6.4.1(b); GA §7.2, a capital below):
 * the shallowest, then the narrowest, that carries the section d/2 from the column on the drop's
 * depth, running past the faces at least half that depth, and the section d/2 past its edges on
 * the base's. Null where none within 1,5 m deep and its reach does.
 */
export function designDrop(cases: readonly PunchingCase[], s: PunchingSite): PunchingDrop | null {
  for (let hd = 0.1; hd <= MAX_DROP + 1e-9; hd = r3(hd + STEP)) {
    const inner = punchingReading(cases, s, { drop: { w: s.reach, hd } });
    if (!inner || inner.sections[0]!.vu > inner.sections[0]!.phiV + 1e-9) continue;
    for (let w = ceilTo((s.d + hd) / 2, STEP); w <= s.reach + 1e-9; w = r3(w + STEP)) {
      const rd = punchingReading(cases, s, { drop: { w, hd } });
      if (rd && rd.utilization <= 1 + 1e-9) return { w, hd };
    }
  }
  return null;
}

/** The stirrups, else the drop, a column needs for punching; undefined where the concrete carries it, null where neither does. */
export function designPunchingFix(cases: readonly PunchingCase[], s: PunchingSite, stirrups: boolean): PunchingFix | undefined | null {
  const plain = punchingReading(cases, s);
  if (!plain || plain.utilization <= 1 + 1e-9) return undefined;
  const cage = stirrups ? designCage(cases, s) : null;
  if (cage) return { cage };
  const drop = designDrop(cases, s);
  return drop ? { drop } : null;
}
