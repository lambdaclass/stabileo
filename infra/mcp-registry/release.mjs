#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const SERVER = 'com.stabileo/mcp';
export const PACKAGE = '@stabileo/mcp';
export const RELEASES = 'https://github.com/lambdaclass/stabileo/releases/download';
const NPM = 'https://registry.npmjs.org';

export function readRelease(folder, version) {
  const read = (name) => readFileSync(join(folder, name));
  const problems = [];
  const expect = (what, actual, wanted) => { if (actual !== wanted) problems.push(`${what} is ${JSON.stringify(actual)}, expected ${JSON.stringify(wanted)}`); };
  const names = { tgz: `stabileo-mcp-${version}.tgz`, mcpb: `stabileo-mcp-${version}.mcpb` };
  const hash = (name, algorithm, encoding) => createHash(algorithm).update(read(name)).digest(encoding);
  const sums = Object.fromEntries(read('SHA256SUMS').toString('utf8').trim().split('\n').map((line) => line.split(/\s+/).reverse()));
  for (const name of Object.values(names)) expect(`the SHA-256 of ${name} in SHA256SUMS`, sums[name], hash(name, 'sha256', 'hex'));

  const server = JSON.parse(read('server.json').toString('utf8'));
  expect('the server name', server.name, SERVER);
  expect('the server version', server.version, version);
  const packages = Array.isArray(server.packages) ? server.packages : [];
  expect('the kinds of package', packages.map((p) => p.registryType).sort().join(), 'mcpb,npm');
  const npm = packages.find((p) => p.registryType === 'npm') ?? {};
  expect('the npm package', npm.identifier, PACKAGE);
  expect('the npm registry', npm.registryBaseUrl, NPM);
  expect('the npm version', npm.version, version);
  const mcpb = packages.find((p) => p.registryType === 'mcpb') ?? {};
  expect('the extension address', mcpb.identifier, `${RELEASES}/mcp-v${version}/${names.mcpb}`);
  expect('the extension SHA-256', mcpb.fileSha256, hash(names.mcpb, 'sha256', 'hex'));
  if (problems.length) throw new Error(problems.join('\n'));
  return { integrity: `sha512-${hash(names.tgz, 'sha512', 'base64')}` };
}

export async function checkNpm(version, integrity, fetcher = fetch) {
  const response = await fetcher(`${NPM}/${encodeURIComponent(PACKAGE)}/${version}`, { signal: AbortSignal.timeout(20_000) });
  if (response.status !== 200) throw new Error(`${PACKAGE}@${version} is not on npm yet (${response.status}): approve the staged version first`);
  const published = await response.json();
  if (published.mcpName !== SERVER) throw new Error(`${PACKAGE}@${version} says mcpName ${JSON.stringify(published.mcpName)}, expected ${SERVER}`);
  if (published.dist?.integrity !== integrity) throw new Error(`${PACKAGE}@${version} on npm is not the .tgz of the release`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const [folder, version, ...flags] = process.argv.slice(2);
  try {
    const { integrity } = readRelease(resolve(folder), version);
    if (!flags.includes('--before-npm')) await checkNpm(version, integrity);
    console.log(`server.json describes mcp-v${version}${flags.includes('--before-npm') ? '' : ', and npm serves the same package'}`);
  } catch (error) { console.error(error.message); process.exit(1); }
}
