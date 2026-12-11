/**
 * The reinforcement of a bridge as the site builds it: every element (a precast girder, a deck
 * panel, a diaphragm, a pier cap, a column, a bearing's pedestal) with the checks its bars answer,
 * each citing its article, and its bars as bent shapes the bending schedule marks and counts.
 */
import type { BarShape } from '../../rc-sheets/shape';
import type { PieceKind } from '../../rc-sheets/schedule/pieces';
import type { SheetFamily } from '../../rc-sheets/types';

export type ElementKind = 'girder' | 'deck' | 'deckPier' | 'slabDeck' | 'box' | 'diaphragm' | 'cap' | 'column' | 'pedestal';

/** Where an element stands: its span, or its support, and its line or index there. */
export interface Where { span?: number; support?: number; line?: number; index?: number }

export interface RebarCheck {
  /** An i18n key under `bridge.rebar.check.`. */
  key: string;
  clause: string;
  demand: number; capacity: number;
  unit: 'mm²' | 'mm' | 'm' | 'kN' | 'kNm' | 'MPa' | '%' | '';
  /** demand / capacity, or capacity / demand where more is worse for it (a spacing). */
  ratio: number;
}

export interface RebarBar {
  /** An i18n key under `bridge.rebar.bar.`. */
  role: string;
  kind: PieceKind;
  dia: number;
  count: number;
  /** Their spacing, m, where they are spread. */
  spacing?: number;
  shape: BarShape;
}

export interface RebarElement {
  key: string;
  kind: ElementKind;
  family: SheetFamily;
  where: Where;
  /** The section the bars are placed in: width and depth, m, for the drawings and the summary. */
  section: { b: number; h: number };
  /** Its length along its bars, m. */
  length: number;
  checks: RebarCheck[];
  bars: RebarBar[];
  /** Where its vertical bars cut its section, m from the section's corner, when the bars alone do not place them. */
  dots?: Array<[number, number]>;
  /** Stirrup zones of a girder, from its first end: start, end (m) and spacing. */
  zones?: Array<{ from: number; to: number; spacing: number; dia: number; legs: number; why: 'bursting' | 'shear' }>;
  /** i18n keys of what the design assumed or could not check here. */
  notes: string[];
  /** The model's members it stands for, to select them. */
  members?: number[];
}

export const governingRatio = (e: Pick<RebarElement, 'checks'>) => Math.max(0, ...e.checks.map((c) => c.ratio));
