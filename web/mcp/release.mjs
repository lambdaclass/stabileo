#!/usr/bin/env node
import { appendFileSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const PACKAGE = '@stabileo/mcp';
export const RELEASES = 'https://github.com/lambdaclass/stabileo/releases/download';
export const tagOf = (version) => `mcp-v${version}`;
export const extensionUrl = (version) => `${RELEASES}/${tagOf(version)}/stabileo-mcp-${version}.mcpb`;

const web = fileURLToPath(new URL('..', import.meta.url));
const TOOL = 'src/lib/mcp/tool.ts';
const CHANGELOG = 'mcp/docs/CHANGELOG.md';
const VERSIONED = ['TRUST', 'LIMITATIONS', 'PRIVACY', 'INSTALL', 'COMPATIBILITY', 'SECURITY', 'TOOLS', 'PRIVATE-BETA', 'BETA-PRIVADA'].map((d) => `mcp/docs/${d}.md`);
const READMES = ['mcp/README.md', 'mcp/README.es.md'];
const PENDING = /<!-- until-published -->\n[\s\S]*?<!-- \/until-published -->\n+/g;
const VERSION = /^\d+\.\d+\.\d+(-[0-9A-Za-z]+(\.[0-9A-Za-z]+)*)?$/;
const SERVER_VERSION = /SERVER_VERSION = '([^']+)'/;

export class ReleaseError extends Error {}
const isPrerelease = (version) => version.includes('-');

const isDate = (text) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text)) && new Date(text).toISOString().startsWith(text);

export function newer(a, b) {
  const [[coreA, preA], [coreB, preB]] = [a, b].map((v) => { const [core, pre] = v.split('-'); return [core.split('.').map(Number), pre?.split('.')]; });
  for (const k of [0, 1, 2]) if (coreA[k] !== coreB[k]) return coreA[k] > coreB[k];
  if (!preA || !preB) return !preA && !!preB;
  for (let k = 0; k < Math.max(preA.length, preB.length); k++) {
    const x = preA[k], y = preB[k];
    if (x === y) continue;
    if (x === undefined || y === undefined) return y === undefined;
    const [nx, ny] = [x, y].map((id) => /^\d+$/.test(id));
    return nx && ny ? Number(x) > Number(y) : nx !== ny ? ny : x > y;
  }
  return false;
}

export function distTag(version, published) {
  const stable = published.filter((v) => !isPrerelease(v));
  const rivals = isPrerelease(version) ? published.filter(isPrerelease) : stable;
  if (rivals.some((v) => newer(v, version))) return `release-${/^\d+\.\d+/.exec(version)[0]}`;
  return isPrerelease(version) && stable.length ? 'beta' : 'latest';
}

