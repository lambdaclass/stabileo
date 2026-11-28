import { expect, it, vi } from 'vitest';
import saved from '../../../../../../research/benchmarks/shell-obstacle-course/results/stabileo_results.json';

for (const change of ['missing hemisphere', 'withheld cylinder', 'failed roof', 'missing roof displacement']) {
  it(`${change} in the recorded shell summary`, async () => {
    const rows = structuredClone(saved);
    const roof = rows.find(row => row.id === 'roof-16')!;
    if (change === 'failed roof') Object.assign(roof, { pass: false, value: -0.3024 * 1.03, error: 0.03 });
    if (change === 'missing roof displacement') Object.assign(roof, { pass: false, value: null, error: null });
    if (change === 'missing hemisphere') rows.splice(rows.findIndex(row => row.id === 'hemisphere-16'), 1);
    if (change === 'withheld cylinder') Object.assign(rows.find(row => row.id === 'cylinder-16')!, { error: null, value: null, refused: true });
    vi.resetModules();
    vi.doMock('../../../../../../research/benchmarks/shell-obstacle-course/results/stabileo_results.json', () => ({ default: rows }));
    try {
      const { en } = (await import('../i18n')).strings;
      if (change === 'missing hemisphere') {
        expect(en.verdictText).toContain(en.pending);
        expect(en.verdictText).not.toContain('1/2');
      }
      if (change === 'withheld cylinder') {
        expect(en.verdictText).toContain(en.cylinder + ' · ' + en.unavailable);
        expect(en.verdictText).not.toContain('0.0%');
      }
      if (change === 'failed roof') {
        expect(en.verdictText).toContain('0/3');
        expect(en.verdictText).toContain(en.fail);
      }
      if (change === 'missing roof displacement') expect(en.auditText).toContain(en.pending);
    } finally {
      vi.doUnmock('../../../../../../research/benchmarks/shell-obstacle-course/results/stabileo_results.json');
      vi.resetModules();
    }
  });
}

it.each(['roof-16', 'cylinder-6', 'cylinder-16'])('withholds stale audit measurements for %s', async id => {
  const rows = structuredClone(saved);
  const row = rows.find(r => r.id === id)!;
  if (id === 'roof-16') Object.assign(row, { pass: true, error: 0.03 });
  else rows.splice(rows.indexOf(row), 1);
  vi.resetModules();
  vi.doMock('../../../../../../research/benchmarks/shell-obstacle-course/results/stabileo_results.json', () => ({ default: rows }));
  try {
    const { en } = (await import('../i18n')).strings;
    expect(en.auditText).toContain(en.pending);
    if (id === 'roof-16') expect(en.verdictText).toContain(en.pending);
  } finally {
    vi.doUnmock('../../../../../../research/benchmarks/shell-obstacle-course/results/stabileo_results.json');
    vi.resetModules();
  }
});

it.skip.each(['missing', 'fail', 'pass'])('known wrong result: #2505 — reports the native-only cylinder verdict for %s evidence', async status => {
  const validation = structuredClone((await vi.importActual<{default: typeof import('../../../../../../research/benchmarks/shell-obstacle-course/VALIDATION.json')}>('../../../../../../research/benchmarks/shell-obstacle-course/VALIDATION.json')).default);
  const checks = validation.checks;
  const cylinder = checks.find(c => c.id === 'cylinder-32')!;
  if (status === 'missing') checks.splice(checks.indexOf(cylinder), 1);
  if (status === 'fail') {
    cylinder.displacement = -1.8248e-5 * 1.03;
    cylinder.observed = Math.abs(cylinder.displacement / -1.8248e-5 - 1);
    cylinder.passed = false;
  }
  vi.resetModules();
  vi.doMock('../../../../../../research/benchmarks/shell-obstacle-course/VALIDATION.json', () => ({default: validation}));
  try {
    const { strings } = await import('../i18n');
    for (const s of Object.values(strings)) expect(s.nativeOnly[0][1]).toContain(status === 'missing' ? s.pending : s[status as 'pass' | 'fail']);
  } finally {
    vi.doUnmock('../../../../../../research/benchmarks/shell-obstacle-course/VALIDATION.json');
    vi.resetModules();
  }
});
