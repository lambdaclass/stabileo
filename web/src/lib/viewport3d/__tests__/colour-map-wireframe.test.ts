/**
 * A colour map must reach the members that wireframe actually draws.
 *
 * `ctx.elementGroups` is a partial registry: in wireframe render mode a plain
 * member is drawn by the batched LineSegments2 and gets no Group of its own
 * (see `needsGroup` in scene-sync), so on a model without hinges the map is
 * EMPTY. Every colour map walked that map, so "Member colour" — and the
 * heatmap, and the verification colours — painted nothing at all in the
 * default render mode while still reporting `colorMapApplied = true`. The
 * member stayed grey and the feature looked broken rather than absent.
 *
 * The model is the element registry; the group is optional decoration. These
 * tests drive syncColorMap3D with no groups whatsoever and read the colour off
 * the batched mesh, which is the thing on screen.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as THREE from 'three';
import { modelStore, resultsStore, uiStore } from '../../store';
import { ElementsBatched } from '../../three/elements-batched';
import { syncColorMap3D, syncVerificationLabels, type ResultsSyncContext } from '../results-sync';
import { sampleMemberMap } from '../member-map-samples';
import { computeEnvelope3D } from '../../engine/wasm-solver';
import * as visuals from '../../three/selection-helpers';
import { COLORS, axialForceColor } from '../../three/selection-helpers';

/** Two members, no hinges — so wireframe builds no groups for either. */
function twoBarModel(): { tie: number; strut: number } {
  modelStore.clear();
  const n1 = modelStore.addNode(0, 0, 0);
  const n2 = modelStore.addNode(4, 0, 0);
  const n3 = modelStore.addNode(4, 0, 3);
  return {
    tie: modelStore.addElement(n1, n2, 'frame'),
    strut: modelStore.addElement(n2, n3, 'frame'),
  };
}

function context(batched: ElementsBatched): ResultsSyncContext {
  return {
    initialized: true,
    resultsParent: new THREE.Group(),
    scene: new THREE.Scene(),
    elementGroups: new Map(), // wireframe: no groups, and that is the point
    elementsBatched: batched,
    shellGroups: new Map(),
    deformedGroup: null, diagramGroup: null, overlayDiagramGroup: null,
    reactionGroup: null, constraintForcesGroup: null, nodeLabelsGroup: null,
    elementLabelsGroup: null, lengthLabelsGroup: null, shellLabelsGroup: null, verificationLabelsGroup: null,
    lastDeformedAnimScale: null, lastDespieceSep: null,
    colorMapApplied: false,
  };
}

/** Minimal solved state: only the axial pair the colour map reads. */
function publishAxial(forces: Array<{ elementId: number; n: number }>): void {
  resultsStore.setResults3D({
    displacements: [],
    reactions: [],
    elementForces: forces.map(f => ({
      elementId: f.elementId,
      nStart: f.n, nEnd: f.n,
      vyStart: 0, vyEnd: 0, vzStart: 0, vzEnd: 0,
      tStart: 0, tEnd: 0,
      myStart: 0, myEnd: 0, mzStart: 0, mzEnd: 0,
      length: 1,
    })),
  } as unknown as NonNullable<typeof resultsStore.results3D>);
}

const TENSION = axialForceColor(1);
const COMPRESSION = axialForceColor(-1);

