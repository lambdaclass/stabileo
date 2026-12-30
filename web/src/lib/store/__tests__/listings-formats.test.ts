/**
 * Every listing comes out in every format with the same content: the native PDF, the HTML, the
 * workbook and the CSV are written from the same rows, cell by cell. The frame is designed and
 * detailed so the listings hold real rows.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import * as XLSX from 'xlsx';
import { strFromU8, unzipSync } from 'fflate';
import { historyStore, modelStore, resultsStore, uiStore } from '..';
import { designRunStore } from '../design-run.svelte';
import { verificationStore } from '../verification.svelte';
import { detailingStore } from '../detailing.svelte';
import { placeFrame } from '../../model/building/build-on-grid';
import { LISTING_IDS, listing, setListingConfig, setWastePct } from '../listings';
import { bvbsOfDocument, listingBytes } from '../listing-export';
import { bvbsChecksum } from '../../listings/bvbs';
import { toAoa, cellText } from '../../listings/listing';
import type { StructuralGrid } from '../../model/grid';
import * as wasmSolver from '../../engine/wasm-solver';
import { stateSuiteLateral } from './suite-lateral';
import { projectSetup } from '../project-setup.svelte';
import { OTHER_CHOICES, worth } from '../../utils/__tests__/reference-units';

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true);
});

const grid: StructuralGrid = {
  axes: [
    { id: 'x0', name: '1', axis: 'x', at: 0 }, { id: 'x1', name: '2', axis: 'x', at: 5 }, { id: 'x2', name: '3', axis: 'x', at: 9 },
    { id: 'y0', name: 'A', axis: 'y', at: 0 },
  ],
  levels: [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }, { id: 'N2', name: 'P2', z: 6 }],
};

function project() {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear(); uiStore.analysisMode = 'pro';
  stateSuiteLateral();
  const conc = modelStore.addMaterial({ name: 'H-25', e: 23500, nu: 0.2, rho: 25, fy: 25, fc: 25 });
  const col = modelStore.addSection({ name: '40×40', a: 0.16, iy: 0.4 ** 4 / 12, iz: 0.4 ** 4 / 12, j: 0.1406 * 0.4 ** 4, b: 0.4, h: 0.4, shape: 'rect' } as never);
  const beam = modelStore.addSection({ name: '20×50', a: 0.1, iy: 0.00208, iz: 0.000333, j: 0.00093, b: 0.2, h: 0.5, shape: 'rect' } as never);
  placeFrame(grid, { x: ['x0', 'x2'], y: ['y0', 'y0'], levels: ['N0', 'N2'], columns: { sectionId: col, materialId: conc }, beamsX: { sectionId: beam, materialId: conc }, beamsY: null }, { fixBase: true });
  const beams = [...modelStore.elements.values()].filter((e) => { const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!; return Math.abs((a.z ?? 0) - (b.z ?? 0)) < 1e-6; });
  for (const e of beams) modelStore.addDistributedLoad3D(e.id, 0, 0, -25, -25, undefined, undefined, 1);
  const combo = modelStore.solveCombinations3D(false, false, true);
  if (!combo || typeof combo === 'string') throw new Error(String(combo));
  resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
  expect(designRunStore.computeDemands().ok).toBe(true);
  expect(designRunStore.autoDesign([...verificationStore.contexts.keys()]).ok).toBe(true);
  detailingStore.generate();
}

const unesc = (s: string) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
/** A text as the PDF writes it for Helvetica: the WinAnsi code page (`to-pdf.ts`), anything else as «?». */
const WIN: Record<string, string> = { '—': '\x97', '–': '\x96', '…': '\x85', '€': '\x80', '•': '\x95', '’': '\x92' };
const SYMBOL_FONT: Record<string, string> = { a: 'α', b: 'β', d: 'δ', e: 'ε', f: 'φ', g: 'γ', l: 'λ', m: 'μ', n: 'ν', r: 'ρ', s: 'σ', t: 'τ', D: 'Δ', S: 'Σ', '\xa3': '≤', '\xb3': '≥', '\xd6': '√', '\xae': '→' };
const LATIN = Object.fromEntries(Object.entries(WIN).map(([c, b]) => [b, c]));
/** The texts a page shows, each as its reader sees it: one text may change of font halfway, for a Greek letter. */
const shown = (pdf: string) => new Set([...pdf.matchAll(/(?:\/F[12] [\d.]+ Tf \((?:\\.|[^\\)])*\) Tj ?)+/g)].map((m) => [...m[0].matchAll(/\/F([12]) [\d.]+ Tf \(((?:\\.|[^\\)])*)\) Tj/g)]
  .map(([, font, bytes]) => [...bytes!.replace(/\\([\\()])/g, '$1')].map((b) => (font === '2' ? SYMBOL_FONT[b] : LATIN[b] ?? b)).join('')).join('')));

