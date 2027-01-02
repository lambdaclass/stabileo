import { architecture } from '../store/architecture';
import { historyStore } from '../store';
import { addFloor, addOpening, addRoomAt, addSection, addSeparator, architectureCopied, updateRoom } from './edit-architecture';
import { addBeam, addColumn, addSlab } from './edit-structure';
import { constructionProps } from '../engine/architecture/architecture';
import { fresh, liveOnSlabs, wallsOn, type Line, type Tr } from './examples';
import { commitArchitecture, currentBuilding } from './project';
import { addStair } from './stairs';
import { setStoreyHeight } from './storey-height';
import { applyWeights } from './weights';
import type { Purpose } from './permit/types';
import { AR_CABA } from './permit/codes/ar-caba';

const at = (x: number, y: number) => ({ x, y });
const W = 10, D = 18, E = 0.105;

/** Flats between party walls on a lot of 10 by 40 m, ready to be read against the code: two homes a storey, one window and one door short, and a street width nobody has given yet. */
export function exampleFlats(tr: Tr): void {
  fresh(tr('bim.example.flats'), tr, 4, 3);
  const level = (n: number) => currentBuilding().levels[n]!;
  setStoreyHeight(level(0).id, 3.4);
  commitArchitecture({ openingTypes: [...(architecture().openingTypes ?? []), { id: 'bim-v240', name: 'V240', kind: 'window', width: 2.4, height: 2, sill: 0.05, leaves: 2, operation: 'sliding' }, { id: 'bim-v210', name: 'V210', kind: 'window', width: 2.1, height: 1.9, sill: 0.15, leaves: 2, operation: 'sliding' }] });

  const xs = [E, 5.5, W - E], ys = [0.2, 6.6, 11.4, D - 0.2];
  for (let s = 0; s < 4; s++) {
    for (const x of xs) for (const y of ys) addColumn(at(x, y), level(s).id, 0.4, 0.2);
    const up = level(s + 1).id;
    for (const y of ys) for (const i of [0, 1]) addBeam(at(xs[i]!, y), at(xs[i + 1]!, y), up, 0.2, 0.5);
    for (const x of xs) for (const j of [0, 1, 2]) addBeam(at(x, ys[j]!), at(x, ys[j + 1]!), up, 0.2, 0.5);
    for (const i of [0, 1]) for (const j of [0, 1, 2]) addSlab([at(xs[i]!, ys[j]!), at(xs[i + 1]!, ys[j]!), at(xs[i + 1]!, ys[j + 1]!), at(xs[i]!, ys[j + 1]!)], up, 0.16);
    if (s < 3) addSlab([at(0.4, 0.2), at(W - 0.4, 0.2), at(W - 0.4, -1.2), at(0.4, -1.2)], up, 0.14);
  }

   const shell: Line[] = [[E, E, W - E, E], [W - E, E, W - E, D - E], [W - E, D - E, E, D - E], [E, D - E, E, E]];
  const rooms = (n: number, list: ReadonlyArray<[number, number, Purpose, string?]>) => {
    const l = level(n), finish = architecture().constructions.find((c) => c.id === 'bim-f1');
    for (const [x, y, purpose, dwelling] of list) {
      const id = addRoomAt(l.id, at(x, y), tr(`bim.purpose.${purpose}`)), r = architecture().rooms.find((q) => q.id === id);
      if (!r) throw new Error(`example room: ${n} ${purpose} ${id}`);
      updateRoom(id, { purpose, ...(dwelling ? { dwelling } : {}), ...(purpose === 'living' || purpose === 'bedroom' ? { roomClass: '1' } : {}) });
      if (finish && purpose !== 'stair' && purpose !== 'lift') addFloor({ levelId: l.id, outline: r.outline, ...(r.holes ? { holes: r.holes } : {}), role: 'floor', constructionId: finish.id, offset: constructionProps(finish).thickness });
    }
  };
  const core = (n: number) => {
    const [front, back] = wallsOn(n, [[E, 6.6, W - E, 6.6], [E, 11.4, W - E, 11.4]], 'bim-w20') as [string, string];
    const [stair, , lift] = wallsOn(n, [[3, 6.6, 3, 11.4], [7.9, 6.6, 7.9, 11.4], [7.9, 8.9, W - E, 8.9]], 'bim-w10') as [string, string, string];
    return { front, back, stair, lift };
  };

  const ground = wallsOn(0, shell, 'bim-w20', true) as [string, string, string, string], g = core(0);
  wallsOn(0, [[6.8, E, 6.8, 6.6]], 'bim-w10');
  addOpening(ground[0], 'bim-d160', 8.3); addOpening(ground[0], 'bim-v240', 3.4); addOpening(ground[2], 'bim-d160', 5); addOpening(g.front, 'bim-d90', 7.3 - E); addOpening(g.back, 'bim-d90', 5.4); addOpening(g.stair, 'bim-d90', 0.9);
  rooms(0, [[3, 3, 'shop'], [8.3, 3, 'entrance'], [1.5, 9, 'stair'], [5.5, 9, 'hall'], [8.9, 7.7, 'plant'], [8.9, 10, 'lift'], [5, 15, 'parking']]);

  const n = 1;
  const [front, , back] = wallsOn(n, shell, 'bim-w20', true) as [string, string, string, string], c = core(n);
  addOpening(front, 'bim-v240', 2.7); addOpening(front, 'bim-v210', 7.6); addOpening(back, 'bim-v240', W - E - 2.8); addOpening(back, 'bim-v180', W - E - 7.7);
  addOpening(c.front, 'bim-d90', 4.1); addOpening(c.back, 'bim-d90', 4.1); addOpening(c.stair, 'bim-d90', 0.9);
  for (const [y, side] of [[4.6, 1], [13.4, -1]] as const) {
    const far = side > 0 ? E : D - E, near = side > 0 ? 6.6 : 11.4;
    const [strip, split, bath] = wallsOn(n, [[2.7, y, W - E, y], [5.5, far, 5.5, y], [5.5, y, 5.5, near], [8, y, 8, near]], 'bim-w10') as [string, string, string];
    addSeparator(level(n).id, at(E, y), at(2.7, y)); wallsOn(n, [[2.7, y, 2.7, near]], 'bim-w10');
    addOpening(strip, 'bim-d90', 1.4); addOpening(split, 'bim-d90', 3.7); addOpening(bath, side > 0 ? 'bim-d80' : 'bim-d90', 1); addOpening(strip, 'bim-d90', 6.3);
    const k = side > 0 ? 'A' : 'B', inner = y + side;
    rooms(n, [[2.5, y - side * 2, 'living', k], [7.7, y - side * 2, 'bedroom', k], [1.4, inner, 'cooking', k], [4.1, inner, 'passage', k], [6.7, inner, 'bath', k], [8.9, inner, 'storage', k]]);
  }
  rooms(n, [[1.5, 9, 'stair'], [5.5, 9, 'hall'], [8.9, 7.7, 'plant'], [8.9, 10, 'lift']]);
  commitArchitecture(architectureCopied(architecture(), level(1).id, [level(2).id, level(3).id]).next);
  for (let n = 0; n < 3; n++) addStair([at(2.3, n ? 8.175 : 7.94), at(2.3, 10.7), at(0.9, 10.7), at(0.9, n ? 7.9 : 7.67)], level(n).id, { width: 1.2, waist: 0.16, live: 3 });

  commitArchitecture({ permit: { code: AR_CABA.id, doorLoss: { width: 0.08, height: 0.05 }, lot: { outline: [at(0, 0), at(W, 0), at(W, 40), at(0, 40)], front: 0, datum: level(0).z, unit: 'usam', blockDepth: 100, blockSpecial: false, corner: false, nearCorner: false } } });
  addSection(at(1.6, -3), at(1.6, D + 2), W); addSection(at(-1, 9), at(W + 1, 9), D);
  liveOnSlabs(tr('bim.example.live')); applyWeights();
  historyStore.clear();
}