describe('colour maps in wireframe render mode (no element groups)', () => {
  beforeEach(() => {
    uiStore.renderMode3D = 'wireframe';
    resultsStore.clear3D();
    resultsStore.diagramType = 'none';
  });

  it('axial member colour reaches the batched mesh with no groups at all', () => {
    const { tie, strut } = twoBarModel();
    const eb = new ElementsBatched();
    eb.upsert(tie, 0, 0, 0, 4, 0, 0);
    eb.upsert(strut, 4, 0, 0, 4, 3, 0);
    const ctx = context(eb);

    publishAxial([{ elementId: tie, n: 120 }, { elementId: strut, n: -80 }]);
    resultsStore.diagramType = 'axialColor';
    syncColorMap3D(ctx);

    expect(ctx.colorMapApplied).toBe(true);
    expect(eb.getBaseColor(tie), 'tie should be the tension colour').toBe(TENSION);
    expect(eb.getBaseColor(strut), 'strut should be the compression colour').toBe(COMPRESSION);
  });

  it('distinguishes a mixed-sign bar under a midspan axial force from an unloaded member', () => {
    const { tie, strut } = twoBarModel();
    const eb = new ElementsBatched();
    eb.upsert(tie, 0, 0, 0, 4, 0, 0);
    eb.upsert(strut, 4, 0, 0, 4, 3, 0);
    publishAxial([{ elementId: tie, n: 5 }, { elementId: strut, n: 0 }]);
    const r = resultsStore.results3D!;
    const mixed = { ...r.elementForces[0], length: 4, nEnd: -5, pointLoadsX: [{ a: 2, p: 10 }] };
    resultsStore.setResults3D({ ...r, elementForces: [mixed, r.elementForces[1]] });
    resultsStore.diagramType = 'axialColor';
    syncColorMap3D(context(eb));
    expect(eb.getBaseColor(tie)).toBe(0x895a70);
    expect(eb.getBaseColor(tie)).not.toBe(eb.getBaseColor(strut));
    expect([TENSION, COMPRESSION]).not.toContain(eb.getBaseColor(tie));
  });

  it('known wrong result: #2491 paints and summarizes signed envelope curves for both members', async () => {
    const { tie, strut } = twoBarModel();
    const eb = new ElementsBatched();
    eb.upsert(tie, 0, 0, 0, 4, 0, 0);
    eb.upsert(strut, 4, 0, 0, 4, 3, 0);
    publishAxial([{ elementId: tie, n: -1 }, { elementId: strut, n: 1 }]);
    const r = resultsStore.results3D!;
    const elements = [{ elementId: tie, tPositions: [0, 1], posValues: [3, 4], negValues: [0, 0] },
      { elementId: strut, tPositions: [0, 1], posValues: [2, 1], negValues: [-7, -3] }];
    const component = (value: number) => ({ elements: elements.map(e => ({ ...e,
      posValues: [Math.max(0, value), 0], negValues: [0, Math.min(0, value)] })) });
    resultsStore.setCombinationResults3D(new Map(), new Map([[1, r]]), {
      axial: { kind: 'axial', globalMax: 7, elements }, momentY: component(3), momentZ: component(-4),
      shearY: component(-8), shearZ: component(15), maxAbsResults3D: r,
    } as never);
    resultsStore.activeView = 'envelope';
    resultsStore.diagramType = 'axialColor';
    syncColorMap3D(context(eb));
    expect(eb.getBaseColor(tie)).toBe(TENSION);
    expect(eb.getBaseColor(strut)).toBe(0x895a70);
    uiStore.analysisMode = '3d';
    const { whatIf } = await import('../../store/whatif.svelte');
    expect(whatIf.screenResponse()).toMatchObject({ axial: 7, moment: 5, shear: 17, componentEnvelopeBound: true });
  });

  it.each(['abs', 'srss'] as const)('does not color an unsigned %s envelope as tension', method => {
    const { tie } = twoBarModel();
    const eb = new ElementsBatched();
    eb.upsert(tie, 0, 0, 0, 4, 0, 0);
    publishAxial([{ elementId: tie, n: -5 }]);
    const r = resultsStore.results3D!;
    resultsStore.diagramType = 'axialColor';
    syncColorMap3D(context(eb));
    expect(eb.getBaseColor(tie)).toBe(COMPRESSION);
    const member = r.elementForces[0]!;
    resultsStore.setResults3D({ ...r, elementForces: [{ ...member, combined: { method, parts: [member] } }] });
    resultsStore.diagramType = 'axialColor';
    syncColorMap3D(context(eb));
    expect([TENSION, COMPRESSION]).not.toContain(eb.getBaseColor(tie));
    expect(eb.getBaseColor(tie)).toBe(COLORS.frameWire);
    const unsigned = resultsStore.results3D!;
    for (const order of [[r, unsigned], [unsigned, r]]) expect(() => computeEnvelope3D(order)).toThrow(/extrema/i);
    const elements = [{ elementId: tie, tPositions: [0, 1], posValues: [5, 5], negValues: [0, 0] }];
    resultsStore.setCombinationResults3D(new Map(), new Map([[1, unsigned]]), { axial: { kind: 'axial', globalMax: 5, elements }, maxAbsResults3D: unsigned } as never);
    resultsStore.activeView = 'envelope';
    resultsStore.diagramType = 'axialColor';
    syncColorMap3D(context(eb));
    expect(eb.getBaseColor(tie)).toBe(COLORS.frameWire);
  });

  it('turning the map off restores the per-type base colour', () => {
    const { tie, strut } = twoBarModel();
    const eb = new ElementsBatched();
    eb.upsert(tie, 0, 0, 0, 4, 0, 0);
    eb.upsert(strut, 4, 0, 0, 4, 3, 0);
    const ctx = context(eb);

    publishAxial([{ elementId: tie, n: 120 }, { elementId: strut, n: -80 }]);
    resultsStore.diagramType = 'axialColor';
    syncColorMap3D(ctx);
    resultsStore.diagramType = 'none';
    syncColorMap3D(ctx);

    expect(ctx.colorMapApplied).toBe(false);
    expect(eb.getBaseColor(tie)).not.toBe(TENSION);
    expect(eb.getBaseColor(strut)).not.toBe(COMPRESSION);
    // Both are frames, so both land on the same wireframe grey.
    expect(eb.getBaseColor(tie)).toBe(eb.getBaseColor(strut));
  });
});

