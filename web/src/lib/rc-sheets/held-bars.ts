/**
 * The stirrups round a beam's compression bars where the design counts on them (ACI 318-19 and
 * CIRSOC 201-2025 §9.7.6.4, ACI 318-08 7.11.1, IS 456 26.5.1.2): their diameter by the thickest bar
 * held and their spacing by the thinnest one, by their own diameter and by the beam's least side.
 */
import type { Fmt } from './format';
import { allowedTie, check, type BarGroup, type BeamAdopted, type CheckLine, type TransverseList } from './types';

export interface HeldRule { spacingClause: string; diaClause: string; tieDia(longDia: number): number; spacing(thinnest: number, tieDia: number, side: number): number }
export interface HeldNeed { spacing: number; dia: number; thinnest: number; thickest: number; rule: HeldRule }

/** 16·db, 48·dbt and the least side of the beam, m. */
export const aciHeldSpacing = (thinnest: number, tieDia: number, side: number): number => Math.min(16 * thinnest / 1000, 48 * tieDia / 1000, side);

/** What the stirrups of a beam owe the faces it counts on in compression; null where it counts on none. */
export function heldNeed(a: BeamAdopted, faces: { top: boolean; bottom: boolean }, side: number, rule: HeldRule): HeldNeed | null {
  const cages = [a, ...Object.values(a.at ?? {})].filter((s): s is { top: BarGroup[]; bottom: BarGroup[] } => !!s);
  const dias = cages.flatMap((s) => [...(faces.top ? s.top : []), ...(faces.bottom ? s.bottom : [])]).filter((g) => g.count > 0).map((g) => g.dia);
  if (!dias.length) return null;
  const thinnest = Math.min(...dias), thickest = Math.max(...dias);
  return { spacing: rule.spacing(thinnest, a.stirrups.dia, side), dia: rule.tieDia(thickest), thinnest, thickest, rule };
}

/** A No. 10 (Ø9.5) stirrup is the Ø10 the codes name. */
const NOMINAL = 0.51;
export const heldByDia = (need: HeldNeed | null, a: BeamAdopted): boolean => !need || a.stirrups.dia >= need.dia - NOMINAL;

/** The least diameter of the project's list that holds the bars, or the stirrup's own where none does. */
export const heldTie = (need: HeldNeed, a: BeamAdopted, c: TransverseList): number => Math.max(a.stirrups.dia, allowedTie(c, need.dia - NOMINAL) ?? 0);

export function heldChecks(need: HeldNeed | null, a: BeamAdopted, fmt: Fmt): CheckLine[] {
  if (!need) return [];
  return [
    check('rcSheets.v.heldSpacing', a.stirrups.spacing <= need.spacing + 1e-6, { clause: need.rule.spacingClause, demand: `${fmt(a.stirrups.spacing * 100, 1)} cm`, capacity: `≤ ${fmt(need.spacing * 100, 1)} cm (Ø${fmt(need.thinnest, 0)})` }),
    check('rcSheets.v.heldDia', heldByDia(need, a), { clause: need.rule.diaClause, demand: `Ø${fmt(a.stirrups.dia, 0)}`, capacity: `≥ Ø${fmt(need.dia, 0)} (Ø${fmt(need.thickest, 0)})` }),
  ];
}
