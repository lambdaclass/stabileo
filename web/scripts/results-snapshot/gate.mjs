/**
 * The results snapshot gate (#716): a pull request that changes a committed results snapshot
 * must say so, in the registry of result-affecting changes and in the changelog.
 *
 * The snapshot test (`src/lib/results-snapshot/__tests__/`) fails when the code gives other
 * numbers than the committed snapshots. Regenerating the snapshots makes it pass, so on its own
 * it would only ask for a `make snapshots-update`. This is the other half: comparing the
 * snapshots at the base of the pull request with the ones it brings, under the same tolerance
 * (`compare.mjs`), it fails unless the pull request also
 *
 *   - adds an entry to `web/src/lib/provenance/result-changes/` (a change id the base does not
 *     have), and
 *   - adds or edits a `changelog.d/` fragment filed under `### BREAKING (results)`.
 *
 * A new snapshot file (a new corpus case) is coverage, not a result change. In an existing one,
 * every value that moved beyond the tolerance, is no longer produced or is newly produced is a
 * change, and so is a deleted snapshot (`coverage.test.ts` makes removing a case delete its
 * snapshot). Only a bump of the snapshot format (`compare.mjs` FORMAT, the harness recording more)
 * lets values be added without registration, and only the paths that format declares it began
 * recording (FORMAT_ADDITIONS).
 *
 * `decide` is pure, so the negative case (#451) is a unit test: a deliberate change without a
 * registry entry fails (`scripts/__tests__/results-snapshot-gate.test.ts`). `main` is the CLI
 * CI runs: `node scripts/results-snapshot/gate.mjs --base <sha>`.
 */
import { compareFrozen, FROZEN_DIR } from './frozen.mjs';
import { fieldCovered, unexplainedDiff } from './applicability.mjs';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { compareValues, formatCaseReport, parseSnapshot, FORMAT, FORMAT_ADDITIONS } from './compare.mjs';
import { compareSources, readSourcesAt, readRegistryAt, DIR } from '../result-changes/registry.mjs';

export const SNAPSHOT_DIR = 'web/results-snapshots';
export const REGISTRY = DIR;
export const FRAGMENT_DIR = 'changelog.d';
export const FIXTURE_DIR = 'web/src/lib/templates/fixtures';
export const CORPUS = 'web/src/lib/results-snapshot/corpus.ts';
export const EQUIVALENCE_TEST = 'web/src/lib/results-snapshot/__tests__/examples-equivalence.test.ts';
export const CAPTURE_TEST = 'web/src/lib/results-snapshot/__tests__/equivalence-capture.test.ts';

/** A fixture's model inputs: its JSON without the names and descriptions it shows, keys sorted. */
export function modelInputs(fixtureText) {
  const strip = (v) => Array.isArray(v) ? v.map(strip)
    : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().filter((k) => k !== 'name' && k !== 'description').map((k) => [k, strip(v[k])]))
    : v;
  return fixtureText === null ? null : JSON.stringify(strip(JSON.parse(fixtureText)));
}

/** Each corpus case opened from a bundled example: its snapshot file, and the example's id. */
export function corpusExamples(corpusText) {
  const out = {};
  for (const m of (corpusText ?? '').matchAll(/name: '([^']+)', source: ex\('([^']+)'\)/g)) out[`${SNAPSHOT_DIR}/${m[1]}.json`] = m[2];
  return out;
}
export const BREAKING_RESULTS = '### BREAKING (results)';

/** Whether a changelog fragment's text is filed under BREAKING (results): its first line. */
export function isBreakingResultsFragment(text) {
  const first = text.split('\n').find((l) => l.trim() !== '');
  return first?.trim() === BREAKING_RESULTS;
}

/**
 * The decision.
 *
 * `snapshots`: every snapshot file the pull request touched, `{ file, base, head }` with each
 * side's parsed JSON or null (added: base null; deleted: head null).
 * `fragments`: the changelog fragments it added or edited, `{ file, text }`.
 * `baseRegistry`, `headRegistry`: each side's registry entries (`readSourcesAt`).
 */
