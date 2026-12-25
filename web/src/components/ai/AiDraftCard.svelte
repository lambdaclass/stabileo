<script lang="ts">
  import { tick } from 'svelte';
  import { t, tp } from '../../lib/i18n';
  import { uiStore } from '../../lib/store';
  import type { Assumption, EditableField } from '../../lib/ai/assumptions';
  import type { DraftFinding } from '../../lib/ai/draft-check';
  import { findingLine } from '../../lib/ai/feedback';

  let {
    assumptions = [],
    findings,
    trust = '',
    pending = false,
    editable = false,
    onRedraft,
    onEditing,
    onAskFix,
    fate,
  }: {
    assumptions?: Assumption[];
    findings?: DraftFinding[];
    trust?: string;
    pending?: boolean;
    editable?: boolean;
    onRedraft?: (edits: Partial<Record<EditableField, number>>) => void;
    onEditing?: (editing: boolean) => void;
    /** Sends the findings to the AI as a correction of this draft. */
    onAskFix?: (checks: string[]) => void;
    /** What became of a draft that is no longer pending. */
    fate?: 'applied' | 'discarded' | 'replaced';
  } = $props();

  let editingRequested = $state(false);
  let form = $state<HTMLFormElement>();
  const editing = $derived(editingRequested && pending);
  $effect(() => onEditing?.(editing));
  let values = $state<Partial<Record<EditableField, number>>>({});
  let original: Partial<Record<EditableField, number>> = {};
  const round = (v: number) => Math.round(v * 1000) / 1000;

  function startEditing() {
    original = Object.fromEntries(assumptions.flatMap((a) => a.edit ?? []).map((e) => [e.field, round(e.value)]));
    values = { ...original };
    editingRequested = true;
    void tick().then(() => form?.querySelector('input')?.select());
  }

  function redraft(e?: SubmitEvent) {
    e?.preventDefault();
    editingRequested = false;
    const changed = Object.entries($state.snapshot(values)).filter(([k, v]) => typeof v === 'number' && v !== original[k as EditableField]);
    if (changed.length) onRedraft?.(Object.fromEntries(changed));
  }

  function cancelOnEscape(e: KeyboardEvent) {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    editingRequested = false;
  }

  const chosenByAi = $derived(assumptions.filter((a) => a.source === 'assistant').length);

  const toFix = $derived((findings ?? []).filter((f) => f.severity !== 'info'));
  const notes = $derived((findings ?? []).filter((f) => f.severity === 'info'));

  function show(f: DraftFinding) {
    uiStore.setSelection(new Set(f.nodeIds), new Set(f.elementIds));
  }
</script>

