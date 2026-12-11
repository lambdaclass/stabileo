import { describe, expect, it, vi } from 'vitest';
import { strings } from '../i18n';
import { cases, compare, finest, inputFor, refusalFor, runCases, responseRatio, shown, signedReference, viewerData } from '../cases';
import { editorSnapshot, editorURL } from '../editor';
import { prepareSharedSnapshot } from '../../../../lib/utils/share-snapshot';
import { buildSolverInput3D, type ModelData } from '../../../../lib/engine/solver-service';
import { initSolver, solve3D } from '../../../../lib/engine/wasm-solver';
import LZString from 'lz-string';

describe('shell obstacle course evidence', () => {
  it('keeps three finest-mesh verdicts and the hemisphere load convention explicit', () => {
    expect(finest.map(c => c.id)).toEqual(['roof-16', 'cylinder-16', 'hemisphere-16']);
    const c = cases.find(c => c.id === 'hemisphere-16')!;
    expect(c.reference).toBe(.185);
    expect(c.input.loads.map(l => [l.data.fx, l.data.fy])).toEqual([[2, 0], [0, -2]]);
    expect(Math.max(...Object.values(c.input.nodes).map(n => n.z))).toBeCloseTo(10 * Math.sin(72 * Math.PI / 180));
  });
  it('fails invalid measurements and does not mistake a regression floor for accuracy', () => {
    for (const c of cases) {
      expect(() => compare(c, [])).toThrow();
      expect(() => compare(c, [{ nodeId: c.measurement.node, [c.measurement.component]: NaN }])).toThrow();
      const field = (value: number) => Object.values(c.input.nodes).map(n => ({
        nodeId: n.id, ux: 0, uy: 0, uz: 0, [c.measurement.component]: n.id === c.measurement.node ? value : 0,
      }));
      const direction = c.id.startsWith('hemisphere') ? 1 : -1;
      expect(compare(c, field(direction * c.reference)).pass).toBe(true);
      expect(responseRatio(c, signedReference(c))).toBe(1);
      expect(responseRatio(c, -signedReference(c))).toBe(-1);
      // A response of the right size in the wrong direction fails.
      expect(compare(c, field(-direction * c.reference)).pass).toBe(false);
      expect(compare(c, field(.85 * direction * c.reference)).pass).toBe(false);
    }
  });
  it('recognizes only the expected containment refusal', () => {
    const c = cases.find(c => c.id === 'hemisphere-4')!;
    const refusal = (severity: string, phase: string, value: number) => JSON.stringify({ message: 'Ergebnisse zurückgehalten', structuredDiagnostics: [{ code: 'known_issue', severity, phase, value, message: 'x' }] });
    const message = refusal('error', 'SH-MITC4-DISTORTION', 798);
    expect(refusalFor(c, message).refused).toBe(true);
    for (const failure of ['unavailable', 'Results withheld: unsafe (known issue #798, SH-MITC4-DISTORTION)', refusal('error', 'SH-MITC4-DISTORTION', 799), refusal('error', 'OTHER', 798), refusal('warning', 'SH-MITC4-DISTORTION', 798)]) {
      expect(refusalFor(c, failure).refused).not.toBe(true);
    }
    expect(refusalFor(cases[0], message).refused).not.toBe(true);
    expect(refusalFor(c, message).failure).not.toContain('{');
  });
  it('never shows a value or error for a withheld row', () => {
    expect(shown({ id: 'hemisphere-4', value: .185, error: .001, pass: false, refused: true })).toEqual({ value: null, error: null });
    expect(shown({ id: 'roof-16', value: -.3, error: .01, pass: true })).toEqual({ value: -.3, error: .01 });
    expect(shown()).toEqual({ value: null, error: null });
  });
  it('preserves connectivity and projects all three displacement components', () => {
    const c = cases[0];
    const displacement = Object.values(c.input.nodes).map(n => ({ nodeId: n.id, ux: 1, uy: 2, uz: 3 }));
    const view = viewerData(c, compare(c, displacement));
    expect(view.cells).toHaveLength(c.mesh * c.mesh * 4);
    expect(view.values.every(v => Math.abs(v - Math.sqrt(14)) < 1e-12)).toBe(true);
    expect(view.displacement?.[0]).toBeCloseTo(-1 / Math.sqrt(2));
    expect(viewerData(c).values.every(v => v === 0)).toBe(true);
  });
  it('hands off partial restraints and solves the same model through editor builders', async () => {
    await initSolver();
    for (const c of finest) {
      const snap = editorSnapshot(c);
      const decoded = JSON.parse(LZString.decompressFromEncodedURIComponent(editorURL(c, '/app').split('#data=')[1]));
      expect(prepareSharedSnapshot(decoded)).not.toBeNull();
      expect(decoded).toEqual(snap);
      expect(snap.supports.every(([, s]) => typeof s === 'object' && s !== null && 'type' in s && s.type === 'custom3d')).toBe(true);
      const model = { ...snap, connectors: new Map() } as unknown as ModelData;
      for (const key of ['nodes', 'materials', 'sections', 'elements', 'supports', 'quads', 'plates'] as const) {
        (model as unknown as Record<string, unknown>)[key] = new Map(snap[key] as [number, unknown][]);
      }
      const input = buildSolverInput3D(model, false);
      expect(input).not.toBeNull();
      if (c.group === 'hemisphere') {
        for (const source of [inputFor(c), input!]) {
          expect(() => solve3D(source)).toThrow(/Results withheld:.*known issue #798, SH-MITC4-DISTORTION/);
        }
        continue;
      }
      const direct = compare(c, solve3D(inputFor(c)).displacements as unknown as Record<string, number>[]);
      const editor = compare(c, solve3D(input!).displacements as unknown as Record<string, number>[]);
      expect(editor.value! / direct.value!).toBeCloseTo(1, 8);
    }
  }, 120_000);
  it('withholds a returned refusal instead of scoring its displacements', async () => {
    const solver = await import('../../../../lib/engine/wasm-solver');
    const spy = vi.spyOn(solver, 'solve3D').mockReturnValue({
      displacements: Object.values(cases[0]!.input.nodes).map((n: any) => ({ nodeId: n.id, ux: 1, uy: 1, uz: 1, rx: 0, ry: 0, rz: 0 })),
      structuredDiagnostics: [{ code: 'known_issue', severity: 'error', phase: 'SH-MITC4-DISTORTION', value: 798, message: 'ENGINE' }],
    } as never);
    try {
      const rows = await runCases();
      expect(rows.every(r => r.value === null && r.error === null && r.pass === false)).toBe(true);
      expect(rows.filter(r => r.refused).map(r => r.id)).toEqual(['hemisphere-4', 'hemisphere-8', 'hemisphere-16']);
    } finally { spy.mockRestore(); }
  });
  it('passes corrected roofs and keeps coarse cylinder failures in the denominator', async () => {
    const rows = await runCases();
    expect(rows).toHaveLength(cases.length);
    expect(rows.filter(r => r.refused).map(r => r.id)).toEqual(['hemisphere-4', 'hemisphere-8', 'hemisphere-16']);
    for (const c of cases) {
      const row = rows.find(r => r.id === c.id)!;
      if (c.group === 'hemisphere') {
        expect(row).toMatchObject({ refused: true, knownIssue: 'SH-MITC4-DISTORTION', issue: 798, value: null, error: null, pass: false });
        expect(row.failure).toMatch(/#798/);
        expect(row.failure).not.toContain('structuredDiagnostics');
        expect(viewerData(c, row).displacement).toBeNull();
      } else {
        expect(row.value).not.toBeNull();
        expect(Number.isFinite(row.value)).toBe(true);
        expect(row.failure).toBeUndefined();
      }
    }
    const roof = rows.find(r => r.id === 'roof-16')!;
    expect(roof.value).toBeCloseTo(-.3024255392, 8);
    expect(rows.filter(r => r.id.startsWith('roof')).every(r => r.pass)).toBe(true);
    const cylinders = rows.filter(r => r.id.startsWith('cylinder'));
    expect(cylinders.every(r => !r.pass)).toBe(true);
    expect(cylinders.at(-1)!.value).toBeCloseTo(-1.701161680e-5, 12);
    for (let i = 1; i < cylinders.length; i++) {
      expect(cylinders[i].error!).toBeLessThan(cylinders[i - 1].error!);
    }
    expect(finest.filter(c => rows.find(r => r.id === c.id)!.pass).map(c => c.id)).toEqual(['roof-16']);
  }, 120_000);
});

describe('the page strings', () => {
  it('state the withheld hemisphere meshes, the #810 correction and the 1/3 headline in every locale', async () => {
    const { nativeOnly } = await import('../cases');
    const keys = Object.keys(strings.en).sort();
    for (const [locale, s] of Object.entries(strings)) {
      expect(Object.keys(s).sort(), locale).toEqual(keys);
      for (const [key, value] of Object.entries(s)) {
        if (typeof value === 'string' && !['ledgerBefore'].includes(key)) expect(value.trim(), `${locale}.${key}`).not.toBe('');
      }
      expect(s.nativeOnly, locale).toHaveLength(nativeOnly.length);
      expect(s.ledgerAfter, locale).toContain('#798');
      expect(s.ledgerAfter, locale).toContain('#810');
      expect(s.verdictText, locale).toContain('#798');
      for (const key of ['running', 'fromBuilder'] as const) expect(s[key], `${locale}.${key}`).toMatch(/\{n\}/);
      if (locale !== 'en') expect(s.obstacleText, locale).not.toBe(strings.en.obstacleText);
    }
    expect(strings.es.lead).not.toMatch(/\busted\b/i);
  });
});

it.each(Object.entries(strings))('signed shell validation and recorded mesh coverage in %s', (locale, s) => {
  expect(s.checkRoof).toMatch(/−0[.,]3024/);
  expect(s.checkCylinder32).toMatch(/−1[.,]8248/);
  expect(s.summary).toContain('16 × 16');
  expect(s.verdictText).toContain('1/3');
  expect(s.validationText).toContain('32 × 32');
  expect(s.paperText).toContain('5(a)');
  const withheld = { en: 'withholds', es: 'retiene', pt: 'retém', de: 'zurück', fr: 'retient', tr: 'vermez', hu: 'visszatartja', it: 'rifiuta', zh: '暂不提供', nl: 'houdt de halve bol achter', ru: 'не выдаёт', id: 'ditahan', ja: '表示しません', vi: 'giữ lại', ko: '보류', pl: 'wstrzymuje' };
  expect(s.verdictText).toContain(withheld[locale as keyof typeof withheld]);
});

it('withholds the glyph and count together when a claimed pass exceeds the measured limit', async () => {
  const { render } = await import('svelte/server');
  const validation = (await import('../../../../../../research/benchmarks/shell-obstacle-course/VALIDATION.json')).default;
  const { default: Page } = await import('../ShellPage.svelte');
  const row = validation.checks.find(c => c.id === 'parity')!;
  const original = row.observed;
  try {
    row.observed = row.tolerance;
    expect(render(Page).body).toContain('9 of 9');
    row.observed = row.tolerance * 2;
    const html = render(Page).body;
    expect(html).toContain('8 of 9');
    expect(html.match(/data-testid="validation-checks"(.*?)<\/table>/s)![1].match(/✗/g)).toHaveLength(1);
    const roof = validation.checks.find(c => c.id === 'roof-16')!;
    const observed = roof.observed;
    try {
      roof.observed = roof.tolerance;
      expect(render(Page).body).toContain('7 of 9');
    } finally {
      roof.observed = observed;
    }
  } finally {
    row.observed = original;
  }
});

it('keeps the roof displacement consistent with the percent and names either missing refusal', async () => {
  const { strings } = await import('../i18n');
  for (const s of Object.values(strings)) {
    expect(s.auditText.replaceAll(',', '.')).toContain('0.30242554');
    expect(s.auditText.replaceAll(',', '.')).toContain('0.0084');
  }
  expect(strings.de.checkRefusals).toContain('von beiden Laufzeiten');
  expect(strings.hu.checkRefusals).toContain('legalább az egyik');
});
