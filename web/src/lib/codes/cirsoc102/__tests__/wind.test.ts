import { describe, it, expect } from 'vitest';
import { teAllAt, teAt } from '../../../i18n/engine-text';
import { archedRoofCp, attachedCanopyGCp, latticeTowerCf, solidSignCaseC, solidSignCf, flatRoofCp, freeRoofCnByDistance, monoslopeFreeRoofCn,
  CP_SIDE_WALL, CP_WINDWARD_WALL, EXPOSURE_CONSTANTS, G_RIGID, KD,
  applyMinimumWindLoad, classifyEnclosure, computeWindPressures, cpLeewardWall,
  groundElevationFactor, internalPressureCoefficient, roofCp, velocityPressure,
  velocityPressureExposureCoefficient, type WindProject,
} from '../wind';

/**
 * Table 1.13-1 as printed in CIRSOC 102-2025, p. 79.
 * [z, K_z(B), K_z(C), K_z(D)]
 */
const TABLE_1_13_1: Array<[number, number, number, number]> = [
  [0, 0.59, 0.87, 1.05], [10, 0.71, 1.00, 1.19], [15, 0.79, 1.08, 1.27],
  [20, 0.85, 1.15, 1.34], [25, 0.90, 1.20, 1.39], [30, 0.95, 1.25, 1.44],
  [35, 0.99, 1.29, 1.47], [40, 1.02, 1.33, 1.51], [45, 1.05, 1.36, 1.54],
  [50, 1.08, 1.39, 1.57], [60, 1.14, 1.44, 1.62], [70, 1.19, 1.49, 1.66],
  [80, 1.23, 1.53, 1.70], [90, 1.27, 1.56, 1.74], [100, 1.30, 1.60, 1.77],
  [110, 1.34, 1.63, 1.80], [120, 1.37, 1.66, 1.83], [130, 1.40, 1.69, 1.85],
  [140, 1.43, 1.71, 1.88], [150, 1.45, 1.74, 1.90],
];

describe('§1.13.1 — K_z reproduces the published Table 1.13-1', () => {
  // The whole table, to the precision it is printed at. This is the check that says the
  // formula was transcribed correctly rather than plausibly.
  it.each(TABLE_1_13_1)('z = %i m', (z, kb, kc, kd) => {
    expect(velocityPressureExposureCoefficient(z, 'B')).toBeCloseTo(kb, 2);
    expect(velocityPressureExposureCoefficient(z, 'C')).toBeCloseTo(kc, 2);
    expect(velocityPressureExposureCoefficient(z, 'D')).toBeCloseTo(kd, 2);
  });

  it('floors z at 5 m, as the "z < 5 m" row requires', () => {
    // The table's 0–5 m row is a single value, so 0 m, 2 m and 5 m must agree.
    for (const e of ['B', 'C', 'D'] as const) {
      const at5 = velocityPressureExposureCoefficient(5, e);
      expect(velocityPressureExposureCoefficient(0, e)).toBeCloseTo(at5, 12);
      expect(velocityPressureExposureCoefficient(2, e)).toBeCloseTo(at5, 12);
    }
  });

  it('saturates at 2,41 above the gradient height z_g', () => {
    expect(velocityPressureExposureCoefficient(800, 'D')).toBeCloseTo(2.41, 12);
    expect(velocityPressureExposureCoefficient(EXPOSURE_CONSTANTS.C.zg + 1, 'C')).toBeCloseTo(2.41, 12);
  });

  it('refuses to extrapolate above 1000 m instead of guessing', () => {
    expect(velocityPressureExposureCoefficient(1001, 'B')).toBeNaN();
  });

  it('uses the Table 1.9-1 constants', () => {
    // The whole table: α and z_g for K_z, the rest for the gust effect factor (`gust.ts`).
    expect(EXPOSURE_CONSTANTS.B).toMatchObject({ alpha: 7.5, zg: 1000, bHat: 0.84, bBar: 0.47, c: 0.30, ell: 98, zmin: 9.2 });
    expect(EXPOSURE_CONSTANTS.C).toMatchObject({ alpha: 9.8, zg: 750, bHat: 1.00, bBar: 0.66, c: 0.20, ell: 152, zmin: 4.6 });
    expect(EXPOSURE_CONSTANTS.D).toMatchObject({ alpha: 11.5, zg: 590, bHat: 1.09, bBar: 0.78, c: 0.15, ell: 198, zmin: 2.1 });
    expect(EXPOSURE_CONSTANTS.B.alphaBar).toBeCloseTo(1 / 4.5, 12);
    expect(EXPOSURE_CONSTANTS.C.epsBar).toBeCloseTo(1 / 5, 12);
    expect(EXPOSURE_CONSTANTS.D.alphaHat).toBeCloseTo(1 / 11.5, 12);
  });

  it('increases monotonically with height in every exposure', () => {
    for (const e of ['B', 'C', 'D'] as const) {
      let prev = 0;
      for (let z = 5; z <= 500; z += 5) {
        const k = velocityPressureExposureCoefficient(z, e);
        expect(k).toBeGreaterThanOrEqual(prev - 1e-12);
        prev = k;
      }
    }
  });
});

