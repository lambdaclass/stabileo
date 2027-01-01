/** What every table, file and report says of a result is what the engine gave, read along the axes the project names and in the unit each heading names. */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { modelStore, resultsStore, uiStore } from '../../store';
import { projectSetup } from '../../store/project-setup.svelte';
import { exportResultsCSV } from '../../store/file';
import { currentWorkbookSheets } from '../../store/project-workbook';
import { initSolver } from '../../engine/wasm-solver';
import { buildProReportData } from '../../engine/pro-report-inputs';
import { generateReportHtml, type ReportConfig } from '../../engine/pro-report';
import { withPresentation } from '../../pro/report-export';
import { activeTranslator } from '../../i18n/engine-text';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { cellNumber, OTHER_CHOICES, resolution, worth } from '../../utils/__tests__/reference-units';
import { allChoices, DEFAULT_AXES, type AxesChoice } from '../frame';
import { cross, dot, loadMembers, structure, type V } from './helpers/structures';

beforeAll(async () => { await initSolver(); });
afterEach(() => { projectSetup.setUnits({ system: 'SI' }); projectSetup.setAxes(DEFAULT_AXES); modelStore.clear(); resultsStore.clear(); });

/** The project's three axes as directions of the model, from what the choice says: one goes up, one to the right, and the third by its hand. */
function directions(c: AxesChoice): { of: Record<'x' | 'y' | 'z', V>; hand: 1 | -1 } {
  const of = {} as Record<'x' | 'y' | 'z', V>, letter = (a: string) => a[1]!.toLowerCase() as 'x' | 'y' | 'z', sign = (a: string) => (a[0] === '-' ? -1 : 1);
  of[letter(c.up)] = [0, 0, sign(c.up)];
  of[letter(c.right)] = [sign(c.right), 0, 0];
  const hand = c.hand === 'right' ? 1 : -1, third = (['x', 'y', 'z'] as const).find((a) => !of[a])!, order = { x: ['y', 'z'], y: ['z', 'x'], z: ['x', 'y'] } as const;
  const [a, b] = order[third];
  of[third] = cross(of[a], of[b]).map((v) => v * hand + 0) as V;
  return { of, hand };
}

/** What a heading asks of the engine's answer for one node: its component along that axis, in kN and metres. */
function componentOf(heading: string, d: ReturnType<typeof directions>, r: AnalysisResults3D, node: number): { value: number; one: number } | null {
  const m = /^(F|M|u|r|θ)([xyz])\s*[[(]([^()[\]]+)[\])]$/.exec(heading);
  if (!m) return null;
  const axis = d.of[m[2] as 'x'], one = m[3] === 'rad' ? 1 : worth(m[3]!);
  const u = r.displacements.find((x) => x.nodeId === node), f = r.reactions.find((x) => x.nodeId === node);
  const v: V | undefined = m[1] === 'F' ? f && [f.fx, f.fy, f.fz] : m[1] === 'M' ? f && [f.mx, f.my, f.mz] : m[1] === 'u' ? u && [u.ux, u.uy, u.uz] : u && [u.rx, u.ry, u.rz];
  if (!v) return null;
  return { value: dot(axis, v) * (m[1] === 'F' || m[1] === 'u' ? 1 : d.hand), one };
}

/** The local end forces, the same whatever the global axes are. */
const LOCAL: Record<string, 'n' | 'vy' | 'vz' | 'mx' | 'my' | 'mz'> = { N: 'n', Vy: 'vy', Vz: 'vz', T: 'mx', Mx: 'mx', My: 'my', Mz: 'mz' };

