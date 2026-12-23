/**
 * A joint's finite element model as three.js objects: the solids before the analysis, and after it
 * the meshes given thickness, displaced and painted on the scale of the field.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { colourFor } from '../colour-maps';
import { buildJointPreview, buildJointResult, deformationScale, fieldMap, fieldRange, fieldsOf, partRatio, plateField, type JointResultView } from '../joint-fe-meshes';
import type { FeAnalysis, FeCaseResult, FeJointGeometry, FePlateResult } from '../../connection/fe/types';

const geometry: FeJointGeometry = {
  plates: [
    { id: 'm1/web', part: 'm1', origin: [0, 0, 0], u: [1, 0, 0], v: [0, 0, 1], outline: [[0, 0], [0.2, 0], [0.2, 0.1], [0, 0.1]], openings: [], thickness: 0.01 },
    { id: 'endPlate', part: 'endPlate', origin: [0.2, -0.05, 0], u: [0, 1, 0], v: [0, 0, 1], outline: [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]], openings: [[[0.04, 0.04], [0.06, 0.04], [0.06, 0.06], [0.04, 0.06]]], thickness: 0.02 },
  ],
  bolts: [
    { id: 'b0', head: [0.19, 0, 0.05], end: [0.22, 0, 0.05], diameter: 0.016, headDiameter: 0.027, plates: ['m1/web', 'endPlate'], anchored: false },
    { id: 'a0', head: [0.19, 0.03, 0.05], end: [0.5, 0.03, 0.05], diameter: 0.02, headDiameter: 0.044, plates: ['endPlate'], anchored: true },
  ],
  welds: [{ id: 'm1/web>endPlate', plate: 'm1/web', to: 'endPlate', throat: 0.004, sides: 'both', from: [0.2, 0, 0], until: [0.2, 0, 0.1] }],
  ends: [],
};

const web: FePlateResult = {
  id: 'm1/web',
  nodes: [[0, 0, 0], [0.1, 0, 0], [0.2, 0, 0], [0, 0, 0.1], [0.1, 0, 0.1], [0.2, 0, 0.1]],
  quads: [[0, 1, 4, 3], [1, 2, 5, 4]],
  bearingZone: [false, true],
  displacement: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0.001], [0, 0, 0.002]],
  stress: [0, 50e3, 400e3, 0, 100e3, 200e3],
  plasticStrain: [0, 0, 0.01, 0, 0, 0.025],
  contactPressure: [0, 0, 0, 0, 0, 0],
  maxStress: 200e3,
  maxPlasticStrain: 0.025,
  utilization: 0.5,
};

const analysis: FeAnalysis = {
  loadFactor: 1, stop: 'completed', failure: null, steps: [], plates: [web], welds: [], bolts: [], ends: [], foundations: [], history: [],
  size: { nodes: 6, elements: 2, equations: 36 },
};

const result: FeCaseResult = {
  id: 'c1', analysis, utilization: 0.9, passes: true, detailingPasses: true, unbalancedForce: [0, 0, 0], unbalancedMoment: [0, 0, 0],
  checks: [
    { part: 'm1/web', kind: 'plateStrain', demand: 0.025, capacity: 0.05, ratio: 0.5, decides: true },
    { part: 'b0', kind: 'boltTension', demand: 30, capacity: 100, ratio: 0.3, decides: true },
    { part: 'b0@endPlate', kind: 'bearing', demand: 90, capacity: 100, ratio: 0.9, decides: true },
    { part: 'b01', kind: 'boltShear', demand: 150, capacity: 100, ratio: 1.5, decides: true },
    { part: 'm1/web>endPlate', kind: 'weldStress', demand: 100e3, capacity: 100e3, ratio: 1, decides: false },
    { part: 'm1/web>endPlate', kind: 'weldStrain', demand: 0.06, capacity: 0.05, ratio: 1.2, decides: true },
  ],
};

const view = (patch: Partial<JointResultView> = {}): JointResultView => ({ field: 'stress', range: fieldRange(analysis, 'stress', 0.05), deformation: 0, mesh: false, strainLimit: 0.05, ...patch });
const meshOf = (group: THREE.Object3D, name: string) => group.children.find((c) => c.name === name)!.children.find((c) => (c as THREE.Mesh).isMesh) as THREE.Mesh;
const box = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o);

describe('the fields of a plate', () => {
  it('reads each one in the unit it is shown in', () => {
    expect(plateField(web, 'stress', 0.05)[2]).toBeCloseTo(400, 12);
    expect(plateField(web, 'plasticStrain', 0.05)[5]).toBeCloseTo(2.5, 12);
    expect(plateField(web, 'utilization', 0.05)[5]).toBeCloseTo(0.5, 12);
    expect(plateField(web, 'displacement', 0.05)[5]).toBeCloseTo(2, 12);
    expect(plateField(web, 'contactPressure', 0.05)).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it('scales stress and strain to the largest value outside the bolt rings, and a field of zeros to a nominal span', () => {
    expect(fieldRange(analysis, 'stress', 0.05)).toEqual({ min: 0, max: 200 });
    expect(fieldRange(analysis, 'plasticStrain', 0.05)).toEqual({ min: 0, max: 2.5 });
    expect(fieldRange(analysis, 'utilization', 0.05)).toEqual({ min: 0, max: 1 });
    expect(fieldRange(analysis, 'displacement', 0.05)).toEqual({ min: 0, max: 2 });
    expect(fieldRange(analysis, 'contactPressure', 0.05)).toEqual({ min: 0, max: 1 });
    const elastic = { ...analysis, plates: [{ ...web, maxPlasticStrain: 0 }] };
    expect(fieldRange(elastic, 'plasticStrain', 0.05)).toEqual({ min: 0, max: 5 });
  });

  it('paints the strain averaged over its length, and the utilization of that average, the peak apart', () => {
    const averaged = { ...web, regularizedStrain: web.plasticStrain.map((e) => 0.6 * e), maxRegularizedStrain: 0.6 * web.maxPlasticStrain, strainLength: 0.01 };
    expect(plateField(averaged, 'averagedStrain', 0.05)[5]).toBeCloseTo(1.5, 12);
    expect(plateField(averaged, 'utilization', 0.05)[5]).toBeCloseTo(0.3, 12);
    expect(plateField(averaged, 'plasticStrain', 0.05)[5]).toBeCloseTo(2.5, 12);
    expect(fieldRange({ ...analysis, plates: [averaged] }, 'averagedStrain', 0.05)).toEqual({ min: 0, max: 1.5 });
    expect(plateField(web, 'averagedStrain', 0.05)[5]).toBeCloseTo(2.5, 12);
  });

  it('takes a part\'s ratio from its own checks and a bolt\'s bearing on every plate, not from a bolt whose id only begins alike', () => {
    expect(partRatio(result, 'b0')).toBe(0.9);
    expect(partRatio(result, 'm1/web')).toBe(0.5);
    expect(partRatio(result, 'none')).toBe(0);
    expect(partRatio({ ...result, checks: result.checks.filter((c) => c.kind !== 'weldStrain') }, 'm1/web>endPlate')).toBe(0);
  });

  it('draws the largest displacement as about a twentieth of the joint, on a round factor', () => {
    expect(deformationScale(analysis)).toBe(5);
    const still = { ...analysis, plates: [{ ...web, displacement: web.displacement.map(() => [0, 0, 0] as [number, number, number]) }] };
    expect(deformationScale(still)).toBe(1);
    const large = { ...analysis, plates: [{ ...web, displacement: web.displacement.map(() => [0, 0, 0.5] as [number, number, number]) }] };
    expect(deformationScale(large)).toBe(1);
  });
});

describe('the joint before the analysis', () => {
  const group = buildJointPreview(geometry);

  it('cuts each plate from its outline at its thickness, about its mid-plane', () => {
    const b = box(meshOf(group, 'm1/web'));
    expect(b.min.toArray().map((v) => +v.toFixed(6))).toEqual([0, -0.005, 0]);
    expect(b.max.toArray().map((v) => +v.toFixed(6))).toEqual([0.2, 0.005, 0.1]);
    const plate = box(meshOf(group, 'endPlate'));
    expect(plate.min.toArray().map((v) => +v.toFixed(6))).toEqual([0.19, -0.05, 0]);
    expect(plate.max.toArray().map((v) => +v.toFixed(6))).toEqual([0.21, 0.05, 0.1]);
  });

  it('paints the connection\'s own plates apart from the members\'', () => {
    const colour = (name: string) => (meshOf(group, name).material as THREE.MeshLambertMaterial).color.getHex();
    expect(colour('endPlate')).not.toBe(colour('m1/web'));
  });

  it('gives a bolt a shank, a head and a nut, and an anchor no nut', () => {
    const parts = (name: string) => group.children.find((c) => c.name === name)!.children.length;
    expect(parts('b0')).toBe(3);
    expect(parts('a0')).toBe(2);
    const shank = box(group.children.find((c) => c.name === 'b0')!.children[0]!);
    expect(shank.min.x).toBeCloseTo(0.19, 6);
    expect(shank.max.x).toBeCloseTo(0.22, 6);
  });

  it('lays a weld along its seam', () => {
    const weld = box(group.children.find((c) => c.name === 'm1/web>endPlate')!);
    expect(weld.min.z).toBeCloseTo(0, 6);
    expect(weld.max.z).toBeCloseTo(0.1, 6);
  });

  it('lays a fillet welded on both sides as a bead on each face of the plate, in the corner with the other', () => {
    const weld = group.children.find((c) => c.name === 'm1/web>endPlate')!;
    expect(weld.userData.weld).toBe('fillet');
    const beads = weld.children.filter((c) => (c as THREE.Mesh).isMesh).map((c) => box(c));
    expect(beads).toHaveLength(2);
    const leg = 0.004 * Math.SQRT2;
    expect(beads.map((b) => b.min.y + b.max.y).sort((a, b) => a - b).map(Math.sign)).toEqual([-1, 1]);
    for (const b of beads) {
      expect(b.max.x).toBeCloseTo(0.19, 6);
      expect(b.max.x - b.min.x).toBeGreaterThan(leg - 1e-9);
    }
  });

  it('draws a seam welded in full penetration as its own collar, apart from the fillets', () => {
    const butted = buildJointPreview({ ...geometry, welds: [], butts: [{ id: 'm1/web>endPlate', plate: 'm1/web', to: 'endPlate', from: [0.2, 0, 0], until: [0.2, 0, 0.1] }] });
    const weld = butted.children.find((c) => c.name === 'm1/web>endPlate')!;
    expect(weld.userData.weld).toBe('butt');
    const extent = box(weld);
    expect(extent.min.y).toBeLessThan(-0.005);
    expect(extent.max.y).toBeGreaterThan(0.005);
  });
});

describe('the joint under a combination', () => {
  it('gives the mesh its thickness, closes its border and paints each node on the field\'s scale', () => {
    const mesh = meshOf(buildJointResult(geometry, result, view()), 'm1/web');
    const position = mesh.geometry.getAttribute('position'), colour = mesh.geometry.getAttribute('color');
    expect(position.count).toBe(12);
    expect(mesh.geometry.getIndex()!.count).toBe(2 * 12 + 6 * 6);
    expect([position.getY(0), position.getY(6)].map((v) => +v.toFixed(6))).toEqual([-0.005, 0.005]);
    const expected = new THREE.Color(colourFor('shell', 100, 0, 200));
    for (const at of [4, 10]) {
      expect(colour.getX(at)).toBeCloseTo(expected.r, 6);
      expect(colour.getY(at)).toBeCloseTo(expected.g, 6);
      expect(colour.getZ(at)).toBeCloseTo(expected.b, 6);
    }
    const top = new THREE.Color(colourFor('shell', 200, 0, 200));
    expect(colour.getX(2)).toBeCloseTo(top.r, 6);
  });

  it('moves the nodes by the displacement times the factor, and the bolts and welds with their plates', () => {
    const still = buildJointResult(geometry, result, view());
    const moved = buildJointResult(geometry, result, view({ deformation: 10 }));
    const z = (g: THREE.Group, at: number) => meshOf(g, 'm1/web').geometry.getAttribute('position').getZ(at);
    expect(z(moved, 5) - z(still, 5)).toBeCloseTo(0.02, 6);
    expect(z(moved, 0) - z(still, 0)).toBeCloseTo(0, 9);
    const weldTop = (g: THREE.Group) => box(g.children.find((c) => c.name === 'm1/web>endPlate')!).max.z;
    expect(weldTop(moved) - weldTop(still)).toBeCloseTo(0.02, 6);
  });

  it('draws the mesh lines only when asked, and the border always', () => {
    const lines = (mesh: boolean) => (buildJointResult(geometry, result, view({ mesh })).children.find((c) => c.name === 'm1/web')!.children.find((c) => (c as THREE.LineSegments).isLineSegments) as THREE.LineSegments).geometry.getIndex()!.count;
    expect(lines(false)).toBe(6 * 4 + 6 * 2);
    expect(lines(true)).toBe(7 * 4 + 6 * 2);
  });

  it('draws the plates\' edges where they stood, faint, under a shape drawn larger than it moved, and not under the true one', () => {
    const outline = (g: THREE.Group) => g.children.find((c) => c.name === 'undeformed');
    const ghost = outline(buildJointResult(geometry, result, view({ deformation: 50 })))!;
    expect(ghost.children).toHaveLength(geometry.plates.length);
    expect(ghost.children.every((c) => (c as THREE.LineSegments).isLineSegments)).toBe(true);
    expect(((ghost.children[0] as THREE.LineSegments).material as THREE.LineBasicMaterial).opacity).toBeLessThan(0.5);
    expect(outline(buildJointResult(geometry, result, view({ deformation: 1 })))).toBeUndefined();
  });

  it('paints bolts and welds by their ratio on the utilization field, and marks only the failing ones otherwise', () => {
    const colourOf = (g: THREE.Group, name: string) => {
      const o = g.children.find((c) => c.name === name)!;
      const mesh = ((o as THREE.Mesh).isMesh ? o : o.children[0]) as THREE.Mesh;
      return (mesh.material as THREE.MeshLambertMaterial).color.getHex();
    };
    const used = buildJointResult(geometry, result, view({ field: 'utilization', range: { min: 0, max: 1 } }));
    expect(colourOf(used, 'b0')).toBe(new THREE.Color(colourFor('shell', 0.9, 0, 1)).getHex());
    const stress = buildJointResult(geometry, result, view());
    const idle = buildJointPreview(geometry);
    expect(colourOf(stress, 'b0')).toBe(colourOf(idle, 'b0'));
    expect(colourOf(stress, 'm1/web>endPlate')).not.toBe(colourOf(idle, 'm1/web>endPlate'));
  });
});

describe('bolts, welds and the corners of walls under a result', () => {
  const point = (z: number, stress: number) => ({ position: [0.2, 0, z] as [number, number, number], length: 0.02, force: [0, 0, 0] as [number, number, number], stress: [0, 0, 0] as [number, number, number], equivalentStress: stress, utilization: stress / 300e3, plasticStrain: 0 });
  const loaded: FeCaseResult = {
    ...result,
    analysis: {
      ...analysis,
      bolts: [{ id: 'b0', tension: 20, shear: 10, shearForce: [0, 10, 0], yielding: false, plasticElongation: 0, bearing: [] }],
      welds: [{ id: 'm1/web>endPlate', length: 0.1, utilization: 0.5, maxPlasticStrain: 0, force: [0, 0, 0], points: [point(0.01, 20e3), point(0.05, 120e3), point(0.09, 260e3)] }],
    },
  };
  const stressRange = fieldRange(loaded.analysis, 'stress', 0.05, geometry);

  it('paints a bolt with the stress on its shank, pull and shear together, on the plates\' scale', () => {
    const area = (Math.PI * 0.016 ** 2) / 4, mpa = Math.hypot(20 / area, Math.sqrt(3) * (10 / area)) / 1e3;
    const g = buildJointResult(geometry, loaded, view({ range: stressRange }));
    const bolt = g.children.find((c) => c.name === 'b0')!.children[0] as THREE.Mesh;
    expect((bolt.material as THREE.MeshLambertMaterial).color.getHex()).toBe(new THREE.Color(colourFor('shell', mpa, stressRange.min, stressRange.max)).getHex());
  });

  it('paints a weld along its seam with the stress at its points, low where it is low and high where it is high', () => {
    const g = buildJointResult(geometry, loaded, view({ range: stressRange }));
    const bead = g.children.find((c) => c.name === 'm1/web>endPlate')!.children.find((c) => (c as THREE.Mesh).isMesh) as THREE.Mesh;
    expect((bead.material as THREE.MeshLambertMaterial).vertexColors).toBe(true);
    const pos = bead.geometry.getAttribute('position'), col = bead.geometry.getAttribute('color');
    const at = (z: number) => { for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getZ(i) - z) < 1e-6) return new THREE.Color(col.getX(i), col.getY(i), col.getZ(i)).getHex(); return -1; };
    expect(at(0)).toBe(new THREE.Color(colourFor('shell', 20, stressRange.min, stressRange.max)).getHex());
    expect(at(0.1)).toBe(new THREE.Color(colourFor('shell', 260, stressRange.min, stressRange.max)).getHex());
  });

  it('takes the welds and the bolts into the scale of the stress', () => {
    expect(fieldRange(loaded.analysis, 'stress', 0.05, geometry).max).toBeCloseTo(260, 6);
    expect(fieldRange(analysis, 'stress', 0.05).max).toBeCloseTo(200, 6);
  });

  it('draws a wall\'s mesh to the outside of the square corner it meets, as before the analysis', () => {
    const walled: FeJointGeometry = { ...geometry, plates: geometry.plates.map((p) => (p.id === 'm1/web' ? { ...p, reach: [0.004, 0.006] as [number, number] } : p)) };
    const g = buildJointResult(walled, result, view());
    const z = box(meshOf(g, 'm1/web'));
    expect(z.min.z).toBeCloseTo(-0.004, 6);
    expect(z.max.z).toBeCloseTo(0.106, 6);
  });
});

describe('the principal stress, with its sign', () => {
  const bent: FePlateResult = { ...web, principalStress: [[-50e3, 40e3], [-80e3, 90e3], [-10e3, 5e3], [0, 0], [30e3, -120e3], [60e3, 70e3]] };
  const signed: FeAnalysis = { ...analysis, plates: [bent] };
  const signedResult: FeCaseResult = { ...result, analysis: signed };

  it('is offered only when the engine gave it, and paints from compression blue to tension vermillion about zero', () => {
    expect(fieldsOf(analysis)).not.toContain('principalStress');
    expect(fieldsOf(signed)).toContain('principalStress');
    expect(fieldMap('principalStress')).toBe('diverging');
    expect(fieldMap('stress')).toBe('shell');
  });

  it('runs as far below zero as above it, so zero sits in the middle of the scale', () => {
    expect(fieldRange(signed, 'principalStress', 0.05)).toEqual({ min: -120, max: 120 });
  });

  it('paints each face of a plate with its own stress: one pulled, the other pushed where it bends', () => {
    const range = fieldRange(signed, 'principalStress', 0.05);
    const g = buildJointResult(geometry, signedResult, view({ field: 'principalStress', range }));
    const colours = meshOf(g, 'm1/web').geometry.getAttribute('color');
    const hexAt = (i: number) => new THREE.Color(colours.getX(i), colours.getY(i), colours.getZ(i)).getHex();
    const count = bent.nodes.length;
    expect(hexAt(4)).toBe(new THREE.Color(colourFor('diverging', -120, range.min, range.max)).getHex());
    expect(hexAt(4 + count)).toBe(new THREE.Color(colourFor('diverging', 30, range.min, range.max)).getHex());
    expect(plateField(bent, 'principalStress', 0.05)[4]).toBeCloseTo(-120, 9);
  });
});
