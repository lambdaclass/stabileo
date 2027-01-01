<script lang="ts">
  import { namedCases, namedCombinations } from '../../lib/axes/case-names';
  import { t } from '../../lib/i18n';

  type Item = { value: string; name: string; group: string };
  let { value, hasAll, cases, combos, hasEnvelope, onpick }: {
    value: string;
    hasAll: boolean;
    cases: readonly { id: number; name: string; type: string }[];
    combos: readonly { id: number; name: string }[];
    hasEnvelope: boolean;
    onpick: (value: string) => void;
  } = $props();

  let open = $state(false);
  let tab = $state<'case' | 'combo'>('case');
  let query = $state('');
  let shut = $state<Record<string, boolean>>({});

  const typeName = (type: string) => { const k = `pro.caseType${type}`; const s = t(k); return s === k ? (type || '—') : s; };
  const caseItems = $derived<Item[]>(namedCases(cases).map((c) => ({ value: `case:${c.id}`, name: c.name, group: typeName(c.type) })));
  const comboItems = $derived<Item[]>(namedCombinations(combos).map((c) => ({ value: `combo:${c.id}`, name: c.name, group: c.name.split(' (')[0]!.trim() })));
  const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const shown = $derived.by(() => {
    const q = fold(query.trim());
    const list = (tab === 'case' ? caseItems : comboItems).filter((i) => !q || fold(i.name).includes(q) || fold(i.group).includes(q));
    const groups = new Map<string, Item[]>();
    for (const i of list) groups.set(i.group, [...(groups.get(i.group) ?? []), i]);
    return [...groups.entries()];
  });
  const faceText = $derived.by(() => {
    if (value === 'all') return t('pro.queryAllLoads');
    if (value === 'env') return t('pro.viewEnvelope');
    const item = [...caseItems, ...comboItems].find((i) => i.value === value);
    return item ? `${value.startsWith('combo:') ? t('pro.combos') : t('pro.loadCases')} · ${item.name}` : t('pro.queryAllLoads');
  });

  function toggle() {
    open = !open;
    if (open) { tab = value.startsWith('combo:') || (!cases.length && combos.length) ? 'combo' : 'case'; query = ''; }
  }
  function pick(v: string) { onpick(v); open = false; }
</script>

<svelte:window onpointerdown={(e) => { if (open && !(e.target as Element).closest?.('.lp')) open = false; }} onkeydown={(e) => { if (open && e.key === 'Escape') open = false; }} />