export const dated = (changelog) => [...changelog.matchAll(/^## (\S+) \((\d{4}-\d{2}-\d{2})\)$/gm)].map((m) => m[1]).filter((v) => VERSION.test(v));
/** npm fixes the tag when a version is staged: with two waiting, the order they are approved in would decide `latest`. */
export function settled(changelog, version, published) {
  const waiting = dated(changelog).filter((v) => v !== version && !published.includes(v));
  if (waiting.length) throw new ReleaseError(`${waiting.join(', ')} has a release date and is not on npm: approve it there, or reject it and write "(rejected, not published)" in its entry`);
}
const renamed = (text, from, to) => text.replace(new RegExp(`(?<![0-9.])${from.replaceAll('.', '\\.')}(?![0-9-]|\\.[0-9])`, 'g'), to);

export function section(changelog, version) {
  const parts = changelog.split(/^## /m).slice(1);
  const at = parts.findIndex((p) => p.startsWith(`${version} `));
  if (at < 0) throw new ReleaseError(`CHANGELOG.md has no entry for ${version}`);
  const [heading, ...body] = parts[at].split('\n');
  return { heading, body: body.join('\n').trim(), first: at === 0 };
}

export function prepare(files, version, date) {
  if (!VERSION.test(version)) throw new ReleaseError(`${version} is not an exact version`);
  if (!isDate(date)) throw new ReleaseError(`${date} is not a date (YYYY-MM-DD)`);
  const current = SERVER_VERSION.exec(files[TOOL])[1];
  const out = { ...files, [TOOL]: files[TOOL].replace(SERVER_VERSION, `SERVER_VERSION = '${version}'`) };
  for (const doc of VERSIONED) out[doc] = renamed(files[doc], current, version).replace(PENDING, '');
  for (const readme of READMES) out[readme] = files[readme].replace(PENDING, '');
  const [, heading, named] = /^## ((\S+).*)$/m.exec(files[CHANGELOG]) ?? [];
  if (dated(`## ${heading}`).length) throw new ReleaseError(`${named} is already released: write the entry of ${version} above it, as "## ${version} (not published)"`);
  if (named !== current && named !== version) throw new ReleaseError(`the first entry of CHANGELOG.md is ${named}, not ${version}`);
  out[CHANGELOG] = files[CHANGELOG].replace(`## ${heading}`, `## ${version} (${date})`);
  return out;
}

export function check(files, version) {
  const problems = [];
  if (!VERSION.test(version)) problems.push(`${version} is not an exact version`);
  const current = SERVER_VERSION.exec(files[TOOL])[1];
  if (current !== version) problems.push(`the server is ${current}, not ${version}`);
  for (const doc of VERSIONED) if (!files[doc].includes(version)) problems.push(`${doc} does not name ${version}`);
  for (const doc of [...READMES, ...VERSIONED]) if (files[doc].match(PENDING)) problems.push(`${doc} still says the package is not published`);
  try {
    const { heading, body, first } = section(files[CHANGELOG], version);
    if (!first) problems.push(`${version} is not the first entry of CHANGELOG.md`);
    if (!isDate(/ \((.*)\)$/.exec(heading)?.[1] ?? '')) problems.push(`the entry of ${version} has no release date: "${heading}"`);
    if (!body) problems.push(`the entry of ${version} is empty`);
  } catch (error) { problems.push(error.message); }
  if (problems.length) throw new ReleaseError(problems.join('\n'));
}

export async function publishedVersions(fetcher = fetch) {
  const response = await fetcher(`https://registry.npmjs.org/${encodeURIComponent(PACKAGE)}`, { signal: AbortSignal.timeout(20_000) });
  if (response.status === 404) return [];
  if (response.status !== 200) throw new ReleaseError(`npm answers ${response.status} for ${PACKAGE}`);
  return Object.keys((await response.json()).versions ?? {}).filter((v) => v !== '0.0.0-stage');
}

export const releaseNotes = (files, version, sums) => `${section(files[CHANGELOG], version).body}

## Install

- **Claude Desktop:** download \`stabileo-mcp-${version}.mcpb\` below and open it.
- **Claude Code, Codex, Cursor, VS Code, Gemini CLI:** \`npx -y ${PACKAGE}@${version}\`. Steps for each: https://stabileo.com/mcp

## Check the files

\`\`\`
${sums.trim()}
\`\`\`

\`gh attestation verify stabileo-mcp-${version}.mcpb --repo lambdaclass/stabileo\` says which workflow and commit built it.
`;

export function reserve(folder) {
  mkdirSync(folder);
  writeFileSync(join(folder, 'package.json'), `${JSON.stringify({
    name: PACKAGE, version: '0.0.1-reserved.0', description: 'Reserved for Stabileo MCP. Nothing to install yet: https://stabileo.com/mcp',
    license: 'AGPL-3.0-only', repository: { type: 'git', url: 'git+https://github.com/lambdaclass/stabileo.git', directory: 'web/mcp' },
  }, null, 2)}\n`);
  writeFileSync(join(folder, 'README.md'), '# Stabileo MCP\n\nThis name is reserved. Nothing to install yet: https://stabileo.com/mcp\n');
}

const load = () => Object.fromEntries([TOOL, CHANGELOG, ...READMES, ...VERSIONED].map((f) => [f, readFileSync(join(web, f), 'utf8')]));
const git = (...args) => execFileSync('git', args, { cwd: web, encoding: 'utf8' }).trim();

async function main([command, ...args]) {
  if (command === 'prepare') {
    const [version, date = new Date().toISOString().slice(0, 10)] = args;
    for (const [file, text] of Object.entries(prepare(load(), version, date))) writeFileSync(join(web, file), text);
    console.log(`${version} is written in the server, its documents and the changelog. Build, regenerate docs/TOOLS.md and review the diff.`);
  } else if (command === 'plan') {
    const [version] = args;
    const files = load();
    check(files, version);
    const commit = git('rev-parse', 'HEAD');
    if (git('status', '--porcelain', '--untracked-files=no')) throw new ReleaseError('the checkout has uncommitted changes');
    try { git('merge-base', '--is-ancestor', commit, 'origin/main'); } catch { throw new ReleaseError(`${commit} is not in main`); }
    if (git('tag', '--list', tagOf(version))) throw new ReleaseError(`the tag ${tagOf(version)} exists already`);
    const published = await publishedVersions();
    if (published.includes(version)) throw new ReleaseError(`${PACKAGE}@${version} is on npm already: a version is never published twice`);
    settled(files[CHANGELOG], version, published);
    const plan = { version, commit, tag: tagOf(version), dist_tag: distTag(version, published) };
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, Object.entries(plan).map(([k, v]) => `${k}=${v}\n`).join(''));
    console.log(JSON.stringify(plan, null, 1));
  } else if (command === 'notes') {
    process.stdout.write(releaseNotes(load(), args[0], readFileSync(args[1], 'utf8')));
  } else if (command === 'reserve' && args[0]) {
    reserve(args[0]);
    console.log(`${args[0]} holds a package with the name and no code`);
  } else throw new ReleaseError('usage: release.mjs prepare <version> [<date>] | plan <version> | notes <version> <SHA256SUMS> | reserve <new folder>');
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main(process.argv.slice(2)).catch((error) => { console.error(error instanceof ReleaseError ? error.message : error); process.exit(1); });
}