describe('§1.12 — ground-elevation factor K_e', () => {
  it('is 1,0 at sea level', () => {
    expect(groundElevationFactor(0)).toBeCloseTo(1.0, 12);
  });

  it('matches the printed expression at altitude', () => {
    // A site at 750 m: e^(-0,000119 * 750) = e^(-0,08925) = 0,914617
    expect(groundElevationFactor(750)).toBeCloseTo(Math.exp(-0.000119 * 750), 12);
    expect(groundElevationFactor(750)).toBeCloseTo(0.9146, 4);
  });

  it('is always below 1, so the conservative K_e = 1,00 of note 1 is never unsafe', () => {
    for (const alt of [100, 500, 1000, 3000]) {
      expect(groundElevationFactor(alt)).toBeLessThan(1.0);
    }
  });
});

describe('§1.6 Table 1.6-1 — directionality', () => {
  it('gives 0,85 for buildings', () => {
    expect(KD.building).toBe(0.85);
  });

  it('transcribes the other structure types', () => {
    expect(KD.chimneySquare).toBe(0.90);
    expect(KD.chimneyHexagonal).toBe(0.95);
    expect(KD.chimneyRound).toBe(1.00);
    expect(KD.latticeTowerTriangularOrRect).toBe(0.85);
    expect(KD.latticeTowerOther).toBe(0.95);
  });
});

describe('§1.10 / Table 1.11-1 — enclosure and internal pressure', () => {
  it('refuses to call one open wall an open building', () => {
    expect(classifyEnclosure({ walls: [{ openings: 80, gross: 100 }, { openings: 0, gross: 1 }], roof: { openings: 5, gross: 300 - 1 } })).toBe('partiallyEnclosed');
  });

  it('classifies an enclosed building at A0 <= min(0,01 Ag, 0,4 m²)', () => {
    // Ag = 100 -> 0,01 Ag = 1 m², so the 0,4 m² limit governs.
    expect(classifyEnclosure({ walls: [{ openings: 0.3, gross: 100 }, { openings: 0, gross: 1 }], roof: { openings: 20, gross: 300 - 1 } })).toBe('enclosed');
  });

  it('classifies partially enclosed when the three criteria hold together', () => {
    // A0 > 1,10 A0i, A0 > 0,4 m², A0i/Agi <= 0,20
    expect(classifyEnclosure({ walls: [{ openings: 20, gross: 100 }, { openings: 0, gross: 1 }], roof: { openings: 10, gross: 300 - 1 } })).toBe('partiallyEnclosed');
  });

  it('falls through to partially open when nothing else fits', () => {
    // A0 = 5 is not > 1,10 * 20 = 22, and 5 > 0,4, so it is neither enclosed nor
    // partially enclosed nor open.
    expect(classifyEnclosure({ walls: [{ openings: 5, gross: 100 }, { openings: 0, gross: 1 }], roof: { openings: 20, gross: 300 - 1 } })).toBe('partiallyOpen');
  });

  it('gives the Table 1.11-1 (GC_pi) magnitudes', () => {
    expect(internalPressureCoefficient('open')).toBe(0);
    expect(internalPressureCoefficient('partiallyOpen')).toBe(0.18);
    expect(internalPressureCoefficient('enclosed')).toBe(0.18);
    expect(internalPressureCoefficient('partiallyEnclosed')).toBe(0.55);
  });
});