<div class="lp">
  <button class="lp-face" aria-haspopup="dialog" aria-expanded={open} onclick={toggle} title={faceText} data-testid="pr-load-select" data-value={value}>
    <span class="lp-face-text">{faceText}</span><span aria-hidden="true">▾</span>
  </button>
  {#if open}
    <div class="lp-pop" role="dialog" aria-label={t('proResults.loads')} data-testid="pr-load-pop">
      <div class="lp-quick">
        {#if hasAll}<button class="lp-chip" class:on={value === 'all'} onclick={() => pick('all')} data-testid="pr-load-all">{t('pro.queryAllLoads')}</button>{/if}
        {#if hasEnvelope}<button class="lp-chip" class:on={value === 'env'} onclick={() => pick('env')} data-testid="pr-load-envelope">{t('pro.viewEnvelope')}</button>{/if}
      </div>
      <div class="lp-tabs" role="tablist">
        <button role="tab" class:on={tab === 'case'} aria-selected={tab === 'case'} disabled={!cases.length} onclick={() => (tab = 'case')} data-testid="pr-load-tab-case">{t('pro.loadCases')} <span class="lp-n">{cases.length}</span></button>
        <button role="tab" class:on={tab === 'combo'} aria-selected={tab === 'combo'} disabled={!combos.length} onclick={() => (tab = 'combo')} data-testid="pr-load-tab-combo">{t('pro.combos')} <span class="lp-n">{combos.length}</span></button>
      </div>
      <!-- svelte-ignore a11y_autofocus -->
      <input class="lp-search" type="search" bind:value={query} placeholder={t('proResults.loadSearch')} autofocus data-testid="pr-load-search" />
      <div class="lp-list" role="listbox">
        {#each shown as [group, items] (group)}
          {@const isShut = shut[group] ?? (shown.length > 1 && items.length > 6 && !query && !items.some((i) => i.value === value))}
          <button class="lp-group" aria-expanded={!isShut} onclick={() => (shut = { ...shut, [group]: !isShut })}>
            <span aria-hidden="true">{isShut ? '▸' : '▾'}</span><span class="lp-group-name">{group}</span><span class="lp-n">{items.length}</span>
          </button>
          {#if !isShut}
            {#each items as item (item.value)}
              <button class="lp-item" class:on={item.value === value} role="option" aria-selected={item.value === value} title={item.name} onclick={() => pick(item.value)} data-testid="pr-load-option" data-value={item.value}>{item.name}</button>
            {/each}
          {/if}
        {:else}
          <p class="lp-empty">{t('proResults.loadNone')}</p>
        {/each}
      </div>
    </div>
  {/if}
</div>

<style>
  .lp { position: relative; min-width: 0; }
  .lp-face { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 30px; padding: 3px 10px; background: var(--st-bg); border: 1px solid var(--st-hair-strong); border-radius: 4px; color: var(--st-text); font: inherit; font-size: 0.78rem; text-align: left; cursor: pointer; }
  .lp-face-text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lp-pop { position: absolute; z-index: 30; top: calc(100% + 4px); left: 0; right: 0; min-width: 18rem; display: flex; flex-direction: column; gap: 6px; padding: 8px; background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: 8px; box-shadow: 0 10px 28px -12px rgba(0, 0, 0, 0.6); }
  .lp-quick { display: flex; flex-wrap: wrap; gap: 4px; }
  .lp-quick:empty { display: none; }
  .lp-chip { padding: 4px 10px; border: 1px solid var(--st-hair-strong); border-radius: 999px; background: none; color: var(--st-text-2); font: inherit; font-size: 0.75rem; cursor: pointer; }
  .lp-chip.on { border-color: var(--st-accent); color: var(--st-accent); }
  .lp-tabs { display: flex; border: 1px solid var(--st-hair-strong); border-radius: 6px; overflow: hidden; }
  .lp-tabs button { flex: 1; padding: 5px 8px; border: none; background: none; color: var(--st-text-2); font: inherit; font-size: 0.76rem; cursor: pointer; }
  .lp-tabs button + button { border-left: 1px solid var(--st-hair); }
  .lp-tabs button.on { background: var(--st-surface-3); color: var(--st-accent); box-shadow: inset 0 -2px 0 var(--st-accent); }
  .lp-tabs button:disabled { opacity: 0.4; cursor: not-allowed; }
  .lp-n { margin-left: 4px; font-family: var(--st-mono); font-size: 0.75rem; color: var(--st-text-3); }
  .lp-search { min-height: 28px; padding: 3px 8px; background: var(--st-bg); border: 1px solid var(--st-hair-strong); border-radius: 4px; color: var(--st-text); font: inherit; font-size: 0.76rem; }
  .lp-list { display: flex; flex-direction: column; max-height: min(50vh, 22rem); overflow-y: auto; }
  .lp-group { display: flex; align-items: center; gap: 6px; padding: 5px 4px 3px; border: none; background: none; color: var(--st-text-3); font: inherit; font-size: 0.75rem; text-align: left; cursor: pointer; }
  .lp-group-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; color: var(--st-text-2); }
  .lp-item { flex: none; padding: 4px 8px 4px 22px; border: none; border-radius: 4px; background: none; color: var(--st-text-2); font: inherit; font-size: 0.76rem; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer; }
  .lp-item:hover { background: var(--st-surface-3); color: var(--st-text); }
  .lp-item.on { color: var(--st-accent); background: var(--st-surface-3); }
  .lp-empty { margin: 6px 4px; font-size: 0.75rem; color: var(--st-text-3); }
</style>
