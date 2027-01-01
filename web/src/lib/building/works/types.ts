import type { ElementKind } from '../register';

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

/** An element with no concrete to test, built and seen. */
export interface Progress extends RecordBase { kind: 'progress'; date: string; elements: SeenElement[]; state: 'started' | 'done' }

export type WorksRecord = Pour | RebarCheck | Issue | Progress;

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
  /** Changes of the project seen and accepted for an element already built: its sign by then. */
  settled?: Record<string, { sign: string; at: string; by: string; note?: string }>;
}

export const emptyWorks = (): WorksData => ({ version: 1, records: [], tests: [], replies: {}, withdrawn: [], people: [], criterion: { mode: 'mode1' } });
