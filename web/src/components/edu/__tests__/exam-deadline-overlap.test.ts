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

it.each([
  ['Europe/Berlin', '2026-10-25T02:30', '2026-03-29T02:30', '2026-10-25T03:30', '2026-10-25T02:30:00.000Z'],
  ['Australia/Sydney', '2026-04-05T02:30', '2026-10-04T02:30', '2026-04-05T03:30', '2026-04-04T17:30:00.000Z'],
])('refuses the repeated and the skipped wall time in %s and keeps the hour after', (zone, repeated, skipped, after, instant) => {
  const module = new URL('../local-deadline.ts', import.meta.url).href;
  const input = `import { fromLocalInput } from ${JSON.stringify(module)};
    console.log(JSON.stringify([fromLocalInput(${JSON.stringify(repeated)}), fromLocalInput(${JSON.stringify(skipped)}), fromLocalInput(${JSON.stringify(after)})]));`;
  const output = execFileSync(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', input],
    { env: { ...process.env, TZ: zone }, encoding: 'utf8' });
  expect(JSON.parse(output)).toEqual([null, null, instant]);
});
