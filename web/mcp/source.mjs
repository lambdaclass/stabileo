// The source a step of the candidate build ran on: the full commit and whether the checkout had
// changes. `record` writes it to mcp/dist/source.json (end of mcp:build); `check` refuses when the
// checkout is no longer that same clean commit (mcp:package and mcp:stage). Node built-ins only.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const web = fileURLToPath(new URL('..', import.meta.url));
const file = join(web, 'mcp/dist/source.json');
const git = (...a) => execFileSync('git', a, { cwd: web, encoding: 'utf8' }).trim();

export function current() {
  const commit = git('rev-parse', 'HEAD');
  const changes = git('status', '--porcelain', '--untracked-files=normal');
  let branch = null;
  try { branch = git('symbolic-ref', '--quiet', '--short', 'HEAD'); } catch { branch = null; }
  return { commit, clean: changes === '', changed: changes ? changes.split('\n').length : 0, branch, detached: branch === null };
}

export function check(step) {
  let recorded;
  try { recorded = JSON.parse(readFileSync(file, 'utf8')); } catch { throw new Error(`${step}: mcp/dist/source.json is missing: run npm run mcp:build on this checkout first`); }
  const now = current();
  if (!recorded.clean) throw new Error(`${step}: the build ran on a checkout with ${recorded.changed} uncommitted change(s); a candidate is built from a clean commit`);
  if (!now.clean) throw new Error(`${step}: the checkout has ${now.changed} uncommitted change(s) since the build; commit or set them aside and build again`);
  if (recorded.commit !== now.commit) throw new Error(`${step}: the build ran at ${recorded.commit}, the checkout is now at ${now.commit}; build again`);
  if (process.env.EXPECT_COMMIT && process.env.EXPECT_COMMIT !== now.commit) throw new Error(`${step}: the checkout is at ${now.commit}, not the expected ${process.env.EXPECT_COMMIT}`);
  return now;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === 'record') { const s = current(); writeFileSync(file, `${JSON.stringify(s, null, 1)}\n`); console.log(JSON.stringify(s)); }
  else if (process.argv[2] === 'check') { try { console.log(JSON.stringify(check('source'))); } catch (e) { console.error(e.message); process.exit(1); } }
  else { console.error('usage: node mcp/source.mjs record|check'); process.exit(2); }
}
