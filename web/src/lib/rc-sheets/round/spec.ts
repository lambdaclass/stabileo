import type { ColumnCase, ColumnContext, ColumnDemand, ColumnRow, StackPlace } from '../column-row';
import type { Fmt } from '../format';
import type { CheckLine, ColumnAdopted, Step } from '../types';
import type { RingBar } from './geometry';
import type { RoundPlane } from './plane';
import type { PlaneTuple, RoundCapacity } from './section';

/** One combination's demands on the section, the second order in them, and how they were reached. */
export interface RoundCase { c: ColumnCase; plane: RoundPlane; tuples: PlaneTuple[]; steps: Step[] }

export interface RoundInput { d: ColumnDemand; c: ColumnContext; fmt: Fmt; stack: StackPlace }

/** The length each joint face asks closer hoops over, what the code checks there, and the layout that meets it. */
export interface RoundSeismic {
  checks: CheckLine[]; steps: Step[];
  confinement?: NonNullable<ColumnRow['confinement']>;
  ok: boolean;
  /** Its group's title where it is another code's than chapter 18. */
  title?: string;
}

/**
 * What a code asks of a round column. Lengths in m, bars in mm, steel in cm², forces in kN and kN·m;
 * every capacity is a design one.
 */
export interface RoundSpec {
  /** The table's names of the axial force, the moment and the shear. */
  headers: readonly [string, string, string];
  /** Why it is not designed at all. */
  stop?: CheckLine;
  data: Step[];
  /** The demands, read with a layout's ring and `area` cm² of steel in it where the code's second order asks for them. */
  cases: (a: ColumnAdopted, area: number) => RoundCase[];
  /** The proposal keeps between `least` and `most`; the code between `least` and `cap`. */
  steel: { least: number; most: number; cap: number; lines: (area: number) => CheckLine[]; text: string };
  bars: {
    dias: readonly number[];
    /** In hoops and in a spiral, and the clause; what a proposal starts from is never under six. */
    ties: number; spiral: number; clause: string; tiesClause?: string;
    clear: (dia: number) => number; clearClause: string; clearText: string;
    /** The widest spacing round the ring. */
    pitch?: { most: number; clause: string };
  };
  clause: { flexure: string; layout: string; shear: string; step: string };
  method: Step[];
  capacity: (bars: readonly RingBar[], a: Pick<ColumnAdopted, 'tieDia' | 'tieSpacing' | 'spiral'>) => RoundCapacity;
  shear: (a: ColumnAdopted, x: RoundCase) => number;
  shearText: string;
  /** The rectangle a code silent on discs in shear is read with. */
  shearSection?: (a: ColumnAdopted) => Step;
  ties: {
    least: (dia: number) => number; leastClause: string; leastText: string;
    most: (dia: number, tieDia: number) => number; mostClause: string; mostText: string;
  };
  spiral: {
    /** The thinnest bar, the pitch it runs between, centre to centre, and the volume it asks of the core. */
    least: (dia: number) => number; range: (dia: number, tieDia: number) => readonly [number, number]; rangeText: string;
    clause: string; ratio?: (a: ColumnAdopted) => { least: number; own: number; clause: string; formula: string };
    /** What the code grants a column in a spiral, in the code's own symbols; absent, it is read as one in hoops. */
    credit?: string;
    /** The turns that anchor each end, 1.5 where absent. */
    turns?: number;
  };
  /** Where a bar is taken to be in tension: at the bars themselves, or anywhere on the section's edge. */
  tensionAt: 'bars' | 'edge'; tensionAlways?: true;
  /** `below`: the largest bar of the storey below. */
  splice: (a: ColumnAdopted, tension: boolean, below: number | undefined) => number;
  lap: (a: ColumnAdopted, dia: number, tension: boolean) => number;
  spliceTensionLabel?: string; spliceClause: (tension: boolean, mixed: boolean) => string; spliceText: (tension: boolean) => string;
  /** The checks that come before the steel's and after the ties'. */
  before?: (a: ColumnAdopted, cases: readonly RoundCase[]) => CheckLine[];
  after?: (a: ColumnAdopted, cases: readonly RoundCase[]) => CheckLine[];
  /** What the hoops' area must reach besides the shear, over what it is. */
  hoops?: (a: ColumnAdopted) => number;
  endHoops?: (a: ColumnAdopted) => { lo: number; so: number; clause: string };
  seismic?: (a: ColumnAdopted, cases: readonly RoundCase[]) => RoundSeismic;
  /** A proposal's hoops brought to what `seismic` asks, and what else its bars must reach. */
  dress?: (a: ColumnAdopted) => ColumnAdopted;
  enough?: (a: ColumnAdopted) => boolean;
  eurocodeBends?: true;
}

/** The pitch of a spiral whose turns stand between `least` and `most` clear of each other, m, and let `share` of the aggregate through. */
export const clearTurns = (c: ColumnContext, least: number, most: number, share: number) => (_dia: number, tieDia: number): readonly [number, number] =>
  [Math.max(least, (share * (c.aggregate ?? 0)) / 1000) + tieDia / 1000, most + tieDia / 1000];

export type RoundCode = (o: RoundInput) => RoundSpec;
