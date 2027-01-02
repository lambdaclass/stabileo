import type { Vec3 } from '../solids';
import { moved, turned, type Cut } from './cut';
import type { Mark, Measure } from './measure';
import { ALL_SHOWN, type Showing } from './seen';
import type { Walker } from './walk';

export type SpaceMode = 'select' | 'cut' | 'measure' | 'walk';
/** What is being done on the building in space, which stays while another view is looked at. */
export class SpaceTools {
  mode = $state<SpaceMode>('select');
  cuts = $state.raw<readonly Cut[]>([]);
  /** The cut that moves. */
  cut = $state(0);
  from = $state.raw<Mark | null>(null);
  measures = $state.raw<readonly Measure[]>([]);
  walker = $state.raw<Walker | null>(null);
  showing = $state.raw<Showing>(ALL_SHOWN);

  use(mode: SpaceMode): void { this.mode = this.mode === mode ? 'select' : mode; this.from = null; if (this.mode !== 'walk') this.walker = null; }
  addCut(c: { p: Vec3; n: Vec3 }): void { const id = Math.max(0, ...this.cuts.map((q) => q.id)) + 1; this.cuts = [...this.cuts.slice(-5), { ...c, id }]; this.cut = id; }
  moveCut(at: number): void { this.cuts = this.cuts.map((c) => (c.id === this.cut ? moved(c, at) : c)); }
  turnCut(): void { this.cuts = this.cuts.map((c) => (c.id === this.cut ? turned(c) : c)); }
  dropCut(): void { this.cuts = this.cuts.filter((c) => c.id !== this.cut); this.cut = this.cuts.at(-1)?.id ?? 0; }
  mark(m: Mark): void { if (!this.from) { this.from = m; return; } this.measures = [...this.measures, { a: this.from, b: m }]; this.from = null; }
  /** Leaves what is half done, then the tool. */
  back(): boolean { if (this.from) { this.from = null; return true; } if (this.walker) { this.walker = null; return true; } if (this.mode !== 'select') { this.use('select'); return true; } return false; }
}
