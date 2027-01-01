import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { modelStore, resultsStore, uiStore } from '../../store';
import { projectSetup } from '../../store/project-setup.svelte';
import { initSolver } from '../wasm-solver';
import { buildProReportData } from '../pro-report-inputs';
import { generateReportHtml, type ReportConfig, type ReportData } from '../pro-report';
import { comparePrintedReport } from '../../actions/reproduce';
import { withPresentation } from '../../pro/report-export';
import { activeTranslator } from '../../i18n/engine-text';
import { cellNumber, resolution, worth } from '../../utils/__tests__/reference-units';
import type { UnitChoice } from '../../utils/unit-choice';

const CHOICES: UnitChoice[] = [
  { system: 'SImm' }, { system: 'MKS' }, { system: 'Imperial' }, { system: 'SI', force: 'kgf' }, { system: 'SI', length: 'cm', force: 'N' }, { system: 'SI', length: 'in', force: 'lbf' }, { system: 'SI', force: 'MN' },
];

beforeAll(async () => { await initSolver(); });
beforeEach(solvedPortal);
afterEach(() => { projectSetup.setUnits({ system: 'SI' }); modelStore.clear(); resultsStore.clear(); });

function solvedPortal(): void {
  uiStore.analysisMode = 'pro';
  modelStore.clear(); resultsStore.clear();
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, 3.2), c = modelStore.addNode(5.5, 1, 3.2), d = modelStore.addNode(5.5, 1, 0);
  modelStore.addElement(a, b); const beam = modelStore.addElement(b, c); modelStore.addElement(c, d);
  modelStore.addSupport(a, 'fixed3d'); modelStore.addSupport(d, 'fixed3d');
  modelStore.addNodalLoad3D(b, 4, 1, -20, 0.5, 0, 2, 1);
  modelStore.addDistributedLoad3D(beam, 0, 0, -2.4516625, -2.4516625);
  const r = modelStore.solveCombinations3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  resultsStore.setCombinationResults3D(r.perCase, r.perCombo, r.envelope);
}

const config = (): ReportConfig => ({
  companyName: '', companyLogo: null, resultSetKey: 'case:1',
  sections: { modelData: true, results: true, advancedAnalysis: true, storyDrift: true, diagnostics: false, quantities: true, loads: true, envelope: true, statics: true, deflections: true },
});
/** What the screens add to a report beyond the model and its results, with figures of every kind of unit. */
const extra = (d: ReportData): ReportData => ({
  ...d,
  advancedResults: {
    spectral: { baseShearX: 123.45, baseShearY: 67.89 },
    harmonic: { node: 2, direction: 'X', damping: 0.05, peakAmplitude: 0.01234, peakFrequency: 3.2 },
  },
  storyDrifts: [{ level: 3.2, height: 3.2, driftX: 0.0123, driftY: 0.0045, ratioX: 0.0038, ratioY: 0.0014, status: 'ok' }],
  quantities: {
    model: { byMaterial: [{ materialId: 1, name: 'H-30', memberCount: 3, shellCount: 0, volume: 12.345, weight: 308.6 }], totalVolume: 12.345, totalWeight: 308.6, concreteVolume: 12.345, steelWeight: 0 },
    reinforcement: { byDiameter: [{ diameterMm: 16, quantity: 12, lengthM: 48.5, massKg: 76.5 }], longitudinalKg: 76.5, transverseKg: 0, totalKg: 76.5, members: [1] }, kgPerM3: 6.2, detailedConcreteVolume: 12.345,
  } as never,
  deflections: [{ span: 'B1', L: 5.5, delta: 0.0123, limit: 'L/300', direction: 'z', ratio: 0.67, status: 'ok', cantilever: false }],
});
const report = () => generateReportHtml(extra(buildProReportData({ config: withPresentation(config()), t: activeTranslator })!));