const config: ReportConfig = { companyName: '', companyLogo: null, resultSetKey: 'case:1', sections: { modelData: true, results: true, advancedAnalysis: false, storyDrift: false, diagnostics: false, quantities: false, loads: true, envelope: false, statics: true, deflections: false } } as never;
type Table = { head: string[]; rows: unknown[][] };
const FILES: Record<string, () => Table[]> = {
  'the text file': () => exportResultsCSV().split('\n# ').slice(1).map((part) => part.split('\n').slice(1).filter((l) => l && !l.startsWith('#')).map((l) => l.split(',')))
    .filter((t) => t.length > 1).map(([head, ...rows]) => ({ head: head!, rows })),
  'the workbook': () => currentWorkbookSheets(2, { design: false }).filter((s) => ['Reactions', 'Displacements', 'EndForces', 'Nodes'].includes(s.name))
    .map((s) => { const [head, ...rows] = s.rows, at = head!.indexOf('source'); return { head: head!.map(String), rows: at < 0 ? rows : rows.filter((r) => r[at] === 'case' && r[at + 1] === 1) }; }),
  'the report': () => {
    const text = (h: string) => h.replace(/<span class="katex-html"[\s\S]*?<\/math>|<annotation[\s\S]*?<\/annotation>/g, '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\u200b/g, '').replace(/^(\p{L}+)\1/u, '$1').trim();
    return [...generateReportHtml(buildProReportData({ config: withPresentation(config), t: activeTranslator })!).matchAll(/<table[^>]*>([\s\S]*?)<\/table>/g)].map((t) => ({
      head: [...t[1]!.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => text(m[1]!)),
      rows: [...t[1]!.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((r) => [...r[1]!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => text(c[1]!))).filter((r) => r.length),
    }));
  },
};

/** How many figures of `tables` were held against the engine's, and what disagrees. */
function held(tables: Table[], choice: AxesChoice, r: AnalysisResults3D, written: boolean): { seen: Set<string>; compared: number; wrong: string[] } {
  const d = directions(choice), seen = new Set<string>(), wrong: string[] = [];
  let compared = 0;
  const check = (cell: unknown, value: number, one: number, at: string) => {
    const got = cellNumber(cell);
    if (got === null) { wrong.push(`${at}: «${String(cell)}»`); return; }
    compared++;
    const slack = written ? resolution(cell) * one * 1.01 : 0;
    if (Math.abs(got * one - value) > slack + 1e-9 * Math.max(1e-6, Math.abs(value))) wrong.push(`${at}: ${String(cell)} for ${value / one}`);
  };
  for (const { head, rows } of tables) {
    const nodeAt = head.findIndex((h) => /^node$/i.test(h)), idAt = head.findIndex((h) => h === 'id' || h === 'ID'), memberAt = head.findIndex((h) => /^member$/i.test(h)), endAt = head.findIndex((h) => /^end$/i.test(h));
    for (const row of rows) head.forEach((h, k) => {
      const at = `${h} of ${String(row[Math.max(nodeAt, idAt, memberAt)])}`;
      if (nodeAt >= 0) {
        const c = componentOf(h, d, r, Number(row[nodeAt]));
        if (c) { seen.add(h.replace(/\s*[[(].*/, '')); check(row[k], c.value, c.one, at); }
      } else if (idAt >= 0) {
        const m = /^([xyzXYZ])\s*[[(]([^()[\]]+)[\])]$/.exec(h), n = m && modelStore.nodes.get(Number(row[idAt]));
        if (m && n) { seen.add(m[1]!.toUpperCase()); check(row[k], dot(d.of[m[1]!.toLowerCase() as 'x'], [n.x, n.y, n.z ?? 0]), worth(m[2]!), at); }
      } else if (memberAt >= 0) {
        const both = /^(N|Vy|Vz|T|Mx|My|Mz)([ij])?\s*[[(]([^()[\]]+)[\])]$/.exec(h), f = both && r.elementForces.find((x) => x.elementId === Number(row[memberAt]));
        if (!both || !f || (!both[2] && endAt < 0)) return;
        const end = (both[2] ?? String(row[endAt])) === 'i' ? 'Start' : 'End';
        seen.add(`${both[1]} local`);
        check(row[k], f[`${LOCAL[both[1]!]!}${end}`], worth(both[3]!), at);
      }
    });
  }
  return { seen, compared, wrong };
}

function solvedStructure(family: string, seed: number): AnalysisResults3D {
  resultsStore.clear();
  structure(family, seed, (r) => loadMembers(r));
  uiStore.analysisMode = 'pro';
  const r = modelStore.solveCombinations3D(uiStore.includeSelfWeight, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  const only = r.perCase.get(1)!;
  resultsStore.setResults3D(only);
  resultsStore.setCombinationResults3D(r.perCase, r.perCombo, r.envelope);
  return only;
}

describe.each(Object.keys(FILES))('%s', (file) => {
  it.each([['skew-frame', 3], ['spring-frame', 2]] as const)('says what the engine gave of a %s in each of the 48 axes, in one unit after another', (family, seed) => {
    const r = solvedStructure(family, seed), units = [{ system: 'SI' } as const, ...OTHER_CHOICES];
    allChoices().forEach((choice, k) => {
      projectSetup.setAxes(choice);
      projectSetup.setUnits(units[k % units.length]!);
      const { seen, compared, wrong } = held(FILES[file]!(), choice, r, file === 'the report'), at = `${JSON.stringify(choice)} in ${uiStore.unitSystem}`;
      expect(wrong.slice(0, 5), at).toEqual([]);
      expect(compared, at).toBeGreaterThan(150);
      for (const c of ['Fx', 'Fy', 'Fz', 'Mx', 'My', 'Mz', 'ux', 'uy', 'uz', 'N local', 'Vy local', 'Mz local']) expect([...seen], at).toContain(c);
    });
  });
});

describe('the balance of a structure, as its own table states it', () => {
  it('closes in every axes, reactions against loads', () => {
    solvedStructure('skew-frame', 5);
    for (const choice of allChoices()) {
      projectSetup.setAxes(choice);
      const [head, ...rows] = currentWorkbookSheets(2, { design: false }).find((s) => s.name === 'Statics')!.rows, at = (n: string) => head!.indexOf(n);
      const cases = rows.filter((r) => r[at('source')] === 'case');
      expect(cases.length).toBeGreaterThanOrEqual(6);
      const size = Math.max(...cases.map((r) => Math.abs(Number(r[at('applied')]))));
      for (const r of cases) expect(Math.abs(Number(r[at('applied')]) + Number(r[at('reactions')])), `${String(r[at('component')])} ${JSON.stringify(choice)}`).toBeLessThan(1e-6 * size);
    }
  });
});
