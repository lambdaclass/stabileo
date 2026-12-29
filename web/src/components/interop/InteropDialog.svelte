<script lang="ts">
  import { t, tp } from '../../lib/i18n';
  import { modelStore, uiStore } from '../../lib/store';
  import ExportDialog from '../export/ExportDialog.svelte';
  import { FORMATS, type InteropFormat } from '../../lib/interop/formats';
  import { groupFindings, type ExchangeReport, type FindingLevel } from '../../lib/interop/report';
  import { findingText } from '../../lib/interop/finding-text';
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
  let read = $state<ReadOutcome | null>(null);
  let written = $state<ExchangeReport | null>(null);
  let error = $state('');
  let diff = $state.raw<ModelDiff | null>(null);
  let accepted = $state(new Set<string>());

  $effect(() => {
    if (!open) { read = null; written = null; error = ''; fileName = ''; diff = null; }
  });

  const target = () => ({ program: format.id, document: read?.model.source?.file ?? fileName });

  const groups = $derived(groupFindings((read?.report ?? written)?.findings ?? []));
  const blocked = $derived(groups.some((g) => g.level === 'blocking'));
  const LEVELS: FindingLevel[] = ['blocking', 'skipped', 'approximated'];

  async function pick(e: Event) {
    const el = e.target as HTMLInputElement;
    const file = el.files?.[0];
    el.value = '';
    if (!file) return;
    busy = true; error = ''; read = null; fileName = file.name;
    try {
      const { readInteropFile } = await import('../../lib/interop/apply');
      read = await readInteropFile(format, file);
      diff = null;
      if (findLink(modelStore.model, format.id, read.model.source?.file ?? file.name)) {
        const { diffWithModel } = await import('../../lib/interop/update');
        diff = diffWithModel(read.model, target()).diff;
        accepted = new Set(diff.changes.map((c) => c.key));
      }
    } catch (err) {
      error = tp('interop.failed', { error: err instanceof Error ? err.message : String(err) });
    } finally {
      busy = false;
    }
  }

  async function install() {
    if (!read) return;
    const { installLinked } = await import('../../lib/interop/update');
    const loaded = installLinked(read.model, target());
    uiStore.toast(tp('interop.loaded', { format: format.label, n: loaded.nodes, e: loaded.elements }) + (loaded.unplacedAreas ? ` ${tp('interop.unplacedAreas', { n: loaded.unplacedAreas })}` : ''), groups.length || loaded.unplacedAreas ? 'info' : 'success');
    open = false;
    for (const ms of [200, 600]) setTimeout(() => window.dispatchEvent(new Event('stabileo-zoom-to-fit')), ms);
  }

  async function update() {
    if (!read || !diff) return;
    const { applyChanges } = await import('../../lib/interop/update');
    const out = applyChanges(read.model, diff, accepted, target());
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
        <button type="button" role="radio" aria-checked={f.id === format.id} class:on={f.id === format.id} onclick={() => { chosen = f.id; read = null; }} data-testid={`interop-format-${f.id}`}>
          <strong>{f.label}</strong><span>{f.extensions.join(' ')}</span>{#if f.programs}<small>{f.programs}</small>{/if}
        </button>
      {/each}
    </div>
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

  {#if busy}<p class="ix-note" role="status">{t('interop.working')}</p>{/if}
  {#if error}<p class="ix-error" role="alert" data-testid="interop-error">{error}</p>{/if}

  {#if read || written}
    {@const report = (read?.report ?? written)!}
    <p class="ix-counts" data-testid="interop-counts">{counts(report.counts)}</p>
    {#if read && diff}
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
        <button type="button" class="primary" onclick={update} disabled={accepted.size === 0 || blocked || busy} title={t('interop.updateTip')} data-testid="interop-update">{tp('interop.diff.apply', { n: accepted.size })}</button>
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
