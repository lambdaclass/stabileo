import { buildDocumentModel } from '../document-model';
import { renderReportHtml } from '../document-render';
import { describe, expect, it } from 'vitest';
import { runFloorDesign, type FloorNode, type FloorShell } from '../run-floor-design';
import { checkWallAxialFlexure, designWall } from '../wall-design';
import { readingsOf } from '../../../store/floor-readings';
import { modelFeatures } from '../../../provenance/model-features';
import { PHI_TENSION } from '../../codes/argentina/cirsoc201-basis';

const nodes = new Map<number, FloorNode>();
for (let i = 0; i <= 4; i++) {
  nodes.set(100 + i, { x: i, y: 0, z: 0 });
  nodes.set(200 + i, { x: i, y: 0, z: 3 });
}
const shells: FloorShell[] = Array.from({ length: 4 }, (_, i) => ({
  id: 30 + i, nodes: [100 + i, 101 + i, 201 + i, 200 + i], materialId: 1, thickness: 0.2,
}));

function floor(pu: number, supplied = false, combined = false, boundaryCount?: number) {
  const mu = combined ? 50 : 0;
  const vu = combined ? 80 : 0;
  const stresses = shells.map(({ id }, i) => ({
    elementId: id, sigmaXx: 0, sigmaYy: -pu / 0.8 + mu * (i - 1.5), tauXy: vu / 0.8,
    mx: 0, my: combined ? 5 : 0, mxy: 0,
  }));
  return runFloorDesign({
    nodes, shells, stresses, factoredAreaLoad: new Map(), fc: 25, fy: 420,
    cover: 0.025, maxAggregateSizeMm: 20, wallBarDiameterMm: 12,
    edition: '2025', verifierId: 'cirsoc201.provided.v2.2025', demandRevision: 5,
    seismicRequired: false, membersVerified: true, regulationIds: ['cirsoc-201'],
    revisions: { analysis: 6, loads: 4, regulation: 2 },
    ...(boundaryCount === undefined ? {} : { wallReinforcement: () => ({
      curtains: 2 as const, vertical: { diameter: 12, spacing: 0.25 }, horizontal: { diameter: 12, spacing: 0.25 },
      boundary: { count: boundaryCount, diameter: 16 },
    }) }),
    ...(supplied ? { wallDemands: new Map([[30, { pu, muInPlane: mu, vuInPlane: vu }]]) } : {}),
  });
}

