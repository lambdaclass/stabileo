import { expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { RESULT_CHANGES } from '../full-registry';

const repo = resolve(__dirname, '../../../../..');

it.fails('known wrong result: #2595 the CIRSOC 301 report-operand notice links to a steel-report write-up', () => {
  const entry = RESULT_CHANGES.changes.find(c => c.id === 'cirsoc301-report-operands')!;
  const lines = readFileSync(resolve(repo, entry.changelog.file), 'utf8').split('\n');
  expect(lines[0]).toMatch(/^# .*CIRSOC 301/);
  const start = lines.indexOf(`## ${entry.changelog.heading}`);
  expect(start).toBeGreaterThan(0);
  const end = lines.findIndex((l, i) => i > start && /^## /.test(l));
  const section = lines.slice(start, end < 0 ? undefined : end).join('\n');
  expect(section).toMatch(/shear lag/);
  expect(section).toMatch(/shear area/);
  expect(section).not.toMatch(/compatibility/i);
});
