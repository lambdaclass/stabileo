import type { SeenElement } from '../works/types';

export interface Pt { x: number; y: number }
/** A photograph, by the hash of its file, which stays on the device that took it until there is a server to send it to. */
export interface Photo { id: string; at: string; width: number; height: number; bytes: number; /** A small one that travels with the project. */ thumb: string }

/** A point on a page: measured from its upper left, both ways in widths of the page. */
export interface PageSpot extends Pt { on: 'plan' | 'sheet'; /** The plan's id, or the sheet's number. */ id: string; /** The plan's version, or the revision's id. */ version: string }
/** A point of the building's own drawings, in metres, which holds however the sheets are laid out. */
export interface DrawingSpot extends Pt { key: string }
export interface Spot { page?: PageSpot; drawing?: DrawingSpot }

export const MARK_KINDS = ['fix', 'missing', 'safety', 'ask', 'progress'] as const;
export type MarkKind = (typeof MARK_KINDS)[number];
export type MarkState = 'open' | 'fixed' | 'closed' | 'void';

/** What is said of a mark after its walk was closed. Nothing said before is ever rewritten. */
export interface MarkNote { id: string; at: string; by: string; role?: string; text: string; state?: MarkState; to?: string; due?: string; photos?: Photo[] }
export interface Mark {
  id: string; number: number; walkId: string; at: string; by: string; role?: string;
  kind: MarkKind; text: string; to?: string; due?: string; blocks?: boolean;
  spot: Spot; /** What was drawn round it, from the spot and in the same measure. */ ink?: { kind: 'cloud' | 'pencil'; points: Pt[] };
  level?: string; room?: string; elements: SeenElement[]; photos: Photo[]; notes: MarkNote[];
}
/** One round of the site. While it is open its marks are being written; closed, they stay as they are. */
export interface Walk { id: string; number: number; at: string; by: string; role?: string; present?: string; weather?: string; note?: string; closedAt?: string }

/** Two points of a page and where they are in the building's own plan of a level. */
export interface Alignment { levelId: string; page: [Pt, Pt]; building: [Pt, Pt] }
export interface PlanVersion {
  id: string; label: string; date: string; at: string; by: string;
  /** The file it came in and its page, 0 for a picture; and the page drawn as a picture. */
  file: string; name: string; page: number; picture: string; width: number; height: number;
  align?: Alignment;
  /** The cells of the page where it differs from the version before; absent in the first. */
  changed?: string;
}
export interface SitePlan { id: string; number: string; title: string; versions: PlanVersion[] }
/** A report as it was handed over: its PDF is kept as it came out, whatever happens to its marks afterwards. */
export interface Report { id: string; number: number; kind: 'marks' | 'progress'; at: string; by: string; role?: string; to?: string; walkId?: string; from?: string; until?: string; marks: string[]; file: string; name: string }
export interface WalkData { plans: SitePlan[]; walks: Walk[]; marks: Mark[]; reports?: Report[] }
export const emptyWalk = (): WalkData => ({ plans: [], walks: [], marks: [] });
