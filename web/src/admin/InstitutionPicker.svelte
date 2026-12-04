<script lang="ts">
  import { tick } from 'svelte';
  import { t } from '../lib/i18n';

  type Option = { value: string; label: string };

  let {
    options,
    extras = [],
    value,
    onchange,
    label,
    testid,
  }: {
    options: { id: string; name: string }[];
    extras?: Option[];
    value: string;
    onchange: (value: string) => void;
    label: string;
    testid?: string;
  } = $props();

  let open = $state(false);
  let query = $state('');
  let active = $state(0);
  let input: HTMLInputElement | undefined = $state();
  let root: HTMLDivElement | undefined = $state();
  const listId = `ip-${Math.random().toString(36).slice(2, 8)}`;

  const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  const all = $derived<Option[]>([...extras, ...options.map((o) => ({ value: o.id, label: o.name }))]);
  const shown = $derived.by(() => {
    const q = fold(query.trim());
    if (!q) return all;
    return [...extras.filter((e) => fold(e.label).includes(q)), ...options.filter((o) => fold(o.name).includes(q)).map((o) => ({ value: o.id, label: o.name }))];
  });
  const current = $derived(all.find((o) => o.value === value)?.label ?? (value ? '…' : (extras[0]?.label ?? '')));

  async function toggle() {
    open = !open;
    if (!open) return;
    query = '';
    active = Math.max(0, shown.findIndex((o) => o.value === value));
    await tick();
    input?.focus();
  }

  function pick(option: Option) {
    open = false;
    if (option.value !== value) onchange(option.value);
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') { e.preventDefault(); active = Math.min(shown.length - 1, active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(0, active - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); if (shown[active]) pick(shown[active]); }
    else if (e.key === 'Escape') { e.preventDefault(); open = false; }
  }

  function onWindowClick(e: MouseEvent) {
    if (open && root && !root.contains(e.target as Node)) open = false;
  }
</script>

<svelte:window onclick={onWindowClick} />

<div class="ip" bind:this={root}>
  <button
    type="button"
    class="ip-btn"
    aria-haspopup="listbox"
    aria-expanded={open}
    aria-label={label}
    onclick={toggle}
    data-testid={testid}
  >
    <span class="ip-current">{current}</span>
    <span class="ip-caret" aria-hidden="true">▾</span>
  </button>
  {#if open}
    <div class="ip-pop">
      <input
        bind:this={input}
        bind:value={query}
        oninput={() => (active = 0)}
        onkeydown={onKey}
        class="ip-search"
        placeholder={t('admin.picker.search')}
        role="combobox"
        aria-controls={listId}
        aria-expanded="true"
        aria-activedescendant={shown[active] ? `${listId}-${active}` : undefined}
        data-testid={testid ? `${testid}-search` : undefined}
      />
      <ul class="ip-list" id={listId} role="listbox" aria-label={label}>
        {#each shown as o, i (o.value)}
          <li
            id={`${listId}-${i}`}
            role="option"
            aria-selected={o.value === value}
            class:active={i === active}
            class:extra={extras.some((x) => x.value === o.value)}
            onmousedown={(e) => { e.preventDefault(); pick(o); }}
            onmouseenter={() => (active = i)}
          >{o.label}</li>
        {:else}
          <li class="ip-empty" role="option" aria-selected="false" aria-disabled="true">{t('admin.picker.none')}</li>
        {/each}
      </ul>
    </div>
  {/if}
</div>

<style>
  .ip { position: relative; display: inline-block; min-width: 10rem; max-width: 18rem; }

  .ip-btn {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
    padding: 6px 8px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    color: var(--st-text);
    font: inherit;
    font-size: 0.78rem;
    text-align: left;
    cursor: pointer;
  }

  .ip-btn:focus-visible { outline: 2px solid var(--st-accent); outline-offset: 1px; }
  .ip-current { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ip-caret { flex-shrink: 0; font-size: 0.7rem; color: var(--st-text-2); }

  .ip-pop {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    z-index: 30;
    display: flex;
    flex-direction: column;
    width: max(100%, 18rem);
    max-height: 20rem;
    background: var(--st-surface);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.22);
  }

  .ip-search {
    margin: 6px;
    padding: 6px 8px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    color: var(--st-text);
    font: inherit;
    font-size: 0.78rem;
  }

  .ip-search:focus { outline: none; border-color: var(--st-accent); }
  .ip-list { flex: 1; min-height: 0; margin: 0; padding: 0 0 6px; overflow-y: auto; list-style: none; }

  .ip-list li {
    padding: 6px 12px;
    color: var(--st-text);
    font-size: 0.78rem;
    cursor: pointer;
  }

  .ip-list li.extra { color: var(--st-text-2); font-style: italic; }
  .ip-list li.active { background: var(--st-selected-bg); }
  .ip-list li[aria-selected='true'] { font-weight: 600; }
  .ip-list li.ip-empty { color: var(--st-text-2); cursor: default; }
</style>
