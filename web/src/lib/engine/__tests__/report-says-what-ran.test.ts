/**
 * The report has to agree with what was actually done.
 *
 * ── The three things this pins ─────────────────────────────────────
 *
 *  · "Advanced analysis" was ONE checkbox over as many as six studies, so a
 *    report carried all of them or none — and a reader could not tell an
 *    analysis that was never asked for from one that was asked for and found
 *    nothing. Both print as silence, and silence about a buckling check is
 *    the most expensive kind.
 *
 *  · The CIRSOC verification section was offered here. A code check is a
 *    DESIGN output with its own edition, provenance and staleness rules, and
 *    a report that mixes "what the structure does" with "whether it passes"
 *    invites the second to be read with the first one's authority.
 *
 *  · An untouched letterhead printed its labels anyway.
 */
import { describe, it, expect } from 'vitest';
import { generateReportHtml, type ReportData, type ReportConfig } from '../pro-report';
import en from '../../i18n/locales/en';

const ADVANCED = {
  pdelta: { converged: true, iterations: 3, b2Factor: 1.12 },
  modal: { modes: [{ frequency: 2.5, period: 0.4 }], totalMass: 1000 },
  buckling: { factors: [4.2] },
} as ReportData['advancedResults'];

function cfg(over: Partial<ReportConfig> = {}): ReportConfig {
  return {
    companyName: '', companyLogo: null, projectAddress: '', engineerName: '', revision: '1',
    sections: {
      modelData: true, results: true, verification: false, advancedAnalysis: true,
      storyDrift: false, diagnostics: true, quantities: true, loads: true,
    },
    ...over,
  } as ReportConfig;
}

function data(over: Partial<ReportData> = {}): ReportData {
  return {
    projectName: 'T', date: '2026-09-12',
    nodes: [], elements: [], materials: [], sections: [], supports: [],
    loadCount: 0,
    results: { displacements: [], reactions: [], elementForces: [] },
    t: (k: string) => (en as Record<string, string>)[k] ?? k,
    ...over,
  } as ReportData;
}

