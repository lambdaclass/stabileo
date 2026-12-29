<script lang="ts">
  import { ask as askInApp } from '../../lib/store/ask.svelte';
  import { t, tp, i18n } from '../../lib/i18n';
  import { uiStore } from '../../lib/store/ui.svelte';
  import { aiTakesImages, editPlanReadingText } from '../../lib/ai/client';
  import { aiKeys } from '../../lib/ai/keys.svelte';
  import { aiService } from '../../lib/ai/service.svelte';
  import { applyPlanEdit, readingDigest } from '../../lib/plan-reading/edit-tool';
  import { planReading } from '../../lib/plan-reading/store.svelte';
  import { tabManager } from '../../lib/store/tabs.svelte';
  import { planHandoff } from '../../lib/plan-reading/handoff.svelte';
  import { readPlanFiles, type IngestProgress } from '../../lib/plan-reading/ingest';
  import { addItem, blockers, calibrate, confirm as confirmReading, deleteItems, keepPlacement, moveVertex, newId, placeAgain, placeSheet, reopen, resolveFlag, setHiddenLayers, setLevels, setSheet, setUnit, updateItem } from '../../lib/plan-reading/ops';
  import { withRooms } from '../../lib/plan-reading/sources';
  import { cluesOf, resolveRoomUses } from '../../lib/plan-reading/room-uses';
  import { expandLevels } from '../../lib/plan-reading/geometry';
  import { structurePrompt, structureRequestShown } from '../../lib/plan-reading/to-structure';
  import { confirmedReading, stairKey, studyStairs } from '../../lib/plan-reading/stair-study';
  import { layReadingTemplates } from '../../lib/plan-reading/templates';
  import type { PlanItem, Pt, RegionItem } from '../../lib/plan-reading/types';
  import PlanCanvas, { type CanvasLayer, type CanvasTool } from './PlanCanvas.svelte';
  import PlanLoad from './PlanLoad.svelte';
  import PlanSidebar from './PlanSidebar.svelte';
  import PlanInspector from './PlanInspector.svelte';
  import PlanLevels from './PlanLevels.svelte';
  import PlanAlign from './PlanAlign.svelte';

  const reading = $derived(planReading.reading);
  const sheet = $derived(planReading.sheet);
  const confirmed = $derived(reading?.stage === 'confirmed');

  let files = $state<File[]>([]);
  let brief = $state('');
  let progress = $state<IngestProgress | null>(null);
  let loadError = $state<string | null>(null);
  let abort: AbortController | null = null;

  let tool = $state<CanvasTool>('select');
  let view = $state<'overlay' | 'drawing' | 'reading' | 'align'>('overlay');
  let alignSheet = $state<string | null>(null);
  let opacity = $state(0.55);
  let layers = $state<Record<CanvasLayer, boolean>>({ rooms: true, walls: true, openings: true, regions: true, columns: true, dimensions: false, grids: true });
  let calibrating = $state<[Pt, Pt] | null>(null);
  let rightTab = $state<'item' | 'levels'>('item');
  let showBlockers = $state(false);
  let notice = $state<string | null>(null);
  let canvas = $state<PlanCanvas>();
  let ask = $state('');
  let asking = $state(false);
  let answer = $state<{ text: string; tone: 'ok' | 'warn' } | null>(null);

  async function askAi(e: SubmitEvent) {
    e.preventDefault();
    const request = ask.trim();
    if (!request || !reading || asking) return;
    asking = true;
    answer = null;
    try {
      const { raw } = await editPlanReadingText(readingDigest(reading), request, i18n.locale);
      const out = applyPlanEdit(planReading.reading!, raw);
      if (out.changed) { planReading.apply(out.reading); ask = ''; }
      answer = { text: out.answer || (out.changed ? t('planRead.ask.done') : t('planRead.err.noEdit')), tone: out.changed ? 'ok' : 'warn' };
    } catch (err) {
      answer = { text: (err as Error)?.message || t('planRead.err.noEdit'), tone: 'warn' };
    } finally {
      asking = false;
      chargedNow();
    }
  }

  $effect(() => { if (!blocked.length) showBlockers = false; });

  $effect(() => {
    if (!planReading.open) return;
    const q = planReading.takeQueued();
    if (!q.length) return;
    if (planReading.reading) waiting = q;
    else files = [...files, ...q.filter((f) => !files.some((x) => x.name === f.name))].slice(0, 8);
  });
  let waiting = $state<File[]>([]);
  /** Drawings to scale read by the code alone, without a picture for the AI: the engineer's choice, off by default. */
  let vectorOnly = $state(false);

  const selectedItems = $derived(sheet ? sheet.items.filter((i) => planReading.selection.includes(i.id)) : []);
  const topStairs = $derived(reading ? studyStairs(reading).top : []);
  const roofOf = $derived(sheet && selectedItems.length === 1 && selectedItems[0]!.kind === 'stair' ? topStairs.find((x) => x.key === stairKey(sheet.id, selectedItems[0]!.id)) ?? null : null);
  const undecided = $derived(topStairs.filter((x) => x.roof === 'doubt'));
  const blocked = $derived(reading ? blockers(reading) : []);
  const placedPlans = $derived(reading ? new Set(reading.levels.flatMap((l) => (reading.sheets.some((s) => s.id === l.sheetId && s.scale.metresPerUnit) ? [l.sheetId] : []))).size : 0);
  const views = $derived(placedPlans > 1 ? ['overlay', 'drawing', 'reading', 'align'] : ['overlay', 'drawing', 'reading']);
  $effect(() => { if (view === 'align' && placedPlans < 2) view = 'overlay'; });
  const openFlags = $derived(reading ? reading.sheets.reduce((n, s) => n + s.flags.filter((f) => !f.resolved).length, 0) : 0);
  const step = $derived(!reading ? 1 : confirmed ? 4 : rightTab === 'levels' ? 3 : 2);

  const TOOL_GROUPS: Array<{ key: string; tools: CanvasTool[] }> = [
    { key: 'fix', tools: ['select'] },
    { key: 'draw', tools: ['wall', 'room', 'column'] },
    { key: 'zone', tools: ['stair', 'elevator', 'void', 'step', 'noColumn'] },
  ];
  const KEYS: Record<string, CanvasTool> = { v: 'select', w: 'wall', r: 'room', c: 'column' };

  async function read() {
    loadError = null;
    abort = new AbortController();
    try {
      const out = await readPlanFiles(files, { locale: i18n.locale, brief: brief.trim(), useAi: aiTakesImages(), vectorOnly, signal: abort.signal, onProgress: (p) => (progress = p) });
      if (!out.reading.sheets.length) { loadError = t('planRead.load.nothing'); return; }
      planReading.start(out.reading);
      files = [];
      if (out.aiCalls) notice = tp('planRead.readNotice', { sheets: out.reading.sheets.length, calls: out.aiCalls });
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') loadError = (e as Error)?.message || t('planRead.err.noReading');
    } finally {
      progress = null;
      abort = null;
      chargedNow();
    }
  }

  /** The service balance shown elsewhere follows what the workspace spent. */
  const chargedNow = () => { if (aiKeys.active?.service) void aiService.refresh(); };

  const apply = (fn: (r: NonNullable<typeof reading>) => NonNullable<typeof reading>) => { if (reading && !confirmed) planReading.apply(fn(reading)); };

  function create(c: { kind: CanvasTool; points: Pt[] }) {
    if (!sheet) return;
    const base = { id: newId('u'), certainty: 'read' as const, source: 'user' as const };
    let item: PlanItem;
    if (c.kind === 'wall') item = { ...base, kind: 'wall', a: c.points[0]!, b: c.points[1]!, bearing: 'unknown' };
    else if (c.kind === 'column') item = { ...base, kind: 'column', at: c.points[0]! };
    else if (c.kind === 'select' || c.kind === 'calibrate') return;
    else item = { ...base, kind: c.kind, outline: c.points, ...(c.kind === 'room' ? { use: 'unknown' as const } : {}) } as RegionItem;
    apply((r) => addItem(r, sheet.id, item));
    planReading.select([item.id]);
    rightTab = 'item';
  }

  function refindRooms() {
    if (!sheet) return;
    const labels = sheet.items.filter((i): i is RegionItem => i.kind === 'room' && i.source !== 'user').map((r) => ({ at: centre(r.outline), ...(r.name ? { name: r.name } : {}), use: r.use ?? 'unknown', certainty: r.certainty, source: 'code' as const }));
    const cleared = { ...sheet, items: sheet.items.filter((i) => !(i.kind === 'room' && i.source !== 'user')), flags: sheet.flags.filter((f) => !/^planRead\.flag\.(labelOutside|roomsUnnamed)/.test(f.text)) };
    const clues = cluesOf(sheet);
    const next = resolveRoomUses(withRooms(cleared, labels, sheet.scale.metresPerUnit), clues.texts, clues.ai);
    apply((r) => ({ ...r, sheets: r.sheets.map((s) => (s.id === sheet.id ? next : s)) }));
  }
  const centre = (o: Pt[]): Pt => [o.reduce((s, p) => s + p[0], 0) / o.length, o.reduce((s, p) => s + p[1], 0) / o.length];

  function finish() {
    if (!reading) return;
    if (blocked.length) { showBlockers = true; return; }
    if (uiStore.analysisMode !== 'pro') { notice = t('planRead.onlyPro'); return; }
    const done = confirmReading(reading, new Date().toISOString());
    planReading.apply(done);
    layReadingTemplates(done);
    planHandoff.send(tabManager.activeTabId ?? '', structureRequestShown(done, tp), structurePrompt(done), confirmedReading(done));
    uiStore.aiDrawerOpen = true;
    planReading.open = false;
  }

  function close() {
    abort?.abort();
    planReading.open = false;
  }

  /** Taken before the app's own shortcuts, which would otherwise undo or edit the model behind the workspace. */
  function onKey(e: KeyboardEvent) {
    if (!planReading.open) return;
    const typing = (e.target as HTMLElement)?.closest?.('input, textarea, select');
    if (typing) {
      if (e.key === 'Escape') { e.stopPropagation(); (typing as HTMLElement).blur(); }
      return;
    }
    e.stopPropagation();
    if (e.key === 'Escape') {
      if (calibrating || tool !== 'select') { calibrating = null; tool = 'select'; canvas?.cancel(); }
      else if (planReading.selection.length) planReading.select([]);
      else close();
      return;
    }
    if (!reading) return;
    const mod = e.metaKey || e.ctrlKey;
    const k = e.key.toLowerCase();
    if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) planReading.redo(); else planReading.undo(); return; }
    if (mod && k === 'y') { e.preventDefault(); planReading.redo(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && planReading.selection.length && sheet) { e.preventDefault(); apply((r) => deleteItems(r, sheet.id, planReading.selection)); planReading.select([]); return; }
    if (mod || e.altKey) return;
    if (KEYS[k] && !confirmed) { tool = KEYS[k]!; calibrating = null; canvas?.cancel(); }
    else if (k === 'f') canvas?.fit();
  }