describe('known wrong result: #2655 wall axial tension', () => {
  it.each([-400, -1, 0, 1, 400])('retains %s kN through design, evidence and the report', (pu) => {
    const run = floor(pu);
    const wall = run.walls[0]!;
    const check = wall.axialFlexure;
    const record = run.assemblies.flatMap(a => a.families ?? []).find(r => r.family === 'wall')!;
    expect(check.pu).toBe(pu);
    expect(check.ok).toBe(true);
    expect(check.utilization === 0).toBe(pu === 0);
    expect(record.axialFlexure).toMatchObject({ pu, utilization: check.utilization, status: 'OK' });
    expect(record.demands.map(d => d.pu)).toEqual(shells.map(() => pu));
    const row = readingsOf(run, 'issue-2655').walls[0]!.rows.find(r => r.titleKey === 'check.wall.axialFlexure')!;
    expect(row.inputs).toContainEqual({ symbol: 'Pu', value: pu, unit: 'kN' });
    expect(row).toMatchObject({ unit: 'kN', demand: Math.abs(pu) });
    expect(row.capacity).toBeGreaterThan(0);
    expect(row.ratio).toBeCloseTo(Math.abs(pu) / row.capacity!, 3);
  });

  it('checks paired axial force, bending and shear identically for integrated and supplied actions', () => {
    const integrated = floor(-400, false, true).walls[0]!;
    const supplied = floor(-400, true, true).walls[0]!;
    const neutral = floor(0, true, true).walls[0]!;
    expect(integrated.axialFlexure).toEqual(supplied.axialFlexure);
    expect(integrated.shear).toEqual(supplied.shear);
    expect(supplied.shear.phiVn).toBeLessThan(neutral.shear.phiVn);
    const vertical = (w: typeof supplied) => w.checks.find(c => c.category === 'Out-of-plane (vertical bars)')!.utilization;
    expect(vertical(integrated)).toBe(vertical(supplied));
    expect(vertical(supplied)).toBeGreaterThan(vertical(neutral));
    const reverse = designWall({ ...supplied.input, muInPlane: -supplied.input.muInPlane, provided: supplied.reinforcement });
    expect(reverse.axialFlexure.utilization).toBeCloseTo(supplied.axialFlexure.utilization, 6);
  });

  it('uses all placed vertical bars up to the tensile limit and fails beyond it', () => {
    const wall = floor(0).walls[0]!;
    const placed = wall.reinforcement;
    const span = wall.input.length - 2 * (wall.input.cover + placed.horizontal.diameter / 1000 + placed.vertical.diameter / 2000);
    const count = placed.curtains * (Math.ceil(span / placed.vertical.spacing - 1e-9) + 1);
    expect(span / (count / placed.curtains - 1)).toBeLessThanOrEqual(placed.vertical.spacing + 1e-12);
    const limit = PHI_TENSION * wall.input.fy * 1000 * count * Math.PI * (placed.vertical.diameter / 2000) ** 2;
    for (const fraction of [0.999, 1.001]) {
      const check = designWall({ ...wall.input, pu: -fraction * limit, provided: placed }).axialFlexure;
      expect(check.ok).toBe(fraction < 1);
      expect(check.utilization).toBeCloseTo(fraction, 5);
    }
  });

  it('records the tensile resistance of the vertical bars present in the saved assembly', () => {
    const run = floor(-400);
    const [assembly] = run.assemblies;
    const bars = assembly!.bars.filter(bar => /^W30-[vb]/.test(bar.id));
    const area = bars.reduce((sum, bar) => sum + Math.PI * (bar.diameterMm / 2000) ** 2, 0);
    const record = assembly!.families!.find(r => r.family === 'wall')!;
    expect(bars.length).toBeGreaterThan(0);
    expect(record.axialFlexure.phiPn).toBeCloseTo(PHI_TENSION * run.walls[0]!.input.fy * 1000 * area, 8);
    expect(modelFeatures({ detailing: JSON.parse(JSON.stringify({ assemblies: run.assemblies })) }).has('savedWallDesign')).toBe(true);
    expect(modelFeatures({ detailing: { assemblies: [] } }).has('savedWallDesign')).toBe(false);
  });

  it('requires net section data for tensile walls with openings', () => {
    const base = floor(0).walls[0]!.input;
    expect(() => designWall({ ...base, pu: -1, openingCount: 1 })).toThrow('wall.tensionAtOpenings');
    expect(designWall({ ...base, pu: 0, openingCount: 1 }).axialFlexure.ok).toBe(true);
    expect(designWall({ ...base, pu: -1, openingCount: 0 }).axialFlexure.ok).toBe(true);
  });

  it('known wrong result: #2670 opening geometry governs proposed and provided wall checks', () => {
    const wall = floor(0).walls[0]!;
    const openings = [{ x: 1, y: 1, w: 1, h: 1 }];
    for (const provided of [undefined, wall.reinforcement]) {
      const input = { ...wall.input, provided, openingCount: 0, openings };
      expect(() => designWall({ ...input, pu: -1 })).toThrow('wall.tensionAtOpenings');
      for (const pu of [0, 1]) {
        const check = designWall({ ...input, pu }).checks.find(c => c.category.startsWith('Openings'));
        expect(check?.ok).toBe(provided === undefined);
      }
      expect(designWall({ ...input, openings: [], pu: -1 }).axialFlexure.ok).toBe(true);
    }
  });

  it('blocks the unsupported edition only when both tension and shear act', () => {
    const base = { ...floor(0).walls[0]!.input, edition: '2005' as const };
    expect(() => designWall({ ...base, pu: -1, vuInPlane: 1 })).toThrow('wall.tensionShearEdition');
    expect(designWall({ ...base, pu: -1, vuInPlane: 0 }).axialFlexure.ok).toBe(true);
    expect(designWall({ ...base, pu: 0, vuInPlane: 1 }).shear.ok).toBe(true);
  });

  it('requires the bar layout for combined tension in the approximate section check', () => {
    const input = { length: 4, thickness: 0.2, fc: 25, fy: 420, rhoL: 0.0015, edition: '2025' as const, pu: -400 };
    expect(checkWallAxialFlexure({ ...input, mu: 0 }).utilization).toBeGreaterThan(0);
    expect(() => checkWallAxialFlexure({ ...input, mu: 50 })).toThrow('wall.tensionRequiresBarLayout');
  });
});

