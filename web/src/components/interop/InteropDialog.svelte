<script lang="ts">
  import { t, tp } from '../../lib/i18n';
  import { modelStore, uiStore } from '../../lib/store';
  import ExportDialog from '../export/ExportDialog.svelte';
  import { FORMATS, type InteropFormat } from '../../lib/interop/formats';
  import { groupFindings, type ExchangeReport, type FindingLevel } from '../../lib/interop/report';
  import { findingText } from '../../lib/interop/finding-text';
  import type { LayerChoice, LayerMapping } from '../../lib/interop/rhino/read';
  import type { ReadOutcome } from '../../lib/interop/apply';
  import type { ModelDiff } from '../../lib/interop/diff';
  import { findLink } from '../../lib/interop/link';
  import DiffList from './DiffList.svelte';

  let { open = $bindable(false), mode }: { open: boolean; mode: 'import' | 'export' } = $props();

  const formats = $derived(FORMATS.filter((f) => (mode === 'import' ? f.read : f.write)));
  let chosen = $state<InteropFormat['id']>('staad');
  const format = $derived(formats.find((f) => f.id === chosen) ?? formats[0]!);
  let input = $state<HTMLInputElement | undefined>(undefined);
  let busy = $state(false);
  let fileName = $state('');
  let read = $state.raw<ReadOutcome | null>(null);
  let mapping = $state.raw<LayerMapping | undefined>();
  let rows = $state<LayerChoice[]>([]);
  let meshSize = $state<number>();
  let request = 0;
  let written = $state<ExchangeReport | null>(null);
  let error = $state('');
  let diff = $state.raw<ModelDiff | null>(null);
  let accepted = $state(new Set<string>());

  $effect(() => {
    if (!open) { reset(); written = null; }
  });

  const target = (outcome: ReadOutcome) => ({ program: format.id, document: outcome.model.source?.file ?? fileName });

  const groups = $derived(groupFindings((read?.report ?? written)?.findings ?? []));
  const blocked = $derived(groups.some((g) => g.level === 'blocking'));
  const LEVELS: FindingLevel[] = ['blocking', 'skipped', 'approximated'];

  function reset() {
    request++;
    busy = false; read = null; mapping = undefined; rows = []; error = ''; fileName = ''; diff = null;
  }

  async function preview(outcome: ReadOutcome, id: number) {
    if (request !== id) return;
    if (outcome.mapping) {
      mapping = outcome.mapping;
      rows = outcome.mapping.rows;
      meshSize = outcome.mapping.meshSize;
    }
    if (!outcome.report.findings.some(f => f.level === 'blocking') && findLink(modelStore.model, format.id, outcome.model.source?.file ?? fileName)) {
      const { diffWithModel } = await import('../../lib/interop/update');
      if (request !== id) return;
      diff = diffWithModel(outcome.model, target(outcome)).diff;
      accepted = new Set(diff.changes.map(c => c.key));
    }
    read = outcome;
  }

  async function pick(e: Event) {
    const el = e.target as HTMLInputElement;
    const file = el.files?.[0];
    el.value = '';
    if (!file) return;
    reset();
    busy = true; fileName = file.name;
    const id = request, selected = format;
    try {
      const { readInteropFile } = await import('../../lib/interop/apply');
      await preview(await readInteropFile(selected, file), id);
    } catch (err) {
      if (request === id) error = tp('interop.failed', { error: err instanceof Error ? err.message : String(err) });
    } finally {
      if (request === id) busy = false;
    }
  }

  async function reviewLayers(e: SubmitEvent) {
    e.preventDefault();
    if (!mapping || busy) return;
    const id = request;
    busy = true; error = ''; read = null; diff = null;
    try {
      const { prepareRead } = await import('../../lib/interop/apply');
      if (request === id) await preview(prepareRead(mapping.resolve(rows, meshSize)), id);
    } catch (err) {
      if (request === id) error = tp('interop.failed', { error: err instanceof Error ? err.message : String(err) });
    } finally {
      if (request === id) busy = false;
    }
  }

  async function install() {
    if (!read || blocked || busy) return;
    const { installLinked } = await import('../../lib/interop/update');
    const loaded = installLinked(read.model, target(read));
    uiStore.toast(tp('interop.loaded', { format: format.label, n: loaded.nodes, e: loaded.elements }) + (loaded.unplacedAreas ? ` ${tp('interop.unplacedAreas', { n: loaded.unplacedAreas })}` : ''), groups.length || loaded.unplacedAreas ? 'info' : 'success');
    open = false;
    for (const ms of [200, 600]) setTimeout(() => window.dispatchEvent(new Event('stabileo-zoom-to-fit')), ms);
  }

  async function update() {
    if (!read || !diff || blocked || busy) return;
    const { applyChanges } = await import('../../lib/interop/update');
    const out = applyChanges(read.model, diff, accepted, target(read));
    const notes = [out.skipped.length ? tp('interop.diff.skipped', { n: out.skipped.length }) : '', out.unplacedAreas ? tp('interop.unplacedAreas', { n: out.unplacedAreas }) : ''].filter(Boolean);
    uiStore.toast([tp('interop.diff.applied', { n: out.applied }), ...notes].join(' '), notes.length ? 'info' : 'success');
    open = false;
  }

  async function exportTo(f: InteropFormat) {
    busy = true; error = ''; written = null; chosen = f.id;
    try {
      const { exportInterop } = await import('../../lib/interop/apply');
      written = await exportInterop(f);
      uiStore.toast(tp('interop.exported', { format: f.label }), written.findings.length ? 'info' : 'success');
    } catch (err) {
      error = tp('interop.failed', { error: err instanceof Error ? err.message : String(err) });
    } finally {
      busy = false;
    }
  }

  const counts = (c: ExchangeReport['counts']) => tp('interop.counts', { ...c });
