import { REPO_URL } from './data';
import { ADDING_A_CODE, OPEN_PROBLEMS_URL, type QueueItem, type SolverTarget } from './hub';

export const AUTORESEARCH_PATH = 'lean/AUTORESEARCH.md';
export const AUTORESEARCH_URL = `${REPO_URL}/blob/main/${AUTORESEARCH_PATH}`;
export const LEAN_GATE = '(cd lean && lake build && ./scripts/check-axioms.sh)';
export const VERIFY_GATE = '(cd verify && lake build && ./scripts/check-axioms.sh)';
export const QUICKSTART = ['git clone https://github.com/lambdaclass/stabileo', 'cd stabileo', '(cd lean && lake exe cache get)', 'cat lean/AUTORESEARCH.md'].join('\n');
export const AGENT_VERIFY_CLI = [
  'git clone https://github.com/lambdaclass/stabileo',
  'cd stabileo',
  '(cd lean && lake exe cache get)',
  LEAN_GATE,
].join('\n');
export const PROVER_LOOP_PREVIEW_CLI = [
  '(cd lean && python3 -m tools.autoresearch --state-dir /tmp/stabileo-preview on && python3 -m tools.autoresearch --state-dir /tmp/stabileo-preview run --preset openrouter-qwen-coder --problem OP-07 --dry-run)',
  '(cd lean && python3 -m tools.autoresearch --state-dir /tmp/stabileo-preview off && python3 -m tools.autoresearch --state-dir /tmp/stabileo-preview status)',
].join('\n');
export const PROVER_LOOP_PAID_CLI = [
  'export OPENROUTER_API_KEY="sk-or-..."',
  '(cd lean && python3 -m tools.autoresearch on)',
  '(cd lean && python3 -m tools.autoresearch run --preset openrouter-qwen-coder --problem OP-07 --max-usd-per-run 1.00 --max-usd-per-day 5.00)',
  '(cd lean && python3 -m tools.autoresearch off && python3 -m tools.autoresearch status)',
].join('\n');

export type LedgerId = 'findings' | 'axioms' | 'benchmark' | 'hard' | 'loop';
export type Ledger = { id: LedgerId; path: string; href: string; format: 'JSON' | 'Markdown' };

const RAW = 'https://raw.githubusercontent.com/lambdaclass/stabileo/main';
const ledger = (id: LedgerId, href: string): Ledger => ({ id, href, path: href.slice(href.indexOf('/main/') + '/main/'.length), format: href.endsWith('.json') ? 'JSON' : 'Markdown' });

export const LEDGERS: readonly Ledger[] = [
  ledger('findings', `${RAW}/research/papers/findings/findings.json`),
  ledger('axioms', `${RAW}/research/papers/building-codes/formal/certificates/axioms.json`),
  ledger('benchmark', `${RAW}/lean/structlean/benchmark.json`),
  ledger('hard', `${RAW}/lean/structlean/hard_benchmark.json`),
  ledger('loop', AUTORESEARCH_URL),
];

export const OPEN_THEOREMS: Record<string, string> = {
  'OP-01': 'op01_bilinear_global_bellman_optimality',
  'OP-02': 'op02_mdof_nonlinear_bellman_sharp',
  'OP-03': 'op03_nonassociative_shakedown_breakdown_and_cert',
  'OP-04': 'op04_waveform_free_blast_pi_curve_epp',
  'OP-05': 'op05_bazant_size_effect_and_snapback',
  'OP-06': 'op06_hydrofracture_dam_certificate_sound',
  'OP-07': 'op07_hsr_moving_load_resonance_and_cancellation',
  'OP-08': 'op08_finite_duration_rocking_optimality',
  'OP-09': 'op09_3d_polyhedral_discontinuity_classification',
  'OP-10': 'op10_freidlin_wentzell_wiener_collapse_ldp',
  'OP-11': 'op11_coupled_rocking_sliding_phase_diagram',
  'OP-12': 'op12_3d_tensegrity_global_snapthrough_barrier',
};

const keep = (extra: string[]) => [
  'KEEP the change only if the gate exits 0, the sources contain 0 sorry, admit or native_decide,',
  'and every axiom is in [propext, Classical.choice, Quot.sound]' + (extra.length ? `, ${extra.join(', ')}` : '') + '. Otherwise REVERT and iterate.',
];

const footer = (ci = 'CI runs the same gate on the pull request') => [`Loop and rules: ${AUTORESEARCH_URL}`, `When it passes, open a pull request to lambdaclass/stabileo; ${ci}.`];

export function codePrompt(item: Pick<QueueItem, 'code'>, country: string): string {
  return [
    `Repository: lambdaclass/stabileo (Track A, building codes).`,
    `Target: ${item.code} (${country}). Encode its clauses as a new spec in research/papers/codecheck/specs/, following ${ADDING_A_CODE}.`,
    'Requirement: every official worked example of the code reproduces in the spec before any search runs; cite clause and page for each formula.',
    `Gate: python3 -I research/papers/codecheck/run.py <spec> && ${LEAN_GATE}`,
    'Running run.py on a subset of specs rewrites research/papers/findings/findings.json with that subset only: run the full suite before committing, or use --no-lean for a quick targeted check and restore that file with git checkout -- research/papers/findings/findings.json.',
    ...keep(['and all official worked examples pass']),
    ...footer(),
  ].join('\n');
}

export function theoremPrompt(id: string, title: string): string {
  const name = OPEN_THEOREMS[id];
  return [
    `Repository: lambdaclass/stabileo (Track B, open theorems).`,
    `Target: ${id}, ${title}. Prove theorem ${name} exactly as stated in section ${id} of lean/structlean/OPEN_PROBLEMS.md (${OPEN_PROBLEMS_URL}).`,
    'Copy the statement verbatim into a new module of the library the problem names, import it from that library’s root file, and replace only `sorry`. A weakened statement is a failed run.',
    'The statement is a draft and may not cover the whole research question. If it is wrong or too weak, say so in the pull request and propose a corrected statement; never change it silently.',
    `Gate: ${LEAN_GATE}`,
    ...keep([]),
    ...footer(),
  ].join('\n');
}

export const SOLVER_GATES: Record<SolverTarget['id'], string> = {
  shells: VERIFY_GATE,
  masonry: LEAN_GATE,
  pdelta: VERIFY_GATE,
  differential: 'testing/differential/ci.sh <program> <seed>',
};

export function solverPrompt(target: SolverTarget, title: string, text: string): string {
  const lean = target.id !== 'differential';
  return [
    `Repository: lambdaclass/stabileo (Track C, solver soundness).`,
    `Target: ${title}. ${text}`,
    target.id === 'masonry'
      ? `Requirement: prove theorem ${OPEN_THEOREMS['OP-09']} as stated in section OP-09 of lean/structlean/OPEN_PROBLEMS.md.`
      : lean
        ? 'Requirement: a certificate checker in verify/Certify/ whose soundness theorem the kernel checks, plus a sample that it accepts and a corrupted one that it rejects.'
        : 'Requirement: a reproducible model, its seed and both solvers’ outputs for every disagreement, shrunk to the smallest model that still disagrees.',
    `Gate: ${SOLVER_GATES[target.id]}`,
    ...(lean ? keep([]) : ['KEEP only if the harness exits 0 and every reported disagreement reproduces from its seed. Otherwise REVERT and iterate.']),
    ...footer(lean ? undefined : 'the nightly Differential workflow runs the same harness'),
  ].join('\n');
}