{#snippet body()}
  {#if assumptions.length}
    <div class="block">
      <div class="block-head">
        <span class="block-title">{t('ai.draft.assumptions')}</span>
        {#if pending && editable && !editing}
          <button class="link-btn" onclick={startEditing} data-testid="ai-draft-edit">{t('ai.draft.edit')}</button>
        {/if}
      </div>
      <form class="assumptions-form" bind:this={form} onsubmit={redraft}>
      <dl class="assumptions">
        {#each assumptions as a (a.key)}
          <div class="row" data-testid="ai-assumption-{a.key}">
            <dt>{a.label}</dt>
            <dd>
              {#if editing && a.edit}
                <span class="inputs">
                  {#each a.edit as e, i (e.field)}
                    {#if e.label}
                      <label class="named"><span>{e.label}</span><input type="number" step="any" min="0" bind:value={values[e.field]} onkeydown={cancelOnEscape} data-testid="ai-edit-{e.field}" /><span class="unit">{e.unit}</span></label>
                    {:else}
                      {#if i > 0}<span class="times">×</span>{/if}
                      <input type="number" step="any" min="0" bind:value={values[e.field]} onkeydown={cancelOnEscape} aria-label="{a.label} {e.unit}" data-testid="ai-edit-{e.field}" />
                    {/if}
                  {/each}
                  {#if !a.edit[0]!.label}<span class="unit">{a.edit[0]!.unit}</span>{/if}
                </span>
              {:else}
                <span class="value">{a.value}</span>
                <span class="src src-{a.source}">{t(`ai.src.${a.source}`)}</span>
              {/if}
            </dd>
          </div>
        {/each}
      </dl>
      {#if editing}
        <div class="edit-actions">
          <button type="submit" class="update-btn" data-testid="ai-draft-update">{t('ai.draft.update')}</button>
          <button type="button" class="link-btn" onclick={() => (editingRequested = false)}>{t('app.cancel')}</button>
        </div>
        <p class="hint">{t('ai.draft.editHint')}</p>
      {/if}
      </form>
    </div>
  {/if}

  {#if findings}
    <div class="block" data-testid="ai-draft-check">
      <span class="block-title">{t('ai.check.title')}</span>
      {#if toFix.length === 0}
        <p class="check-clean">✓ {t('ai.check.clean')}</p>
      {:else}
        <p class="check-count">{tp('ai.check.count', { n: toFix.reduce((n, f) => n + f.count, 0) })}</p>
        <ul class="findings">
          {#each toFix as f, i (i)}
            <li class="finding sev-{f.severity}">
              <span class="finding-text">{f.text}{f.count > 1 ? ` (×${f.count})` : ''}</span>
              {#if f.elementIds.length || f.nodeIds.length}
                <button class="link-btn" onclick={() => show(f)}>{t('ai.check.show')}</button>
              {/if}
            </li>
          {/each}
        </ul>
        {#if pending && onAskFix && !editing}
          <button type="button" class="ask-fix-btn" onclick={() => onAskFix(toFix.map(findingLine))} data-testid="ai-draft-ask-fix">{t('ai.check.askFix')}</button>
        {/if}
      {/if}
      {#each notes as note, i (i)}
        <p class="hint" data-testid="ai-draft-check-note">{note.text}</p>
      {/each}
    </div>
  {/if}

  {#if trust}
    <p class="trust" data-testid="ai-draft-trust">{trust}</p>
    {#if pending}<p class="hint">{t('ai.trust.note')}</p>{/if}
  {/if}
{/snippet}

{#if pending}
  <div class="draft-card pending" data-testid="ai-draft-card">
    <p class="draft-title">{t('ai.draft.title')}</p>
    {@render body()}
  </div>
{:else}
  <details class="draft-card applied" class:set-aside={fate === 'discarded' || fate === 'replaced'} data-testid="ai-draft-card">
    <summary>
      {#if fate}<span class="fate fate-{fate}" data-testid="ai-draft-fate">{t(`ai.draft.fate.${fate}`)}</span>{/if}
      <span>{t('ai.draft.assumptions')}</span>
      {#if chosenByAi}<span class="src src-assistant">{tp('ai.draft.aiCount', { n: chosenByAi })}</span>{/if}
    </summary>
    {@render body()}
  </details>
{/if}

<style>
  .draft-card {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    margin-top: 0.3rem;
    padding: 0.55rem 0.65rem;
    border: 1px solid var(--st-hair);
    border-radius: 6px;
    background: var(--st-surface-2);
    font-size: 0.7rem;
    color: var(--st-text);
  }
  .draft-card.pending { border-color: var(--st-hair-strong); }
  .draft-card.applied { background: none; padding: 0.35rem 0.55rem; gap: 0; }
  .draft-card.applied[open] { gap: 0.45rem; background: var(--st-surface-2); }
  .draft-card.applied summary { display: flex; align-items: center; gap: 0.45rem; cursor: pointer; color: var(--st-text-2); font-size: 0.66rem; list-style: none; }
  .draft-card.applied summary::-webkit-details-marker { display: none; }
  .draft-card.applied summary::before { content: '▸'; color: var(--st-text-3); font-size: 0.6rem; }
  .draft-card.applied[open] summary::before { content: '▾'; }
  .fate { font-weight: 600; color: var(--st-text-2); }
  .fate-applied { color: var(--st-ok); }
  .draft-card.set-aside summary { color: var(--st-text-3); }
  .draft-card.set-aside .fate { text-decoration: none; color: var(--st-text-3); }
  .draft-title { margin: 0; font-weight: 600; color: var(--st-text); }
  .block { display: flex; flex-direction: column; gap: 0.25rem; }
  .block-head { display: flex; align-items: baseline; justify-content: space-between; gap: 0.5rem; }
  .block-title { font-size: 0.6rem; text-transform: uppercase; letter-spacing: 0.06em; color: var(--st-text-3); }
  .assumptions-form { display: contents; }
  .assumptions { margin: 0; display: flex; flex-direction: column; gap: 0.15rem; }
  .row { display: grid; grid-template-columns: minmax(0, 40%) 1fr; gap: 0.5rem; align-items: baseline; }
  dt { color: var(--st-text-2); }
  dd { margin: 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.35rem; }
  .value { font-variant-numeric: tabular-nums; }
  .src { font-size: 0.58rem; padding: 0.05rem 0.4rem; border-radius: 8px; white-space: nowrap; }
  .src-message { background: var(--st-surface-3); color: var(--st-text-2); }
  .src-assistant { background: var(--st-warn-bg); color: var(--st-warn); }
  .src-app { color: var(--st-text-3); padding-left: 0; padding-right: 0; }
  .inputs { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 0.25rem; }
  .named { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 0.25rem; }
  .inputs input { width: 4.2rem; padding: 0.15rem 0.3rem; font: inherit; background: var(--st-surface); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 4px; }
  .times, .unit { color: var(--st-text-3); }
  .edit-actions { display: flex; gap: 0.5rem; align-items: center; margin-top: 0.2rem; }
  .update-btn { padding: 0.25rem 0.6rem; font: inherit; font-weight: 600; border-radius: 5px; border: 1px solid var(--st-accent); background: var(--st-accent-fill); color: var(--st-text-on-accent); cursor: pointer; min-height: 28px; }
  .link-btn { background: none; border: none; padding: 0; font: inherit; color: var(--st-interactive); cursor: pointer; }
  .link-btn:hover { text-decoration: underline; }
  .hint { margin: 0; font-size: 0.6rem; color: var(--st-text-3); }
  .check-clean { margin: 0; color: var(--st-ok); }
  .check-count { margin: 0; font-weight: 600; }
  .findings { margin: 0; padding-left: 1rem; display: flex; flex-direction: column; gap: 0.2rem; }
  .finding { line-height: 1.35; }
  .finding.sev-error .finding-text { color: var(--st-danger); }
  .finding.sev-warning .finding-text { color: var(--st-warn); }
  .finding .link-btn { margin-left: 0.35rem; }
  .ask-fix-btn { align-self: flex-start; margin-top: 0.15rem; padding: 0.2rem 0.55rem; font: inherit; border-radius: 5px; border: 1px solid var(--st-hair-strong); background: none; color: var(--st-text-2); cursor: pointer; min-height: 26px; }
  .ask-fix-btn:hover { color: var(--st-text); border-color: var(--st-interactive); }
  .trust { margin: 0; font-size: 0.6rem; color: var(--st-text-3); font-variant-numeric: tabular-nums; }
  @media (pointer: coarse) {
    .update-btn, .link-btn, .ask-fix-btn { min-height: 44px; }
  }
  @media (max-width: 767px) {
    .link-btn { min-height: 36px; padding: 0 0.3rem; }
    .block-head { align-items: center; }
    .inputs input { min-height: 34px; font-size: 14px; }
  }
</style>