</script>

<ExportDialog bind:open width={620} emptyNote={mode === 'export'} title={t(mode === 'import' ? 'interop.importTitle' : 'interop.exportTitle')} testid="interop-dialog">
  <p class="ix-intro">{t(mode === 'import' ? 'interop.importIntro' : 'interop.exportIntro')}</p>

  {#if mode === 'import'}
    <div class="ix-formats" role="radiogroup" aria-label={t('interop.program')}>
      {#each formats as f (f.id)}
        <button type="button" role="radio" aria-checked={f.id === format.id} class:on={f.id === format.id} onclick={() => { reset(); chosen = f.id; }} data-testid={`interop-format-${f.id}`}>
          <strong>{f.label}</strong><span>{f.extensions.join(' ')}</span>{#if f.programs}<small>{f.programs}</small>{/if}
        </button>
      {/each}
    </div>
    {#if format.id === 'rhino'}
      <p class="ix-note">{t('interop.rhinoHelp')}</p>
      <details class="ix-note">
        <summary>Rhino · Grasshopper · User Text</summary>
        <code>stabileo.profile=IPE 300 · stabileo.material=S355 · stabileo.kind=frame · stabileo.roll=0</code> (°)<br />
        <code>stabileo.material=H-30 · stabileo.thicknessM=0.18</code><br />
        <code>stabileo.support=fixed · stabileo.case=L · stabileo.kN=[0,0,-10]</code>
      </details>
    {/if}
    <input bind:this={input} type="file" accept={format.extensions.join(',')} onchange={pick} hidden data-testid="interop-file" />
    <div class="ix-row">
      <button type="button" class="ix-choose" onclick={() => input?.click()} disabled={busy} data-testid="interop-choose">{t('interop.chooseFile')}</button>
      {#if fileName}<span class="ix-file">{fileName}</span>{/if}
    </div>
  {:else}
    <div class="ix-formats">
      {#each formats as f (f.id)}
        <button type="button" onclick={() => exportTo(f)} disabled={busy} data-testid={`interop-export-${f.id}`}>
          <strong>{f.label}</strong><span>{f.extensions.join(' ')}</span>{#if f.programs}<small>{f.programs}</small>{/if}
        </button>
      {/each}
    </div>
  {/if}

  {#if mapping}
    <form class="ix-layers" onsubmit={reviewLayers} oninput={() => { read = null; diff = null; }}>
      <fieldset disabled={busy}>
        <legend>{t(mapping.meshSize === undefined ? 'interop.f.rhinoLayers' : 'interop.f.rhinoSurface')}</legend>
        {#if mapping.meshSize !== undefined}
          <label>{t('building.meshSize')}<input type="number" step="any" min="0" bind:value={meshSize} data-testid="rhino-mesh-size" required /></label>
        {/if}
        {#each rows as row (row.surface + ':' + row.layer)}
          <div class="ix-layer">
            <strong>{row.layer} · {t(row.surface ? 'view.cat.shells' : 'view.cat.members')} × {row.count}</strong>
            {#if !row.tagged}
              <label><input type="checkbox" bind:checked={row.ignore} /> {t('cad.role.ignore')}</label>
            {/if}
            {#if row.thickness !== undefined}
              <label>{t('pro.thickness')}<input type="text" inputmode="decimal" placeholder="0.18" bind:value={row.thickness} disabled={row.ignore} required /></label>
            {/if}
            {#if row.profile !== undefined}
              <label>{t('pro.steelProfile')}<input type="text" placeholder="IPE 300" bind:value={row.profile} disabled={row.ignore} required /></label>
            {/if}
            {#if row.material !== undefined}
              <label>{t('pro.material')}<input type="text" placeholder={row.surface ? 'H-30' : 'S355'} bind:value={row.material} disabled={row.ignore} required /></label>
            {/if}
          </div>
        {/each}
        <button class="ix-choose" type="submit" data-testid="rhino-review">{t('design.batch.preview')}</button>
      </fieldset>
    </form>
  {/if}
  {#if busy}<p class="ix-note" role="status">{t('interop.working')}</p>{/if}
  {#if error}<p class="ix-error" role="alert" data-testid="interop-error">{error}</p>{/if}

  {#if (read && !read.mapping) || written}
    {#if read?.model.source?.format === 'rhino'}
      <span class="ix-note">{t('wb.cover.units')} · {read.model.source.units}</span>
    {/if}
    {@const report = (read?.report ?? written)!}
    <p class="ix-counts" data-testid="interop-counts">{counts(report.counts)}</p>
    {#if diff?.replaceMesh}
      <p class="ix-note" role="alert" data-testid="rhino-replace-mesh">{t('interop.rhinoRemesh')}</p>
    {:else if read && diff}
      <p class="ix-note" data-testid="interop-linked">{tp('interop.linkedFile', { file: fileName })}</p>
      {#if diff.changes.length}<DiffList {diff} incoming={read.model} bind:accepted />{:else}<p class="ix-ok" data-testid="interop-diff-none">{t('interop.diff.none')}</p>{/if}
    {/if}
    {#if groups.length === 0}
      <p class="ix-ok" data-testid="interop-clean">{t(read ? 'interop.allRead' : 'interop.allWritten')}</p>
    {:else}
      {#each LEVELS as level}
        {@const items = groups.filter((g) => g.level === level)}
        {#if items.length}
          <section class={`ix-level ix-${level}`} data-testid={`interop-level-${level}`}>
            <h4>{t(`interop.level.${level}`)} · {items.reduce((n, g) => n + g.count, 0)}</h4>
            <ul>
              {#each items.slice(0, 40) as g}
                <li>
                  <span>{findingText(g)}</span>
                  {#if g.places.length}<em>{tp(`interop.at.${g.atKind ?? 'line'}`, { list: g.places.slice(0, 12).join(', ') + (g.places.length > 12 ? ' …' : '') })}</em>{/if}
                  {#if g.source && g.count === 1}<code>{g.source}</code>{/if}
                </li>
              {/each}
            </ul>
          </section>
        {/if}
      {/each}
    {/if}
  {/if}

  {#snippet actions()}
    <button type="button" onclick={() => (open = false)}>{t(mode === 'import' ? 'calcReport.cancel' : 'ribbon.close')}</button>
    {#if mode === 'import'}
      {#if diff?.changes.length}
        <button type="button" onclick={install} disabled={!read || blocked || busy} title={t('interop.replaceTip')} data-testid="interop-open">{t('interop.replace')}</button>
        {#if !diff.replaceMesh}
          <button type="button" class="primary" onclick={update} disabled={accepted.size === 0 || blocked || busy} title={t('interop.updateTip')} data-testid="interop-update">{tp('interop.diff.apply', { n: accepted.size })}</button>
        {/if}
      {:else}
        <button type="button" class="primary" onclick={install} disabled={!read || blocked || busy} title={blocked ? t('interop.blockedTip') : t('interop.replaceTip')} data-testid="interop-open">{t('interop.open')}</button>
      {/if}
    {/if}
  {/snippet}
</ExportDialog>

<style>
  .ix-intro { margin: 0; font-size: 0.78rem; color: var(--st-text-2); }
  .ix-formats { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 8px; }
  .ix-formats button { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 8px 10px; text-align: left; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); background: var(--st-surface-2); color: var(--st-text); cursor: pointer; }
  .ix-formats button.on { border-color: var(--st-accent); box-shadow: inset 0 0 0 1px var(--st-accent); }
  .ix-formats button span { font-size: 0.72rem; color: var(--st-text-3); }
  .ix-formats button small { font-size: 0.68rem; color: var(--st-text-3); line-height: 1.3; }
  .ix-layers fieldset { border: 0; margin: 0; padding: 0; font-size: 0.78rem; }
  .ix-layer { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin: 0.5rem 0; }
  .ix-layer strong { flex: 1; overflow-wrap: anywhere; }
  .ix-layers input:not([type=checkbox]) { width: 7rem; margin-left: 0.25rem; }
  .ix-row { display: flex; align-items: center; gap: 10px; }
  .ix-choose { padding: 6px 12px; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); background: var(--st-surface-2); color: var(--st-text); cursor: pointer; }
  .ix-choose:hover:not(:disabled) { border-color: var(--st-accent); }
  .ix-file { font-size: 0.76rem; color: var(--st-text-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ix-note, .ix-counts, .ix-ok { margin: 0; font-size: 0.78rem; color: var(--st-text-2); }
  .ix-ok { color: var(--st-ok, var(--st-text-2)); }
  .ix-error { margin: 0; font-size: 0.78rem; color: var(--st-error, var(--st-warn)); }
  .ix-level { border-top: 1px solid var(--st-hair); padding-top: 6px; }
  .ix-level h4 { margin: 0 0 4px; font-size: 0.74rem; font-weight: 600; }
  .ix-blocking h4 { color: var(--st-error, var(--st-warn)); }
  .ix-skipped h4 { color: var(--st-warn); }
  .ix-approximated h4 { color: var(--st-text-2); }
  .ix-level ul { margin: 0; padding-left: 16px; display: flex; flex-direction: column; gap: 4px; }
  .ix-level li { font-size: 0.76rem; color: var(--st-text); }
  .ix-level li em { display: block; font-style: normal; color: var(--st-text-3); font-size: 0.72rem; }
  .ix-level li code { display: block; font-size: 0.7rem; color: var(--st-text-3); white-space: pre-wrap; word-break: break-all; }
</style>
