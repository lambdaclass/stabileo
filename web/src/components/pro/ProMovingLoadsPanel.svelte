<script lang="ts">
  import { forceSymbol } from '../../lib/i18n/force-symbols';
  import InfoTip from '../InfoTip.svelte';
  import { gravityNameIn } from '../../lib/axes/typed-frame';
  import { knownIssueResultDisposition } from "../../lib/engine/known-issues";
  import { downloadResultText } from '../../lib/export/provenance-attach';
  import { captureAnalysisProvenance } from '../../lib/store/result-provenance';
  import type { ResultProvenance } from '../../lib/provenance/result-provenance';
  /**
   * Moving loads in PRO: a train of axles along a path of members (the selection, in order), and
   * each member's envelope over every position (`engine/moving-loads-3d.ts`).
   *
   * The envelope is a result of its own: combinations and design do not read it. For them the
   * vehicle is written as static cases, one per position, alternatives of one group
   * (`store/moving-cases.ts`). The lane load, where a code asks for one, is a static uniform load,
   * created here as an ordinary load case on the same members. A vehicle has its spacing range,
   * its two wheel lines and its dynamic factor (`engine/vehicles.ts`), and is saved as a file.
   * One that does not hold together (`vehicleProblem`) is said before anything runs. The second
   * wheel line runs the first one's way, and what does not match it (not parallel, not the gauge
   * apart, not as long) is said beside the result (`alignSecondLine`).
   */
  import { modelStore, uiStore } from '../../lib/store';
  import { onMount, untrack } from 'svelte';
  import { offerStudy } from '../../lib/store/study-runs';
  import { envelopeFacts } from '../../lib/engine/study-facts';
  import { t, tp } from '../../lib/i18n';
  import QuantityInput from './loads/QuantityInput.svelte';
  import { toQ, unitQ, fmtAt } from '../../lib/store/display-units.svelte';
  import { downloadText } from '../../lib/store/file';
  import { errorText } from '../../lib/utils/error-text';
  import { localizeEngineText } from '../../lib/i18n/engine-text';
  import { toCsv } from '../../lib/engine/result-tables';
  import { isVariableMember } from '../../lib/section/variable';
  import { getPredefinedTrains } from '../../lib/engine/moving-loads';
  import {
    buildPath3D, sweepTrains3D, movingLoadBase3D, ENVELOPE_COMPONENTS, type MovingEnvelope3D, type EnvelopeComponent,
  } from '../../lib/engine/moving-loads-3d';
  import { AASHTO_VEHICLES, vehicleTrains, vehicleToJson, vehicleFromJson, vehicleProblem, alignSecondLine, type Vehicle } from '../../lib/engine/vehicles';
  import { addPositionCases, MAX_POSITION_CASES } from '../../lib/store/moving-cases';

  interface Props { disabled?: boolean }
  let { disabled = false }: Props = $props();

  // The app's trains and the AASHTO catalog (`engine/vehicles.ts`).
  const presets: Vehicle[] = [...getPredefinedTrains(), ...AASHTO_VEHICLES];
  let preset = $state<number>(0);
  let axles = $state(presets[0]!.axles.map((a) => ({ ...a })));
  let name = $state(presets[0]!.name);
  let gauge = $state<number | null>(presets[0]!.gauge ?? null);
  let dynamicFactor = $state(1);
  let variable = $state<{ axle: number; min: number; max: number } | null>(presets[0]!.variable ?? null);
  let spacingStep = $state(0.5);
  /** The members of the second wheel line, picked apart from the path. */
  let path2Ids = $state<number[]>([]);
  let caseStep = $state(1);
  // Every row, a weightless one too: the variable gap names an axle by its row, and dropping a
  // row moved it onto another. An axle of no weight writes no load (`trainModelLoads`).
  const vehicle = (): Vehicle => ({
    name, axles: axles.map((a) => ({ offset: a.offset, weight: a.weight })),
    ...(gauge ? { gauge } : {}), ...(dynamicFactor !== 1 ? { dynamicFactor } : {}), ...(variable ? { variable } : {}),
  });
  function load(v: Vehicle) {
    axles = v.axles.map((a) => ({ ...a })); name = v.name; gauge = v.gauge ?? null;
    dynamicFactor = v.dynamicFactor ?? 1; variable = v.variable ? { ...v.variable } : null;
  }
  function saveFile() {
    const v = vehicle();
    downloadText(vehicleToJson(v), `${v.name.replace(/[^\w.-]+/g, '_') || 'vehicle'}.json`, 'application/json');
  }
  async function openFile(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!f) return;
    const v = vehicleFromJson(await f.text());
    if (!v) { error = t('moving.badVehicleFile'); return; }
    error = null; load(v);
  }
  /** What the second wheel line does not match, said beside the result (`alignSecondLine`). */
  let notes = $state<string[]>([]);
  const lengthText = (v: number) => `${toQ(v, 'length').toFixed(2)} ${unitQ('length')}`;
  function noteText(m: { key: string; params: Record<string, number> }): string {
    const p: Record<string, string | number> = { ...m.params };
    for (const k of ['apart', 'gauge', 'l1', 'l2']) if (k in m.params) p[k] = lengthText(m.params[k]!);
    return tp(m.key, p);
  }
  /** The vehicle as it is typed, or the reason it cannot run. */
  function checked(): Vehicle | null {
    const v = vehicle();
    const bad = vehicleProblem(v);
    if (bad) { error = t(bad); return null; }
    return v;
  }
  function positionCases() {
    error = null; notes = [];
    const v = checked();
    if (!v) return;
    // Every spacing, both ways when the vehicle is not symmetric (`store/moving-cases.ts`); what the
    // builder refuses is said, as in `run`.
    try {
      const r = addPositionCases(v.name, vehicleTrains(v, spacingStep), pathIds, path2Ids, caseStep, gauge);
      if ('error' in r) { error = r.error; return; }
      notes = r.notes.map(noteText);
      uiStore.toast(tp('moving.casesCreated', { n: r.cases }), 'success');
    } catch (e) {
      error = errorText(e, t('pro.unknownError'));
    }
  }
  let step = $state(0.25);
  /** The code's lane load, kN/m; none by default, since it is the code's number and not ours. */
  let laneQ = $state(0);
  let running = $state(false);
  let progress = $state({ done: 0, total: 0 });
  let controller: AbortController | null = null;
  let result = $state<MovingEnvelope3D | null>(null);
  const modelAt = () => `${modelStore.loadEpoch}:${modelStore.modelVersion}:${uiStore.axisConvention3D}`;
  let resultAt: string | null = null;
  function retireStale(now: string) {
    if (resultAt === null || resultAt === now) return;
    result = null; resultProvenance = null; notes = []; error = null; resultAt = null;
  }
  $effect(() => {
    const now = modelAt();
    untrack(() => retireStale(now));
  });
  const sweepAsked = () => JSON.stringify([vehicle(), spacingStep, path2Ids, step, gauge]);
  let resultProvenance: ResultProvenance | null = null;
  let error = $state<string | null>(null);
  let sortBy = $state<EnvelopeComponent>('my');

  const pathIds = $derived([...uiStore.selectedElements]);

  function usePreset(i: number) {
    preset = i;
    load(presets[i]!);
  }

  async function run() {
    error = null; result = null; resultProvenance = null; notes = [];
    const v = checked();
    if (!v) return;
    // The path names the model's members; one of variable section is cut into pieces for the solve.
    if ([...modelStore.elements.values()].some((e) => isVariableMember(modelStore.sections, e))) { error = t('advanced.variableUnsupported'); return; }
    // The train alone, on the unloaded structure (`movingLoadBase3D`): no settlement, no load case's
    // cut or imposed displacement. The project's axis convention, as the other solves use it.
    let base: ReturnType<typeof movingLoadBase3D>;
    let path: ReturnType<typeof buildPath3D>;
    let raw2: ReturnType<typeof buildPath3D>;
    try {
      base = movingLoadBase3D(modelStore.model as never, uiStore.axisConvention3D === 'leftHand');
      if (!base) { error = t('moving.noModel'); return; }
      path = buildPath3D(base, pathIds);
      raw2 = path2Ids.length ? buildPath3D(base, path2Ids) : null;
    } catch (e) {
      // What the builder refuses (a semi-rigid end it cannot model) is said, not thrown past the panel.
      error = localizeEngineText(errorText(e, t('pro.unknownError'))); return;
    }
    if (!path) { error = t('moving.notAChain'); return; }
    if (path2Ids.length && !raw2) { error = t('moving.notAChain'); return; }
    // The second line run the first one's way, and what does not match it said.
    const line2 = raw2 ? alignSecondLine(base.nodes, path, raw2, gauge) : null;
    const path2 = line2?.path2 ?? null;
    notes = (line2?.notes ?? []).map(noteText);
    const trains = vehicleTrains(v, spacingStep);
    const input = { base: { ...base, loads: [] }, path, trains, step, path2 };
    const provenance = captureAnalysisProvenance('moving-load envelope', input);
    running = true;
    controller = new AbortController();
    const at = modelAt();
    const asked = sweepAsked();
    try {
      const swept = await sweepTrains3D(input.base, input.path, input.trains, {
        step: input.step, path2: input.path2, signal: controller.signal, onProgress: (done, total) => (progress = { done, total }),
      });
      if (at !== modelAt() || asked !== sweepAsked()) { error = t('proAnalysis.discardedStale'); return; }
      resultAt = at;
      result = swept;
      if (result.positions === 0) { error = t('train.noPositionSolved'); result = null; }
      const disposition = result ? knownIssueResultDisposition(result) : null;
      if (disposition?.refused) { error = disposition.messages.join('\n'); result = null; }
      else if (disposition) notes = [...notes, ...disposition.messages];
      if (result) resultProvenance = provenance(result);
    } catch (e) {
      error = e instanceof DOMException && e.name === 'AbortError' ? t('train.analysisCancelled') : localizeEngineText(errorText(e, t('pro.unknownError')));
    } finally {
      running = false; controller = null;
    }
  }

  onMount(() => offerStudy('movingLoads', async (s) => {
    const named = String(s.vehicle ?? '').toLowerCase();
    const i = s.axles ? -1 : presets.findIndex((p) => p.name.toLowerCase() === named);
    if (s.axles) load({ name: String(s.vehicle ?? t('moving.train')), axles: s.axles as Vehicle['axles'] });
    else if (i >= 0) usePreset(i);
    else if (named) return { ok: false, error: tp('ai.app.choices', { list: presets.map((p) => p.name).join(', ') }) };
    if (s.dynamicFactor !== undefined) dynamicFactor = s.dynamicFactor as number;
    if (s.path) uiStore.setSelection(new Set(), new Set(s.path as number[]), true);
    if (running) return { ok: false, error: t('pro.solving') };
    await run();
    return result ? { ok: true, data: { vehicle: name, path: pathIds, positions: result.positions, largest: envelopeFacts(result.elements) } } : { ok: false, error: error ?? t('pro.unknownError') };
  }));

  /** The uniform lane load, as a load case on the path's members that are near horizontal. */
  function createLane() {
    const ids = pathIds.filter((id) => {
      const e = modelStore.elements.get(id);
      const a = e && modelStore.nodes.get(e.nodeI), b = e && modelStore.nodes.get(e.nodeJ);
      if (!a || !b) return false;
      const L = Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0));
      return L > 0 && Math.abs((b.z ?? 0) - (a.z ?? 0)) / L < 0.05;
    });
    if (ids.length === 0) { uiStore.toast(t('moving.laneNoMembers'), 'error'); return; }
    modelStore.batch(() => {
      const c = modelStore.addLoadCase(tp('moving.laneCase', { q: laneQ }), 'L');
      for (const id of ids) modelStore.addDistributedLoad3D(id, 0, 0, -laneQ, -laneQ, undefined, undefined, c);
    });
    uiStore.toast(tp('moving.laneCreated', { n: ids.length }), 'success');
  }

  const rows = $derived.by(() => {
    if (!result) return [];
    const onPath = new Set(result.path.map((p) => p.elementId));
    return [...result.elements].map(([id, env]) => ({ id, env, onPath: onPath.has(id) }))
      .sort((a, b) => Math.max(Math.abs(b.env[sortBy].max.value), Math.abs(b.env[sortBy].min.value))
        - Math.max(Math.abs(a.env[sortBy].max.value), Math.abs(a.env[sortBy].min.value)));
  });
  const LABEL: Record<EnvelopeComponent, string> = { n: 'N', vy: 'Vy', vz: 'Vz', my: 'My', mz: 'Mz', torsion: 'T' };
  const f1 = (v: number) => v.toFixed(1);
  const effect = $derived<'force' | 'moment'>(['n', 'vy', 'vz'].includes(sortBy) ? 'force' : 'moment');

  function pick(id: number) {
    uiStore.selectMode = 'elements';
    uiStore.selectElement(id, false);
  }

  function csv() {
    if (!result || !resultProvenance || knownIssueResultDisposition(result).refused) return;
    const qOf = (c: EnvelopeComponent) => (c === 'my' || c === 'mz' || c === 'torsion' ? 'moment' as const : 'force' as const);
    const head = [t('pro.elemLabel'), ...ENVELOPE_COMPONENTS.flatMap((c) => [`${forceSymbol(LABEL[c])} max (${unitQ(qOf(c))})`, `${forceSymbol(LABEL[c])} min (${unitQ(qOf(c))})`])];
    void downloadResultText(toCsv([t('knownIssue.exportHeading')], knownIssueResultDisposition(result).messages.map(message => [message])) + '\n' + toCsv(head, rows.map((r) => [r.id, ...ENVELOPE_COMPONENTS.flatMap((c) => [toQ(r.env[c].max.value, qOf(c)), toQ(r.env[c].min.value, qOf(c))])])),
      'moving-load-envelope.csv', 'text/csv;charset=utf-8', resultProvenance, result);
  }
