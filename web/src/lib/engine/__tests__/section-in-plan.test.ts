import { describe, expect, it } from 'vitest';
import { planAxes, planExtent, planTurn } from '../section-in-plan';
import { computeLocalAxes3D } from '../local-axes-3d';

const foot = { x: 2, y: 3, z: 0 }, head = { x: 2, y: 3, z: 3 };

describe('an upright member\'s section in plan', () => {
  it('lays its depth h along global X with no roll and along Y at 90 degrees', () => {
    expect(planExtent(planAxes({}, foot, head), 0.2, 0.6).map((v) => +v.toFixed(9))).toEqual([0.6, 0.2]);
    expect(planExtent(planAxes({ rollAngle: 90 }, foot, head), 0.2, 0.6).map((v) => +v.toFixed(9))).toEqual([0.2, 0.6]);
  });

  it('adds the section\'s own rotation and follows a declared local y', () => {
    const sections = new Map([[1, { rotation: 60 }]]);
    expect(planTurn({ sectionId: 1, rollAngle: 30 }, foot, head, sections)).toBe(90);
    expect(planExtent(planAxes({ localYx: 1, localYy: 0, localYz: 0 }, foot, head), 0.2, 0.6).map((v) => +v.toFixed(9))).toEqual([0.2, 0.6]);
  });

  it.each([-170, -90, -45, -20, 0, 10, 45, 90, 135, 180, 270])('reaches as far as the four corners the engine\'s axes place, at %s degrees and drawn either way', (rollAngle) => {
    for (const [a, b] of [[foot, head], [head, foot]] as const) {
      const { ey, ez } = computeLocalAxes3D({ id: 0, ...a }, { id: 1, ...b }, undefined, rollAngle);
      const corners = [-1, 1].flatMap((i) => [-1, 1].map((j) => [0, 1].map((k) => i * 0.1 * ey[k as 0 | 1] + j * 0.3 * ez[k as 0 | 1])));
      const [x, y] = planExtent(planAxes({ rollAngle }, a, b), 0.2, 0.6);
      expect(x).toBeCloseTo(2 * Math.max(...corners.map((c) => c[0]!)), 9);
      expect(y).toBeCloseTo(2 * Math.max(...corners.map((c) => c[1]!)), 9);
      const turn = planTurn({ rollAngle }, a, b), t = (turn * Math.PI) / 180;
      expect(Math.abs(Math.cos(t) * ez[1] - Math.sin(t) * ez[0])).toBeLessThan(1e-9);
      expect(Math.abs(turn - rollAngle)).toBeLessThanOrEqual(90 + 1e-9);
    }
  });
});
