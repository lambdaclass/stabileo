/** A member turned by its stated local y, by its roll or by its section's rotation stands the same, wherever its place is read. */
import { beforeEach, describe, expect, it } from 'vitest';
import { modelStore, uiStore } from '../../store';
import { levelCentres } from '../../engine/building/level-centres';
import { columnStacks, repeatedStacks } from '../../engine/design/column-stacks';
import { computeLocalAxes3D, sectionTurn, zPointsDown } from '../../engine/local-axes-3d';
import { setLevelReference } from '../../store/placement';
import { columnsAtLevel, resizeColumnPiece } from '../../model/building/draw-on-plan';
import type { Element } from '../../store/model.svelte';

type Words = 'roll' | 'section' | 'local y';
const WORDS: Words[] = ['roll', 'section', 'local y'];

beforeEach(() => { modelStore.clear(); uiStore.analysisMode = 'pro'; });

const material = () => modelStore.addMaterial({ name: 'H-30', e: 25740, nu: 0.2, rho: 25, fy: 30, fc: 30 } as never);
const rect = (b: number, h: number, rotation = 0) => modelStore.addSection({ name: `${b}×${h}`, shape: 'rect', b, h, a: b * h, iy: (b * h ** 3) / 12, iz: (h * b ** 3) / 12, j: 0.002, ...(rotation ? { rotation } : {}) } as never);

/** A member turned `deg` about its axis, said each way. */
function member(i: number, j: number, m: number, size: [number, number], deg: number, words: Words): number {
  const e = modelStore.addElement(i, j, 'frame');
  modelStore.updateElement(e, { materialId: m, sectionId: rect(...size, words === 'section' ? deg : 0) });
  if (words === 'roll') modelStore.updateElement(e, { rollAngle: deg });
  if (words === 'local y') {
    const P = (id: number) => { const n = modelStore.nodes.get(id)!; return { id, x: n.x, y: n.y, z: n.z ?? 0 }; };
    const [localYx, localYy, localYz] = computeLocalAxes3D(P(i), P(j), undefined, deg).ey;
    modelStore.updateElement(e, { localYx, localYy, localYz } as Partial<Element>);
  }
  return e;
}
const turnOf = (id: number) => { const e = modelStore.elements.get(id)!; return sectionTurn(e, modelStore.nodes.get(e.nodeI)!, modelStore.nodes.get(e.nodeJ)!, modelStore.sections); };

describe.each(WORDS)('turned by its %s', (words) => {
  it('is told turned the same', () => {
    const m = material(), [a, b, c] = [modelStore.addNode(0, 0, 0), modelStore.addNode(5, 0, 0), modelStore.addNode(0, 0, 3)];
    for (const deg of [30, 90, 180, -60]) for (const to of [b, c]) {
      const id = member(a, to, m, [0.3, 0.6], deg, words), e = modelStore.elements.get(id)!;
      expect(Math.cos(((turnOf(id) - deg) * Math.PI) / 180), `${deg}° to ${to}`).toBeCloseTo(1, 9);
      expect(zPointsDown(e, modelStore.nodes.get(a)!, modelStore.nodes.get(to)!, modelStore.sections)).toBe(to === b && deg === 180);
    }
  });

  it('stiffens its level the same way', () => {
    const m = material(), at = [[0, 0], [6, 0], [0, 4], [6, 4]] as const;
    at.forEach(([x, y], k) => { const i = modelStore.addNode(x, y, 0), j = modelStore.addNode(x, y, 3); modelStore.addSupport(i, 'fixed3d'); member(i, j, m, [0.3, 0.6], k % 2 ? 90 : 0, words); });
    const level = levelCentres({ nodes: modelStore.nodes, elements: modelStore.elements, sections: modelStore.sections, materials: modelStore.materials, quads: new Map(), loads: [], massFactor: () => 1, levels: [{ id: 'N0', name: 'N0', z: 0 }, { id: 'N1', name: 'N1', z: 3 }] } as never).find((l) => l.levelId === 'N1');
    const EI = (b: number, h: number) => (25740e3 * b * h ** 3) / 12, k = (ei: number) => (12 * ei) / 27;
    const strong = k(EI(0.3, 0.6)), weak = k(EI(0.6, 0.3));
    expect(level!.kx).toBeCloseTo(2 * strong + 2 * weak, 3);
    expect(level!.cr!.y).toBeCloseTo(2, 9);
    expect(level!.cr!.x).toBeCloseTo((6 * strong) / (strong + weak), 6);
  });

  it('repeats only the columns turned as it is', () => {
    const m = material();
    const column = (x: number, w: Words, deg: number) => member(modelStore.addNode(x, 0, 0), modelStore.addNode(x, 0, 3), m, [0.3, 0.6], deg, w);
    const plain = column(0, 'roll', 0), turned = column(4, words, 90), again = column(8, words, 90);
    const section = modelStore.elements.get(plain)!.sectionId;
    if (words !== 'section') for (const id of [turned, again]) modelStore.updateElement(id, { sectionId: section });
    else modelStore.updateElement(again, { sectionId: modelStore.elements.get(turned)!.sectionId });
    const groups = repeatedStacks(columnStacks({ nodes: modelStore.nodes as never, elements: modelStore.elements, columns: modelStore.elements.keys() }));
    expect(groups.map((g) => g.map((s) => s.lifts[0]!.id))).toEqual([[turned, again]]);
  });

  it('shows its side in plan, and keeps it when it is resized', () => {
    const m = material(), id = member(modelStore.addNode(0, 0, 0), modelStore.addNode(0, 0, 3), m, [0.3, 0.6], 90, words);
    const sides = () => { const f = columnsAtLevel(3).find((c) => c.element === id)!.footprint; return [Math.abs(f.u.x) * f.b + Math.abs(f.v.x) * f.h, Math.abs(f.u.y) * f.b + Math.abs(f.v.y) * f.h]; };
    expect(sides()[0]).toBeCloseTo(0.3, 9); expect(sides()[1]).toBeCloseTo(0.6, 9);
    expect(resizeColumnPiece(id, 0.3, 0.8, [0, 0])).toBe(true);
    expect(sides()[0]).toBeCloseTo(0.3, 9); expect(sides()[1]).toBeCloseTo(0.8, 9);
  });

  it('hangs a beam from its level by its vertical side', () => {
    const m = material(), [a, b] = [modelStore.addNode(0, 0, 3), modelStore.addNode(5, 0, 3)];
    const id = member(a, b, m, [0.5, 0.2], 90, words);
    setLevelReference('slabTop');
    expect(modelStore.elements.get(id)!.offset?.i?.z).toBeCloseTo(-0.25, 9);
  });
});
