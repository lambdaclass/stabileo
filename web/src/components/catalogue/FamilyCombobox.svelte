<script lang="ts">
  /**
   * A dropdown of section families with a search box at its top.
   *
   * The families are grouped by the shape of section they are, and the search reads the family,
   * its standard, its country and the design codes that offer it, so «AS 4100», «India» or
   * «EN 10210» find a family as well as its name does. `multiple` keeps several ticked at once,
   * for the PRO views that compare families.
   */
  import { tick } from 'svelte';
  import { t } from '../../lib/i18n';
  import type { ProfileFamily } from '../../lib/data/steel-profiles';
  import type { ProfileSource } from '../../lib/profiles/catalogue';
  import {
    familiesBySeries, familyMatches, familyName, familyStandard, type CatalogueRegion,
  } from '../../lib/profiles/catalogue-scope';

  interface Props {
    source: ProfileSource;
    families: readonly ProfileFamily[];
    value: readonly ProfileFamily[];
    onchange: (families: ProfileFamily[]) => void;
    multiple?: boolean;
    /** Name the standard beside each family, as the catalogue's full list must. */
    showStandard?: boolean;
    /** Whether `multiple` may untick the last family, meaning «every family». */
    allowEmpty?: boolean;
    testid?: string;
  }
  const {
    source, families, value, onchange, multiple = false, showStandard = true, allowEmpty = true, testid = 'family-combobox',
  }: Props = $props();

  let open = $state(false);
  let query = $state('');
  let cursor = $state(0);
  let root: HTMLDivElement | undefined = $state();
  let search: HTMLInputElement | undefined = $state();

  const regionName = (r: CatalogueRegion) => t(`cat.region.${r}`);
  const shown = $derived(families.filter((f) => familyMatches(source, f, query, regionName)));
  const groups = $derived(familiesBySeries(source, shown));
  const flat = $derived(groups.flatMap((g) => g.families));

  $effect(() => {
    void flat.length;
    cursor = 0;
  });

  const label = (f: ProfileFamily) =>
    showStandard ? `${familyName(source, f)} (${familyStandard(source, f)})` : familyName(source, f);

  const summary = $derived(
    value.length === 0
      ? (multiple ? t('cat.allFamilies') : '—')
      : value.length === 1 ? label(value[0]) : value.map((f) => familyName(source, f)).join(', '),
  );

  /** Room for the list below the trigger, else above it, inside whatever clips the popover. */
  let above = $state(false);
  let listMax = $state(320);
  function fit() {
    if (!root) return;
    let clip = { top: 0, bottom: window.innerHeight };
    for (let el = root.parentElement; el; el = el.parentElement) {
      if (/(hidden|auto|scroll|clip)/.test(getComputedStyle(el).overflowY)) {
        const r = el.getBoundingClientRect();
        clip = { top: Math.max(clip.top, r.top), bottom: Math.min(clip.bottom, r.bottom) };
        break;
      }
    }
    const r = root.getBoundingClientRect();
    const below = clip.bottom - r.bottom - 52, over = r.top - clip.top - 52;
    above = below < 200 && over > below;
    listMax = Math.max(120, Math.min(320, above ? over : below));
  }

  async function toggle() {
    open = !open;
    if (open) {
      query = '';
      fit();
      await tick();
      search?.focus();
      const at = flat.indexOf(value[0]);
      if (at >= 0) cursor = at;
    }
  }

  function pick(f: ProfileFamily) {
    if (multiple) {
      const next = value.includes(f) ? value.filter((x) => x !== f) : [...value, f];
      if (next.length > 0 || allowEmpty) onchange(next);
    } else {
      onchange([f]);
      open = false;
    }
  }

  function keydown(e: KeyboardEvent) {
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); open = false; return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); cursor = Math.min(cursor + 1, flat.length - 1); return; }
    if (e.key === 'ArrowUp') { e.preventDefault(); cursor = Math.max(cursor - 1, 0); return; }
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      const f = flat[cursor];
      if (f) pick(f);
    }
  }

  $effect(() => {
    void cursor;
    root?.querySelector('[data-cursor="true"]')?.scrollIntoView({ block: 'nearest' });
  });

  function windowClick(e: MouseEvent) {
    if (open && root && e.target instanceof Node && !root.contains(e.target)) open = false;
  }
</script>

<svelte:window onclick={windowClick} />

