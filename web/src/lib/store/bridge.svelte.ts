/**
 * Bridge mode's state: the spec being edited (a draft of the one in the model's bridge group),
 * the step on screen, and the last analysis with its girder checks. A run writes the draft into
 * the model first when it changed, so what is checked is always the model on screen.
 */
import { designFingerprint, hashString } from './design-fingerprint';
import { t, tp } from '../i18n';
import { applyBridge, bridgeData, bridgeGroup, missingFromModel, ownStrands, type BridgeMap } from '../bridge/apply';
import { modelStore } from './model.svelte';
import { uiStore } from './ui.svelte';
import { analyzeBridge, type BridgeResults } from '../bridge/analysis';
import { runGlobalSolve } from '../engine/live-calc';
import { checkGirders, type GirderCheck } from '../bridge/checks';
import { checkDeckLines } from '../bridge/checks-deck';
import { defaultBridgeSpec, specIssues, type BridgeSpec, type RebarSpec, type SpecIssue } from '../bridge/spec';

export const BRIDGE_STEPS = ['axis', 'spans', 'deck', 'strands', 'tendons', 'loads', 'results', 'rebar'] as const;
export type BridgeStep = (typeof BRIDGE_STEPS)[number];

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function caseNames() {
  return { DC1: t('bridge.case.DC1'), DC2: t('bridge.case.DC2'), DC3: t('bridge.case.DC3'), DW: t('bridge.case.DW'), PS: t('bridge.case.PS'), PSLT: t('bridge.case.PSLT'), TU: t('bridge.case.TU'), BR: t('bridge.case.BR') };
}

/** What a tab keeps of bridge mode: the spec being edited and where in it. Results are solved again, as the model's are. */
export interface BridgeTabState { step: BridgeStep; draft: BridgeSpec; dirty: boolean; focus: number }

const DIMS_KEY = 'stabileo-bridge-dims';
function readDims(): boolean {
  try { return localStorage.getItem(DIMS_KEY) !== '0'; } catch { return true; }
}

class BridgeUi {
  step = $state<BridgeStep>('axis');
  draft = $state<BridgeSpec>(defaultBridgeSpec());
  /** The draft differs from what the model holds. */
  dirty = $state(true);
  results = $state<BridgeResults | null>(null);
  checks = $state<GirderCheck[]>([]);
  running = $state(false);
  progress = $state(0);
  /** The model's own solve after the bridge's, which gives the diagrams, stresses, tables and exports. */
  solvingModel = $state(false);
  error = $state<string | null>(null);
  /** What of the bridge was deleted from the model by hand when the last run was refused for it. */
  missing = $state<{ nodes: number; elements: number } | null>(null);
  /** The girder (index into `checks`) the workbench shows, and whether it is open. */
  focus = $state(0);
  dock = $state(false);
  /** A prestressed girder of the model (its group id) the workbench shows instead of the bridge's. */
  beam = $state<number | null>(null);
  /** Dimensions on the step drawings, and the one whose field is being edited. */
  dims = $state(readDims());
  hot = $state<string | null>(null);
  private resultsFor = $state('');

  get issues(): SpecIssue[] { return specIssues(this.draft); }
  get applied(): boolean { return bridgeData() !== null; }

  private seen = 'null';
  /** The run in progress, which the next one waits for: two runs never share the workers. */
  private inflight: Promise<void> | null = null;
  /** Bumped when a tab is restored, so a run started in another tab does not land in this one. */
  private session = 0;

  capture(): BridgeTabState {
    return { step: this.step, draft: clone($state.snapshot(this.draft) as BridgeSpec), dirty: this.dirty, focus: this.focus };
  }

  /** Take a tab's bridge, or a fresh one for a tab that never had one. */
  restore(s: BridgeTabState | undefined): void {
    this.session++;
    this.step = s?.step ?? 'axis';
    this.draft = s ? clone(s.draft) : defaultBridgeSpec();
    this.dirty = s?.dirty ?? true;
    this.focus = s?.focus ?? 0;
    this.seen = s ? JSON.stringify(bridgeData()?.spec ?? null) : 'null';
    this.results = null; this.checks = []; this.resultsFor = '';
    this.running = false; this.solvingModel = false; this.progress = 0; this.error = null; this.missing = null;
    this.dock = false; this.beam = null; this.hot = null;
  }

  /** Take the model's bridge as the draft when it changed under the panel (opened, undone, another tab). */
  sync(): void {
    const d = bridgeData();
    const sig = JSON.stringify(d?.spec ?? null);
    if (sig === this.seen) return;
    this.seen = sig;
    if (d) { this.draft = clone(d.spec); this.dirty = false; } else this.dirty = true;
    this.results = null; this.checks = [];
  }

  edit(fn: (s: BridgeSpec) => void): void {
    fn(this.draft);
    this.dirty = true;
  }