</script>

<div class="ml" data-testid="moving-panel">
<section class="ml-card">
    <h4 class="ml-card-title">{t('moving.cardVehicle')}<InfoTip text={t('moving.vehicleHint')} /></h4>
    <div class="ml-row">
      <label>{t('moving.train')}
        <select value={preset} onchange={(e) => usePreset(Number(e.currentTarget.value))} data-testid="moving-preset">
          {#each presets as p, i (i)}<option value={i}>{p.name}</option>{/each}
        </select>
      </label>
      <label>{t('moving.step')} <QuantityInput bind:value={step} quantity="length" min={0.05} cls="ml-num" /></label>
    </div>
    <table class="ml-axles">
      <thead><tr><th>{t('moving.offset')} ({unitQ('length')})</th><th>{t('moving.weight')} ({unitQ('force')})</th><th></th></tr></thead>
      <tbody>
        {#each axles as a, i (i)}
          <tr>
            <td><QuantityInput bind:value={a.offset} quantity="length" showUnit={false} cls="ml-num" /></td>
            <td><QuantityInput bind:value={a.weight} quantity="force" showUnit={false} cls="ml-num" /></td>
            <td><button class="ml-x" onclick={() => (axles = axles.filter((_, j) => j !== i))} aria-label={t('moving.removeAxle')}>×</button></td>
          </tr>
        {/each}
      </tbody>
    </table>
    <button class="pk-btn" onclick={() => (axles = [...axles, { offset: (axles.at(-1)?.offset ?? 0) + 1.2, weight: 100 }])}>{t('moving.addAxle')}</button>
    <div class="ml-row">
      <label>{t('moving.vehicleName')} <input type="text" bind:value={name} class="ml-name" data-testid="moving-name" /></label>
      <label>{t('moving.dynamicFactor')} <input type="number" min="0.5" step="0.01" bind:value={dynamicFactor} class="ml-num" data-testid="moving-dyn" /></label>
      <label>{t('moving.gauge')} <QuantityInput value={gauge} nullable quantity="length" above={0} onchange={(v) => (gauge = v !== null && v > 0 ? v : null)} cls="ml-num" testid="moving-gauge" /></label>
    </div>
    <div class="ml-row">
      <label><input type="checkbox" checked={!!variable} onchange={(e) => (variable = e.currentTarget.checked ? { axle: Math.min(axles.length - 1, 2) || 1, min: 4.3, max: 9 } : null)} data-testid="moving-var" /> {t('moving.variable')}</label>
      {#if variable}
        <label>{t('moving.beforeAxle')} <input type="number" min="1" max={axles.length - 1} step="1" bind:value={variable.axle} class="ml-num" /></label>
        <label>min <QuantityInput bind:value={variable.min} quantity="length" min={0} cls="ml-num" /></label>
        <label>max <QuantityInput bind:value={variable.max} quantity="length" min={0} cls="ml-num" /></label>
        <label>{t('moving.spacingStep')} <QuantityInput bind:value={spacingStep} quantity="length" min={0.05} cls="ml-num" /></label>
      {/if}
    </div>
    <div class="ml-row">
      <button class="pk-btn" onclick={saveFile} data-testid="moving-save">{t('moving.saveVehicle')}</button>
      <label class="pk-btn">{t('moving.openVehicle')} <input type="file" accept="application/json,.json" onchange={openFile} hidden data-testid="moving-open" /></label>
    </div>
  </section>
<section class="ml-card">
    <h4 class="ml-card-title">{t('moving.cardPath')}<InfoTip text={gravityNameIn(t('moving.hint'))} /></h4>
    <div class="ml-row">
      <button class="pk-btn" disabled={pathIds.length === 0} onclick={() => (path2Ids = [...pathIds])} data-testid="moving-path2">{t('moving.useAsLine2')}</button>
      {#if path2Ids.length}<span class="ml-hint" data-testid="moving-path2-n">{tp('moving.line2', { n: path2Ids.length })}</span>
        <button class="ml-x" onclick={() => (path2Ids = [])} aria-label={t('loadTables.delete')}>×</button>{/if}
    </div>
  
    <p class="ml-path" data-testid="moving-path">{pathIds.length > 0 ? tp('moving.path', { n: pathIds.length }) : t('moving.pathEmpty')}</p>
    <div class="ml-row">
      <button class="pk-btn pk-btn-primary ml-run" disabled={disabled || running || pathIds.length === 0} onclick={run} data-testid="moving-run">
        {running ? tp('moving.running', { done: progress.done, total: progress.total }) : t('moving.run')}
      </button>
      {#if running}<button class="pk-btn" onclick={() => controller?.abort()}>{t('moving.cancel')}</button>{/if}
    </div>
  </section>
<section class="ml-card">
    <h4 class="ml-card-title">{t('moving.cardCases')}</h4>
    <div class="ml-row">
      <label>{t('moving.caseStep')} <QuantityInput bind:value={caseStep} quantity="length" min={0.1} cls="ml-num" testid="moving-case-step" /></label>
      <button class="pk-btn" disabled={pathIds.length === 0} onclick={positionCases} data-testid="moving-cases">{t('moving.createCases')}</button>
    </div>
    <p class="ml-hint">{tp('moving.casesHint', { max: MAX_POSITION_CASES })}</p>
    <div class="ml-row">
      <label>{t('moving.lane')} <QuantityInput bind:value={laneQ} quantity="distributedLoad" min={0} cls="ml-num" testid="moving-lane-q" /></label>
      <button class="pk-btn" disabled={pathIds.length === 0 || !(laneQ > 0)} onclick={createLane} data-testid="moving-lane">{t('moving.laneCreate')}</button>
    </div>
  </section>

  {#if error}<p class="pk-warn" data-testid="moving-error">{error}</p>{/if}
  {#each notes as n, i (i)}<p class="pk-warn" data-testid="moving-note">{n}</p>{/each}

  {#if result}
    <div class="ml-row">
      <span class="ml-hint" data-testid="moving-summary">{tp('moving.summary', { positions: result.positions, members: result.path.length })}</span>
      <div class="pk-tabs">
        {#each ENVELOPE_COMPONENTS as c (c)}
          <button class:on={sortBy === c} onclick={() => (sortBy = c)}>{forceSymbol(LABEL[c])}</button>
        {/each}
      </div>
      <button class="pk-btn" onclick={csv}>CSV</button>
    </div>
    <div class="ml-wrap">
      <table class="ml-table" data-testid="moving-table">
        <thead><tr><th>{t('pro.elemLabel')}<InfoTip text={t('moving.note')} /></th><th>{forceSymbol(LABEL[sortBy])} max ({unitQ(effect)})</th><th>x ({unitQ('length')})</th><th>{forceSymbol(LABEL[sortBy])} min ({unitQ(effect)})</th><th>x ({unitQ('length')})</th></tr></thead>
        <tbody>
          {#each rows.slice(0, 500) as r (r.id)}
            {@const e = r.env[sortBy]}
            <tr onclick={() => pick(r.id)} style="cursor:pointer" class:ml-on={r.onPath}>
              <td class="col-id">{r.id}</td>
              <td class="col-num" title={tp('moving.at', { pos: f1(e.max.position) })}>{fmtAt(e.max.value, effect, 1)}</td>
              <td class="col-num">{fmtAt(e.max.x, 'length', 2)}</td>
              <td class="col-num" title={tp('moving.at', { pos: f1(e.min.position) })}>{fmtAt(e.min.value, effect, 1)}</td>
              <td class="col-num">{fmtAt(e.min.x, 'length', 2)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</div>

<style>
  .ml-card { display: flex; flex-direction: column; gap: 8px; padding: 12px; background: var(--st-surface-2); border: 1px solid var(--st-hair); border-radius: 6px; }
  .ml-card-title { margin: 0; font-family: var(--st-mono); font-size: 0.62rem; font-weight: 400; letter-spacing: 0.12em; text-transform: uppercase; color: var(--st-text-3); }
  .ml-card :global(.ml-run) { flex: 1; min-height: 34px; font-weight: 600; }
  .ml { display: flex; flex-direction: column; gap: 10px; font-size: 0.75rem; color: var(--st-text-2); }
  .ml-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .ml-hint, .ml-path { margin: 0; font-size: 0.72rem; line-height: 1.45; color: var(--st-text-3); }
  .ml :global(.ml-num) { width: 80px; }
  .ml-name { width: 140px; }
  .ml-axles { border-collapse: collapse; align-self: flex-start; }
  .ml-axles th { font-weight: 500; color: var(--st-text-3); padding: 2px 6px; text-align: left; }
  .ml-axles td { padding: 1px 6px; }
  .ml-card > .pk-btn { align-self: flex-start; }
  .ml-wrap { overflow-x: auto; }
  .ml-table { border-collapse: collapse; font-size: 0.72rem; }
  .ml-table th, .ml-table td { padding: 3px 8px; border-bottom: 1px solid var(--st-hair); text-align: right; }
  .ml-table th:first-child, .ml-table td:first-child { text-align: left; }
  .ml-table tbody tr:hover { background: var(--st-surface-2); }
  .ml-x { background: none; border: none; color: var(--st-text-3); cursor: pointer; }
  .ml-on td:first-child { color: var(--st-accent); }
  @media (max-width: 810px) {
    .ml { min-width: 0; max-width: 100%; }
    .ml.ml :global(*) { font-size: max(12px, 0.75rem); min-width: 0; overflow-wrap: anywhere; }
    .ml.ml :global(button), .ml.ml :global(input), .ml.ml :global(select), .ml.ml :global(textarea), .ml.ml :global(summary) { min-width: 44px; min-height: 44px; max-width: 100%; box-sizing: border-box; }
    .ml.ml :global(label) { flex-wrap: wrap; white-space: normal; }
    .ml.ml :global(label:has(input[type="file"])), .ml.ml :global(.pk-btn) { display: inline-flex; align-items: center; min-height: 44px; min-width: 44px; box-sizing: border-box; }
    .ml.ml :global(table) { max-width: 100%; }
  }
</style>
