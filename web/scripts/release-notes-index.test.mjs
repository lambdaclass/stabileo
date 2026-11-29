import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { build } from 'vite';

test.skip('known wrong result: #2613 — a newly published translation is linked without shipping the Markdown body', async t => {
  const root = mkdtempSync(join(tmpdir(), 'release-links-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = join(root, 'web/src/lib/release/whats-new.ts');
  mkdirSync(join(root, 'web/src/lib/release'), { recursive: true });
  cpSync(new URL('../src/lib/release/whats-new.ts', import.meta.url), source);
  const docs = join(root, 'docs/releases');
  mkdirSync(docs, { recursive: true });
  for (const name of ['v1.2.3.md', 'v1.2.3.de.md']) writeFileSync(join(docs, name), 'release-body-fixture');
  const bundle = await build({ root, configFile: false, logLevel: 'silent', build: {
    write: false, minify: false, lib: { entry: source, formats: ['es'], fileName: 'release-links' },
  } });
  const outputs = [bundle].flat().flatMap(result => result.output);
  assert.equal(outputs.length, 1);
  assert.ok(!outputs[0].code.includes('release-body-fixture'));
  const { releaseNotesUrl } = await import('data:text/javascript;base64,' + Buffer.from(outputs[0].code).toString('base64'));
  assert.ok(releaseNotesUrl('de', '1.2.3').endsWith('/v1.2.3.de.md'));
  assert.ok(releaseNotesUrl('fr', '1.2.3').endsWith('/v1.2.3.md'));
});
