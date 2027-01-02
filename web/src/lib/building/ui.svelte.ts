import type { Vec3 } from './solids';
import type { Section } from './network/types';
import type { Verdict } from './permit/rules';
import type { SheetFormat } from '../sheets/formats';
import type { P2 } from './wall-bodies';
import { SpaceTools } from './space/tools.svelte';

export type BimTool = 'select' | 'wall' | 'door' | 'window' | 'room' | 'floor' | 'roof' | 'column' | 'beam' | 'slab' | 'stair' | 'separator' | 'section' | 'measure' | 'dimension' | 'run';
export type BimView = 'plan' | 'section' | 'space' | 'tables' | 'sheets' | 'types' | 'permit';
export type WallSide = 'centre' | 'left' | 'right';
export type RoofShape = 'flat' | 'shed' | 'gable' | 'hip';

class BimUi {
  view = $state<BimView>('plan');
  tool = $state<BimTool>('select');
  levelId = $state<string>('');
  sectionId = $state<string>('');
  selected = $state.raw<ReadonlySet<string>>(new Set());
  ortho = $state(false);
  beams = $state(true);
  underlays = $state(true);
  wall = $state<{ type: string; side: WallSide; exterior: boolean; full: boolean; height: number }>({ type: '', side: 'centre', exterior: false, full: true, height: 2.7 });
  door = $state('');
  window = $state('');
  column = $state({ b: 0.3, h: 0.3 });
  beam = $state({ b: 0.2, h: 0.5 });
  slab = $state({ t: 0.15 });
  floor = $state<{ type: string; role: 'floor' | 'ceiling' }>({ type: '', role: 'floor' });
  roof = $state<{ type: string; shape: RoofShape; slope: number; overhang: number }>({ type: '', shape: 'gable', slope: 25, overhang: 0.4 });
  stair = $state({ width: 1.1, waist: 0.15, live: 3 });
  /** What is being drawn of a service: its system, the height it goes at over the floor, and a size other than the system's. */
  run = $state<{ systemId: string; h: number; size: Section | null }>({ systemId: '', h: 0.5, size: null });
  /** In 3D, the building seen through so that its services show. */
  through = $state(false);
  /** The steel as it is built: whether it is drawn so, what its colours say, and the piece or the joint chosen. */
  steel = $state<{ on: boolean; colours: 'part' | 'state'; alone: boolean; picked: string; list: boolean; /** Where the 3D view is asked to go next. */ aim?: { at: Vec3; side?: Vec3 } }>({ on: true, colours: 'part', alone: false, picked: '', list: false });
  space = new SpaceTools();
  sectionDepth = $state(8);
  dimensions = $state(false);
  side = $state<'' | 'background' | 'copy' | 'weights' | 'storey' | 'network'>('');
  /** A picture being scaled or moved by two points marked on the plan. */
  lay = $state<{ id: string; what: 'scale' | 'move'; a: P2 | null; b: P2 | null } | null>(null);
  sheets = $state<{ off: string[]; format: SheetFormat; scale: number; dimensions: boolean; at: number; /** The issue on screen, and the one it is compared with. */ seen: string; against: string }>({ off: ['steel:units', 'steel:singles'], format: 'A2', scale: 0, dimensions: true, at: 0, seen: '', against: '' });
  permit = $state<{ tab: 'lot' | 'rooms' | 'review'; show: Verdict | ''; purpose: string; dwelling: string; corners: P2[] | null }>({ tab: 'lot', show: '', purpose: 'living', dwelling: 'A', corners: null });
  inspectorOpen = $state(false);

  pick(uids: Iterable<string>): void { this.selected = new Set(uids); this.inspectorOpen = this.selected.size > 0; }
  toggle(uid: string): void { const s = new Set(this.selected); if (!s.delete(uid)) s.add(uid); this.pick(s); }
  use(tool: BimTool): void { this.tool = tool; if (tool !== 'select') this.pick([]); }
}
export const bimUi = new BimUi();

/** The centre line of a wall drawn by its centre or by one of its faces, seen from its start. */
export function centreLine(a: P2, b: P2, thickness: number, side: WallSide): { a: P2; b: P2 } {
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  if (side === 'centre' || L < 1e-9) return { a, b };
  const k = ((side === 'left' ? -1 : 1) * thickness) / 2 / L, d = { x: -(b.y - a.y) * k, y: (b.x - a.x) * k };
  return { a: { x: a.x + d.x, y: a.y + d.y }, b: { x: b.x + d.x, y: b.y + d.y } };
}

/** The sides' slopes of a rectangular roof outline for the shape asked; a gable's ridge runs along its longer side. */
export function slopesFor(shape: RoofShape, outline: readonly P2[], slope: number): number[] {
  if (shape === 'flat') return outline.map(() => 0);
  if (shape === 'hip') return outline.map(() => slope);
  const long = Math.hypot(outline[1]!.x - outline[0]!.x, outline[1]!.y - outline[0]!.y) >= Math.hypot(outline[2]!.x - outline[1]!.x, outline[2]!.y - outline[1]!.y) ? 0 : 1;
  return outline.map((_, i) => (shape === 'gable' ? (i % 2 === long ? slope : 0) : i === long ? slope : 0));
}
