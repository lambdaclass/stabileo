import type { Phase } from '../../engine/site/phases';
import type { ElementKind } from '../register';
import type { WalkData } from '../walk/types';

/** An element as it was when a record was made about it, which the project may have changed since. */
export interface SeenElement { uid: string; kind: ElementKind; mark: string; levelId: string; sign: string; volume: number }

/**
 * What every record states. A record is never rewritten: a correction is a new one that names the
 * one it replaces, and a mistake is withdrawn with its reason; both stay.
 */
export interface RecordBase { id: string; number: number; at: string; by: string; role?: string; replaces?: string; note?: string }

export interface Withdrawal { recordId: string; at: string; by: string; reason: string }

export type SpecimenSize = '150x300' | '100x200';
export interface Specimen { mark: string; /** MPa, as the laboratory gives it, with no correction. */ strength: number }
/** A set of specimens of one sample broken on one day. */
export interface StrengthTest { id: string; sampleId: string; date: string; size: SpecimenSize; specimens: Specimen[]; report?: string; at: string; by: string; replaces?: string }

export interface Delivery { id: string; ticket: string; volume: number; time?: string; /** m. */ slump?: number; /** °C. */ temperature?: number; /** l. */ waterAdded?: number }
export interface Sample { id: string; mark: string; deliveryId?: string; /** The elements this concrete went into, by identity; all of the pour's when absent. */ elements?: string[] }

export interface Pour extends RecordBase {
  kind: 'pour';
  date: string;
  elements: SeenElement[];
  sector?: string;
  /** Specified strength, MPa, and the age it is specified at, days. */
  fc: number; age: number;
  supplier?: string;
  deliveries: Delivery[];
  samples: Sample[];
  weather?: string;
}

export const REBAR_ITEMS = ['steel', 'count', 'spacing', 'cover', 'laps', 'anchorage', 'ties', 'embedded', 'formwork', 'clean'] as const;
export type RebarItem = (typeof REBAR_ITEMS)[number];
export type ItemResult = 'ok' | 'bad' | 'na';
export interface RebarCheck extends RecordBase { kind: 'rebar'; date: string; elements: SeenElement[]; items: Partial<Record<RebarItem, { result: ItemResult; note?: string }>>; result: 'released' | 'rejected' }

export type IssueKind = 'query' | 'order' | 'request';
export interface Reply { id: string; at: string; by: string; text: string; closes?: true }
/** A query to the designer, an order of the site's direction or a request of the builder. */
export interface Issue extends RecordBase { kind: IssueKind; title: string; text: string; to?: string; due?: string; elements: SeenElement[]; blocks?: boolean }

/** An element with no concrete to test, built and seen; or, with `phaseId` and no elements, a phase the model has nothing of. */
export interface Progress extends RecordBase { kind: 'progress'; date: string; elements: SeenElement[]; state: 'started' | 'done'; phaseId?: string }

/** The day's report. Its date has one in force. */
export interface Day extends RecordBase {
  kind: 'day'; date: string; elements: SeenElement[];
  weather?: string; crew: Array<{ trade: string; count: number }>; equipment?: string; work: string; incidents?: string; /** Hours the site stood still. */ lostHours?: number;
}

/** The bars of each element as PRO's sheets had them: kg by identity, and those of what the building does not show. */
export interface SteelTaken { from: string; at: string; code: string; kg: Record<string, number>; other?: number }

/** m³, m² and kN, as the model holds them, and kg of bars. */
export type MeasureUnit = 'volume' | 'area' | 'force' | 'mass';
export interface MeasureLine { key: string; kind: ElementKind; type: string; unit: MeasureUnit; /** In the whole project, before this period and in it. */ total: number; before: number; now: number }
/** What was built in a period, measured and agreed: its lines stay as they were signed whatever the project does later. */
export interface Measure extends RecordBase { kind: 'measure'; from: string; to: string; date: string; elements: SeenElement[]; lines: MeasureLine[]; held: Array<{ uid: string; mark: string; kind: ElementKind; reason: string }>; /** The elements whose bars this one counts. */ bars?: string[] }

export type WorksRecord = Pour | RebarCheck | Issue | Progress | Day | Measure;

/** The phases as they were agreed, which the ones in use are compared with. */
export interface Baseline { at: string; by: string; phases: Phase[] }

export interface Person { name: string; role: string }
export type ControlMode = 'mode1' | 'mode2' | 'own';
export interface StrengthCriterion { mode: ControlMode; /** For the project's own: what the running mean of three and each test may fall under f'c, MPa. */ ownMean?: number; ownEach?: number }

export interface WorksData {
  version: 1;
  records: WorksRecord[];
  tests: StrengthTest[];
  replies: Record<string, Reply[]>;
  withdrawn: Withdrawal[];
  people: Person[];
  criterion: StrengthCriterion;
  baseline?: Baseline;
  steel?: SteelTaken;
  /** The drawings taken to the site and what was marked on them. */
  walk?: WalkData;
  /** Changes of the project seen and accepted for an element already built: its sign by then. */
  settled?: Record<string, { sign: string; at: string; by: string; note?: string }>;
}

export const emptyWorks = (): WorksData => ({ version: 1, records: [], tests: [], replies: {}, withdrawn: [], people: [], criterion: { mode: 'mode1' } });