/**
 * Whether an added path is what a snapshot format bump began recording (`compare.mjs` FORMAT and
 * FORMAT_ADDITIONS): the head must be at the harness's current format, every format it skips must
 * be declared, and the path must be one of theirs. Anything else added is a result change.
 */
export function newlyRecorded(path, baseFormat, headFormat, format = FORMAT, formatAdditions = FORMAT_ADDITIONS) {
  if (headFormat !== format || !(headFormat > baseFormat)) return false;
  for (let v = baseFormat + 1; v <= headFormat; v++) if (formatAdditions[v]?.test(path)) return true;
  return false;
}

export function decide({ snapshots, baseRegistry, headRegistry, baseVersions, headVersions, fragments, format = FORMAT, formatAdditions = FORMAT_ADDITIONS, changedFixtures = [], caseExample = {}, caseFeatures = {} }) {
  const changed = [];
  const transitions = new Map();
  const { problems, added } = compareSources(baseRegistry, headRegistry);
  if (baseVersions && headVersions) {
    const released = new Map(baseVersions.changes.map(c => [c.id, c.resultsVersion]));
    for (const change of headVersions.changes) {
      if (released.has(change.id)) {
        const version = released.get(change.id);
        if (change.resultsVersion !== version) problems.push(`${change.id}: shipped at version ${version}, now numbered ${change.resultsVersion}`);
      } else if (change.resultsVersion <= baseVersions.currentResultsVersion) {
        problems.push(`${change.id}: new change numbered ${change.resultsVersion}, already released through ${baseVersions.currentResultsVersion}`);
      }
    }
  }
  const entries = (headRegistry?.unnumbered ?? []).filter((c) => added.includes(c.id));
  if (problems.length) {
    return {
      ok: false, changed,
      report: ['FAIL: the registry entries on main are released and stay as they shipped:', ...problems.map((p) => `  - ${p}`)].join('\n'),
    };
  }
  for (const s of snapshots) {
    if (s.base === null) continue; // a new case: coverage, not a change
    if (s.head === null) { changed.push({ file: s.file, paths: Object.keys(s.base.values ?? {}), removed: Object.keys(s.base.values ?? {}), report: `✗ ${s.file}: snapshot deleted` }); continue; }
    const exact = s.file.startsWith(`${FROZEN_DIR}/`);
    const diff = (exact ? compareFrozen : compareValues)(s.base.values ?? {}, s.head.values ?? {});
    const added = diff.added.filter((path) => (exact || !newlyRecorded(path, s.base.format ?? 1, s.head.format ?? 1, format, formatAdditions)));
    const counted = { ...diff, added };
    transitions.set(s.file, new Map(diff.changed.map(change => [change.path, change])));
    if (counted.changed.length || counted.removed.length || counted.added.length) {
      changed.push({ file: s.file, paths: [...counted.changed.map((c) => c.path), ...counted.removed, ...counted.added], removed: counted.removed, report: formatCaseReport(s.file, counted) });
    }
  }
  const exampleEntries = entries.filter((e) => e.scope === 'examples');
  const listed = new Set(exampleEntries.flatMap((e) => e.examples ?? []));
  const unchangedInputs = [...listed].filter((id) => !changedFixtures.includes(id));
  const equivalence = Object.entries(caseExample).filter(([, example]) => listed.has(example)).map(([file, example]) => ({ file, example }));
  const unsnapshotted = [...listed].filter((id) => !equivalence.some((e) => e.example === id));
  if (unsnapshotted.length) {
    return {
      ok: false, changed,
      report: `FAIL: an examples-scoped entry lists examples no corpus case opens: ${unsnapshotted.join(', ')}. `
        + 'Without a snapshot nothing proves the engine still gives them their old numbers.',
    };
  }
  if (unchangedInputs.length) {
    return {
      ok: false, changed,
      report: `FAIL: an examples-scoped entry lists examples whose fixture (${FIXTURE_DIR}/) did not change: ${unchangedInputs.join(', ')}. `
        + 'Such an entry registers a change of bundled example inputs only; an engine change needs an entry with `when`.',
    };
  }
  if (changed.length === 0) {
    return { ok: true, changed, equivalence, report: `Results snapshot gate: no committed result changed (${snapshots.length} snapshot file(s) touched).` };
  }
  const breaking = fragments.filter((f) => isBreakingResultsFragment(f.text));
  const missing = [];
  if (entries.length === 0) missing.push(`no new entry in ${REGISTRY}`);
  for (const c of changed) {
    if (listed.has(caseExample[c.file])) continue;
    const removed = new Set(c.removed);
    const uncovered = c.paths.filter(path => {
      const change = transitions.get(c.file)?.get(path);
      return !entries.some(entry => entry.scope !== 'examples' && (entry.quantityScope !== 'thermalLoads' || change)
        && fieldCovered(entry, path, caseFeatures[c.file], change, removed.has(path)));
    });
    if (!c.paths.length || uncovered.length) missing.push(`no applicable entry can explain ${c.file}: ${uncovered.join(', ') || 'deleted coverage'}`);
  }

  if (breaking.length === 0) missing.push(`no ${FRAGMENT_DIR}/ fragment under "${BREAKING_RESULTS}"`);
  const head = [
    `Results snapshot gate: this pull request changes the committed results of ${changed.length} case(s):`,
    '',
    ...changed.map((c) => c.report),
    '',
  ];
  if (missing.length === 0) {
    return {
      ok: true, changed, equivalence, engineEntries: entries.filter((e) => e.scope !== 'examples'),
      report: [...head,
        `Registered: ${entries.map((e) => e.id).join(', ')} (the next results version, when this reaches main);`,
        `changelog: ${breaking.map((f) => f.file).join(', ')}.`].join('\n'),
    };
  }
  return {
    ok: false, changed,
    report: [...head,
      `FAIL: a result change must be registered, and this one is not: ${missing.join('; ')}.`,
      `Add an entry file to ${REGISTRY}/, without a version (${REGISTRY}/README.md),`,
      `and a ${FRAGMENT_DIR}/ fragment whose first line is "${BREAKING_RESULTS}", so the engineers whose`,
      'projects these numbers belong to are told on opening them. If the change is not deliberate, it is a regression.'].join('\n'),
  };
}

