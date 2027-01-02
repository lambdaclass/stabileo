import { describe, expect, it } from 'vitest';
import { baseWeld, baseWeldForce } from '../base-weld';

const section = (shape: string, d: number, bf: number, tf: number, tw: number) => ({ name: shape, shape, d, bf, tf, tw, A: 1, Fy: 235, Fu: 360 });
const none = { N: 0, V: 0, M: 0, Mw: 0, T: 0 };

describe('the weld round the foot of a column', () => {
  it('HEB 240: 480 + 460 + 412 mm, and its second moments by hand', () => {
    const w = baseWeld(section('H', 240, 240, 17, 10));
    expect(w.length).toBeCloseTo(1352, 9);
    expect(w.Ixx).toBeCloseTo(480 * 120 ** 2 + 460 * 103 ** 2 + 206 ** 3 / 6, 3);
    expect(w.Iyy).toBeCloseTo((2 * 240 ** 3 - 10 ** 3) / 6 + 412 * 5 ** 2, 3);
    expect(w.Ixy).toBeCloseTo(0, 6);
  });
  it('a round tube is a circle: π·d long, with π·d³/8 about any axis', () => {
    const w = baseWeld(section('CHS', 200, 200, 8, 8));
    expect(w.length / (Math.PI * 200)).toBeCloseTo(1, 2);
    expect(w.Ixx / ((Math.PI * 200 ** 3) / 8)).toBeCloseTo(1, 2);
    expect(baseWeldForce(w, { ...none, M: 20 }) / ((20000 * 100 * 8) / (Math.PI * 200 ** 3))).toBeCloseTo(1, 2);
  });
  it('a square tube: 4·d, and 2·d³/3', () => {
    const w = baseWeld(section('RHS', 150, 150, 6, 6));
    expect([w.length, w.Ixx, w.Iyy]).toEqual([600, expect.closeTo((2 * 150 ** 3) / 3, 3), expect.closeTo((2 * 150 ** 3) / 3, 3)]);
  });
  it('a channel turns about the centre of its weld, off the middle of its width', () => {
    const w = baseWeld(section('U', 200, 75, 11.5, 8.5));
    const back = (2 * 75 * 37.5 + 2 * 11.5 * 75 + 2 * 66.5 * (8.5 + 33.25) + 177 * 8.5) / w.length;
    expect(w.length).toBeCloseTo(200 + 150 + 23 + 133 + 177, 9);
    expect(-Math.min(...w.points.map((p) => p[1]))).toBeCloseTo(back, 9);
    expect(baseWeldForce(w, { ...none, Mw: 5 })).toBeCloseTo((5000 * (75 - back)) / w.Iyy, 9);
  });
  it('an angle bends about axes that are not its own: the line in equilibrium with the moment', () => {
    const w = baseWeld(section('L', 100, 100, 10, 10)), det = w.Ixx * w.Iyy - w.Ixy ** 2;
    expect(Math.abs(w.Ixy)).toBeGreaterThan(0.2 * w.Ixx);
    expect(baseWeldForce(w, { ...none, M: 5 })).toBeGreaterThan(5000 * Math.max(...w.points.map((p) => Math.abs(p[0]))) / w.Ixx);
    expect(det).toBeGreaterThan(0);
  });
  it('the turn about the vertical goes with the shear, and the pull with the moments; compression adds nothing', () => {
    const w = baseWeld(section('RHS', 150, 150, 6, 6)), r = Math.hypot(75, 75);
    expect(baseWeldForce(w, { ...none, V: 60, T: 10 })).toBeCloseTo(60 / 600 + (10000 * r) / (2 * w.Ixx), 9);
    expect(baseWeldForce(w, { ...none, N: 60, M: 10, Mw: 5 })).toBeCloseTo(60 / 600 + (15000 * 75) / w.Ixx, 9);
    expect(baseWeldForce(w, { ...none, N: -500, M: 10 })).toBeCloseTo((10000 * 75) / w.Ixx, 9);
  });
});