function csvRows(csv: string): string[][] {
  return csv.trim().split('\r\n').map((line) => {
    const out: string[] = []; let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]!;
      if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
      else if (ch === '"') q = true; else if (ch === ';') { out.push(cur); cur = ''; } else cur += ch;
    }
    out.push(cur); return out;
  });
}

describe('each listing in each format, with the same content', () => {
  it('PDF, HTML, DOCX, XLSX and CSV say the same, cell by cell', async () => {
    project();
    setWastePct(10);
    for (const id of LISTING_IDS) {
      const l = listing(id, 'es'), aoa = toAoa(l, 'es');
      // HTML: every cell, in order.
      const html = (await listingBytes(id, 'html', 'es')) as string;
      const cells = [...html.matchAll(/<t[hd](?:\s[^>]*)?>([\s\S]*?)<\/t[hd]>/g)].map((m) => unesc(m[1]!));
      expect(cells, `${id} html`).toEqual(aoa.flat());
      // DOCX: the same cells, in the document's table.
      const docx = unzipSync((await listingBytes(id, 'docx', 'es')) as Uint8Array);
      const xml = strFromU8(docx['word/document.xml']!);
      const tcs = [...xml.matchAll(/<w:tc>([\s\S]*?)<\/w:tc>/g)].map((m) => unesc([...m[1]!.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map((t) => t[1]).join('')));
      expect(tcs, `${id} docx`).toEqual(aoa.flat());
      // CSV: the same rows.
      expect(csvRows((await listingBytes(id, 'csv', 'es')) as string), `${id} csv`).toEqual(aoa);
      // PDF: every cell's text is on its pages.
      const pdf = Buffer.from((await listingBytes(id, 'pdf', 'es')) as Uint8Array).toString('latin1');
      const texts = shown(pdf);
      for (const c of aoa.flat()) if (c) expect(texts.has(c.replaceAll('−', '–').replaceAll('\u202f', '\xa0')), `${id} pdf «${c}»`).toBe(true);
      // XLSX: numbers as numbers (at the column's digits), texts as written.
      const wb = XLSX.read((await listingBytes(id, 'xlsx', 'es')) as Uint8Array, { type: 'array' });
      const back = XLSX.utils.sheet_to_json<Array<string | number>>(wb.Sheets[wb.SheetNames[0]!]!, { header: 1, raw: true, defval: '' });
      expect(back[0], `${id} xlsx header`).toEqual(aoa[0]);
      l.rows.forEach((r, i) => l.columns.forEach((c, j) => {
        const v = r[c.key] ?? null, got = back[i + 1]![j];
        if (typeof v === 'number' && Number.isFinite(v)) expect(got, `${id} xlsx ${i},${j}`).toBeCloseTo(v, 9);
        else expect(got, `${id} xlsx ${i},${j}`).toBe(cellText(v, c, 'es'));
      }));
    }
  });

  it('the listings hold rows, the checks name their article, and the waste reaches the quantities', () => {
    project();
    setWastePct(10);
    for (const id of ['combinations', 'beams', 'beamSteel', 'columns', 'columnForces', 'checks', 'quantities'] as const) expect(listing(id, 'es').rows.length, id).toBeGreaterThan(0);
    const checks = listing('checks', 'es');
    expect(checks.rows.every((r) => r.article !== '—' || /^[A-Z]/.test(String(r.check)) === false)).toBe(true);
    expect(checks.rows.filter((r) => r.article !== '—').length).toBeGreaterThan(checks.rows.length / 2);
    const steel = listing('quantities', 'es').rows.find((r) => r.unit === 'kg' && String(r.item).startsWith('Acero'))!;
    expect(steel.gross as number).toBeCloseTo((steel.net as number) * 1.1, 9);
    // Columns and a filter chosen for a listing.
    setListingConfig('beams', { columns: ['member', 'check', 'ratio', 'article'], failingOnly: false, text: 'Shear' });
    const b = listing('beams', 'es');
    expect(b.columns.map((c) => c.key)).toEqual(['member', 'check', 'ratio', 'article']);
    expect(b.rows.every((r) => String(r.check).includes('Shear'))).toBe(true);
  });
});

describe('the listings in the project\'s units', () => {
  it('say the same quantities, each by the unit of its column or its row, with bars in mm and mass in kg', () => {
    project();
    const UNITS = /^(m|m²|m³|kN|kN·m)$/, si = new Map(LISTING_IDS.map((id) => [id, listing(id, 'es')]));
    let compared = 0;
    try {
      for (const c of OTHER_CHOICES) {
        projectSetup.setUnits(c);
        for (const [id, want] of si) {
          const own = listing(id, 'es'), rowUnits = id === 'quantities';
          expect(own.columns.map((x) => x.key), id).toEqual(want.columns.map((x) => x.key));
          want.columns.forEach((col, j) => {
            const mine = own.columns[j]!, measured = !!col.unit && UNITS.test(col.unit);
            if (!measured && col.key !== 'index') expect(mine.unit, `${id} ${col.key}`).toBe(col.unit);
            want.rows.forEach((row, i) => {
              const v = row[col.key], got = own.rows[i]![col.key];
              if (typeof v !== 'number') return;
              const byRow = rowUnits && String(row.unit) !== 'kg' ? worth(String(own.rows[i]!.unit)) : 1, floor = worth(own.columns.find((x) => x.key === 'index')?.unit?.includes('ft²') ? 'ft²' : 'm²');
              const factor = measured ? worth(mine.unit!) : !rowUnits ? 1 : col.key === 'index' ? byRow / floor : byRow;
              expect(Math.abs((got as number) * factor - v * (measured ? worth(col.unit!) : 1)), `${id} ${col.key} in ${JSON.stringify(c)}: ${got} ${mine.unit} for ${v} ${col.unit}`).toBeLessThanOrEqual(1e-9 * Math.abs(v) + 1e-12);
              compared++;
            });
          });
        }
      }
    } finally { projectSetup.setUnits({ system: 'SI' }); }
    expect(compared).toBeGreaterThan(500);
  });
});

describe('the bar schedule for bending machines', () => {
  it('one BVBS record per mark of the issued document, each closed by its checksum', () => {
    project();
    const doc = detailingStore.buildDocument({ author: 'QA', at: '2026-10-19T12:00:00Z' })!;
    const text = bvbsOfDocument(doc, 'E-05');
    const lines = text.split('\r\n').filter(Boolean);
    const marks = doc.assemblies.flatMap((a) => a.source.marks);
    expect(lines).toHaveLength(marks.length);
    for (const l of lines) {
      const m = /^(BF2D@.*@C)(\d+)@$/.exec(l)!;
      expect(m).not.toBeNull();
      expect(Number(m[2])).toBe(bvbsChecksum(m[1]!));
      expect(l).toMatch(/@rE-05@/);
    }
    // The first mark's count, diameter and length as the schedule states them.
    const mk = marks[0]!;
    expect(lines[0]).toContain(`@p${mk.mark}@l${Math.round(mk.cuttingLength * 1000)}@n${mk.quantity}@`);
    expect(lines[0]).toContain(`@d${mk.diameterMm}@`);
  });
});