it('paints both signs of the calculated envelope of two opposite axial tip loads', () => {
  modelStore.clear();
  resultsStore.clear3D();
  const root = modelStore.addNode(0, 0, 0);
  const tip = modelStore.addNode(4, 0, 0);
  const bar = modelStore.addElement(root, tip);
  modelStore.addSupport(root, 'fixed3d');
  const cases = [3, -7].map(force => {
    const load = modelStore.addNodalLoad3D(tip, force, 0, 0, 0, 0, 0);
    const result = modelStore.solve3D();
    if (!result || typeof result === 'string') throw Error(String(result));
    modelStore.removeLoad(load);
    return result;
  });
  const envelope = computeEnvelope3D(cases)!;
  expect(Math.max(...envelope.axial.elements[0].posValues)).toBeCloseTo(3, 12);
  expect(Math.min(...envelope.axial.elements[0].negValues)).toBeCloseTo(-7, 12);
  resultsStore.setCombinationResults3D(new Map(cases.map((r, i) => [i + 1, r])), new Map(), envelope);
  resultsStore.activeView = 'envelope';
  resultsStore.diagramType = 'axialColor';
  const batched = new ElementsBatched();
  batched.upsert(bar, 0, 0, 0, 4, 0, 0);
  syncColorMap3D(context(batched));
  expect(batched.getBaseColor(bar)).toBe(0x895a70);
});

it('known wrong result: #2491 labels a visible frame whose axial record is absent', async () => {
  const { t } = await import('../../i18n');
  const { tie, strut } = twoBarModel();
  const eb = new ElementsBatched();
  eb.upsert(tie, 0, 0, 0, 4, 0, 0);
  eb.upsert(strut, 4, 0, 0, 4, 0, 3);
  publishAxial([{ elementId: tie, n: 5 }]);
  resultsStore.diagramType = 'axialColor';
  resultsStore.showDiagramValues = false;
  const label = vi.spyOn(visuals, 'createTextSpriteCached').mockImplementation(() => new THREE.Sprite());
  try {
    const ctx = context(eb);
    syncVerificationLabels(ctx);
    expect(label.mock.calls).toEqual([[t('whatif.paint.axialUnavailable'), '#e8eef4', 32]]);
    expect(ctx.verificationLabelsGroup?.children.map(s => s.position.toArray())).toEqual([[4, 0.15, 1.5]]);
  } finally { label.mockRestore(); resultsStore.showDiagramValues = true; }
});