describe('Fig. 2.4-1 — external pressure coefficients', () => {
  it('gives the printed wall values', () => {
    expect(CP_WINDWARD_WALL).toBe(0.8);
    expect(CP_SIDE_WALL).toBe(-0.7);
    expect(cpLeewardWall(0.5)).toBe(-0.5);
    expect(cpLeewardWall(1)).toBe(-0.5);
    expect(cpLeewardWall(2)).toBeCloseTo(-0.3, 12);
    expect(cpLeewardWall(4)).toBe(-0.2);
    expect(cpLeewardWall(10)).toBe(-0.2);
  });

  it('interpolates the leeward wall between printed values, per note 2', () => {
    expect(cpLeewardWall(1.5)).toBeCloseTo(-0.4, 12);
    expect(cpLeewardWall(3)).toBeCloseTo(-0.25, 12);
  });

  it('returns both signs where the roof table lists two values, per note 3', () => {
    const r = roofCp(0.25, 20);
    expect(r.windward).toContain(-0.3);
    expect(r.windward).toContain(0.2);
    expect(r.leeward).toEqual([-0.6]);
  });

  it('gives the h/L >= 1 windward values, which are the most negative', () => {
    const low = roofCp(0.25, 10).windward[0];
    const high = roofCp(1.0, 10).windward[0];
    expect(high).toBeLessThan(low);
    expect(high).toBe(-1.3);
  });

  it('uses C_p = 0,8 above 80°, per the footnote', () => {
    expect(roofCp(0.5, 85).windward).toEqual([0.8]);
  });

  it('computes the ≥ 60° windward column as C_p = 0,01·θ (printed formula, not literal 0,01)', () => {
    // Fig. 2.4-1 prints `0,01 θ` for the ≥ 60° column: 0.6 at 60°, 0.8 at 80°,
    // continuous with the 45° value and with the > 80° footnote (C_p = 0,8).
    for (const hOverL of [0.25, 0.5, 1.0]) {
      expect(roofCp(hOverL, 60).windward).toEqual([0.6]);
      expect(roofCp(hOverL, 70).windward).toEqual([0.7]);
      expect(roofCp(hOverL, 80).windward).toEqual([0.8]);
    }
  });

  it('interpolates the windward roof between 45° and 60° toward 0.6, not toward 0.01', () => {
    // The second printed row interpolates toward 0.6 (0,01·θ at 60°), so at the 52.5°
    // midpoint: h/L ≤ 0.25 gives 0.4→0.5, h/L = 0.5 0.4→0.5, h/L ≥ 1.0 0.3→0.45. The first
    // row ends at 45° with the 0,0* given for interpolation; past it no value of its sign is
    // printed, so note 2 takes 0,0 (it used to be interpolated toward the second row's 0.6).
    expect(roofCp(0.25, 52.5).windward).toEqual([0.5]);
    expect(roofCp(0.5, 52.5).windward).toEqual([0, 0.5]);
    expect(roofCp(1.0, 52.5).windward).toEqual([0, 0.45]);
  });

  it('declares slopes below 10° unsupported rather than approximating', () => {
    const r = roofCp(0.5, 5);
    expect(r.windward).toEqual([]);
    expect(r.unsupported?.key).toBe('loads.cirsoc102.unsupported.shallowRoofParallelRidge');
    // Rendered, so the assertion also proves the key is translated in both locales.
    expect(teAt(r.unsupported!, 'es')).toMatch(/distancia horizontal desde el borde/);
    expect(teAt(r.unsupported!, 'en')).toMatch(/horizontal distance from the windward edge/);
  });
});

// ─── End-to-end ──────────────────────────────────────────────────

const project = (over: Partial<WindProject> = {}): WindProject => ({
  basicSpeed: 45, exposure: 'C', siteAltitudeM: 0, kzt: 1, kztSurveyed: true,
  structureKind: 'building', enclosure: 'enclosed', meanRoofHeight: 10,
  L: 30, B: 20, roofSlopeDeg: 20, rigid: true, ...over,
});

