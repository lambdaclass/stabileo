import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { transform } from 'esbuild';
import { rollup } from 'rollup';

/**
 * With its switch off nothing of the reader is used, and the production bundler has to be able to
 * drop all of it. A call at the top of a module is kept, with every list it reads: the build then
 * differs from the one without the reader, which is what the production parity check refuses.
 */
async function leftBehind(source: string): Promise<string> {
  const bundle = await rollup({
    input: 'entry',
    onwarn: () => undefined,
    plugins: [{
      name: 'imported-and-not-used',
      resolveId: (id) => (id === 'entry' || id === 'module' ? id : null),
      load: async (id) => (id === 'entry' ? "import 'module';" : id === 'module' ? (await transform(source, { loader: 'ts' })).code : null),
    }],
  });
  const { output } = await bundle.generate({ format: 'es' });
  return output[0].code.trim();
}

const reader = () => readFileSync(fileURLToPath(new URL('../stated.ts', import.meta.url)), 'utf8');

describe('the reader in a build that has its switch off', () => {
  it('imported and not used, it leaves nothing in the bundle', async () => {
    expect(await leftBehind(reader())).toBe('');
  });

  const EACH = "const each = (...parts: string[][]) => parts.reduce<string[]>((all, part) => all.flatMap((a) => part.map((b) => `${a} ${b}`.trim())), ['']);\n";

  it('a list spread from a call at the top of a module stays in the bundle: this is what the test above keeps out', async () => {
    const left = await leftBehind(`${EACH}const WEIGHT = [...each(['', 'el'], ['peso propio'])];\nexport const read = () => WEIGHT;\n`);
    expect(left).toContain('peso propio');
  });

  it('the same list made inside a function is dropped with it', async () => {
    expect(await leftBehind(`${EACH}const weight = () => [...each(['', 'el'], ['peso propio'])];\nexport const read = () => weight();\n`)).toBe('');
  });
});
