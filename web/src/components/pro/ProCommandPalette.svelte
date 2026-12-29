<script lang="ts">
  import { portal } from '../../lib/utils/portal';
  import { editorActivity } from '../../lib/utils/editor-activity';
  const editorActive = editorActivity();
  /**
   * Ctrl/⌘ K, "/" or the ribbon's search button: every command by name, the ribbon's and those
   * outside it (`palette-actions`). Type, move with the arrows, Enter runs it exactly as its button
   * would (`run` is the ribbon's own), Esc closes.
   */
  import { untrack } from 'svelte';
  import { i18n, t } from '../../lib/i18n';
  import { paletteEntries, searchPalette } from '../../lib/pro/command-search';
  import { paletteActions } from '../../lib/pro/palette-actions';
  import { buildDeepIndex, searchDeep } from '../../lib/pro/deep-search';
  import type { ProStage, ProCmd } from '../../lib/pro/stages';

  let { stages, run, open = $bindable(false) }: { stages: readonly ProStage[]; run: (c: ProCmd) => void; open?: boolean } = $props();

  let query = $state('');
  let index = $state(0);
  let input: HTMLInputElement | undefined = $state();
  const entries = $derived(open ? paletteEntries(stages, t, paletteActions()) : []);
  const commands = $derived(open ? searchPalette(entries, query).slice(0, 40) : []);
  /* Built on the first query long enough to search the texts, again only for another language, dropped when the search closes. */
  const wantDeep = $derived(open && query.trim().length >= 3);
  const deepIndex = $derived.by(() => { void i18n.locale; return wantDeep ? untrack(buildDeepIndex) : null; });
  const TAB_TITLE: Record<string, string> = { results: 'ribbon.results', settings: 'config.title', project: 'ribbon.project', advanced: 'advanced.title', physical: 'physical.title' };
  const related = $derived.by(() => {
    if (!deepIndex) return [];
    const out: { cmd: ProCmd; label: string; path: string; enabled: boolean; deep: true }[] = [];
    for (const h of searchDeep(deepIndex, query)) {
      if (h.dest.startsWith('tab:')) {
        const tab = h.dest.slice(4);
        out.push({ cmd: { id: `deep-${tab}`, labelKey: TAB_TITLE[tab] ?? tab, tab }, label: h.snippet, path: t(TAB_TITLE[tab] ?? tab), enabled: true, deep: true });
        continue;
      }
      const e = entries.find((x) => x.cmd.id === h.dest);
      if (e) out.push({ cmd: e.cmd, label: h.snippet, path: `${e.path} › ${e.label}`, enabled: e.enabled, deep: true });
    }
    return out;
  });
  const results = $derived([...commands.map((c) => ({ ...c, deep: false })), ...related]);
  $effect(() => {
    if (!open) return;
    query = ''; index = 0;
    queueMicrotask(() => input?.focus());
  });

  const typing = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement | null;
    return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
  };

  function onKey(e: KeyboardEvent) {
    if (!editorActive()) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      open = !open;
      return;
    }
    if (!open && e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !typing(e)) {
      e.preventDefault();
      open = true;
      return;
    }
    if (!open) return;
    if (e.key === 'Escape') { open = false; return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); index = Math.min(results.length - 1, index + 1); }
    if (e.key === 'ArrowUp') { e.preventDefault(); index = Math.max(0, index - 1); }
    if (e.key === 'Enter') { e.preventDefault(); choose(index); }
  }
  function choose(i: number) {
    const r = results[i];
    if (!r || !r.enabled) return;
    open = false;
    run(r.cmd);
  }
</script>

<svelte:window onkeydown={onKey} />

{#if open}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div use:portal class="cp-veil" onclick={() => (open = false)}>
    <div class="cp" role="dialog" aria-modal="true" aria-label={t('palette.title')} data-testid="command-palette" onclick={(e) => e.stopPropagation()}>
      <input bind:this={input} bind:value={query} oninput={() => (index = 0)} placeholder={t('palette.placeholder')} data-testid="palette-input" />
      <ul role="listbox">
        {#each results as r, i (`${r.deep ? 'deep' : 'cmd'}-${r.cmd.id}`)}
          {#if r.deep && (i === 0 || !results[i - 1]!.deep)}<li class="cp-sep" role="presentation">{t('palette.related')}</li>{/if}
          <li role="option" aria-selected={i === index} class:on={i === index} class:off={!r.enabled} class:deep={r.deep}
            onmouseenter={() => (index = i)} onclick={() => choose(i)} data-testid={r.deep ? `palette-related-${r.cmd.id}` : `palette-item-${r.cmd.id}`}>
            <span class="cp-label">{r.label}</span><span class="cp-path">{r.path}</span>
          </li>
        {/each}
        {#if results.length === 0}<li class="off">{t('palette.none')}</li>{/if}
      </ul>
    </div>
  </div>
{/if}

<style>
  .cp-veil { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.35); z-index: 900; display: flex; justify-content: center; align-items: flex-start; padding-top: 12vh; }
  .cp { width: min(560px, calc(100vw - 32px)); background: var(--st-surface); border: 1px solid var(--st-surface-3); border-radius: 8px; box-shadow: 0 12px 40px rgba(0, 0, 0, 0.4); overflow: hidden; }
  .cp input { width: 100%; box-sizing: border-box; padding: 10px 12px; border: none; border-bottom: 1px solid var(--st-surface-3); background: transparent; color: var(--st-text); font-size: 0.85rem; outline: none; }
  .cp ul { list-style: none; margin: 0; padding: 4px 0; max-height: 50vh; overflow-y: auto; }
  .cp li { display: flex; justify-content: space-between; gap: 12px; padding: 6px 12px; font-size: 0.72rem; color: var(--st-text); cursor: pointer; }
  .cp li.on { background: var(--st-selected-bg); }
  .cp li.off { color: var(--st-text-3); cursor: default; }
  .cp-path { color: var(--st-text-3); font-size: 0.64rem; white-space: nowrap; }
  .cp li.deep { flex-direction: column; gap: 2px; }
  .cp li.deep .cp-label { color: var(--st-text-2); line-height: 1.35; }
  .cp li.deep .cp-path { color: var(--st-accent); }
  .cp li.cp-sep { padding: 8px 12px 3px; font-family: var(--st-mono); font-size: 0.62rem; letter-spacing: 0.1em; text-transform: uppercase; color: var(--st-text-3); cursor: default; }
</style>