interface Table { head: string[]; rows: string[][] }
function tables(html: string): Table[] {
  const text = (h: string) => h.replace(/<annotation[\s\S]*?<\/annotation>/g, '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();
  return [...html.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/g)].map((t) => ({
    head: [...t[1]!.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => text(m[1]!)),
    rows: [...t[1]!.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((r) => [...r[1]!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => text(c[1]!))).filter((r) => r.length),
  }));
}
const unitIn = (h: string | undefined) => /\(([^()]+)\)\s*$/.exec(h ?? '')?.[1];
const FREE = new Set(['rad', 'kg', '%', 'Hz', 's', 'kg/m³', 'X', 'Y', 'Z']);
const one = (u: string | undefined) => (!u || FREE.has(u) ? 1 : u.split('·').length > 0 && /^[A-Za-z]+\d+$/.test(u) ? 1 : worth(u));

describe('the PRO report in the project\'s units', () => {
  it('prints the same quantities in any units, cell by cell, each by the unit its heading states', () => {
    const si = tables(report());
    expect(si.length).toBeGreaterThan(12);
    for (const c of CHOICES) {
      projectSetup.setUnits(c);
      const own = tables(report());
      expect(own.map((t) => t.head.length)).toEqual(si.map((t) => t.head.length));
      let compared = 0, changed = 0;
      si.forEach((t, k) => {
        const mine = own[k]!;
        expect(mine.rows.length).toBe(t.rows.length);
        const units = (x: Table) => { const [first] = x.rows; return x.head.length ? x.head.map(unitIn) : first?.map(() => undefined) ?? []; };
        const [was, is] = [units(t), units(mine)];
        changed += is.filter((u, i) => u !== was[i]).length;
        t.rows.forEach((r, i) => r.forEach((cell, j) => {
          const said = mine.rows[i]![j]!, col = r.length === t.head.length - 2 ? j + 1 : t.head.length - r.length + j;
          // A row of the summary names its unit in its first cell, and a spanning row its columns from the right.
          const rowUnit = /summary|↑|↓/.test(r[0]!) || unitIn(r[0]) ? unitIn(r[0]) : undefined, mineRow = rowUnit ? unitIn(mine.rows[i]![0]) : undefined;
          const [a, b] = [cellNumber(cell), cellNumber(said)];
          const at = `table ${k} (${mine.head.join(' | ')}) row ${i} col ${j} in ${uiStore.unitSystem}: «${said}» for «${cell}»`;
          if (rowUnit && ![0, 1, 4].includes(j)) { expect(said, at).toBe(cell); return; }
          if (a === null) { if (!/\d/.test(cell)) expect(said.replace(/ \([^()]+\)$/, ''), at).toBe(cell.replace(/ \([^()]+\)$/, '')); return; }
          expect(b, at).not.toBeNull();
          const [ku, mu] = rowUnit && j > 0 ? [one(rowUnit), one(mineRow)] : [one(was[col]), one(is[col])];
          compared++;
          expect(Math.abs(b! * mu - a * ku), at).toBeLessThanOrEqual((resolution(said) * mu + resolution(cell) * ku) * 1.01 + 1e-12);
          if (Math.abs(a * ku) > 1e-6) expect(b, at).not.toBe(0);
        }));
      });
      expect(compared, uiStore.unitSystem).toBeGreaterThan(150);
      expect(changed, uiStore.unitSystem).toBeGreaterThan(c.system === 'SImm' ? 3 : 20);
    }
  });

  it('leaves no force, moment or stress of SI in a report in other units', () => {
    projectSetup.setUnits({ system: 'Imperial' });
    const text = report().replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>|<annotation[\s\S]*?<\/annotation>/g, '').replace(/<[^>]+>/g, ' ');
    expect(text.match(/.{0,60}(?:kN|MPa|m²|m³|m⁴)(?![\p{L}]).{0,20}/gu)?.filter((x) => !x.includes('kg/m³')) ?? []).toEqual([]);
    expect(text).toContain('kip');
  });

  it('prints in SI what it always printed, with nothing about units in its settings', () => {
    const cfg = withPresentation(config());
    expect(cfg.units).toBeUndefined();
    expect(cfg.decimals).toBeUndefined();
    const plain = generateReportHtml(buildProReportData({ config: { ...config(), uprightPlane: cfg.uprightPlane }, t: activeTranslator })!);
    expect(generateReportHtml(buildProReportData({ config: cfg, t: activeTranslator })!)).toBe(plain);
  });

  it('is reproduced from the file it wrote, whatever units the project reads in by then', () => {
    projectSetup.setUnits({ system: 'SI', force: 'kgf' });
    const html = generateReportHtml(buildProReportData({ config: withPresentation(config()), t: activeTranslator })!);
    projectSetup.setUnits({ system: 'Imperial' });
    const v = comparePrintedReport(html, { kind: 'case', id: 1 });
    expect(v).not.toBeNull();
    expect(v!.compared).toBeGreaterThan(50);
    expect(v!.differences).toEqual([]);
    expect(v!.structural).toEqual([]);
  });

  it('says 250 kgf/m for a load of 250 kgf/m, and uses the decimals set for a force', () => {
    projectSetup.setUnits({ system: 'SI', force: 'kgf' });
    expect(report()).toMatch(/=-250(?:, qZJ=-250)? kgf\/m/);
    projectSetup.setUnits({ system: 'SI', decimals: { force: 1 } });
    const reactions = tables(report()).find((t) => t.head.some((h) => /\(kN\)$/.test(h)) && t.head.length === 7)!;
    for (const r of reactions.rows) for (const v of r.slice(1, 4)) expect(v).toMatch(/^-?\d+\.\d$/);
  });
});