describe('advanced analyses, and which of them the report claims', () => {
  it('explains an exhausted finite modal spectrum in the report', () => {
    const html = generateReportHtml(data({
      advancedResults: { modal: { modes: [{ frequency: 2.5, period: 0.4 }],
        finiteSpectrumDiagnostic: 'Requested 3; all 1 finite modes certified.' } },
      config: cfg(),
    }));
    expect(html).toContain('Only 1 finite mode exists. Massless directions have no finite frequency.');
    expect(html).not.toContain('Requested 3;');
  });

  it.each([Infinity, null])('keeps a converged unstable P-Delta result explicit (B2=%s)', (b2Factor) => {
    const html = generateReportHtml(data({
      advancedResults: { pdelta: { converged: true, iterations: 3, isStable: false, b2Factor: b2Factor as number } },
      config: cfg(),
    }));
    expect(html).toContain('<p>unstable</p>');
    expect(html).toContain('∞');
    expect(html).not.toContain('NaN');
  });

  it('prints the ones that ran', () => {
    const html = generateReportHtml(data({ advancedResults: ADVANCED, config: cfg() }));
    expect(html).toContain('P-Delta');
    expect(html).toMatch(/Modal/);
    expect(html).toMatch(/Buckling|Pandeo/);
  });

  it('prints only the ones the reader picked', () => {
    const html = generateReportHtml(data({
      advancedResults: ADVANCED,
      config: cfg({ advancedPicked: { pdelta: true, modal: false, buckling: false } }),
    }));
    expect(html).toContain('P-Delta');
    expect(html, 'modal was deselected').not.toMatch(/<h3>[^<]*Modal/);
    expect(html, 'buckling was deselected').not.toMatch(/<h3>[^<]*(Buckling|Pandeo)/);
  });

  it('prints no advanced section at all when every one of them is deselected', () => {
    const html = generateReportHtml(data({
      advancedResults: ADVANCED,
      config: cfg({ advancedPicked: { pdelta: false, modal: false, buckling: false } }),
    }));
    /* Not an empty heading: a section title with nothing under it reads as an
       analysis that ran and produced nothing. */
    expect(html).not.toMatch(/<h2>[^<]*Advanced/);
  });

  it('says which loads P-Δ and buckling ran on, and prints pushover and the harmonic sweep', () => {
    const html = generateReportHtml(data({
      advancedResults: {
        pdelta: { converged: true, iterations: 3, b2Factor: 1.12, loads: '1.2D+1.6L', imperfection: 0.005 },
        buckling: { factors: [4.2], loads: 'D' },
        pushover: { loads: 'Uniform', collapseFactor: 2.345, hinges: 7, mechanism: true },
        harmonic: { node: 12, direction: 'X', damping: 0.05, peakAmplitude: 0.0123, peakFrequency: 3.21 },
      },
      config: cfg(),
    }));
    expect(html).toContain('1.2D+1.6L');
    expect(html).toContain('0.0050');
    expect(html).toMatch(/Loads: D</);
    expect(html).toContain('2.345');
    expect(html).toMatch(/<h3>Pushover<\/h3>/);
    expect(html).toContain('3.210 Hz');
    expect(html).toContain('12 (X)');
  });

  it('prints a small harmonic peak in millimetres with its digits, under the peak sampled frequency', () => {
    const html = generateReportHtml(data({
      advancedResults: { harmonic: { node: 3, direction: 'Y', damping: 0.02, peakAmplitude: 0.0000412, peakFrequency: 50 } },
      config: cfg(),
    }));
    expect(html).toContain('0.0412 mm');
    expect(html).not.toMatch(/0\.0000 m/);
    expect(html).toContain('Peak sampled frequency');
    expect(html).not.toContain('f_res');
  });

  it('records the notional-load direction of P-Δ and the lateral direction of a generated pushover pattern', () => {
    const run = (dir: 'X' | 'Y') => generateReportHtml(data({
      advancedResults: {
        pdelta: { converged: true, iterations: 3, b2Factor: 1.1, loads: 'D', imperfection: 0.005, imperfectionDirection: dir },
        pushover: { loads: 'Uniform', direction: dir, collapseFactor: 2, hinges: 3, mechanism: true },
      },
      config: cfg(),
    }));
    const x = run('X'), y = run('Y');
    expect(x).not.toBe(y);
    expect(x).toMatch(/0\.0050 \(X\)/);
    expect(y).toMatch(/0\.0050 \(Y\)/);
    expect(y).toMatch(/<td>Direction<\/td><td>Y<\/td>/);
  });

  it('leaves pushover and the harmonic sweep out when deselected', () => {
    const html = generateReportHtml(data({
      advancedResults: { pushover: { loads: 'D', hinges: 1, mechanism: false }, harmonic: { node: 1, direction: 'X', damping: 0.05 } },
      config: cfg({ advancedPicked: { pushover: false, harmonic: false } }),
    }));
    expect(html).not.toMatch(/<h3>Pushover/);
    expect(html).not.toMatch(/<h2>[^<]*Advanced/);
  });

  it('says nothing about an analysis that never ran', () => {
    const html = generateReportHtml(data({ config: cfg() }));
    expect(html).not.toMatch(/<h2>[^<]*Advanced/);
  });
});

describe('what the report must not carry', () => {
  it('has no CIRSOC verification section — that is a design output', () => {
    const html = generateReportHtml(data({ config: cfg() }));
    expect(html).not.toContain('sec-verification');
  });

  it('prints no letterhead when the project fields were left blank', () => {
    const html = generateReportHtml(data({
      config: cfg({ companyName: 'ACME', hasProjectInfo: false }),
    }));
    expect(html, 'blank means blank, even with a remembered name').not.toContain('ACME');
  });

  it('prints the letterhead when it was filled in', () => {
    const html = generateReportHtml(data({
      config: cfg({ companyName: 'ACME', hasProjectInfo: true }),
    }));
    expect(html).toContain('ACME');
  });
});
