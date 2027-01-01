/**
 * Every catalogue profile: tabulated properties against the same profile computed from its
 * dimensions by the section engine.
 *
 * The outline is built from h, b, tw, tf (or t) and the root/toe radii alone; A, Iy and Iz are
 * then integrated exactly over that polygon, and J solved by Saint-Venant on its mesh. None of
 * the tabulated properties enters the construction, so agreement is evidence both that the row
 * was transcribed correctly and that the outline is the profile. Where they disagree the
 * reason is stated per family (fillet radii not published, nominal dimensions, table
 * rounding) and bounded, so a transcription slip — a digit, a column shift — still fails.
 *
 * External cross-checks of the same rows against the producers' tables (ArcelorMittal Orange
 * Book, AISC Shapes Database v16.0) are recorded in testing/docs/SECTIONS_CONNECTIONS.md.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { yieldToEventLoop } from '../../../__tests__/worker-yield';
import { initSolver, analyzeSectionTorsion } from '../../engine/wasm-solver';
import { ALL_PROFILES } from '../../data/steel-profiles';
import { resolveCanonicalSection, isGeometryBacked } from '../canonical';
import type { Section } from '../../store/model.svelte';

beforeAll(async () => { await initSolver(); }, 60_000);

type P = (typeof ALL_PROFILES)[number];
const sec = (p: P) => ({ id: 1, name: p.name, a: p.a * 1e-4, iy: p.iy * 1e-8, iz: p.iz * 1e-8 }) as Section;

/**
 * Largest admissible |computed/tabulated − 1| per family, A / I.
 *
 *   EN (IPE, HE, IPN, UPN, L): exact producer dimensions and radii — table rounding only. UPN 65
 *     prints A and Iz to three figures.
 *   British, Australian and EN hollow: the producers' own dimensions and the standards' radii.
 *   IS 808: the channels' weak-axis inertia disagrees with their own dimensions by up to 1.8 % in
 *     the 1964, 1989 and 2021 tables alike, and ISLB 250-350 and ISSC 250 tabulate a toe radius
 *     larger than their flange tip, which the outline has to hold to the tip (3.6 % on Iz). The
 *     angles' 1989 properties are for a toe the standard leaves "reasonably square", up to 3.1 % on
 *     A and 4.5 % on I below the sharp-toed outline.
 *   AISC: the database rounds d and bf to three figures (W, WT up to 1.7 %), HP8-HP12 carry a
 *     detailing kdes (2.9 %), the smallest HSS round their wall (1 %), and the pipe areas since the
 *     14th edition are not their outlines' (3.5 %).
 *   GB/T 706: the b and c I-beams' weak-axis I steps by a constant the outline does not follow
 *     (6.3 %), and so do [25b, [25c, [32 (5.2 %) and ∠140x90x10 (4.4 %).
 *   Every family: half a unit of the last printed digit, which is what a small angle's 0.4 cm⁴
 *     is worth.
 *   W, HP, M, C: the IRAM tables mark hw and r as nominal and derive A from the nominal mass,
 *     so dimensions and properties disagree by design (declared per profile in iram-wf.ts).
 *   L/T (IRAM): small sections, A printed to 3 figures; iy/iz are integrated, not transcribed.
 *   RHS/SHS/CHS: R = 2t exact; CHS small diameters carry two-decimal areas.
 *   PC, PU, Pentaka C: the mills' linear-method values (bends as arcs, r = t), printed to three or
 *     four figures; the thinnest Pentaka C (0,9 mm) prints A to two decimals.
 *   Market mills (market-sections.ts): bends as printed or r = t. The Cintac tubes' I is the
 *     outline's own; what they answer to is the mass. Polín C prints A to one decimal. IPAC's tubes of
 *     b/t ≤ 12 print A to the digit and I up to 0.9 % from the outline (40x40x4).
 */
