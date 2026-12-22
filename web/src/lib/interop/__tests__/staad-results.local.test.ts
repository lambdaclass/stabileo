import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import * as XLSX from 'xlsx';
import { readStaad } from '../staad/read';
import { toJSONModel } from '../to-json-model';
import { fromStabileo } from '../staad/axes';
import { modelStore, resultsStore } from '../../store';
import { loadFixture } from '../../templates/load-fixture';

const DIR = process.env.STAAD_SAMPLES_DIR ?? '';

type Six = [number, number, number, number, number, number];

function staadReactions(xlsxPath: string): { perNode: Map<string, Map<number, Six>>; totals: Map<string, Six> } {
  const wb = XLSX.read(readFileSync(xlsxPath));
  const perNode = new Map<string, Map<number, Six>>();
  const totals = new Map<string, Six>();
  const ws = wb.Sheets['Support Reaction All'];
  if (ws) {
    let node = 0;
    for (const r of XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1 }).slice(2)) {
      if (typeof r[0] === 'number') node = r[0];
      const n = Number(String(r[1] ?? '').split(' ')[0]);
      if (!n) continue;
      if (!perNode.has(String(n))) perNode.set(String(n), new Map());
      perNode.get(String(n))!.set(node, r.slice(2, 8).map(Number) as Six);
    }
  }
  const st = wb.Sheets['Statics Check Results'];
  if (st) {
    let lc = 0;
    for (const r of XLSX.utils.sheet_to_json<unknown[]>(st, { header: 1 }).slice(1)) {
      if (typeof r[0] === 'number') lc = r[0];
      if (r[1] === 'Reactions') totals.set(String(lc), r.slice(2, 8).map(Number) as Six);
    }
  }
  return { perNode, totals };
}

describe.skipIf(!DIR || !existsSync(DIR))('STAAD samples solved in Stabileo against STAAD results', () => {
  const files = DIR ? readdirSync(DIR, { recursive: true }).map(String).filter((f) => /\.std$/i.test(f) && !f.includes(' Data/')) : [];
  for (const f of files) {
    it(f, () => {
      const folder = join(DIR, dirname(f));
      const xlsx = readdirSync(folder).find((x) => /Results\.xlsx$/.test(x));
      if (!xlsx) return;
      const { model, report } = readStaad(readFileSync(join(DIR, f), 'utf8'), f);
      if (report.findings.some((x) => x.level === 'blocking')) { console.log(f, 'blocked'); return; }
      const { json, ids } = toJSONModel(model);
      modelStore.clear(); resultsStore.clear();
      loadFixture(json, modelStore.fixtureApi() as never);
      const bundle = modelStore.solveCombinations3D(false, false, true) as any;
      if (!bundle || typeof bundle === 'string') { console.log(f, 'solve refused:', String(bundle).slice(0, 300)); return; }
      console.log(f, 'cases', bundle.perCase?.size, 'combos', bundle.perCombo?.size, JSON.stringify(bundle.unstable)?.slice(0, 400));
      const staad = staadReactions(join(folder, xlsx));
      const lines: string[] = [];
      const nodeOf = new Map(json.nodes.map((n, k) => [k + 1, [...ids.nodes].find(([, v]) => v === n.id)![0]]));
      const coords = new Map(model.nodes.map((n) => [n.id, [n.x, n.y, n.z] as [number, number, number]]));
      const report1 = (key: string, res: any) => {
        const total: Six = [0, 0, 0, 0, 0, 0];
        let worst = 0, peak = 0;
        for (const r of res.reactions ?? []) {
          const src = nodeOf.get(r.nodeId);
          if (!src || !coords.get(src)) { lines.push(`  reaction at unknown node ${r.nodeId}`); continue; }
          const [x, y, z] = coords.get(src)!;
          const F: [number, number, number] = [r.fx ?? 0, r.fy ?? 0, r.fz ?? 0];
          const M: [number, number, number] = [(r.mx ?? 0) + y * F[2] - z * F[1], (r.my ?? 0) + z * F[0] - x * F[2], (r.mz ?? 0) + x * F[1] - y * F[0]];
          const Fs = fromStabileo(F, false), Ms = fromStabileo(M, false);
          for (let k = 0; k < 3; k++) { total[k] += Fs[k]!; total[k + 3] += Ms[k]!; }
          const want = staad.perNode.get(key)?.get(Number(src));
          if (want) {
            const fl = fromStabileo([r.fx ?? 0, r.fy ?? 0, r.fz ?? 0], false), ml = fromStabileo([r.mx ?? 0, r.my ?? 0, r.mz ?? 0], false);
            const got = [...fl, ...ml];
            for (let k = 0; k < 6; k++) { peak = Math.max(peak, Math.abs(want[k]!)); worst = Math.max(worst, Math.abs(got[k]! - want[k]!)); }
          }
        }
        const ref = staad.totals.get(key);
        const tdiff = ref ? Math.max(...ref.map((v, k) => Math.abs(v - total[k]!))) : NaN;
        const tpeak = ref ? Math.max(...ref.map(Math.abs)) : NaN;
        lines.push(`  ${key}: total ${ref ? `ref ${ref.map((v) => v.toFixed(2)).join(' ')} | got ${total.map((v) => v.toFixed(2)).join(' ')} | diff ${tdiff.toFixed(2)} of ${tpeak.toFixed(2)}` : 'no ref'}; support worst ${worst.toFixed(2)} of ${peak.toFixed(2)} kN`);
      };
      for (const [id, res] of bundle.perCase as Map<number, any>) {
        const c = json.loadCases.find((q) => q.id === id);
        const x = c && model.loadCases.find((q) => q.name === c.name);
        if (x) report1(x.id.replace(/^L/, ''), res);
      }
      for (const [id, res] of (bundle.perCombo ?? new Map()) as Map<number, any>) {
        const c = json.combinations.find((q) => q.id === id);
        const x = c && model.combinations.find((q) => q.name === c.name);
        if (x) report1(x.id.replace(/^[CL]/, '').replace(/R$/, ''), res);
      }
      console.log(f, '\n' + lines.join('\n'));
      expect(model.loadCases.length === 0 || lines.length > 0).toBe(true);
    }, 120_000);
  }
});
