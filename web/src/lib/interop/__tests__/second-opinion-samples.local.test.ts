import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { readSap2000 } from '../csi/read';
import { installLinked } from '../update';
import { modelStore, resultsStore } from '../../store';
import { tablesFromText } from '../second-opinion/tables';
import { csiResults } from '../second-opinion/csi-results';
import { runSecondOpinion } from '../second-opinion/run';
import { SI_UNITS } from '../csi/units';

const DIR = process.env.CSI_RESULTS_DIR ?? '';
/** Exports a sample folder keeps from an earlier version of its model: compared, and expected to differ. */
const STALE = (process.env.CSI_RESULTS_STALE ?? '').split(',').filter(Boolean);

function folders(root: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    const entries = readdirSync(d);
    if (entries.some((f) => /\.\$2k$|\.s2k$/i.test(f)) && entries.some((f) => /\.txt$/i.test(f))) out.push(d);
    for (const f of entries) if (statSync(join(d, f)).isDirectory()) walk(join(d, f));
  };
  walk(root);
  return out;
}

describe.skipIf(!DIR || !existsSync(DIR))('real SAP2000 results against Stabileo', () => {
  for (const folder of DIR ? folders(DIR) : []) {
    it(folder.slice(DIR.length), () => {
      const files = readdirSync(folder);
      const modelFile = files.find((f) => /\.\$2k$|\.s2k$/i.test(f))!;
      const { model } = readSap2000(readFileSync(join(folder, modelFile), 'latin1'), modelFile);
      modelStore.clear(); resultsStore.clear();
      installLinked(model, { program: 'sap2000', document: modelFile });
      for (const f of files.filter((x) => /\.txt$/i.test(x))) {
        const text = readFileSync(join(folder, f), 'latin1');
        if (!/Table:/i.test(text)) continue;
        const theirs = csiResults(tablesFromText(text), 'sap2000', SI_UNITS);
        const out = runSecondOpinion(theirs, 'sap2000');
        if (!out.ok) throw new Error(`${f}: ${out.reason} ${out.detail ?? ''}`);
        const o = out.opinion;
        console.log(folder.split('/').slice(-2).join('/'), f, JSON.stringify(o.families.map((x) => [x.family, x.compared, x.worst && +x.worst.rel.toFixed(5), x.worst?.item, x.worst?.component, x.worst?.theirs, x.worst && +x.worst.ours.toFixed(4)])), JSON.stringify(o.unmatched));
        expect(o.unmatched.cases).toEqual([]);
        if (STALE.some((x) => join(folder, f).endsWith(x))) { expect(o.families.some((x) => x.verdict === 'differ')).toBe(true); continue; }
        for (const fam of o.families) if (fam.worst) expect(fam.worst.rel, `${f} ${fam.family} ${JSON.stringify(fam.worst)}`).toBeLessThan(0.01);
      }
    });
  }
});