  /** The reinforcement's covers and bars: they change nothing the analysis reads, so they go into the bridge in place and its results stay current. */
  setRebar(patch: Partial<RebarSpec>): void {
    this.draft.rebar = { ...(this.draft.rebar ?? {}), ...patch };
    const g = bridgeGroup(), data = bridgeData();
    if (!g || !data) return;
    const wasCurrent = this.current;
    const spec = { ...data.spec, rebar: { ...(data.spec.rebar ?? {}), ...patch } };
    modelStore.setGroupData(g.id, { ...data, spec } as unknown as Record<string, unknown>);
    this.seen = JSON.stringify(spec);
    if (wasCurrent) this.resultsFor = this.signature();
    this.recheck();
  }

  /** Write the draft into the model: one undo step, replacing the bridge written before. */
  apply(): BridgeMap | null {
    if (this.issues.length) return null;
    this.session++;
    this.running = false; this.solvingModel = false; this.progress = 0;
    this.missing = null; this.error = null;
    const spec = clone($state.snapshot(this.draft) as BridgeSpec);
    const map = applyBridge(spec, caseNames(), t('bridge.title'));
    this.seen = JSON.stringify(spec);
    this.dirty = false;
    this.results = null; this.checks = [];
    return map;
  }

  /** Show a girder (or deck line) on the workbench and select its members in the model. */
  pick(i: number): void {
    this.focus = i;
    this.beam = null;
    const data = bridgeData(), c = this.checks[i];
    const line = c ? data?.map.lines[c.line] : undefined;
    if (c && line) uiStore.selectElements(line.stations.filter((s) => c.span < 0 || s.span === c.span).map((s) => s.member));
  }

  /** Write the bridge again over what was deleted by hand, then run. */
  async rebuild(): Promise<void> {
    this.apply();
    await this.run();
  }

  /** Check the bridge again on its last analysis, with what the analysis does not read: the strands the girders' groups hold now, and the covers of the Rebar step. */
  recheck(): void {
    const data = bridgeData();
    if (!data || !this.results) return;
    this.checks = data.spec.deck.type === 'girders' ? checkGirders(data.spec, this.results, ownStrands) : checkDeckLines(data.spec, this.results);
  }

  /** Apply if needed, then solve and check. */
  async run(): Promise<void> {
    const before = this.inflight;
    const mine = (async () => { if (before) await before.catch(() => undefined); await this.runNow(); })();
    this.inflight = mine;
    try { await mine; } finally { if (this.inflight === mine) this.inflight = null; }
  }

  private async runNow(): Promise<void> {
    if (this.running) return;
    this.error = null; this.missing = null;
    if (this.issues.length) { this.error = t('bridge.run.issues'); return; }
    let data = bridgeData();
    if (this.dirty || !data) { this.apply(); data = bridgeData(); }
    if (!data) return;
    const missing = missingFromModel(data.map);
    if (missing.elements || missing.nodes) { this.missing = missing; this.error = tp('bridge.run.edited', { nodes: missing.nodes, members: missing.elements }); return; }
    this.running = true; this.progress = 0;
    const session = this.session, sig = this.signature();
    try {
      const spec = data.spec;
      const results = await analyzeBridge(spec, data.map, { onProgress: (p) => { if (session === this.session) this.progress = p; } });
      if (session !== this.session) return;
      this.results = results;
      this.checks = spec.deck.type === 'girders' ? checkGirders(spec, results, ownStrands) : checkDeckLines(spec, results);
      this.resultsFor = sig;
      this.focus = Math.min(this.focus, Math.max(0, this.checks.length - 1));
    } catch (e) {
      if (session === this.session) this.error = e instanceof Error ? e.message : String(e);
      return;
    } finally {
      if (session === this.session) this.running = false;
    }
    if (session !== this.session) return;
    this.solvingModel = true;
    try {
      const outcome = await runGlobalSolve();
      /* The solve itself writes the members it recognizes as groups; nothing else changed if it was not superseded. */
      if (outcome.ok && session === this.session && this.resultsFor === sig) this.resultsFor = this.signature();
    }
    catch (e) { uiStore.toast(e instanceof Error ? e.message : String(e), 'error'); }
    finally { this.solvingModel = false; }
  }

  /** The results answer the model as it stands. */
  get current(): boolean { return this.results !== null && !this.dirty && this.resultsFor === this.signature(); }

  private signature(): string {
    return `${designFingerprint()}:${hashString(JSON.stringify(bridgeData()?.spec ?? null))}`;
  }

  setDims(on: boolean): void {
    this.dims = on;
    try { localStorage.setItem(DIMS_KEY, on ? '1' : '0'); } catch { return; }
  }

  reset(): void {
    this.draft = defaultBridgeSpec();
    this.dirty = true;
    this.results = null; this.checks = [];
  }
}

export const bridgeUi = new BridgeUi();