const BOUND: Record<string, [number, number]> = {
  IPE: [0.006, 0.006], HEA: [0.006, 0.006], HEB: [0.006, 0.006], HEM: [0.006, 0.006],
  IPB: [0.006, 0.006], IPBL: [0.006, 0.006], IPBV: [0.006, 0.006],
  IPN: [0.006, 0.006], UPN: [0.006, 0.009],
  IPEA: [0.006, 0.008], IPEAA: [0.006, 0.008], IPEO: [0.006, 0.008], IPEV: [0.006, 0.008],
  HEAA: [0.006, 0.008], HEC: [0.006, 0.008], HE: [0.006, 0.008], HL: [0.006, 0.008], HD: [0.006, 0.008],
  HPE: [0.006, 0.008], UBP: [0.006, 0.008], UPE: [0.006, 0.008],
  UKB: [0.006, 0.008], UKC: [0.006, 0.008], UKPFC: [0.006, 0.008],
  HFCHS: [0.006, 0.008], HFSHS: [0.006, 0.008], HFRHS: [0.006, 0.008],
  CFCHS: [0.006, 0.008], CFSHS: [0.006, 0.008], CFRHS: [0.006, 0.008],
  AUUB: [0.006, 0.008], AUUC: [0.006, 0.008], AUTFB: [0.006, 0.008], AUWB: [0.006, 0.008], AUWC: [0.006, 0.008],
  AUPFC: [0.006, 0.008], AUEA: [0.006, 0.008], AUUA: [0.006, 0.008],
  AUCHS: [0.006, 0.008], AUSHS: [0.006, 0.008], AURHS: [0.006, 0.008],
  ISMB: [0.006, 0.008], ISJB: [0.006, 0.008], ISLB: [0.007, 0.037], ISWB: [0.006, 0.008], ISSC: [0.006, 0.016], ISHB: [0.006, 0.008],
  ISMC: [0.006, 0.019], ISJC: [0.006, 0.019], ISLC: [0.006, 0.019], ISMCP: [0.006, 0.008], ISA: [0.031, 0.045], NPB: [0.006, 0.008],
  WPB: [0.006, 0.008], PBP: [0.006, 0.009], JISH: [0.006, 0.008], JISI: [0.006, 0.008], JISC: [0.006, 0.008],
  BRW: [0.006, 0.008], BRHP: [0.006, 0.008],
  BRCS: [0.004, 0.004], BRCVS: [0.004, 0.004], BRVS: [0.004, 0.004], BRCE: [0.004, 0.004], BRCVE: [0.004, 0.004], BRVE: [0.004, 0.004],
  STKR: [0.006, 0.008], STK: [0.006, 0.008], ISSHS: [0.006, 0.008], ISRHS: [0.006, 0.008], ISCHS: [0.006, 0.008],
  AISCW: [0.008, 0.015], AISCWT: [0.008, 0.017], AISCHP: [0.023, 0.029], AISCHSS: [0.006, 0.01], AISCHSSR: [0.006, 0.008],
  AISCPIPE: [0.035, 0.033],
  GBH: [0.006, 0.008], GBHK: [0.006, 0.008], GBI: [0.006, 0.063], GBC: [0.006, 0.052], GBPC: [0.006, 0.008], GBL: [0.006, 0.044],
  GBSHS: [0.006, 0.008], GBRHS: [0.006, 0.008], GBCHS: [0.006, 0.008],
  W: [0.04, 0.06], HP: [0.015, 0.015], M: [0.025, 0.025], C: [0.07, 0.07],
  L: [0.03, 0.03], T: [0.02, 0.02],
  RHS: [0.006, 0.01], SHS: [0.006, 0.006], CHS: [0.012, 0.03],
  IRAMPC: [0.006, 0.006], IRAMPU: [0.006, 0.006], PKC: [0.006, 0.006],
  BRU: [0.006, 0.006], BRUE: [0.007, 0.007], BRCHS: [0.006, 0.006], MXPC: [0.01, 0.006], ECC: [0.006, 0.006], ECG: [0.006, 0.006], ECTUB: [0.004, 0.004], ECCHS: [0.006, 0.006], ECGI: [0.006, 0.006],
  CLTUB: [0.006, 0.004], CLCHS: [0.006, 0.004], BDL: [0.006, 0.006], VNH: [0.004, 0.006],
  COC: [0.005, 0.006], COTUB: [0.006, 0.006], COCHS: [0.006, 0.006], PEL: [0.006, 0.006], PHL: [0.007, 0.006],
  // Round bars: exact πd²/4 and πd⁴/64 against the drawn disc's polygon.
  RD: [0.002, 0.003],
};
/** Rows whose mill prints an inertia off its own outline. */
const ROW_BOUND: Record<string, [number, number]> = {
  'INEN 40x40x4': [0.004, 0.01], 'INEN 50x50x4': [0.004, 0.006], 'INEN 50x30x3': [0.004, 0.006], 'INEN 80x40x4': [0.004, 0.006],
};