// ── CLI ──────────────────────────────────────────────────────────

async function main(argv) {
  const { execFileSync } = await import('node:child_process');
  const baseAt = argv.indexOf('--base');
  const base = baseAt >= 0 ? argv[baseAt + 1] : undefined;
  if (!base) { console.error('usage: node web/scripts/results-snapshot/gate.mjs --base <rev>'); return 2; }
  const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
  const root = git('rev-parse', '--show-toplevel').trim();
  const at = (rev, path) => {
    try { return git('-C', root, 'show', `${rev}:${path}`); } catch { return null; }
  };
  const snapshot = (text) => (text === null ? null : parseSnapshot(text));
  const touched = git('-C', root, 'diff', '--name-status', '--no-renames', base, 'HEAD', '--', SNAPSHOT_DIR, FROZEN_DIR, FRAGMENT_DIR)
    .split('\n').filter(Boolean).map((l) => { const [status, file] = l.split('\t'); return { status, file }; });
  const snapshots = touched.filter((t) => (t.file.startsWith(`${SNAPSHOT_DIR}/`) || t.file.startsWith(`${FROZEN_DIR}/`)) && t.file.endsWith('.json'))
    .map((t) => ({ file: t.file, base: snapshot(at(base, t.file)), head: snapshot(at('HEAD', t.file)) }));
  const fragments = touched.filter((t) => t.file.startsWith(`${FRAGMENT_DIR}/`) && t.status !== 'D' && t.file.endsWith('.md'))
    .map((t) => ({ file: t.file, text: at('HEAD', t.file) ?? '' }));
  const changedFixtures = git('-C', root, 'diff', '--name-only', '--no-renames', base, 'HEAD', '--', FIXTURE_DIR)
    .split('\n').filter((f) => f.endsWith('.json')).filter((f) => modelInputs(at(base, f)) !== modelInputs(at('HEAD', f)))
    .map((f) => f.slice(FIXTURE_DIR.length + 1, -'.json'.length));
  const opened = snapshots.filter(s => s.base !== null && !s.file.startsWith(`${FROZEN_DIR}/`));
  const caseFeatures = opened.length ? await readCaseFeatures(opened.map(s => s.file), base, at, root) : {};
  for (const s of snapshots.filter(s => s.file.startsWith(`${FROZEN_DIR}/`))) {
    caseFeatures[s.file] = (s.head ?? s.base)?.features;
  }
  const baseRegistry = readSourcesAt(base, root);
  const headRegistry = readSourcesAt('HEAD', root);
  const r = decide({
    caseFeatures, snapshots, baseRegistry, headRegistry,
    baseVersions: readRegistryAt(base, root, baseRegistry),
    headVersions: readRegistryAt('HEAD', root, headRegistry),
    fragments, changedFixtures, caseExample: corpusExamples(at('HEAD', CORPUS)),
  });
  (r.ok ? console.log : console.error)(r.report);
  if (!r.ok) return 1;
  if (!r.equivalence?.length) return 0;
  const excuse = r.engineEntries?.length ? { entries: r.engineEntries, features: await readExampleFeatures(r.equivalence, base, at, root) } : undefined;
  return proveEquivalence(r.equivalence, base, at, { solve: (tree, list) => solveIn(tree ?? root, list, tree ? CAPTURE_TEST : EQUIVALENCE_TEST), baseTree: () => checkoutBase(base, root, git), excuse });
}

