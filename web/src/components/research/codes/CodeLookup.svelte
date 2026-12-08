<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import type { ScenarioId } from './cliffs';
  import { dossierUrl } from './data';
  import { ENGINEER_STRINGS } from './engineer-copy';
  import {
    QUICK_PICK_IDS,
    codeSummaryCounts,
    directoryEntryOf,
    searchCodeDirectory,
    type CodeDirectoryEntry,
  } from './engineer-data';
  import { HUB_STRINGS } from './hub-copy';
  import { auditLocale, fill } from './i18n';

  let {
    selectedId = $bindable<string | null>(null),
    query = $bindable(''),
    onJumpFindings,
    onOpenDemo,
    onRequestAudit,
  }: {
    selectedId?: string | null;
    query?: string;
    onJumpFindings?: (entry: CodeDirectoryEntry) => void;
    onOpenDemo?: (scenarioId: ScenarioId) => void;
    onRequestAudit?: (codeName: string) => void;
  } = $props();

  const locale = $derived(auditLocale(publicI18n.locale));
  const l = $derived(ENGINEER_STRINGS[locale].lookup);
  const countries = $derived(HUB_STRINGS[locale].map.countries);

  const matches = $derived(searchCodeDirectory(query));
  const selected = $derived(selectedId ? directoryEntryOf(selectedId) ?? null : null);
  const counts = $derived(selected ? codeSummaryCounts(selected) : null);
  const showDropdown = $derived(query.trim().length > 0 && (!selected || query.trim() !== selected.name));

  let resultCard = $state<HTMLDivElement | null>(null);
  let searchInput = $state<HTMLInputElement | null>(null);

  function pick(entry: CodeDirectoryEntry) {
    selectedId = entry.id;
    query = entry.name;
    if (typeof requestAnimationFrame !== 'undefined') {
      requestAnimationFrame(() => resultCard?.focus());
    }
  }

  function clear() {
    selectedId = null;
    query = '';
    searchInput?.focus();
  }
</script>

