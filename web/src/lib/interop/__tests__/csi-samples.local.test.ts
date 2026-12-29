import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { readSap2000 } from '../csi/read';
import { readEtabs } from '../etabs/read';
import { guarded } from '../apply';
import { groupFindings } from '../report';

const DIR = process.env.CSI_SAMPLES_DIR ?? '';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(s2k|\$2k|e2k|\$et)$/i.test(n) ? [p] : [];
  });
}

describe.skipIf(!DIR || !existsSync(DIR))('SAP2000 and ETABS files from CSI_SAMPLES_DIR', () => {
  for (const p of DIR && existsSync(DIR) ? files(DIR) : []) {
    it(p.slice(DIR.length + 1), () => {
      const text = readFileSync(p, 'latin1');
      const out = guarded(/\.(e2k|\$et)$/i.test(p) ? readEtabs(text, p) : readSap2000(text, p));
      const m = out.model;
      console.log(`${p.split('/').pop()} ${JSON.stringify(out.report.counts)}\n` +
        groupFindings(out.report.findings).map((g) => `  ${g.level} ${g.code} ×${g.count} ${JSON.stringify(g.params ?? {})} ${g.places.slice(0, 3).join(', ')}`).join('\n') +
        `\n  sections ${m.sections.slice(0, 4).map((s) => `${s.id}:${s.shape}:${s.catalogue ?? ''}:A=${s.a.toExponential(3)}:Iy=${s.iy.toExponential(3)}`).join(' | ')}` +
        `\n  materials ${m.materials.slice(0, 3).map((s) => `${s.id}:${s.kind}:E=${s.e.toFixed(0)}:rho=${s.rho.toFixed(2)}:fy=${s.fy ?? ''}`).join(' | ')}` +
        `\n  levels ${[...new Set(m.nodes.map((n) => +n.z.toFixed(3)))].sort((a, b) => a - b).slice(0, 8).join(', ')}` +
        `\n  combinations ${m.combinations.slice(0, 4).map((c) => `${c.name}=${c.factors.map((x) => `${x.factor}${x.case}`).join('+')}`).join('; ')}` +
        `\n  loads ${[...new Set(m.loads.map((l) => l.kind))].join(', ')} (${m.loads.length})`);
      expect(out.report.findings.filter((f) => f.level === 'blocking')).toEqual([]);
    });
  }
});