describe('§1.13 Eq. (1.13-1) and §2.4.1 Eq. (2.4-1) end to end', () => {
  it('computes q_z by hand agreement', () => {
    // Exposure C, z = 10 m; K_zt = 1; K_d = 0,85; K_e = 1 (sea level).
    // Table 1.13-1 prints K_z = 1,00 at this height, but that is the rounded value: the
    // expression gives 0,99872, so the exact product is 1053,6 N/m² rather than the
    // 1054,9 that the rounded coefficient would give. Using the expression is what note 1
    // to the table directs, and rounding to the table would be a 0,13 % error carried
    // into every pressure.
    const q = velocityPressure(10, project());
    expect(q).toBeCloseTo(0.613 * velocityPressureExposureCoefficient(10, 'C') * 0.85 * 45 * 45, 9);
    expect(q).toBeCloseTo(1053.6, 0);
  });

  it('scales with V squared', () => {
    const a = velocityPressure(10, project({ basicSpeed: 40 }));
    const b = velocityPressure(10, project({ basicSpeed: 80 }));
    expect(b / a).toBeCloseTo(4, 9);
  });

  it('produces both internal-pressure sign cases', () => {
    const r = computeWindPressures(project());
    expect(new Set(r.pressures.map((p) => p.gcpiSign))).toEqual(new Set([1, -1]));
  });

  it('applies p = q G Cp - qi (GCpi) exactly', () => {
    const r = computeWindPressures(project());
    const qh = r.qhNm2;
    const lee = r.pressures.find((p) => p.surface === 'leewardWall' && p.gcpiSign === 1)!;
    // Cp for L/B = 30/20 = 1.5 -> -0.4
    expect(lee.cp).toBeCloseTo(-0.4, 12);
    expect(lee.pNm2).toBeCloseTo(qh * G_RIGID * -0.4 - 0.18 * qh, 9);
  });

  it('evaluates the windward wall with q_z and everything else with q_h', () => {
    const r = computeWindPressures(project({ meanRoofHeight: 40 }));
    const ww = r.pressures.filter((p) => p.surface === 'windwardWall' && p.gcpiSign === 1);
    // Two heights sampled, and the lower one must have the smaller q.
    expect(ww).toHaveLength(2);
    expect(ww[0].qNm2).toBeLessThan(ww[1].qNm2);
    for (const s of r.pressures.filter((p) => p.surface !== 'windwardWall')) {
      expect(s.qNm2).toBeCloseTo(r.qhNm2, 9);
    }
  });

  it('makes a partially enclosed building govern over an enclosed one', () => {
    const enc = computeWindPressures(project({ enclosure: 'enclosed' }));
    const par = computeWindPressures(project({ enclosure: 'partiallyEnclosed' }));
    const worst = (r: typeof enc) => Math.max(...r.pressures.map((p) => Math.abs(p.pNm2)));
    expect(worst(par)).toBeGreaterThan(worst(enc));
  });

  it('refuses to produce pressures for a flexible building', () => {
    const r = computeWindPressures(project({ rigid: false }));
    expect(r.pressures).toEqual([]);
    expect(r.unsupported.map((u) => u.key))
      .toContain('loads.cirsoc102.unsupported.flexibleBuilding');
    expect(teAllAt(r.unsupported, 'es').join(' ')).toMatch(/1\.9\.5/);
    expect(teAllAt(r.unsupported, 'en').join(' ')).toMatch(/1\.9\.5/);
  });

  it('leaves the load cases of Fig. 2.4-8 to the load plan, which builds all four', () => {
    // The torsional cases used to be declared unsupported here; `wind-cases.ts` builds them now.
    const r = computeWindPressures(project());
    expect(r.unsupported.map((u) => u.key)).not.toContain('loads.cirsoc102.unsupported.torsionalCases');
  });

  it('reads a roof below 10° zone by zone from the windward edge (Fig. 2.4-1)', () => {
    expect(flatRoofCp(0.3, 1, 10).cp).toEqual([-0.9, -0.18]);
    expect(flatRoofCp(0.3, 15, 10).cp).toEqual([-0.5, -0.18]);
    expect(flatRoofCp(0.3, 25, 10).cp).toEqual([-0.3, -0.18]);
    expect(flatRoofCp(1.2, 1, 10).cp).toEqual([-1.3, -0.18]);
    expect(flatRoofCp(1.2, 8, 10).cp).toEqual([-0.7, -0.18]);
    // h/L = 0,75, halfway: at x = 8 (between h/2 and h) −0,9 and −0,7 give −0,8.
    expect(flatRoofCp(0.75, 8, 10).cp).toEqual([-0.8, -0.18]);
    // And the calculation no longer calls a flat roof unsupported.
    expect(computeWindPressures(project({ roofSlopeDeg: 0 })).unsupported.map((u) => u.key))
      .not.toContain('loads.cirsoc102.unsupported.shallowRoofParallelRidge');
  });

  it('records K_zt = 1,0 as an assumption when the site was not surveyed', () => {
    const r = computeWindPressures(project({ kztSurveyed: false }));
    expect(r.factors.kzt.origin).toBe('assumed');
    expect(r.assumptions.map((a) => a.key)).toContain('loads.cirsoc102.assumed.kzt');
    expect(teAllAt(r.assumptions, 'es').join(' ')).toMatch(/relevamiento del sitio/);
    expect(teAllAt(r.assumptions, 'en').join(' ')).toMatch(/without a site survey/);
    const surveyed = computeWindPressures(project({ kztSurveyed: true }));
    expect(surveyed.factors.kzt.origin).toBe('project');
    expect(surveyed.assumptions).toEqual([]);
  });

  it('provenances every factor', () => {
    const r = computeWindPressures(project());
    for (const [name, v] of Object.entries(r.factors)) {
      if (v.origin === 'project') continue;
      expect(v.refs.length, name).toBeGreaterThan(0);
      expect(v.refs.every((x) => x.edition === '2025'), name).toBe(true);
    }
  });
});

