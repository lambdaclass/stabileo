import { expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';

it('known wrong result: #1927 — an unchanged repeated wall time keeps its original instant', () => {
  const module = new URL('../local-deadline.ts', import.meta.url).href;
  const input = `import { fromLocalInput, toLocalInput } from ${JSON.stringify(module)};
    const original = '2026-11-01T06:30:17.000Z';
    const text = toLocalInput(original);
    console.log(JSON.stringify([text, fromLocalInput(text, original), fromLocalInput(text),
      fromLocalInput('2026-03-08T02:30'), fromLocalInput('2026-11-01T02:30')]));`;
  const output = execFileSync(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', input],
    { env: { ...process.env, TZ: 'America/New_York' }, encoding: 'utf8' });
  expect(JSON.parse(output)).toEqual(['2026-11-01T01:30', '2026-11-01T06:30:17.000Z', null, null, '2026-11-01T07:30:00.000Z']);
});