describe('values beside the coloured members in 3D', () => {
  const texts = (ctx: ResultsSyncContext) => {
    const label = vi.spyOn(visuals, 'createTextSpriteCached').mockImplementation(() => new THREE.Sprite());
    try {
      syncColorMap3D(ctx);
      syncVerificationLabels(ctx);
      return label.mock.calls.map((c) => c[0]);
    } finally { label.mockRestore(); }
  };
  const drawn = (...ids: number[]) => {
    const eb = new ElementsBatched();
    ids.forEach((id, i) => eb.upsert(id, 4 * i, 0, 0, 4 * i + 4, 0, 0));
    return context(eb);
  };
  beforeEach(() => {
    resultsStore.clear3D();
    uiStore.renderMode3D = 'wireframe';
    uiStore.unitSystem = 'SI';
    resultsStore.showDiagramValues = true;
  });

  it('writes the signed axial force of the member colour, and follows Show values', () => {
    const { tie, strut } = twoBarModel();
    publishAxial([{ elementId: tie, n: 120 }, { elementId: strut, n: -80 }]);
    resultsStore.diagramType = 'axialColor';
    expect(texts(drawn(tie, strut))).toEqual(['+120.0 kN', '-80.0 kN']);
    resultsStore.showDiagramValues = false;
    expect(texts(drawn(tie, strut))).toEqual([]);
  });

  /** A simple span whose largest moment is between the map's stations. */
  function simpleSpan(force = -30) {
    modelStore.clear();
    for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
    uiStore.analysisMode = '3d'; uiStore.includeSelfWeight = false;
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(6, 0, 0);
    const id = modelStore.addElement(a, b, 'frame');
    modelStore.addSupport(a, 'pinned3d');
    modelStore.addSupport(b, 'custom3d', undefined, { dofRestraints: { tx: false, ty: true, tz: true, rx: true, ry: false, rz: false } });
    modelStore.addPointLoadOnElement3D(id, 2, 0, force);
    const r = modelStore.solve3D(false, false, false);
    if (!r || typeof r === 'string') throw Error(String(r));
    return { id, r };
  }

  it.each([-30, 30])('writes the peak along the member of the colour map, in its unit (%s kN)', (force) => {
    const { id, r } = simpleSpan(force);
    resultsStore.setResults3D(r);
    resultsStore.diagramType = 'colorMap';
    resultsStore.colorMapKind = 'momentY';
    expect(texts(drawn(id))).toEqual(['40.00 kN·m']);
    expect(resultsStore.colourScale!.max).toBeCloseTo(40, 3);
    resultsStore.colorMapKind = 'sigmaMax';
    const [stress] = texts(drawn(id));
    expect(stress).toMatch(/ MPa$/);
    expect(parseFloat(stress!)).toBeCloseTo(resultsStore.colourScale!.max, 0);
    resultsStore.showDiagramValues = false;
    expect(texts(drawn(id))).toEqual([]);
  });

  it('reads an envelope from its curves, and writes no stress for one', () => {
    const { id, r } = simpleSpan();
    resultsStore.setCombinationResults3D(new Map([[1, r]]), new Map(), computeEnvelope3D([r])!);
    resultsStore.activeView = 'envelope';
    resultsStore.diagramType = 'colorMap';
    resultsStore.colorMapKind = 'momentY';
    const [moment] = texts(drawn(id));
    expect(parseFloat(moment!)).toBeGreaterThan(39);
    expect(parseFloat(moment!)).toBeLessThanOrEqual(40);
    resultsStore.colorMapKind = 'vonMises';
    expect(texts(drawn(id))).toEqual([]);
    const forces = new Map(r.elementForces.map((f) => [f.elementId, f]));
    expect(sampleMemberMap([id], forces, 'vonMises', computeEnvelope3D([r])).samples.size).toBe(0);
  });
});
