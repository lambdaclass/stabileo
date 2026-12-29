import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writePlugin } from './plugin.mjs';
import { check, distTag, extensionUrl, prepare, publishedVersions, releaseNotes, reserve, section, tagOf } from './release.mjs';

const web = fileURLToPath(new URL('..', import.meta.url));
const read = (f) => readFileSync(join(web, f), 'utf8');
const DOCS = ['TRUST', 'LIMITATIONS', 'PRIVACY', 'INSTALL', 'COMPATIBILITY', 'SECURITY', 'TOOLS', 'PRIVATE-BETA', 'BETA-PRIVADA', 'CHANGELOG'].map((d) => `mcp/docs/${d}.md`);
const files = Object.fromEntries(['src/lib/mcp/tool.ts', 'mcp/README.md', 'mcp/README.es.md', ...DOCS].map((f) => [f, read(f)]));
const CURRENT = /SERVER_VERSION = '([^']+)'/.exec(files['src/lib/mcp/tool.ts'])[1];
const NEXT = '9.8.7-beta.1';

test('preparing a version names it everywhere, dates it and drops the notices of an unpublished package', () => {
  const ready = prepare(files, NEXT, '2027-01-15');
  check(ready, NEXT);
  const { heading, body } = section(ready['mcp/docs/CHANGELOG.md'], NEXT);
  assert.equal(heading, `${NEXT} (2027-01-15)`);
  assert.equal(body, section(files['mcp/docs/CHANGELOG.md'], CURRENT).body);
  for (const doc of DOCS.filter((d) => !d.endsWith('CHANGELOG.md'))) assert.ok(!ready[doc].includes(CURRENT), `${doc} still names ${CURRENT}`);
  assert.doesNotMatch(ready['mcp/docs/INSTALL.md'], /not on npm yet/);
  assert.doesNotMatch(ready['mcp/README.md'] + ready['mcp/README.es.md'], /until-published|Not on npm|Todavía no/);
  assert.match(ready['src/lib/mcp/tool.ts'], new RegExp(`SERVER_VERSION = '${NEXT}'`));
});

test('the current documents are refused for release: they say the package is not published', () => {
  assert.throws(() => check(files, CURRENT), /still says the package is not published[\s\S]*no release date/);
});

test('a release is refused when any one of its texts disagrees', () => {
  const ready = prepare(files, NEXT, '2027-01-15');
  const changed = (file, from, to) => { assert.ok(ready[file].includes(from), `${file} has ${from}`); return { ...ready, [file]: ready[file].replaceAll(from, to) }; };
  assert.throws(() => check(ready, '9.8.7'), /the server is 9\.8\.7-beta\.1, not 9\.8\.7/);
  assert.throws(() => check(ready, 'latest'), /not an exact version/);
  assert.throws(() => check(changed('mcp/docs/TOOLS.md', NEXT, CURRENT), NEXT), /TOOLS\.md does not name/);
  assert.throws(() => check(changed('mcp/docs/CHANGELOG.md', '(2027-01-15)', '(soon)'), NEXT), /no release date/);
  assert.throws(() => check(changed('mcp/docs/CHANGELOG.md', `## ${NEXT}`, '## 9.9.9 (2027-02-01)\n\nLater.\n\n## 9.8.7-beta.1'), NEXT), /not the first entry/);
  assert.throws(() => prepare(ready, '9.8.8', '2027-02-01'), /already released/);
  assert.throws(() => prepare(files, '9.8', '2027-02-01'), /not an exact version/);
  assert.throws(() => prepare(files, NEXT, 'tomorrow'), /not a date/);
});

test('while there is no stable version, `npx @stabileo/mcp` gets the newest beta; then betas go apart', () => {
  assert.equal(distTag('0.4.0-beta.9', []), 'latest');
  assert.equal(distTag('0.4.0-beta.10', ['0.4.0-beta.9']), 'latest');
  assert.equal(distTag('1.0.0', ['0.4.0-beta.9']), 'latest');
  assert.equal(distTag('1.1.0-beta.1', ['0.4.0-beta.9', '1.0.0']), 'beta');
  assert.equal(distTag('1.1.0', ['1.0.0']), 'latest');
});

test('npm\'s placeholder of a staged first version is not a published version', async () => {
  const answer = (status, body) => async (url) => { assert.equal(url, 'https://registry.npmjs.org/%40stabileo%2Fmcp'); return new Response(JSON.stringify(body), { status }); };
  assert.deepEqual(await publishedVersions(answer(404, {})), []);
  assert.deepEqual(await publishedVersions(answer(200, { versions: { '0.0.0-stage': {}, '0.4.0-beta.9': {} } })), ['0.4.0-beta.9']);
  await assert.rejects(publishedVersions(answer(503, {})), /npm answers 503/);
});

