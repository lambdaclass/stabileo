<script lang="ts">
  import { t, tp } from '../../lib/i18n';
  import { planFileKind, type IngestProgress } from '../../lib/plan-reading/ingest';

  let {
    files = $bindable(),
    brief = $bindable(),
    aiReady,
    progress,
    error,
    onRead,
    onCancel,
  }: {
    files: File[];
    brief: string;
    aiReady: boolean;
    progress: IngestProgress | null;
    error: string | null;
    onRead: () => void;
    onCancel: () => void;
  } = $props();

  let over = $state(false);
  let picker = $state<HTMLInputElement>();
  let refused = $state<string[]>([]);

  function take(list: FileList | File[] | null | undefined) {
    const all = [...(list ?? [])];
    const ok = all.filter((f) => planFileKind(f));
    refused = all.filter((f) => !planFileKind(f)).map((f) => f.name);
    const names = new Set(files.map((f) => f.name));
    files = [...files, ...ok.filter((f) => !names.has(f.name))].slice(0, 8);
  }

  const needsAi = $derived(files.some((f) => planFileKind(f) !== 'dxf'));
  const kb = (n: number) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} kB`);
</script>

<div class="load" data-testid="plan-load">
  <div class="intro">
    <h2>{t('planRead.load.title')}</h2>
    <p>{t('planRead.load.lead')}</p>
  </div>

  <button
    type="button"
    class="drop"
    class:over
    disabled={!!progress}
    onclick={() => picker?.click()}
    ondragover={(e) => { e.preventDefault(); over = true; }}
    ondragleave={() => (over = false)}
    ondrop={(e) => { e.preventDefault(); over = false; take(e.dataTransfer?.files); }}
  >
    <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M4 4h10l6 6v10H4z M14 4v6h6 M8 14h8 M8 17h5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" /></svg>
    <strong>{t('planRead.load.drop')}</strong>
    <span>{t('planRead.load.kinds')}</span>
  </button>
  <input bind:this={picker} type="file" multiple accept=".dxf,.pdf,image/png,image/jpeg,image/webp" hidden onchange={(e) => { take(e.currentTarget.files); e.currentTarget.value = ''; }} data-testid="plan-load-input" />

  {#if refused.length}<p class="pk-warn">{tp('planRead.load.refused', { names: refused.join(', ') })}</p>{/if}

  {#if files.length}
    <ul class="files">
      {#each files as f (f.name)}
        <li>
          <span class="kind">{planFileKind(f)?.toUpperCase()}</span>
          <span class="name">{f.name}</span>
          <span class="size">{kb(f.size)}</span>
          {#if !progress}<button type="button" class="pk-btn pk-btn-icon" aria-label={t('planRead.load.remove')} onclick={() => (files = files.filter((x) => x !== f))}>×</button>{/if}
        </li>
      {/each}
    </ul>
  {/if}

  <label class="brief">
    <span class="pk-label">{t('planRead.load.brief')}</span>
    <textarea rows="2" bind:value={brief} maxlength="1200" placeholder={t('planRead.load.briefHint')} disabled={!!progress}></textarea>
  </label>

  {#if needsAi && !aiReady}<p class="pk-warn">{t('planRead.load.noAi')}</p>{/if}
  {#if error}<p class="pk-warn" role="alert">{error}</p>{/if}

  <div class="actions">
    {#if progress}
      <div class="progress" role="status" data-testid="plan-load-progress">
        <span class="spinner" aria-hidden="true"></span>
        <span>{tp('planRead.load.reading', { done: Math.min(progress.done + 1, progress.total), total: progress.total, sheet: progress.sheet })}</span>
      </div>
      <button type="button" class="pk-btn" onclick={onCancel}>{t('planRead.load.cancel')}</button>
    {:else}
      <p class="pk-hint">{needsAi ? t('planRead.load.costAi') : t('planRead.load.costFree')}</p>
      <button type="button" class="pk-btn pk-btn-primary" disabled={!files.length} onclick={onRead} data-testid="plan-load-read">{t('planRead.load.read')}</button>
    {/if}
  </div>
</div>

<style>
  .load { max-width: 560px; margin: 0 auto; padding: 2.5rem 1.25rem; display: flex; flex-direction: column; gap: 0.9rem; }
  .intro h2 { margin: 0 0 0.3rem; font-size: 1rem; font-weight: 600; color: var(--st-text); }
  .intro p { margin: 0; font-size: 0.74rem; line-height: 1.5; color: var(--st-text-2); }
  .drop { display: flex; flex-direction: column; align-items: center; gap: 0.35rem; padding: 1.8rem 1rem; border: 1.5px dashed var(--st-hair-strong); border-radius: var(--st-radius-lg); background: var(--st-surface); color: var(--st-text-2); cursor: pointer; font: inherit; }
  .drop:hover:not(:disabled), .drop.over { border-color: var(--st-accent); color: var(--st-text); background: var(--st-selected-bg); }
  .drop strong { font-size: 0.8rem; font-weight: 600; }
  .drop span { font-size: 0.66rem; color: var(--st-text-3); }
  .files { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 3px; }
  .files li { display: flex; align-items: center; gap: 0.5rem; padding: 0.3rem 0.5rem; background: var(--st-surface); border: 1px solid var(--st-hair); border-radius: var(--st-radius); font-size: 0.72rem; }
  .kind { font-family: var(--st-mono); font-size: 0.6rem; color: var(--st-text-3); min-width: 2.6rem; }
  .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--st-text); }
  .size { color: var(--st-text-3); font-size: 0.64rem; }
  .brief { display: flex; flex-direction: column; gap: 0.25rem; }
  .brief textarea { resize: vertical; font: inherit; font-size: 0.74rem; padding: 0.45rem 0.55rem; background: var(--st-surface); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); }
  .actions { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; }
  .actions .pk-hint { flex: 1; }
  .progress { display: flex; align-items: center; gap: 0.5rem; font-size: 0.72rem; color: var(--st-text-2); flex: 1; min-width: 0; }
  .spinner { width: 14px; height: 14px; border: 2px solid var(--st-hair-strong); border-top-color: var(--st-accent); border-radius: 50%; animation: spin 0.8s linear infinite; flex: none; }
  @keyframes spin { to { transform: rotate(360deg); } }
</style>
