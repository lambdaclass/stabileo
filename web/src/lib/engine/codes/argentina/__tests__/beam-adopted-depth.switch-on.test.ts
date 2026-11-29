import { expect, it } from 'vitest';
import { checkSheetFlexure } from '../cirsoc201';
import { cirsoc201Engine } from '../cirsoc201-engine';

const p = { fc: 25, fy: 500, cover: 0.025, b: 0.25, h: 0.5, stirrupDia: 8 };
const section = (moment: number, tensionDia: number, compressionDia: number, flange?: { bf: number; hf: number }) =>
  cirsoc201Engine('designBeam')(Float64Array.of(2025, p.fc * 1e6, p.fy * 1e6, 0, p.b, p.h,
    p.h - p.cover - (p.stirrupDia + tensionDia / 2) / 1000,
    p.cover + (p.stirrupDia + compressionDia / 2) / 1000,
    flange?.bf ?? 0, flange?.hf ?? 0, 0, Math.abs(moment) * 1000, 0, 1, 0));

it.each([252, -252, 262, 40])('known wrong result: #2670 rectangular sheet requirements follow the adopted bar depths at %s', moment => {
  const result = checkSheetFlexure(p, moment, 0);
  const required = section(moment, result.barDia, result.barDiaComp ?? 16);
  if (Math.abs(moment) === 252) {
    expect(section(moment, 16, 16)[0]).toBe(0);
    expect(required[0]).toBe(1);
  }
  if (required[0] === 1) expect(result.AsCompReq).toBeCloseTo(required[2]! * 1e4, 9);
  else expect(result.AsCompReq).toBeUndefined();
  expect(result.AsFlexural).toBeCloseTo(required[1]! * 1e4, 9);
});

it('known wrong result: #2670 sheet requirements use the adopted depth of a flanged section', () => {
  const flange = { bf: 0.5, hf: 0.1 };
  const result = checkSheetFlexure(p, 310, 0, flange);
  const required = section(310, result.barDia, result.barDiaComp ?? 16, flange);
  expect(result.AsFlexural).toBeCloseTo(required[1]! * 1e4, 9);
  if (required[0] === 1) expect(result.AsCompReq).toBeCloseTo(required[2]! * 1e4, 9);
});

it.skip('known wrong result: #2670 a single flexural section cannot certify excess steel in the rest of its beam', () => {
  const section = checkSheetFlexure({ fc: 25, fy: 420, cover: 0.025, b: 0.3, h: 0.8, stirrupDia: 8 }, 25, 0);
  expect(section.AsFlexural).toBeLessThan(section.AsMin * 0.75);
  expect(section.AsReq).toBe(section.AsMin);
});