<div class="fcb" bind:this={root} onkeydown={keydown} role="presentation">
  <span class="fcb-k">{t('cat.family')}</span>
  <button
    type="button"
    class="fcb-trigger"
    aria-haspopup="listbox"
    aria-expanded={open}
    onclick={toggle}
    data-testid={testid}
  >
    <span class="fcb-value">{summary}</span>
    <span class="fcb-chev" aria-hidden="true">▾</span>
  </button>

  {#if open}
    <div class="fcb-pop" class:above style:--fcb-list-max="{listMax}px">
      <div class="fcb-head">
        <input
          bind:this={search}
          bind:value={query}
          class="fcb-search"
          type="search"
          role="combobox"
          aria-expanded="true"
          aria-controls="{testid}-list"
          aria-activedescendant={flat.length > 0 ? `${testid}-opt-${cursor}` : undefined}
          placeholder={t('cat.familySearch')}
          data-testid="{testid}-search"
        />
        {#if multiple && allowEmpty && value.length > 0}
          <button type="button" class="fcb-clear" onclick={() => onchange([])} data-testid="{testid}-clear"
          >{t('cat.allFamilies')}</button>
        {/if}
      </div>
      <div class="fcb-list" id="{testid}-list" role="listbox" aria-multiselectable={multiple}>
        {#each groups as g (g.series)}
          <p class="fcb-group">{t('cat.series.' + g.series)}</p>
          {#each g.families as f (f)}
            {@const at = flat.indexOf(f)}
            <button
              type="button"
              id="{testid}-opt-{at}"
              class="fcb-opt"
              class:cur={at === cursor}
              class:on={value.includes(f)}
              data-cursor={at === cursor}
              role="option"
              aria-selected={value.includes(f)}
              onclick={() => pick(f)}
              onmouseenter={() => (cursor = at)}
              data-testid="{testid}-option-{f}"
            >
              {#if multiple}<span class="fcb-check" aria-hidden="true">{value.includes(f) ? '✓' : ''}</span>{/if}
              <span class="fcb-name">{familyName(source, f)}</span>
              {#if showStandard}<span class="fcb-std">{familyStandard(source, f)}</span>{/if}
            </button>
          {/each}
        {/each}
        {#if flat.length === 0}
          <p class="fcb-empty">{t('search.noResults')}</p>
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .fcb { position: relative; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
  .fcb-k {
    font-size: 0.62rem; letter-spacing: 0.06em; text-transform: uppercase; color: var(--st-text-3);
  }
  .fcb-trigger {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    width: 100%; height: 32px; padding: 0 8px; cursor: pointer; text-align: left;
    background: var(--st-bg); color: var(--st-text);
    border: 1px solid var(--st-hair); border-radius: 4px; font-size: 0.78rem;
  }
  .fcb-trigger:focus-visible, .fcb-search:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
  .fcb-value { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .fcb-chev { color: var(--st-text-3); font-size: 0.7rem; }
  .fcb-pop {
    position: absolute; top: calc(100% + 4px); left: 0; right: 0; z-index: 20;
    display: flex; flex-direction: column; gap: 4px; padding: 6px;
    min-width: 280px;
    background: var(--st-surface-2, var(--st-surface));
    border: 1px solid var(--st-hair); border-radius: 6px;
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.4);
  }
  .fcb-head { display: flex; gap: 6px; }
  .fcb-search {
    flex: 1; min-width: 0; height: 30px; padding: 0 8px; font-size: 0.76rem;
    background: var(--st-bg); color: var(--st-text);
    border: 1px solid var(--st-hair); border-radius: 4px;
  }
  .fcb-clear {
    flex: none; padding: 0 8px; font-size: 0.68rem; cursor: pointer;
    background: none; color: var(--st-text-2); border: 1px solid var(--st-hair); border-radius: 4px;
  }
  .fcb-pop.above { top: auto; bottom: calc(100% + 4px); }
  .fcb-list { max-height: var(--fcb-list-max, 320px); overflow-y: auto; display: flex; flex-direction: column; }
  .fcb-group {
    position: sticky; top: 0; margin: 6px 0 2px; padding: 2px 4px;
    background: var(--st-surface-2, var(--st-surface));
    font-size: 0.62rem; font-weight: 600; letter-spacing: 0.05em; text-transform: uppercase;
    color: var(--st-text-3);
  }
  .fcb-opt {
    display: flex; align-items: baseline; gap: 8px; width: 100%; text-align: left; cursor: pointer;
    padding: 5px 8px; border: none; border-radius: 3px; background: none;
    color: var(--st-text); font-size: 0.76rem;
  }
  .fcb-opt.cur { background: var(--st-hair); }
  .fcb-opt.on .fcb-name { color: var(--st-accent); font-weight: 600; }
  .fcb-check { width: 0.9rem; color: var(--st-accent); }
  .fcb-name { font-family: var(--st-mono, monospace); white-space: nowrap; }
  .fcb-std { margin-left: auto; font-size: 0.66rem; color: var(--st-text-3); text-align: right; }
  .fcb-empty { margin: 8px 4px; font-size: 0.7rem; color: var(--st-text-3); }
</style>