describe('§2.1.5 — minimum design wind load', () => {
  it('governs when the computed load is small', () => {
    const r = applyMinimumWindLoad(1000, 100, 50);
    // 750*100 + 400*50 = 95 000 N
    expect(r.minimumN).toBe(95_000);
    expect(r.governedByMinimum).toBe(true);
    expect(r.totalN).toBe(95_000);
  });

  it('does not govern when the computed load is larger', () => {
    const r = applyMinimumWindLoad(200_000, 100, 50);
    expect(r.governedByMinimum).toBe(false);
    expect(r.totalN).toBe(200_000);
  });

  it('applies wall and roof simultaneously, as the article requires', () => {
    const wallOnly = applyMinimumWindLoad(0, 100, 0).minimumN;
    const both = applyMinimumWindLoad(0, 100, 50).minimumN;
    expect(both).toBeGreaterThan(wallOnly);
  });

  it('compares on magnitude, so a suction total is not mistaken for a small one', () => {
    expect(applyMinimumWindLoad(-200_000, 100, 50).governedByMinimum).toBe(false);
  });
});

describe('arched roofs, Figura 2.4-3', () => {
  it('reads the three zones of wind normal to the ridge, and the pressure only on the windward half of zone I', () => {
    expect(archedRoofCp(2, 30, 1)).toMatchObject({ negative: -1.2, positive: 0.1977 });
    expect(archedRoofCp(6, 30, 6)).toMatchObject({ negative: -0.75, positive: null });
    expect(archedRoofCp(6, 30, 15)).toMatchObject({ negative: -0.75, positive: null });
    expect(archedRoofCp(6, 30, 25)).toMatchObject({ negative: -0.5, positive: null });
    expect(archedRoofCp(3, 30, 9).negative).toBe(-1.2);
    expect(archedRoofCp(6, 30, 9).negative).toBe(-0.75);
    expect(archedRoofCp(6, 30, 2).negative).toBe(-0.75);
    expect(archedRoofCp(9, 30, 2).negative).toBe(-0.3);
    expect(archedRoofCp(12, 30, 2).negative).toBe(-0.3);
  });
});