/**
 * Both engines must agree on both fixtures: this build's on each listed example as it was at
 * `base`, and the `base` engine on the example as it is now, which an engine change that touches
 * only what the new fixture uses would fail. With `excuse`, the engine entries of the same pull
 * request (`{ entries, features: { [file]: { base, head } } }`), a value may differ only where one
 * of them holds for the fixture solved and declares that value: saved models are told of those.
 */
export async function proveEquivalence(cases, base, at, { solve, baseTree, excuse, comparators = revisionComparators }) {
  const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const models = revisionModels(cases, base, at);
  const missing = cases.filter(({ file }) => [base, 'HEAD'].some(rev => !models[rev][file] || at(rev, file) === null));
  if (missing.length) {
    console.error(`FAIL: an examples-scoped entry lists examples with no snapshot or fixture at ${base} or HEAD: ${missing.map((c) => c.file).join(', ')}. `
      + 'Nothing then proves the engine gives them the same numbers before and after: add the corpus case in its own pull request first.');
    return 1;
  }
  if (at(base, EQUIVALENCE_TEST) === null) {
    console.error(`FAIL: ${base} has no ${EQUIVALENCE_TEST}, so its engine cannot be asked for the examples' numbers: an examples-scoped entry needs a base that has the proof.`);
    return 1;
  }
  const dir = mkdtempSync(join(tmpdir(), 'examples-equivalence-'));
  const listAt = (rev) => {
    const list = cases.map(({ file }) => {
      const model = models[rev][file];
      const name = file.slice(SNAPSHOT_DIR.length + 1, -'.json'.length);
      const tag = rev === 'HEAD' ? 'head' : 'base';
      const fixture = join(dir, `${name}.${tag}.fixture.json`);
      const snapshot = join(dir, `${name}.${tag}.snapshot.json`);
      writeFileSync(fixture, model.fixture);
      writeFileSync(snapshot, at(rev, file));
      return { case: name, definition: model.definition, fixture, snapshot, output: join(dir, name + '.' + tag + '.captured.json'), ...(excuse ? { excuse: { entries: excuse.entries, features: excuse.features[file]?.[rev === 'HEAD' ? 'head' : 'base'] ?? [] } } : {}) };
    });
    const path = join(dir, `${rev === 'HEAD' ? 'head' : 'base'}.json`);
    writeFileSync(path, JSON.stringify(list));
    return path;
  };
  let tree;
  try {
    const oldInput = listAt(base);
    if (await solve(null, oldInput) !== 0) return 1;
    tree = await baseTree();
    const contracts = await comparators(tree.dir);
    if (!checkedCaptures(oldInput, contracts)) return 1;
    const newInput = listAt('HEAD');
    if (await solve(tree.dir, newInput) !== 0 || !checkedCaptures(newInput, contracts)) return 1;
    console.log('Examples-only change proven for both revisions: ' + cases.map(c => c.file).join(', '));
    return 0;
  } finally {
    try { tree?.dispose(); } finally { rmSync(dir, { recursive: true, force: true }); }
  }
}