</script>

<svelte:window onkeydowncapture={onKey} />

{#if planReading.open}
  <div class="workspace" role="dialog" aria-modal="true" aria-label={t('planRead.title')} data-testid="plan-reading-workspace">
    <header>
      <div class="title">
        <strong>{t('planRead.title')}</strong>
        <span class="beta">{t('planRead.beta')}</span>
      </div>
      <ol class="steps" aria-label={t('planRead.steps')}>
        {#each ['load', 'review', 'levels', 'confirm'] as s, i (s)}
          <li class:done={step > i + 1} class:on={step === i + 1}><span class="n">{i + 1}</span>{t(`planRead.step.${s}`)}</li>
        {/each}
      </ol>
      <div class="end">
        {#if reading}
          <button type="button" class="pk-btn pk-btn-icon" title={t('planRead.undo')} aria-label={t('planRead.undo')} disabled={!planReading.canUndo || confirmed} onclick={() => planReading.undo()} data-testid="plan-undo">↶</button>
          <button type="button" class="pk-btn pk-btn-icon" title={t('planRead.redo')} aria-label={t('planRead.redo')} disabled={!planReading.canRedo || confirmed} onclick={() => planReading.redo()} data-testid="plan-redo">↷</button>
          {#if confirmed}
            <button type="button" class="pk-btn" onclick={() => planReading.apply(reopen(reading))} data-testid="plan-reopen">{t('planRead.reopen')}</button>
          {:else}
            <div class="confirm-wrap">
              <button type="button" class="pk-btn pk-btn-primary confirm" onclick={finish} data-testid="plan-confirm">{t('planRead.confirm')}</button>
            </div>
          {/if}
        {/if}
        <button type="button" class="pk-btn pk-btn-icon" aria-label={t('planRead.close')} title={t('planRead.close')} onclick={close} data-testid="plan-close">✕</button>
      </div>
    </header>

    {#if showBlockers && blocked.length && reading}
      <div class="notice warn" role="alert" data-testid="plan-blockers">
        <strong>{t('planRead.block.title')}</strong>
        <span class="blist">
          {#each blocked as b, i (i)}
            <button type="button" onclick={() => { if (b.key === 'planRead.block.alignCheck') { view = 'align'; alignSheet = b.sheetId ?? null; return; } if (b.sheetId) planReading.sheetId = b.sheetId; rightTab = b.key.includes('Level') || b.key.includes('noLevels') ? 'levels' : 'item'; }}>{t(b.key)}{b.sheetId ? ` (${reading.sheets.find((s) => s.id === b.sheetId)?.name ?? ''})` : ''}</button>
          {/each}
        </span>
        <button type="button" class="pk-btn pk-btn-icon" aria-label={t('planRead.close')} onclick={() => (showBlockers = false)}>×</button>
      </div>
    {/if}
    {#if waiting.length}
      <div class="notice" role="status">
        <span>{tp('planRead.waiting', { n: waiting.length })}</span>
        <span class="pk-row">
          <button type="button" class="pk-btn" onclick={() => (waiting = [])}>{t('planRead.keepReading')}</button>
          <button type="button" class="pk-btn pk-btn-primary" onclick={() => { files = waiting; waiting = []; planReading.clear(); planReading.open = true; }}>{t('planRead.newReading')}</button>
        </span>
      </div>
    {/if}
    {#if undecided.length && !confirmed}
      <div class="notice warn" role="status" data-testid="plan-roof-undecided">
        <span>{tp('planRead.stair.undecided', { n: undecided.length })}</span>
        <button type="button" class="pk-btn" onclick={() => { const u = undecided[0]!; planReading.sheetId = u.sheetId; planReading.select([u.regionId]); rightTab = 'item'; }} data-testid="plan-roof-undecided-show">{t('planRead.stair.undecidedShow')}</button>
      </div>
    {/if}
    {#if notice}
      <div class="notice" role="status"><span>{notice}</span><button type="button" class="pk-btn pk-btn-icon" aria-label={t('planRead.close')} onclick={() => (notice = null)}>×</button></div>
    {/if}
    {#if confirmed}
      <div class="notice ok" role="status">{tp('planRead.confirmedAt', { at: new Date(reading!.confirmedAt ?? '').toLocaleString(i18n.locale) })}</div>
    {/if}

    {#if !reading}
      <div class="scroll"><PlanLoad bind:files bind:brief bind:vectorOnly aiReady={aiTakesImages()} {progress} error={loadError} onRead={read} onCancel={() => abort?.abort()} /></div>
    {:else}
      <div class="body">
        <aside class="left">
          <PlanSidebar
            {reading}
            sheetId={planReading.sheetId}
            bind:layers
            onSheet={(id) => { planReading.sheetId = id; calibrating = null; }}
            onFlag={(sid, ids) => { planReading.sheetId = sid; planReading.select(ids); rightTab = 'item'; }}
            onResolve={(sid, fid) => apply((r) => resolveFlag(r, sid, fid))}
            onCadLayers={(sid, hidden) => apply((r) => setHiddenLayers(r, sid, hidden))}
            {view}
          />
          {#if !confirmed}
            <form class="ask" onsubmit={askAi} data-testid="plan-ask">
              <h3 class="pk-heading">{t('planRead.ask.title')}</h3>
              <textarea rows="2" bind:value={ask} maxlength="600" placeholder={t('planRead.ask.hint')} disabled={asking || !aiTakesImages()} onkeydown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}></textarea>
              <div class="pk-row pk-row-end">
                {#if !aiTakesImages()}<span class="pk-hint pk-grow">{t('planRead.ask.noAi')}</span>{/if}
                <button type="submit" class="pk-btn" disabled={asking || !ask.trim() || !aiTakesImages()} data-testid="plan-ask-send">{asking ? t('planRead.ask.working') : t('planRead.ask.send')}</button>
              </div>
              {#if answer}<p class={answer.tone === 'ok' ? 'pk-ok' : 'pk-warn'} role="status">{answer.text}</p>{/if}
            </form>
          {/if}
          <button type="button" class="pk-btn add-files" onclick={async () => { if (await askInApp(t('planRead.restartAsk'), { danger: true })) planReading.clear(); planReading.open = true; }}>{t('planRead.restart')}</button>
        </aside>

        <main class="stage">
          <div class="toolbar" role="toolbar" aria-label={t('planRead.tools')}>
            {#if view !== 'align'}
            {#each TOOL_GROUPS as g (g.key)}
              <div class="tool-group">
                <span class="pk-label">{t(`planRead.toolGroup.${g.key}`)}</span>
                <div class="pk-tabs tools">
                  {#each g.tools as tl (tl)}
                    <button type="button" class:on={tool === tl} disabled={confirmed && tl !== 'select'} title={t(`planRead.toolHint.${tl}`)} onclick={() => { tool = tl; calibrating = null; canvas?.cancel(); }} data-testid={`plan-tool-${tl}`}>{t(`planRead.tool.${tl}`)}</button>
                  {/each}
                </div>
              </div>
            {/each}
            <button type="button" class="pk-btn" disabled={confirmed} onclick={refindRooms} title={t('planRead.refindHint')}>{t('planRead.refind')}</button>
            {/if}
            <span class="pk-grow"></span>
            <div class="pk-tabs">
              {#each views as v (v)}
                <button type="button" class:on={view === v} class:warn={v === 'align' && blocked.some((b) => b.key === 'planRead.block.alignCheck')} onclick={() => (view = v as typeof view)} data-testid={`plan-view-${v}`}>{t(`planRead.view.${v}`)}</button>
              {/each}
            </div>
            {#if view !== 'align'}
            <label class="opacity" title={t('planRead.opacity')}>
              <span class="pk-label">{t('planRead.opacity')}</span>
              <input type="range" min="0.1" max="1" step="0.05" bind:value={opacity} disabled={view === 'reading'} />
            </label>
            <button type="button" class="pk-btn" onclick={() => canvas?.fit()} title="F">{t('planRead.fit')}</button>
            {/if}
          </div>
          <div class="canvas-wrap">
            {#if view === 'align' && reading}
              <PlanAlign
                {reading}
                bind:selected={alignSheet}
                {confirmed}
                onPlace={(id, place) => apply((r) => placeSheet(r, id, place))}
                onKeep={(id) => apply((r) => keepPlacement(r, id))}
                onAgain={(id) => apply((r) => placeAgain(r, id))}
              />
            {:else if sheet}
              <PlanCanvas
                bind:this={canvas}
                {sheet}
                selection={planReading.selection}
                {tool}
                {layers}
                {opacity}
                view={view === 'align' ? 'overlay' : view}
                onSelect={(ids) => { planReading.select(ids); if (ids.length) rightTab = 'item'; }}
                onMoveVertex={(id, index, to) => apply((r) => moveVertex(r, sheet.id, id, index, to))}
                onCreate={create}
                onCalibrate={(a, b) => { calibrating = [a, b]; tool = 'select'; rightTab = 'item'; }}
              />
            {/if}
          </div>
        </main>

        <aside class="right">
          <div class="pk-tabs">
            <button type="button" class:on={rightTab === 'item'} onclick={() => (rightTab = 'item')}>{t('planRead.tab.item')}</button>
            <button type="button" class:on={rightTab === 'levels'} onclick={() => (rightTab = 'levels')} data-testid="plan-tab-levels">{tp('planRead.tab.levels', { n: reading.levels.length })}</button>
          </div>
          {#if rightTab === 'levels'}
            <PlanLevels levels={reading.levels} sheets={reading.sheets} onChange={(lv) => apply((r) => setLevels(r, lv))} />
          {:else if sheet}
            <PlanInspector
              {sheet}
              floors={expandLevels(reading.levels).filter((f) => f.sheetId === sheet.id)}
              topStorey={expandLevels(reading.levels).at(-1)?.sheetId === sheet.id ? expandLevels(reading.levels).at(-1)!.name : null}
              roof={roofOf}
              selected={selectedItems}
              {calibrating}
              onChange={(id, ch) => apply((r) => updateItem(r, sheet.id, id, ch))}
              onDelete={(ids) => { apply((r) => deleteItems(r, sheet.id, ids)); planReading.select([]); }}
              onCalibrate={(d) => { if (calibrating) apply((r) => calibrate(r, sheet.id, calibrating![0], calibrating![1], d)); calibrating = null; }}
              onCancelCalibration={() => (calibrating = null)}
              onStartCalibration={() => { tool = 'calibrate'; canvas?.cancel(); }}
              onRole={(role) => apply((r) => setSheet(r, sheet.id, { role }))}
              onUnit={(unit) => apply((r) => setUnit(r, sheet.id, unit))}
            />
          {/if}
          <p class="pk-hint foot">{openFlags ? tp('planRead.footFlags', { n: openFlags }) : t('planRead.footReady')}</p>
        </aside>
      </div>
    {/if}
  </div>
{/if}

<style>
  .workspace { position: fixed; inset: 0; z-index: 910; display: flex; flex-direction: column; background: var(--st-bg); color: var(--st-text); }
  header { display: flex; align-items: center; gap: 1rem; padding: 0.45rem 0.75rem; border-bottom: 1px solid var(--st-hair); background: var(--st-surface); }
  .title { display: flex; align-items: baseline; gap: 0.45rem; font-size: 0.8rem; }
  .beta { font-size: 0.56rem; text-transform: uppercase; letter-spacing: 0.06em; color: var(--st-text-3); border: 1px solid var(--st-hair-strong); border-radius: 6px; padding: 0 0.3rem; }
  .steps { display: flex; gap: 0.15rem; list-style: none; margin: 0 auto; padding: 0; font-size: 0.68rem; color: var(--st-text-3); }
  .steps li { display: flex; align-items: center; gap: 0.3rem; padding: 0.15rem 0.55rem; border-radius: 10px; }
  .steps li.on { color: var(--st-text); background: var(--st-selected-bg); }
  .steps li.done { color: var(--st-text-2); }
  .steps .n { display: inline-grid; place-items: center; width: 15px; height: 15px; border-radius: 50%; border: 1px solid currentColor; font-size: 0.56rem; }
  .steps li.done .n { background: var(--st-ok); border-color: var(--st-ok); color: var(--st-surface); }
  .end { display: flex; align-items: center; gap: 0.3rem; }
  .confirm-wrap { position: relative; }
  .confirm { font-weight: 600; }
  .notice.warn { background: var(--st-warn-bg); color: var(--st-text); justify-content: flex-start; flex-wrap: wrap; }
  .notice.warn strong { color: var(--st-warn); font-weight: 600; }
  .blist { display: flex; flex-wrap: wrap; gap: 0.25rem 0.75rem; flex: 1; }
  .blist button { font: inherit; background: none; border: none; padding: 0; color: var(--st-text-2); cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }
  .blist button:hover { color: var(--st-text); }
  .notice { display: flex; align-items: center; justify-content: space-between; gap: 0.6rem; padding: 0.3rem 0.75rem; font-size: 0.7rem; color: var(--st-text-2); background: var(--st-surface-2); border-bottom: 1px solid var(--st-hair); }
  .notice.ok { color: var(--st-ok); }
  .scroll { flex: 1; overflow: auto; }
  .body { flex: 1; min-height: 0; display: grid; grid-template-columns: 250px 1fr 310px; }
  .left, .right { overflow: auto; padding: 0.7rem; background: var(--st-surface); display: flex; flex-direction: column; gap: 0.7rem; }
  .left { border-right: 1px solid var(--st-hair); }
  .right { border-left: 1px solid var(--st-hair); }
  .add-files { margin-top: auto; }
  .ask { display: flex; flex-direction: column; gap: 0.3rem; }
  .ask textarea { resize: vertical; font: inherit; font-size: 0.7rem; padding: 0.35rem 0.45rem; background: var(--st-surface-2); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); }
  .foot { margin-top: auto; }
  .stage { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
  .toolbar { display: flex; align-items: center; gap: 0.4rem; padding: 0.35rem 0.5rem; border-bottom: 1px solid var(--st-hair); flex-wrap: wrap; background: var(--st-surface); }
  .tools button { font-size: 0.66rem; }
  .tool-group { display: flex; flex-direction: column; gap: 0.15rem; }
  .opacity { display: flex; align-items: center; gap: 0.3rem; }
  .opacity input { width: 80px; }
  .canvas-wrap { position: relative; flex: 1; min-height: 0; }
  .pk-tabs button.warn:not(.on) { box-shadow: inset 0 -2px 0 var(--st-warn); }
  @media (max-width: 900px) {
    .body { grid-template-columns: 1fr; grid-template-rows: auto 1fr auto; }
    .left, .right { max-height: 32vh; border: none; }
    .steps { display: none; }
  }
</style>