<div class="cl" data-testid="code-lookup">
  <label class="cl-label" for="cl-search-input">{l.label}</label>
  <div class="cl-input-row">
    <input
      id="cl-search-input"
      type="search"
      class="cl-input"
      bind:this={searchInput}
      bind:value={query}
      placeholder={l.placeholder}
      autocomplete="off"
      data-testid="cl-input"
      oninput={() => {
        if (selected && query.trim() !== selected.name) selectedId = null;
      }}
    />
    {#if query.trim() || selectedId}
      <button type="button" class="cl-clear" aria-label={l.clear} onclick={clear}>×</button>
    {/if}
  </div>

  <div class="cl-chips" role="group" aria-label={l.quickLabel}>
    <span class="cl-chips-label">{l.quickLabel}:</span>
    {#each QUICK_PICK_IDS as id (id)}
      {@const item = directoryEntryOf(id)!}
      <button
        type="button"
        class="cl-chip"
        aria-pressed={selectedId === item.id}
        data-quick-code={item.id}
        onclick={() => (selectedId === item.id ? clear() : pick(item))}
      >
        {item.name.split(' (')[0]}
      </button>
    {/each}
  </div>

  {#if showDropdown}
    {#if matches.length > 0}
      <ul class="cl-list" aria-label={l.label} data-testid="cl-matches">
        {#each matches.slice(0, 6) as item (item.id)}
          <li>
            <button type="button" class="cl-option" data-lookup-option={item.id} onclick={() => pick(item)}>
              <span class="cl-opt-name">{item.name}</span>
              <span class="cl-opt-meta">{countries[item.country]} · {l.status[item.status]}</span>
            </button>
          </li>
        {/each}
      </ul>
    {:else}
      <div class="cl-empty" data-testid="cl-empty">
        <p>{l.noMatches}</p>
        <button
          type="button"
          class="btn btn-ghost btn-sm cl-action-btn"
          onclick={() => onRequestAudit?.(query.trim())}
        >
          {l.requestUnlisted} →
        </button>
      </div>
    {/if}
  {/if}

  {#if selected && counts}
    <div
      class="cl-card cl-status-{selected.status}"
      bind:this={resultCard}
      tabindex="-1"
      data-testid="cl-result"
      data-lookup-selected={selected.id}
    >
      <div class="cl-card-head">
        <div>
          <p class="cl-card-kicker">{countries[selected.country]} · {l.status[selected.status]}</p>
          <h3>{selected.name}</h3>
        </div>
        {#if selected.dossier}
          <a class="cl-dossier" href={dossierUrl(selected.dossier)} rel="noreferrer" target="_blank">
            {l.dossierDrafted} ↗
          </a>
        {/if}
      </div>

      {#if selected.status === 'audited'}
        <p class="cl-card-counts">{fill(l.counts, { c: counts.contradictions, p: counts.proofs })}</p>
      {:else if selected.status === 'surveyed' && counts.findingsCount > 0}
        <p class="cl-card-counts">{fill(l.surveyedFindings, { n: counts.findingsCount })}</p>
      {/if}

      {#if selected.parentCode}
        <p class="cl-card-lineage"><strong>{l.lineage}:</strong> {selected.parentCode}. {l.lineageCaution}</p>
      {/if}

      <div class="cl-card-actions">
        {#if selected.codeId}
          <button type="button" class="btn btn-primary btn-sm cl-action-btn" onclick={() => onJumpFindings?.(selected)}>
            {l.viewFindings} ↓
          </button>
        {/if}
        {#if selected.scenarioId}
          <button type="button" class="btn btn-ghost btn-sm cl-action-btn" onclick={() => onOpenDemo?.(selected.scenarioId!)}>
            {l.openDemo} ↓
          </button>
        {/if}
        {#if selected.status !== 'audited'}
          <button type="button" class="btn btn-primary btn-sm cl-action-btn" onclick={() => onRequestAudit?.(selected.name)}>
            {l.requestAudit} ↓
          </button>
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .cl {
    display: grid;
    gap: 0.55rem;
    min-width: 0;
  }
  .cl-label {
    font: 600 0.84rem/1.3 var(--lp-sans);
    color: var(--fg);
  }
  .cl-input-row {
    position: relative;
    display: flex;
    align-items: center;
  }
  .cl-input {
    width: 100%;
    min-height: 46px;
    padding: 0.65rem 2.75rem 0.65rem 0.9rem;
    border: 1px solid var(--hair);
    border-radius: 6px;
    background: var(--card);
    color: var(--fg);
    font: 500 0.92rem/1.35 var(--lp-sans);
    box-sizing: border-box;
  }
  .cl-input::placeholder {
    color: var(--fg-2);
  }
  .cl-input:focus-visible,
  .cl-chip:focus-visible,
  .cl-option:focus-visible,
  .cl-clear:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
  .cl-clear {
    position: absolute;
    right: 0.1rem;
    min-width: 44px;
    min-height: 44px;
    border: 0;
    background: transparent;
    color: var(--fg-2);
    font-size: 1.25rem;
    cursor: pointer;
  }
  .cl-chips {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem;
  }
  .cl-chips-label {
    font: 600 0.75rem/1.2 var(--lp-mono);
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--fg-2);
    margin-right: 0.15rem;
  }
  .cl-chip {
    min-height: 44px;
    min-width: 44px;
    padding: 0.25rem 0.75rem;
    border: 1px solid var(--card-hair);
    border-radius: 999px;
    background: var(--card);
    color: var(--fg);
    font: 500 0.8rem/1.2 var(--lp-sans);
    cursor: pointer;
  }
  .cl-chip:hover,
  .cl-chip[aria-pressed='true'] {
    border-color: var(--lp-accent);
    color: var(--accent-text);
  }
  .cl-list {
    margin: 0;
    padding: 0.25rem;
    list-style: none;
    border: 1px solid var(--card-hair);
    border-radius: 6px;
    background: var(--card);
    display: grid;
    gap: 0.15rem;
  }
  .cl-option {
    width: 100%;
    min-height: 44px;
    padding: 0.45rem 0.7rem;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: var(--fg);
    text-align: start;
    cursor: pointer;
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0.2rem 0.75rem;
    align-items: baseline;
  }
  .cl-option:hover {
    background: var(--st-surface);
  }
  .cl-opt-name {
    font-weight: 600;
    font-size: 0.88rem;
  }
  .cl-opt-meta {
    font: 500 0.76rem/1.3 var(--lp-mono);
    color: var(--fg-2);
  }
  .cl-empty {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
    padding: 0.75rem 0.9rem;
    border: 1px dashed var(--card-hair);
    border-radius: 6px;
    background: var(--card);
  }
  .cl-empty p {
    margin: 0;
    font-size: 0.86rem;
    color: var(--fg-2);
  }
  .cl-card {
    display: grid;
    gap: 0.45rem;
    padding: 0.9rem 1rem;
    border: 1px solid var(--card-hair);
    border-left: 3px solid var(--lp-accent);
    border-radius: 6px;
    background: var(--card);
  }
  .cl-status-audited {
    border-left-color: var(--ok);
  }
  .cl-card-head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.4rem 0.8rem;
  }
  .cl-card-kicker {
    margin: 0;
    font: 600 0.75rem/1.3 var(--lp-mono);
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--accent-text);
  }
  .cl-status-audited .cl-card-kicker {
    color: var(--ok);
  }
  .cl-card h3 {
    margin: 0.1rem 0 0;
    font-size: 1.02rem;
    color: var(--fg);
  }
  .cl-dossier {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    min-width: 44px;
    font: 600 0.78rem/1.3 var(--lp-mono);
    text-decoration: underline;
    text-decoration-color: var(--lp-accent);
    text-underline-offset: 3px;
  }
  .cl-card-counts {
    margin: 0;
    font: 600 0.86rem/1.4 var(--lp-mono);
    color: var(--fg);
  }
  .cl-card-lineage {
    margin: 0;
    font-size: 0.84rem;
    line-height: 1.45;
    color: var(--fg-2);
  }
  .cl-card-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
    margin-top: 0.15rem;
  }
  .cl-action-btn {
    min-height: 44px;
    white-space: normal;
  }
</style>
