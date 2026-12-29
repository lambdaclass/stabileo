/** Coordinates are the sheet's own (page pixels y down, or DXF units y up) until its scale makes them metres. */
export type Pt = [number, number];

export type Certainty = 'read' | 'inferred' | 'uncertain';
export type ItemSource = 'code' | 'ai' | 'user';

export const ROOM_USES = ['living', 'bedroom', 'kitchen', 'bathroom', 'office', 'circulation', 'stair', 'garage', 'storage', 'balcony', 'terrace', 'patio', 'commercial', 'technical', 'other', 'unknown'] as const;
export type RoomUse = (typeof ROOM_USES)[number];

export const REGION_KINDS = ['room', 'stair', 'elevator', 'void', 'noColumn', 'slabEdge', 'step'] as const;
export type RegionKind = (typeof REGION_KINDS)[number];

interface ItemBase { id: string; certainty: Certainty; source: ItemSource; note?: string }

/** The engineer's corrections to how a stair is climbed: walked the other way, its landing at the flights' other end; `toRoof`, whether it climbs on from the top storey to the roof, absent as the plans tell (`readStairs`). */
export interface StairEdit { reverse?: boolean; otherEnd?: boolean; toRoof?: boolean }

/** `dropM`: for a step, how far its floor lies below the floor around it (negative above), when known. */
/** `useBy`: the room rules (`data/room-rules.json`) its use was told by. */
export interface RegionItem extends ItemBase { kind: RegionKind; outline: Pt[]; name?: string; use?: RoomUse; covered?: boolean; dropM?: number; stairEdit?: StairEdit; useBy?: string[] }
export interface WallItem extends ItemBase { kind: 'wall'; a: Pt; b: Pt; thicknessM?: number; bearing: 'unknown' | 'bearing' | 'nonBearing'; exterior?: boolean }
export interface OpeningItem extends ItemBase { kind: 'door' | 'window'; a: Pt; b: Pt }
export interface ColumnItem extends ItemBase { kind: 'column'; at: Pt; bM?: number; hM?: number; label?: string }
export interface DimensionItem extends ItemBase { kind: 'dimension'; a: Pt; b: Pt; valueM: number; text?: string }
export interface GridItem extends ItemBase { kind: 'grid'; a: Pt; b: Pt; label?: string }

export type PlanItem = RegionItem | WallItem | OpeningItem | ColumnItem | DimensionItem | GridItem;

export interface SheetScale {
  metresPerUnit: number | null;
  by: 'dxf' | 'dimensions' | 'twoPoints' | 'manual' | null;
  points?: [Pt, Pt];
  distanceM?: number;
  spread?: number;
  /** The unit a drawing to scale was read in; its items are kept in metres whatever it is. */
  unit?: 'm' | 'cm' | 'mm' | 'ft' | 'in';
  /** The unit its door swings suggest, when that is not the one it was read in. */
  suggestedUnit?: 'm' | 'cm' | 'mm' | 'ft' | 'in';
}

export interface SheetSource {
  kind: 'image' | 'pdf' | 'dxf';
  fileName: string;
  /** A drawing to scale read from a DWG; absent for a DXF. */
  format?: 'dwg';
  /** A drawing to scale read by the code alone, or also by the AI looking at a picture of it. */
  readBy?: 'drawing' | 'drawingAndPicture';
  page?: number;
  image?: string;
  widthPx?: number;
  heightPx?: number;
  lines?: number[];
  /** For each line of `lines`, its layer, an index into `layerNames`. */
  lineLayers?: number[];
  layerNames?: string[];
  /** The drawing's own layers the engineer turned off on screen. */
  hiddenLayers?: string[];
  /** Which of the floors drawn side by side in one DXF this sheet is, from 1. */
  part?: number;
}

/**
 * Where a sheet sits over the reference sheet, in metres after its scale: turned by quarters, then moved.
 * `score` is the share of its walls that lie on the reference's; `sure` when that, or the grid, settles it.
 */
export interface SheetAlign { dx: number; dy: number; quarter: 0 | 1 | 2 | 3; by: 'grid' | 'cores' | 'walls' | 'outline' | 'user'; score: number; sure: boolean; checked?: boolean }

export interface PlanFlag { id: string; text: string; itemIds: string[]; resolved: boolean }

export interface PlanSheet {
  id: string;
  name: string;
  role: 'plan' | 'section' | 'elevation' | 'site' | 'structure' | 'other';
  source: SheetSource;
  scale: SheetScale;
  items: PlanItem[];
  flags: PlanFlag[];
  levelHint?: { name?: string; repeats?: number; elevationM?: number; heightM?: number };
  align?: SheetAlign;
}

export interface PlanLevel {
  id: string;
  name: string;
  elevationM: number;
  heightM: number;
  sheetId: string | null;
  repeats: number;
}

export type ReadingStage = 'reading' | 'review' | 'confirmed';

export interface PlanReading {
  version: 1;
  stage: ReadingStage;
  sheets: PlanSheet[];
  levels: PlanLevel[];
  brief?: string;
  confirmedAt?: string;
}
