import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkBuild, checkKey, createKey, fetchProof, publicKeyOf, readRecords, recordOf, WELL_KNOWN } from '../../infra/mcp-registry/proof.mjs';
import { checkNpm, readRelease } from '../../infra/mcp-registry/release.mjs';

const RFC8032_SEED = '9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60';
const RFC8032_PUBLIC = Buffer.from('d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a', 'hex').toString('base64');
const tool = fileURLToPath(new URL('../../infra/mcp-registry/proof.mjs', import.meta.url));

const folder = (t) => {
  const path = mkdtempSync(join(tmpdir(), 'mcp-registry-'));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  return path;
};
const serve = async (t, handler) => {
  const server = createServer(handler);
  await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
  t.after(() => server.close());
  return `http://127.0.0.1:${server.address().port}`;
};

test('the public half is the one RFC 8032 gives for its first test key', () => {
  assert.equal(publicKeyOf(RFC8032_SEED), RFC8032_PUBLIC);
  assert.equal(publicKeyOf(`${RFC8032_SEED.toUpperCase()}\n`), RFC8032_PUBLIC);
  for (const bad of ['', 'zz', RFC8032_SEED.slice(1), `-----BEGIN PRIVATE KEY-----`]) assert.throws(() => publicKeyOf(bad), /64 hexadecimal/);
});

test('a new key signs what its published half verifies, is readable by its owner only, and is never printed', (t) => {
  const dir = folder(t);
  const keyFile = join(dir, 'keys/registry.key');
  const proofFile = join(dir, 'public', WELL_KNOWN);
  createKey({ keyFile, proofFile });
  const seed = readFileSync(keyFile, 'utf8');
  const [published] = readRecords(readFileSync(proofFile, 'utf8'));
  const der = (prefix, hex) => Buffer.concat([Buffer.from(prefix, 'hex'), Buffer.from(hex, 'hex')]);
  const signature = sign(null, Buffer.from('2026'), createPrivateKey({ key: der('302e020100300506032b657004220420', seed), format: 'der', type: 'pkcs8' }));
  const publicKey = createPublicKey({ key: der('302a300506032b6570032100', Buffer.from(published, 'base64').toString('hex')), format: 'der', type: 'spki' });
  assert.ok(verify(null, Buffer.from('2026'), publicKey, signature));
  if (process.platform !== 'win32') assert.equal(statSync(keyFile).mode & 0o777, 0o600);
  assert.ok(!readFileSync(proofFile, 'utf8').includes(seed));
});