describe('tabulated A, Iy, Iz against the outline built from the dimensions', () => {
  it('every geometry-backed profile lands inside its family bound', async () => {
    const fails: string[] = [];
    const worst = new Map<string, [number, number, string]>();
    let n = 0;
    for (const p of ALL_PROFILES) {
      if (n > 0 && n % 50 === 0) await yieldToEventLoop();
      const r = resolveCanonicalSection(sec(p));
      if (!isGeometryBacked(r)) continue;
      n++;
      const pr = r.properties;
      const dA = pr.a * 1e4 / p.a - 1;
      const dI = Math.max(Math.abs(pr.iy * 1e8 / p.iy - 1), Math.abs(pr.iz * 1e8 / p.iz - 1));
      const [bA, bI] = ROW_BOUND[p.name] ?? BOUND[p.family] ?? [0, 0];
      const printed = (v: number) => 0.5 * 10 ** -((String(v).split('.')[1] ?? '').length) / v;
      if (Math.abs(dA) > bA + printed(p.a) || dI > bI + Math.max(printed(p.iy), printed(p.iz))) {
        fails.push(`${p.name}: A ${(dA * 100).toFixed(2)}%, I ${(dI * 100).toFixed(2)}% (bound ${bA * 100}/${bI * 100}%)`);
      }
      const w = worst.get(p.family) ?? [0, 0, ''];
      worst.set(p.family, [Math.max(w[0], Math.abs(dA)), Math.max(w[1], dI), dI > w[1] ? p.name : w[2]]);
    }
    if (process.env.SECTIONS_REPORT) {
      for (const [f, [a, i, who]] of worst) console.log(`${f}: max |dA| ${(a * 100).toFixed(2)}%, max |dI| ${(i * 100).toFixed(2)}% (${who})`);
    }
    expect(n).toBeGreaterThan(600);
    expect(fails).toEqual([]);
  });
});

describe('tabulated J against Saint-Venant on the same outline', () => {
  /*
   * The FE J is a strict lower bound (P1 Prandtl), within ~3 % of an independent quadratic
   * solve on these thicknesses. The tabulated J of the producers is itself an approximate
   * formula (open sections: Σ b t³/3 plus fillet terms; tubes: thin-wall Bredt), so the two
   * agree to a few percent, not to rounding.
   */
  const withJ = [...new Set(ALL_PROFILES.filter((p) => p.j != null).map((p) => p.family))];
  it.each(withJ)('%s agrees within the formula spread', async (family) => {
    const fails: string[] = [];
    let worst: [number, string] = [0, ''];
    for (const p of ALL_PROFILES) {
      if (p.family !== family || p.j == null) continue;
      await yieldToEventLoop();
      const r = resolveCanonicalSection(sec(p));
      if (!isGeometryBacked(r)) continue;
      let j: number;
      try {
        j = analyzeSectionTorsion({ geometry: r.geometry }).j * 1e8;
      } catch (e) {
        fails.push(`${p.name}: ${String((e as Error)?.message ?? e)}`);
        continue;
      }
      const d = j / p.j - 1;
      // Tubes' J is printed to two decimals: half a unit (0,005 cm⁴) is 4 % of a 12.7x0.9 tube's
      // 0,12, on top of the ~2 % the mesh sits below the exact annulus at that size.
      // Flanges thinner than half their root radius (HE AA and the HD rolled to the same outline) are
      // where the producers' fillet formula overshoots the true J most, by up to 12 %.
      // IS 808 tabulates an angle's J as the bare Σbt³/3, which the root fillet outgrows on small legs.
      // AISC's HP8-HP12 carry a detailing kdes, so their outline's fillet, and its J, is too large.
      // GB/T 6728 gives J by the thin-wall formula, which a 25 mm wall on 500 mm outgrows.
      const formulaSpread = p.family === 'ISA' ? 0.18
        : p.family === 'AISCHP' ? 0.15
        : p.family === 'GBSHS' || p.family === 'GBRHS' ? 0.12
        : p.r != null && p.tf != null && p.r > 2 * p.tf ? 0.12 : 0.08;
      const bound = Math.max(p.family === 'CHS' ? 0.03 : formulaSpread, 0.005 / p.j + 0.02);
      if (Math.abs(d) > bound) fails.push(`${p.name}: FE ${j.toFixed(3)} vs tabulated ${p.j} (${(d * 100).toFixed(2)}%)`);
      if (Math.abs(d) > Math.abs(worst[0])) worst = [d, p.name];
    }
    if (process.env.SECTIONS_REPORT) console.log(`J ${family}: worst ${(worst[0] * 100).toFixed(2)}% (${worst[1]})`);
    expect(fails).toEqual([]);
  }, 120_000);
});
