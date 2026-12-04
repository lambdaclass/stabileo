/**
 * Bridge mode's state: the spec being edited (a draft of the one in the model's bridge group),
 * the step on screen, and the last analysis with its girder checks. A run writes the draft into
 * the model first when it changed, so what is checked is always the model on screen.
 */
import { modelStore } from './model.svelte';
import { t } from '../i18n';
import { applyBridge, bridgeData, missingFromModel, type BridgeMap } from '../bridge/apply';
import { analyzeBridge, type BridgeResults } from '../bridge/analysis';
import { checkGirders, type GirderCheck } from '../bridge/checks';
import { checkDeckLines } from '../bridge/checks-deck';
import { defaultBridgeSpec, specIssues, type BridgeSpec, type SpecIssue } from '../bridge/spec';

export const BRIDGE_STEPS = ['axis', 'spans', 'deck', 'strands', 'tendons', 'loads', 'results'] as const;
export type BridgeStep = (typeof BRIDGE_STEPS)[number];

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function caseNames() {
  return { DC1: t('bridge.case.DC1'), DC2: t('bridge.case.DC2'), DC3: t('bridge.case.DC3'), DW: t('bridge.case.DW'), PS: t('bridge.case.PS'), PSLT: t('bridge.case.PSLT'), TU: t('bridge.case.TU'), BR: t('bridge.case.BR') };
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
  error = $state<string | null>(null);
  /** The girder (index into `checks`) the workbench shows, and whether it is open. */
  focus = $state(0);
  dock = $state(false);
  private resultsFor = '';

  get issues(): SpecIssue[] { return specIssues(this.draft); }
  get applied(): boolean { return bridgeData() !== null; }

  private seen = 'null';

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

  /** Write the draft into the model: one undo step, replacing the bridge written before. */
  apply(): BridgeMap | null {
    if (this.issues.length) return null;
    const spec = clone($state.snapshot(this.draft) as BridgeSpec);
    const map = applyBridge(spec, caseNames(), t('bridge.title'));
    this.seen = JSON.stringify(spec);
    this.dirty = false;
    this.results = null; this.checks = [];
    return map;
  }

  /** Apply if needed, then solve and check. */
  async run(): Promise<void> {
    if (this.running) return;
    this.error = null;
    if (this.issues.length) { this.error = t('bridge.run.issues'); return; }
    let data = bridgeData();
    if (this.dirty || !data) { this.apply(); data = bridgeData(); }
    if (!data) return;
    const missing = missingFromModel(data.map);
    if (missing.elements || missing.nodes) { this.error = t('bridge.run.edited'); return; }
    this.running = true; this.progress = 0;
    try {
      const spec = data.spec;
      const results = await analyzeBridge(spec, data.map, { onProgress: (p) => (this.progress = p) });
      this.results = results;
      this.checks = spec.deck.type === 'girders' ? checkGirders(spec, results) : checkDeckLines(spec, results);
      this.resultsFor = this.signature();
      this.focus = Math.min(this.focus, Math.max(0, this.checks.length - 1));
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
    } finally {
      this.running = false;
    }
  }

  /** The results answer the model as it stands. */
  get current(): boolean { return this.results !== null && !this.dirty && this.resultsFor === this.signature(); }

  private signature(): string {
    void modelStore.model.elements; void modelStore.model.loads; void modelStore.model.sections;
    return `${modelStore.elements.size}:${modelStore.loads.length}:${modelStore.sections.size}:${JSON.stringify(bridgeData()?.spec ?? null).length}`;
  }

  reset(): void {
    this.draft = defaultBridgeSpec();
    this.dirty = true;
    this.results = null; this.checks = [];
  }
}

export const bridgeUi = new BridgeUi();
