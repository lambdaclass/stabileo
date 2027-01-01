/**
 * The "Explained step by step" panel: the catalog of methods, or one method's
 * document built from the current model.
 *
 * A document is a snapshot: it is built when opened and says so when the
 * model changes afterwards (the viewer offers to rebuild), rather than
 * rebuilding under the reader's eyes while they are on step 5.
 */
import { modelStore } from './model.svelte';
import { uiStore } from './ui.svelte';
import type { StepDoc, Txt } from '../engine/steps/doc';
import { tp } from '../i18n';
import { tx } from '../engine/steps/doc';
import type { MethodContext, ExplainedMethod } from '../engine/steps/registry';
import type { planeModel } from '../engine/steps/plane-model';
import type { solveReference } from '../engine/steps/reference';
import { loadCourse } from '../course/load-course';
import { fmChoice } from './fm-choice.svelte';
import { axesStore } from '../axes/axes.svelte';
import { axesKey } from '../axes/display';
import { planeInputIn } from '../axes/plane-input';
import { planeSigns } from '../axes/frame';
import { stepDocIn } from '../axes/step-doc-frame';

interface CourseMethods {
  methodById: (id: string) => ExplainedMethod | undefined;
  planeModel: typeof planeModel;
  solveReference: typeof solveReference;
}

let course: CourseMethods | null = null;

export function installCourse(c: CourseMethods): void {
  course = c;
}

const methodById = (id: string) => course?.methodById(id);

type View = 'catalog' | 'doc';

let view = $state<View | null>(null);
let methodId = $state<string | null>(null);
let doc = $state.raw<StepDoc | null>(null);
let error = $state.raw<Txt | null>(null);
let builtAt = $state(-1);
let builtWithSelfWeight = $state(false);
let builtAxes = $state('');
let step = $state(0);
/** A wizard was opened from the catalog: closing it returns there. */
let returnToCatalog = $state(false);
/** A document opened from an analysis rather than the catalog: going back closes it, back to that analysis. */
let fromTool = $state(false);
/** The catalog group to open and bring into view when the catalog is opened at one. */
let catalogFocus = $state<string | null>(null);

/** The reader's choices of each method's assumptions, by method id (kept while the session lasts). */
let options = $state<Record<string, Record<string, boolean>>>({});
/** What the reader chose to compute, by method id. */
let params = $state<Record<string, Record<string, string>>>({});

/** The model as the methods read it, or null when there is nothing to read. */
export function methodContext(methodId?: string): MethodContext | null {
  const built = modelStore.buildSolverInput(uiStore.includeSelfWeight);
  if (!course || !built || built.elements.size === 0) return null;
  const input = planeInputIn(built, axesStore.frame);
  const { sx, sz } = planeSigns(axesStore.frame);
  return {
    input,
    pm: course.planeModel(input),
    ref: course.solveReference(input),
    selection: { members: [...uiStore.selectedElements], nodes: [...uiStore.selectedNodes] },
    options: { ...(methodId ? optionsOf(methodId) : {}) },
    params: { ...(methodId ? paramsOf(methodId) : {}) },
    fundamental: fmChoice.releasesFor(modelStore.modelVersion),
    signs: { x: sx, z: sz },
    model: modelStore.model,
  };
}

function paramsOf(id: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const q of methodById(id)?.params ?? []) out[q.id] = params[id]?.[q.id] ?? q.default;
  return out;
}

/** A method's assumptions: each as the reader set it, else its default. */
function optionsOf(id: string): Record<string, boolean> {
  const m = methodById(id);
  const out: Record<string, boolean> = {};
  for (const o of m?.options ?? []) out[o.id] = options[id]?.[o.id] ?? o.default;
  return out;
}

function build(id: string): void {
  const m = methodById(id);
  const launching = view === null;
  view = 'doc';
  doc = null; error = null;
  if (!m?.build) { error = tx('steps.view.failed'); return; }
  const ctx = methodContext(id);
  if (!ctx) { error = tx('steps.catalog.emptyModel'); return; }
  const ok = m.applies(ctx);
  if (!ok.ok) {
    error = ok.reason;
    if (fromTool && launching && ok.issue) {
      view = null;
      uiStore.toast(tp(ok.reason.key, ok.reason.params), 'error');
    }
    return;
  }
  try {
    doc = stepDocIn(m.build(ctx), axesStore.frame);
  } catch (e) {
    console.error('explained step by step:', e);
    error = tx('steps.view.failed');
  }
  builtAt = modelStore.modelVersion;
  builtWithSelfWeight = uiStore.includeSelfWeight;
  builtAxes = axesKey();
  step = 0;
}

export const explainedSteps = {
  get isOpen() { return view !== null; },
  get view() { return view; },
  get methodId() { return methodId; },
  get doc() { return doc; },
  get error() { return error; },
  /** 0 is the set-up (intro), then the steps from 1. */
  get step() { return step; },
  set step(v: number) { step = Math.max(0, Math.min(v, doc ? doc.steps.length : 0)); },
  get stale() {
    return view === 'doc' && (builtAt !== modelStore.modelVersion || builtWithSelfWeight !== uiStore.includeSelfWeight || builtAxes !== axesKey());
  },

  openCatalog(focus: string | null = null): void { view = 'catalog'; methodId = null; doc = null; error = null; returnToCatalog = false; catalogFocus = focus; },
  get catalogFocus() { return catalogFocus; },
  /** Back to the catalog the reader came from, at the topic it was opened at. */
  reopenCatalog(): void { this.openCatalog(catalogFocus); },
  get returnToCatalog() { return returnToCatalog; },
  /** A wizard is being opened from the catalog (the catalog itself closes). */
  leaveForWizard(toCatalog = true): void { view = null; methodId = null; doc = null; error = null; returnToCatalog = toCatalog; },
  openMethod(id: string, opener: 'catalog' | 'tool' = 'catalog'): void {
    fromTool = opener === 'tool'; methodId = id; view = fromTool ? null : 'doc'; doc = null; error = null;
    if (course) { build(id); return; }
    loadCourse().then(() => {
      if (methodId === id) build(id);
    }, () => {
      if (methodId === id) { view = 'doc'; error = tx('steps.view.failed'); }
    });
  },
  refresh(): void { if (methodId) build(methodId); },
  /** The open method's assumptions, as shown over its document. */
  get options(): Record<string, boolean> { return methodId ? optionsOf(methodId) : {}; },
  /** Switch one of the open method's assumptions; the document is rebuilt on the same step. */
  setOption(id: string, on: boolean): void {
    if (!methodId) return;
    options = { ...options, [methodId]: { ...(options[methodId] ?? {}), [id]: on } };
    const keep = step;
    build(methodId);
    this.step = keep;
  },
  /** What the open method computes, as shown over its document. */
  get params(): Record<string, string> { return methodId ? paramsOf(methodId) : {}; },
  /** Change what the open method computes; the document is rebuilt on the same step. */
  setParam(id: string, value: string): void {
    if (!methodId) return;
    params = { ...params, [methodId]: { ...(params[methodId] ?? {}), [id]: value } };
    const keep = step;
    build(methodId);
    this.step = keep;
  },
  back(): void { if (fromTool) this.close(); else this.reopenCatalog(); },
  get fromTool() { return fromTool; },
  close(): void { view = null; methodId = null; doc = null; error = null; returnToCatalog = false; fromTool = false; catalogFocus = null; },
};
