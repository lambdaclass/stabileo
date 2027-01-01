import { afterEach, expect, it } from 'vitest';
import { render } from 'svelte/server';
import AxesFigure from '../AxesFigure.svelte';
import { allChoices, makeFrame, DEFAULT_AXES } from '../../../lib/axes/frame';
import { axesStore } from '../../../lib/axes/axes.svelte';
import { twoD } from '../../../lib/axes/display';
import { drawMomentSymbol } from '../../../lib/canvas/draw-loads';
import { solve } from '../../../lib/engine/wasm-solver';
import ToolLoadOptions from '../../floating-tools/ToolLoadOptions.svelte';
import { modelStore, uiStore } from '../../../lib/store';
import { buildWrittenLoads, blankWriteForm } from '../../../lib/model/loads/write-load';
import { typedFrame } from '../../../lib/axes/typed-frame';
import { memberRef3D } from '../../../lib/engine/solver-service';
import { addLoads } from '../../../lib/store/load-ops';

afterEach(() => axesStore.reset());

it('the arrow of the plane figure turns the way a moment typed positive is drawn and solved, in every frame', () => {
  for (const c of [DEFAULT_AXES, ...allChoices()]) {
    axesStore.choice = c;
    const typed = twoD.fromRot(1);
    const arcs: boolean[] = [];
    const ctx = new Proxy({} as CanvasRenderingContext2D, { get: (_, k) => k === 'arc' ? (...a: unknown[]) => arcs.push(a[5] as boolean) : () => {}, set: () => true });
    drawMomentSymbol(ctx, 0, 0, typed, 'red');
    const html = render(AxesFigure, { props: { frame: axesStore.frame, kind: 'plane' } }).body;
    expect(html, JSON.stringify(c)).toContain(arcs[0] ? 'A28,28 0 1,0' : 'A28,28 0 1,1');

    const solved = solve({
      nodes: new Map([[1, { id: 1, x: 0, z: 0 }], [2, { id: 2, x: 4, z: 0 }]]), materials: new Map([[1, { id: 1, e: 200000, nu: 0.3 }]]), sections: new Map([[1, { id: 1, a: 0.01, iz: 1e-4 }]]),
      elements: new Map([[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }]]),
      supports: new Map([[1, { id: 1, nodeId: 1, type: 'fixed' }]]), loads: [{ type: 'nodal', data: { nodeId: 2, fx: 0, fz: 0, my: typed } }],
    } as never);
    expect(solved.displacements.find((d) => d.nodeId === 2)!.uz > 0, 'the free end of a cantilever fixed on its left rises under a counterclockwise couple').toBe(arcs[0]);
  }
});

it('reported #1986 gravity is parallel to physical down with every selected up name', () => {
  for (const c of allChoices()) {
    const html = render(AxesFigure, { props: { frame: makeFrame(c), kind: 'space' } }).body;
    expect(html).toContain('d="M160,13 L160,41"');
    expect(html).toContain(`g · ${c.up[0] === '+' ? '−' : '+'}${c.up[1]}`);
  }
});

it('reported #1986 distributed inputs are user signed and placement converts them', () => {
  axesStore.choice = { up: '-Y', right: '+X', hand: 'right' };
  uiStore.analysisMode = 'pro';
  uiStore.loadType = 'distributed';
  uiStore.distLoadFrame3D = 'global';
  uiStore.loadValueZ = 7;
  const html = render(ToolLoadOptions).body;
  expect(html).toContain('qYI:');
  modelStore.clear();
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0);
  const id = modelStore.addElement(a, b, 'frame');
  for (const frame of ['global', 'projected'] as const) {
    const form = blankWriteForm('distributed');
    form.frame = frame;
    form.q.yI = 7;
    const result = buildWrittenLoads(form, { caseId: 1, ids: [id], chain: false, node: n => modelStore.nodes.get(n), element: e => modelStore.elements.get(e), axes: e => memberRef3D(modelStore.model as never, e)?.axes ?? null, length: e => modelStore.getElementLength(e), toModel: typedFrame });
    expect('error' in result).toBe(false);
    if ('error' in result) throw new Error(result.error);
    expect(result.loads).toHaveLength(1);
    const before = modelStore.loads.length;
    addLoads(result.loads);
    expect(modelStore.loads).toHaveLength(before + 1);
    expect(modelStore.loads.at(-1)).toMatchObject({ type: 'distributed3d', data: { elementId: id, frame, qZI: -7, qZJ: -7 } });
  }
  modelStore.clear();
});