async function revisionComparators(tree) {
  const historical = await import(pathToFileURL(resolve(tree, 'web/scripts/results-snapshot/compare.mjs')).href);
  return [{ parseSnapshot, compareValues }, historical];
}

function checkedCaptures(list, contracts) {
  for (const item of JSON.parse(readFileSync(list, 'utf8'))) {
    let values;
    try { values = JSON.parse(readFileSync(item.output, 'utf8')); }
    catch (error) { console.error('No readable capture for ' + item.case, error.message); return false; }
    if (!values || typeof values !== 'object' || Array.isArray(values)) return false;
    const snapshot = readFileSync(item.snapshot, 'utf8');
    for (const contract of contracts) {
      const before = contract.parseSnapshot(snapshot);
      const diff = unexplainedDiff(contract.compareValues(before.values, values), item.excuse);
      if (diff.differs) {
        console.error(formatCaseReport(item.case, diff));
        return false;
      }
    }
  }
  return true;
}

function solveIn(tree, list, driver) {
  return import('node:child_process').then(({ spawnSync }) => spawnSync('npx', ['vitest', 'run', '--project', 'results', driver.slice('web/'.length)],
    { cwd: `${tree}/web`, env: { ...process.env, EXAMPLES_GATE_CAPTURE: list }, stdio: 'inherit' }).status);
}

export function headEngineServesBase(changedPaths) {
  return changedPaths.every((path) => (/^(web|docs|changelog\.d)\//.test(path) && !/^web\/src\/lib\/wasm\//.test(path)) || /^testing\/docs\/.*\.(md|json)$/.test(path) || (/^research\//.test(path) && !/\.(rs|toml|lock)$/.test(path)));
}

async function checkoutBase(base, root, git) {
  const { mkdtempSync, symlinkSync, cpSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { spawnSync } = await import('node:child_process');
  const dir = join(mkdtempSync(join(tmpdir(), 'examples-base-')), 'tree');
  git('-C', root, 'worktree', 'add', '--detach', dir, base);
  const dispose = () => { try { git('-C', root, 'worktree', 'remove', '--force', dir); } catch { return false; } return true; };
  const unchanged = (...paths) => { try { git('-C', root, 'diff', '--quiet', base, 'HEAD', '--', ...paths); return true; } catch { return false; } };
  const changed = git('-C', root, 'diff', '--name-only', '--no-renames', base, 'HEAD').split('\n').filter(Boolean);
  const run = (cmd, args, cwd) => {
    const r = spawnSync(cmd, args, { cwd, stdio: 'inherit' });
    if (r.status !== 0) { dispose(); throw new Error(`${cmd} ${args.join(' ')} failed in the ${base} checkout`); }
  };
  if (unchanged('web/package.json', 'web/package-lock.json')) symlinkSync(join(root, 'web/node_modules'), join(dir, 'web/node_modules'));
  else run('npm', ['ci'], join(dir, 'web'));
  if (headEngineServesBase(changed)) cpSync(join(root, 'web/src/lib/wasm'), join(dir, 'web/src/lib/wasm'), { recursive: true });
  else run('bash', ['scripts/wasm-cached.sh'], dir);
  cpSync(join(root, EQUIVALENCE_TEST), join(dir, CAPTURE_TEST), { force: false, errorOnExist: true });
  return { dir, dispose };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => { console.error(e); process.exit(2); });
}

export function corpusCases(text) {
  const cases = {};
  for (const line of (text ?? '').split('\n')) {
    const name = /\{ name: '([^']+)'/.exec(line)?.[1];
    const workspace = /workspace: '(2d|3d|pro)'/.exec(line)?.[1];
    const example = /source: ex\('([^']+)'\)/.exec(line)?.[1];
    const ded = /source: \{ ded: '([^']+)' \}/.exec(line)?.[1];
    const snowRoof = /source: \{ snowRoof: '([^']+)' \}/.exec(line)?.[1];
    if (!name || !workspace || (!example && !ded && !snowRoof)) continue;
    const advanced = /advanced: \[([^\]]*)\]/.exec(line)?.[1];
    cases[`${SNAPSHOT_DIR}/${name}.json`] = { name, workspace, source: example ? { example } : ded ? { ded } : { snowRoof }, design: /design: true/.test(line), advanced: advanced ? [...advanced.matchAll(/'([^']+)'/g)].map((m) => m[1]) : [], group: /group: '(basic|loads|pro|design)'/.exec(line)?.[1] ?? 'basic', covers: '' };
  }
  return cases;
}

