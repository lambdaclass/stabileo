/**
 * What was read off an architectural drawing, before any structural decision: the editable,
 * persistent step between the drawing and the structure (`plan-reading.md` in the PR). Coordinates
 * are the sheet's own: pixels of the page image, or the DXF's drawing units. The sheet's scale turns
 * them into metres; until it is known, lengths and areas are not shown as metres.
 */
export type Pt = [number, number];

/** How sure the reading is of an item: drawn and read, deduced from what is drawn, or a guess to check. */
export type Certainty = 'read' | 'inferred' | 'uncertain';
export type ItemSource = 'code' | 'ai' | 'user';

export const ROOM_USES = ['living', 'bedroom', 'kitchen', 'bathroom', 'office', 'circulation', 'stair', 'garage', 'storage', 'balcony', 'terrace', 'patio', 'commercial', 'technical', 'other', 'unknown'] as const;
export type RoomUse = (typeof ROOM_USES)[number];

export const REGION_KINDS = ['room', 'stair', 'elevator', 'void', 'noColumn', 'slabEdge'] as const;
export type RegionKind = (typeof REGION_KINDS)[number];

interface ItemBase { id: string; certainty: Certainty; source: ItemSource; note?: string }

export interface RegionItem extends ItemBase { kind: RegionKind; outline: Pt[]; name?: string; use?: RoomUse; covered?: boolean }
export interface WallItem extends ItemBase { kind: 'wall'; a: Pt; b: Pt; thicknessM?: number; bearing: 'unknown' | 'bearing' | 'nonBearing'; exterior?: boolean }
export interface OpeningItem extends ItemBase { kind: 'door' | 'window'; a: Pt; b: Pt }
export interface ColumnItem extends ItemBase { kind: 'column'; at: Pt; bM?: number; hM?: number; label?: string }
export interface DimensionItem extends ItemBase { kind: 'dimension'; a: Pt; b: Pt; valueM: number; text?: string }
export interface GridItem extends ItemBase { kind: 'grid'; a: Pt; b: Pt; label?: string }

export type PlanItem = RegionItem | WallItem | OpeningItem | ColumnItem | DimensionItem | GridItem;

export interface SheetScale {
  /** Metres per sheet unit; null while unknown. */
  metresPerUnit: number | null;
  by: 'dxf' | 'dimensions' | 'twoPoints' | 'manual' | null;
  /** The two points and the distance a calibration was made with. */
  points?: [Pt, Pt];
  distanceM?: number;
  /** How far the drawing's dimensions disagree with one another under this scale, as a fraction. */
  spread?: number;
}

export interface SheetSource {
  kind: 'image' | 'pdf' | 'dxf';
  fileName: string;
  page?: number;
  /** The page as a JPEG data URL, for an image or a PDF page. */
  image?: string;
  widthPx?: number;
  heightPx?: number;
  /** A DXF's line work in drawing units, flat [x1, y1, x2, y2, …], for the background. */
  lines?: number[];
}

export interface PlanFlag { id: string; text: string; itemIds: string[]; resolved: boolean }

export interface PlanSheet {
  id: string;
  name: string;
  /** What the sheet shows: one floor plan, or something to keep out of the building. */
  role: 'plan' | 'section' | 'elevation' | 'site' | 'structure' | 'other';
  source: SheetSource;
  scale: SheetScale;
  items: PlanItem[];
  flags: PlanFlag[];
  /** The floor its title says it shows, as read. */
  levelHint?: { name?: string; repeats?: number; elevationM?: number; heightM?: number };
}

export interface PlanLevel {
  id: string;
  name: string;
  /** Floor level, m. */
  elevationM: number;
  /** Floor to the floor above, m. */
  heightM: number;
  /** The sheet this level's plan is read from. */
  sheetId: string | null;
  /** The same plan repeated this many times upward, each `heightM` above the last (typical floors). */
  repeats: number;
}

export type ReadingStage = 'reading' | 'review' | 'confirmed';

export interface PlanReading {
  version: 1;
  stage: ReadingStage;
  sheets: PlanSheet[];
  levels: PlanLevel[];
  /** What the person said that is not geometry: use of the building, materials, wishes. */
  brief?: string;
  confirmedAt?: string;
}