test('the release and the registry name the same file', () => {
  assert.equal(tagOf('0.4.0-beta.9'), 'mcp-v0.4.0-beta.9');
  assert.equal(extensionUrl('0.4.0-beta.9'), 'https://github.com/lambdaclass/stabileo/releases/download/mcp-v0.4.0-beta.9/stabileo-mcp-0.4.0-beta.9.mcpb');
  const notes = releaseNotes(prepare(files, NEXT, '2027-01-15'), NEXT, 'abc  stabileo-mcp.mcpb\n');
  assert.ok(notes.includes(`npx -y @stabileo/mcp@${NEXT}`) && notes.includes('abc  stabileo-mcp.mcpb'));
});

test('the package that reserves the name carries no code', (t) => {
  const dir = join(mkdtempSync(join(tmpdir(), 'mcp-reserve-')), 'reserved');
  t.after(() => rmSync(join(dir, '..'), { recursive: true, force: true }));
  reserve(dir);
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  assert.equal(pkg.name, '@stabileo/mcp');
  assert.equal(pkg.repository.url, 'git+https://github.com/lambdaclass/stabileo.git');
  for (const field of ['bin', 'main', 'scripts', 'dependencies', 'mcpName']) assert.equal(pkg[field], undefined);
});

test('the plugin starts the exact version it was made with, and has what the directory asks for', (t) => {
  const dir = join(mkdtempSync(join(tmpdir(), 'mcp-plugin-')), 'plugin');
  t.after(() => rmSync(join(dir, '..'), { recursive: true, force: true }));
  writePlugin(dir, { name: '@stabileo/mcp', version: NEXT, description: 'Structural analysis', licence: join(web, '../LICENSE') });
  const json = (f) => JSON.parse(readFileSync(join(dir, f), 'utf8'));
  assert.deepEqual(json('.mcp.json').mcpServers.stabileo, { command: 'npx', args: ['-y', `@stabileo/mcp@${NEXT}`] });
  assert.equal(json('.claude-plugin/plugin.json').version, NEXT);
  assert.equal(json('.claude-plugin/marketplace.json').plugins[0].name, json('.claude-plugin/plugin.json').name);
  assert.ok(readFileSync(join(dir, 'README.md'), 'utf8').split(/\s+/).length > 40);
  assert.match(readFileSync(join(dir, 'LICENSE'), 'utf8'), /GNU AFFERO GENERAL PUBLIC LICENSE/);
});

test('the release starts by hand from main, uses no stored token, and only its own jobs can write', () => {
  const workflow = readFileSync(join(web, '../.github/workflows/mcp-release.yml'), 'utf8');
  const [head, jobs] = workflow.split(/^jobs:$/m);
  assert.doesNotMatch(head, /^ {2}(push|pull_request|pull_request_target|schedule|release|workflow_run):/m);
  assert.match(head, /dry_run:[\s\S]*?default: true/);
  assert.doesNotMatch(workflow, /secrets\.|NODE_AUTH_TOKEN|NPM_TOKEN|ubicloud|self-hosted/);
  const job = Object.fromEntries([...jobs.matchAll(/^ {2}([a-z-]+):\n([\s\S]*?)(?=^ {2}[a-z-]+:\n|(?![\s\S]))/gm)].map((m) => [m[1], m[2]]));
  assert.deepEqual(Object.keys(job), ['plan', 'candidates', 'rebuild', 'approve-bytes', 'attest', 'npm-dry-run', 'npm', 'draft']);
  assert.match(job.plan, /if: github\.ref == 'refs\/heads\/main'/);
  for (const name of ['attest', 'npm', 'draft']) assert.match(job[name], /if: \$\{\{ !inputs\.dry_run \}\}/, name);
  for (const [name, text] of Object.entries(job)) {
    assert.equal(/id-token: write/.test(text), ['attest', 'npm'].includes(name), `${name}: id-token`);
    assert.equal(/contents: write/.test(text), name === 'draft', `${name}: contents`);
  }
  assert.match(job.npm, /environment:\n {6}name: npm\n/);
  assert.match(job.npm, /npm stage publish/);
  assert.doesNotMatch(job.npm, /(?<!stage )npm publish|npm ci|npm install/);
  assert.match(job.draft, /--draft --latest=false/);
});