export async function readCaseFeatures(files, base, at, root) {
  const headCases = corpusCases(at('HEAD', CORPUS));
  const baseCases = corpusCases(at(base, CORPUS));
  return readFeatures(files.map((file) => {
    const c = headCases[file] ?? baseCases[file];
    if (!c) throw new Error(`No corpus model context for ${file}`);
    if (c.source.snowRoof) return { key: file, case: c };
    const path = c.source.example ? `${FIXTURE_DIR}/${c.source.example}.json` : `web/${c.source.ded}`;
    const fixture = at(headCases[file] ? 'HEAD' : base, path);
    if (fixture === null) throw new Error(`No opened fixture for ${file}: ${path}`);
    return { key: file, case: c, fixture: JSON.parse(fixture) };
  }), root);
}

/** The features of each listed example as it was at `base` and as it is now, opened by this build: what decides which engine entries reach each. */
function revisionModels(cases, base, at) {
  return Object.fromEntries([base, 'HEAD'].map(rev => {
    const corpus = corpusCases(at(rev, CORPUS));
    const models = cases.map(({ file }) => {
      const definition = corpus[file];
      const example = definition?.source.example;
      const fixture = example ? at(rev, FIXTURE_DIR + '/' + example + '.json') : null;
      return [file, fixture === null ? null : { definition, fixture }];
    });
    return [rev, Object.fromEntries(models)];
  }));
}

export async function readExampleFeatures(cases, base, at, root, open = readFeatures) {
  const models = revisionModels(cases, base, at);
  const features = await open(cases.flatMap(({ file }) => ['base', 'head'].map(side => {
    const model = models[side === 'base' ? base : 'HEAD'][file];
    if (!model) throw new Error('No opened fixture for ' + file + ' at ' + side);
    return { key: file + '#' + side, case: model.definition, fixture: JSON.parse(model.fixture) };
  })), root);
  return Object.fromEntries(cases.map(({ file }) => [file, { base: features[`${file}#base`], head: features[`${file}#head`] }]));
}

async function readFeatures(requests, root) {
  const { mkdtempSync, readFileSync, writeFileSync, rmSync } = await import('node:fs');
  const { spawnSync } = await import('node:child_process');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(root, '.snapshot-features-'));
  try {
    const output = join(dir, 'features.json');
    const request = join(dir, 'request.json');
    writeFileSync(request, JSON.stringify({ cases: requests.map((r) => ({ file: r.key, case: r.case, fixture: r.fixture })), output }));
    const run = spawnSync('npx', [
      '--no-install', 'vitest', 'run', '--project', 'results',
      'src/lib/results-snapshot/__tests__/applicability-context.test.ts',
      '-t', 'opens corpus models for result applicability',
    ], { cwd: `${root}/web`, env: { ...process.env, SNAPSHOT_FEATURES: request }, stdio: 'inherit' });
    if (run.status !== 0) throw new Error('Could not open the corpus models for applicability');
    return JSON.parse(readFileSync(output, 'utf8'));
  } finally {
    rmSync(dir, { recursive: true });
  }
}