describe('known wrong result: #2655 supplied boundary bars between two curtains', () => {
  it('places exactly the stated number at both ends and credits only those bars for tension', () => {
    for (const count of [0, 1, 2, 3, 4]) {
      const run = floor(-400, true, false, count);
      const wall = run.walls[0]!;
      const verticals = run.assemblies[0]!.bars.filter(bar => /^W30-[vb]/.test(bar.id));
      for (const end of [0, 1]) {
        expect(verticals.filter(bar => bar.id.startsWith(`W30-b${end}`))).toHaveLength(count);
      }
      const area = verticals.reduce((sum, bar) => sum + Math.PI * (bar.diameterMm / 2000) ** 2, 0);
      expect(wall.axialFlexure.phiPn).toBeCloseTo(PHI_TENSION * wall.input.fy * 1000 * area, 8);
    }
  });

  it('refuses a supplied boundary count that cannot represent physical bars', () => {
    const wall = floor(0).walls[0]!;
    for (const count of [-1, 2.5]) {
      const provided = { ...wall.reinforcement, boundary: { count, diameter: 16 } };
      expect(() => designWall({ ...wall.input, pu: -400, provided })).toThrow('wall.boundaryBarCount');
    }
  });
});

describe('wall interaction in the calculation report', () => {
  it.each([-400, 400])('reports checked moments at signed axial load %s', pu => {
    const run = floor(pu, true, true);
    const doc = buildDocumentModel({
      seriesId: 'wall', revision: { number: 1, at: '2026-11-28', author: 'test', detailingRevision: 1, demandRevision: 5 },
      assemblies: run.assemblies, laps: [], certificates: [], regulations: [{ id: 'cirsoc-201', edition: '2025' }],
    });
    const record = doc.assemblies.flatMap(a => a.families).find(r => r.family === 'wall')!;
    if (record.family !== 'wall') throw new Error('wall record required');
    const check = record.axialFlexure;
    const render = () => renderReportHtml(doc, { projectName: 'wall', locale: 'en' }, key => key);
    const expected = `50.0 / ${check.phiMn.toFixed(1)} kN·m (${check.utilization.toFixed(2)})`;
    expect(render()).toContain(`<th>Pu</th><td>${pu.toFixed(1)} kN</td>`);
    expect(render()).toContain(expected);
    expect(check).toMatchObject({ mu: 50 });
    Reflect.deleteProperty(check, 'mu');
    expect(render()).toContain(expected);
    record.demands[0]!.muInPlane = 100;
    expect(render()).toContain(`— / ${check.phiMn.toFixed(1)} kN·m`);
  });

  it('reports pure tensile axial resistance in force units', () => {
    const run = floor(-400, true);
    const doc = buildDocumentModel({
      seriesId: 'wall', revision: { number: 1, at: '2026-11-28', author: 'test', detailingRevision: 1, demandRevision: 5 },
      assemblies: run.assemblies, laps: [], certificates: [], regulations: [{ id: 'cirsoc-201', edition: '2025' }],
    });
    const html = renderReportHtml(doc, { projectName: 'wall', locale: 'es' }, key => key);
    expect(html).toContain('<th>Pu</th><td>-400.0 kN</td>');
    expect(html).toContain('<th>|Pu| / φPn</th><td>400.0 / ');
  });
});