test('the command prints the public half and the path, never the private half', (t) => {
  const dir = folder(t);
  const copy = join(dir, 'checkout/infra/mcp-registry');
  mkdirSync(copy, { recursive: true });
  writeFileSync(join(copy, 'proof.mjs'), readFileSync(tool));
  const keyFile = join(dir, 'registry.key');
  const run = spawnSync(process.execPath, [join(copy, 'proof.mjs'), 'new', keyFile], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  const seed = readFileSync(keyFile, 'utf8');
  assert.ok(!`${run.stdout}${run.stderr}`.includes(seed));
  assert.ok(run.stdout.includes(publicKeyOf(seed)));
  const again = spawnSync(process.execPath, [join(copy, 'proof.mjs'), 'new', '--rotate', keyFile], { encoding: 'utf8' });
  assert.notEqual(again.status, 0);
  assert.equal(readFileSync(keyFile, 'utf8'), seed);
  assert.ok(!`${again.stdout}${again.stderr}`.includes(seed));
});

test('a private key inside a repository is refused, through a link too', (t) => {
  const dir = folder(t);
  const repo = join(dir, 'repo');
  mkdirSync(join(repo, '.git'), { recursive: true });
  mkdirSync(join(repo, 'inner'));
  symlinkSync(join(repo, 'inner'), join(dir, 'link'));
  const proofFile = join(repo, WELL_KNOWN);
  for (const keyFile of [join(repo, 'inner/deep/registry.key'), join(dir, 'link/registry.key')]) {
    assert.throws(() => createKey({ keyFile, proofFile }), /inside a repository/);
    assert.ok(!existsSync(keyFile));
  }
  assert.ok(!existsSync(proofFile));
});

test('a second key needs --rotate, and then both are published until the old one is removed', (t) => {
  const dir = folder(t);
  const proofFile = join(dir, WELL_KNOWN);
  const first = createKey({ keyFile: join(dir, 'one.key'), proofFile });
  assert.throws(() => createKey({ keyFile: join(dir, 'two.key'), proofFile }), /--rotate/);
  assert.ok(!existsSync(join(dir, 'two.key')));
  const second = createKey({ keyFile: join(dir, 'two.key'), proofFile, keep: true });
  assert.deepEqual(readRecords(readFileSync(proofFile, 'utf8')), [first, second]);
});

test('a rotation that no longer fits, or a proof that is a link, writes nothing', (t) => {
  const dir = folder(t), proofFile = join(dir, WELL_KNOWN), keyFile = join(dir, 'new.key');
  mkdirSync(join(dir, '.well-known'));
  const full = `${recordOf(RFC8032_PUBLIC)}\n`.repeat(61);
  writeFileSync(proofFile, full);
  assert.throws(() => createKey({ keyFile, proofFile, keep: true }), /larger than 4096/);
  assert.equal(readFileSync(proofFile, 'utf8'), full);
  for (const target of ['/dev/zero', join(dir, 'nowhere')]) {
    rmSync(proofFile);
    symlinkSync(target, proofFile);
    assert.throws(() => createKey({ keyFile, proofFile, keep: true }), /not a regular file/);
  }
  assert.ok(!existsSync(join(dir, 'nowhere')));
  assert.ok(!existsSync(keyFile));
});

test('the workflow takes any exact version, hyphens in the prerelease included', () => {
  const workflow = readFileSync(new URL('../../.github/workflows/mcp-registry.yml', import.meta.url), 'utf8');
  const exact = new RegExp(/\[\[ "\$VERSION" =~ (\S+) \]\]/.exec(workflow)[1]);
  for (const good of ['1.2.3', '0.6.4-beta.8', '1.2.3-rc-1']) assert.match(good, exact);
  for (const bad of ['1.2', 'v1.2.3', '1.2.3-', '1.2.3 --repo x', '1.2.3;ls', '1.2.3\n4']) assert.doesNotMatch(bad, exact);
});

test('the proof file accepts public records only', () => {
  const good = recordOf(RFC8032_PUBLIC);
  assert.deepEqual(readRecords(`${good}\n`), [RFC8032_PUBLIC]);
  for (const bad of ['', '\n', RFC8032_SEED, `${good}\n${RFC8032_SEED}`, good.replace('ed25519', 'ecdsap384'), '<!doctype html>', '-----BEGIN PRIVATE KEY-----']) {
    assert.throws(() => readRecords(bad), /proof/, JSON.stringify(bad));
  }
  assert.throws(() => readRecords(`${good}\n`.repeat(70)), /larger than 4096/);
});

test('the published proof is read as the registry reads it: 200, no redirect, its own headers', async (t) => {
  let answer = [200, recordOf(RFC8032_PUBLIC)];
  const seen = [];
  const origin = await serve(t, (request, response) => {
    seen.push([request.method, request.url, request.headers['user-agent'], request.headers.accept]);
    response.writeHead(answer[0], answer[0] === 301 ? { Location: '/elsewhere' } : {}).end(answer[1]);
  });
  assert.deepEqual(await checkKey({ seed: RFC8032_SEED, origin }), { publicKey: RFC8032_PUBLIC, published: 1 });
  assert.deepEqual(seen, [['GET', `/${WELL_KNOWN}`, 'mcp-registry/1.0', 'text/plain']]);
  await assert.rejects(checkKey({ seed: RFC8032_SEED.replace('9d', '9e'), origin }), /does not publish/);
  answer = [301, ''];
  await assert.rejects(fetchProof(origin), /answers 301/);
  assert.equal(seen.length, 3);
  answer = [404, 'missing'];
  await assert.rejects(fetchProof(origin), /answers 404/);
  answer = [200, '<html>app</html>'];
  await assert.rejects(fetchProof(origin), /not a public MCPv1/);
});

test('a build that drops, changes or invents the proof stops the deployment', (t) => {
  const dir = folder(t);
  const proofFile = join(dir, 'public', WELL_KNOWN);
  const dist = join(dir, 'dist');
  const built = join(dist, WELL_KNOWN);
  mkdirSync(join(dist, '.well-known'), { recursive: true });
  assert.equal(checkBuild({ dist, proofFile }), null);
  writeFileSync(built, recordOf(RFC8032_PUBLIC));
  assert.throws(() => checkBuild({ dist, proofFile }), /repository has no proof/);
  rmSync(built);
  mkdirSync(join(dir, 'public/.well-known'), { recursive: true });
  writeFileSync(proofFile, `${recordOf(RFC8032_PUBLIC)}\n`);
  assert.throws(() => checkBuild({ dist, proofFile }), /dropped the proof/);
  writeFileSync(built, recordOf(RFC8032_PUBLIC));
  assert.throws(() => checkBuild({ dist, proofFile }), /differs/);
  writeFileSync(built, readFileSync(proofFile));
  assert.deepEqual(checkBuild({ dist, proofFile }), [RFC8032_PUBLIC]);
  writeFileSync(proofFile, RFC8032_SEED);
  writeFileSync(built, RFC8032_SEED);
  assert.throws(() => checkBuild({ dist, proofFile }), /not a public MCPv1/);
});

const VERSION = '0.4.0-beta.9';
function release(t, change = () => {}) {
  const dir = folder(t);
  const files = { [`stabileo-mcp-${VERSION}.tgz`]: 'package', [`stabileo-mcp-${VERSION}.mcpb`]: 'extension' };
  const sha = (text) => createHash('sha256').update(text).digest('hex');
  const server = {
    name: 'com.stabileo/mcp', version: VERSION,
    packages: [
      { registryType: 'npm', registryBaseUrl: 'https://registry.npmjs.org', identifier: '@stabileo/mcp', version: VERSION },
      { registryType: 'mcpb', identifier: `https://github.com/lambdaclass/stabileo/releases/download/mcp-v${VERSION}/stabileo-mcp-${VERSION}.mcpb`, fileSha256: sha('extension') },
    ],
  };
  const sums = Object.entries(files).map(([name, text]) => `${sha(text)}  ${name}`);
  change({ server, files, sums });
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  writeFileSync(join(dir, 'SHA256SUMS'), `${sums.join('\n')}\n`);
  writeFileSync(join(dir, 'server.json'), JSON.stringify(server));
  return dir;
}

test('a release is accepted only when server.json, the sums and both files agree', (t) => {
  assert.match(readRelease(release(t), VERSION).integrity, /^sha512-/);
  const refused = {
    'another version': [({ server }) => { server.version = '0.4.0-beta.8'; }, /server version/],
    'another name': [({ server }) => { server.name = 'io.github.someone/mcp'; }, /server name/],
    'no extension': [({ server }) => { server.packages.pop(); }, /kinds of package/],
    'an extra remote package': [({ server }) => { server.packages.push({ registryType: 'pypi' }); }, /kinds of package/],
    'an npm tag for a version': [({ server }) => { server.packages[0].version = 'beta'; }, /npm version/],
    'an extension elsewhere': [({ server }) => { server.packages[1].identifier = 'https://github.com/other/repo/releases/download/v1/mcp.mcpb'; }, /extension address/],
    'an extension replaced': [({ files }) => { files[`stabileo-mcp-${VERSION}.mcpb`] = 'changed'; }, /extension SHA-256/],
    'a package replaced': [({ files }) => { files[`stabileo-mcp-${VERSION}.tgz`] = 'changed'; }, /SHA-256 of stabileo-mcp-.*tgz/],
  };
  for (const [name, [change, message]] of Object.entries(refused)) assert.throws(() => readRelease(release(t, change), VERSION), message, name);
});

test('the registry entry waits for npm to serve the very package of the release', async (t) => {
  const { integrity } = readRelease(release(t), VERSION);
  const answers = (status, body) => async (url) => { assert.equal(url, `https://registry.npmjs.org/%40stabileo%2Fmcp/${VERSION}`); return new Response(JSON.stringify(body), { status }); };
  await checkNpm(VERSION, integrity, answers(200, { mcpName: 'com.stabileo/mcp', dist: { integrity } }));
  await assert.rejects(checkNpm(VERSION, integrity, answers(404, {})), /not on npm yet/);
  await assert.rejects(checkNpm(VERSION, integrity, answers(200, { dist: { integrity } })), /mcpName/);
  await assert.rejects(checkNpm(VERSION, integrity, answers(200, { mcpName: 'com.stabileo/mcp', dist: { integrity: 'sha512-other' } })), /not the \.tgz/);
});

test('publication starts by hand, from main, and only its last job sees the key', () => {
  const workflow = readFileSync(new URL('../../.github/workflows/mcp-registry.yml', import.meta.url), 'utf8');
  const [head, jobs] = workflow.split(/^jobs:$/m);
  assert.match(head, /^on:\n {2}workflow_dispatch:\n/m);
  assert.doesNotMatch(head, /^ {2}(push|pull_request|pull_request_target|schedule|release|workflow_run):/m);
  assert.match(head, /dry_run:[\s\S]*?default: true/);
  const [check, publish] = jobs.split(/^ {2}publish:$/m);
  assert.doesNotMatch(check, /secrets\.|environment:|mcp-publisher (login|publish)/);
  assert.match(publish, /if: \$\{\{ !inputs\.dry_run && github\.ref == 'refs\/heads\/main' \}\}/);
  assert.match(publish, /environment: mcp-registry\n/);
  assert.equal(workflow.match(/secrets\./g).length, 1);
  assert.doesNotMatch(workflow, /--private-key/);
});
