/** Coordinates are the sheet's own (page pixels y down, or DXF units y up) until its scale makes them metres. */
export type Pt = [number, number];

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
  metresPerUnit: number | null;
  by: 'dxf' | 'dimensions' | 'twoPoints' | 'manual' | null;
  points?: [Pt, Pt];
  distanceM?: number;
  spread?: number;
}

export interface SheetSource {
  kind: 'image' | 'pdf' | 'dxf';
  fileName: string;
  page?: number;
  image?: string;
  widthPx?: number;
  heightPx?: number;
  lines?: number[];
}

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