describe('open monoslope free roofs, Figura 2.4-4', () => {
  it('reads the table, uses 0° below 7.5°, interpolates between rows and stops at 45°', () => {
    expect(monoslopeFreeRoofCn(5, 0, 'A', false)).toMatchObject({ windward: 1.2, leeward: 0.3 });
    expect(monoslopeFreeRoofCn(7.5, 180, 'B', true)).toMatchObject({ windward: 0.8, leeward: -0.3 });
    expect(monoslopeFreeRoofCn(15, 0, 'B', false)).toMatchObject({ windward: -1.9, leeward: 0 });
    expect(monoslopeFreeRoofCn(25, 180, 'A', false)).toMatchObject({ windward: 1.8333, leeward: 1.9 });
    expect(monoslopeFreeRoofCn(45, 0, 'A', true)).toMatchObject({ windward: -1.3, leeward: -1.8 });
    expect(monoslopeFreeRoofCn(50, 0, 'A', false)).toBeNull();
  });
});

describe('open free roofs by distance from the windward edge, Figura 2.4-7', () => {
  it('reads the three bands of both load cases, clear and blocked', () => {
    expect(freeRoofCnByDistance(3, 8, 'A', false).cn).toBe(-0.8);
    expect(freeRoofCnByDistance(8, 8, 'A', true).cn).toBe(-1.2);
    expect(freeRoofCnByDistance(12, 8, 'B', false).cn).toBe(0.5);
    expect(freeRoofCnByDistance(16, 8, 'A', true).cn).toBe(-0.9);
    expect(freeRoofCnByDistance(30, 8, 'A', false).cn).toBe(-0.3);
    expect(freeRoofCnByDistance(30, 8, 'B', true).cn).toBe(0.3);
  });
});

describe('canopies attached to a wall, Tabla C 5.9-2', () => {
  it('reads the three hc/he bands and the area, and leaves buildings over 20 m to Figura 5.9-2B', () => {
    expect(attachedCanopyGCp(0.95, 0.5, 12)).toMatchObject({ down: 0.9, up: -1.4 });
    expect(attachedCanopyGCp(0.7, 10, 12)).toMatchObject({ down: 0.65, up: -0.65 });
    expect(attachedCanopyGCp(0.4, 12, 12)).toMatchObject({ down: 0.65, up: -0.5 });
    expect(attachedCanopyGCp(0.4, Math.sqrt(10), 12)).toMatchObject({ down: 0.775, up: -0.55 });
    expect(attachedCanopyGCp(0.4, 12, 25)).toBeNull();
  });
});

describe('lattice towers and solid signs, Figuras 4.5-3 and 4.4-1', () => {
  it('reads the tower formula with its notes', () => {
    expect(latticeTowerCf(0.2, 'square')).toMatchObject({ cf: 2.98, diagonal: 1.15 });
    expect(latticeTowerCf(0.2, 'triangle').cf).toBe(2.596);
    expect(latticeTowerCf(0.2, 'square', true).cf).toBe(+(2.98 * 0.5904).toFixed(4));
    expect(latticeTowerCf(0.5, 'square').diagonal).toBe(1.2);
  });
  it('reads the sign table and interpolates', () => {
    expect(solidSignCf(1, 1).cf).toBe(1.45);
    expect(solidSignCf(0.5, 5).cf).toBe(1.7);
    expect(solidSignCf(0.1, 0.01).cf).toBe(1.95);
    expect(solidSignCf(0.4, 3).cf).toBe(1.75);
  });
  it('reads case C by region, and leaves out of range what the table does not cover', () => {
    expect(solidSignCaseC(0.3, 3, 0.5)!.cf).toBe(2.6);
    expect(solidSignCaseC(0.3, 3, 2.5)!.cf).toBe(1.15);
    expect(solidSignCaseC(0.3, 2.5, 0.5)!.cf).toBe(2.425);
    expect(solidSignCaseC(0.9, 4, 1.5)!.cf).toBe(+(1.9 * 0.9).toFixed(4));
    expect(solidSignCaseC(0.3, 12, 1)).toBeNull();
  });
});
