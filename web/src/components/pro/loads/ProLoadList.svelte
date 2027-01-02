<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { modelStore, uiStore } from '../../../lib/store';
  import { t, tp, tpn } from '../../../lib/i18n';
  import { caseNameShown } from '../../../lib/axes/case-names';
  import { parseDecimal } from '../../../lib/utils/numeric-input';
  import { progressiveLimit } from '../../../lib/utils/progressive-rows.svelte';
  import { axesStore } from '../../../lib/axes/axes.svelte';
  import InfoTip from '../../InfoTip.svelte';
  import LoadTypeTable from './LoadTypeTable.svelte';
  import LoadSelfWeightRules from './LoadSelfWeightRules.svelte';
  import LoadCaseTotals from './LoadCaseTotals.svelte';
  import { groupRows, loadRow, LOAD_LIST_KINDS, sortRows, type LoadGroupKey, type LoadListKind, type LoadRow, type LoadSortKey } from '../../../lib/model/loads/load-list';
  import { loadsToCode } from '../../../lib/model/code/load-code';
  import { addLoadsFromCode, copyLoadsToCase, moveLoadsToCase, removeLoads, scaleLoads } from '../../../lib/store/load-ops';
  import type { CodeError } from '../../../lib/model/code/format';
  import type { Load } from '../../../lib/store/model.svelte';
  import { codeFocus, loadListView as view } from '../../../lib/store/loads-panel-view.svelte';

  const cases = $derived(modelStore.model.loadCases);
  const caseIndex = $derived(new Map(cases.map((c, i) => [c.id, i])));
  const caseOrder = (id: number) => caseIndex.get(id) ?? 1e6 + id;
  const caseOf = (id: number) => cases.find((c) => c.id === id);
  const caseTitle = (id: number) => { const c = caseOf(id); return c ? `${c.type ? `${c.type} · ` : ''}${caseNameShown(c)}` : `#${id}`; };

  const byId = $derived(new Map(modelStore.loads.map((l) => [l.data.id, l])));
  const allRows = $derived(modelStore.loads.map(loadRow));
  const kindsPresent = $derived(LOAD_LIST_KINDS.filter((k) => allRows.some((r) => r.kind === k)));
  /** A filter on a case deleted since, or a kind no load has any more, filters nothing. */
  const caseFilter = $derived(view.caseFilter !== null && cases.some((c) => c.id === view.caseFilter) ? view.caseFilter : null);
  const kindFilter = $derived(view.kindFilter !== null && kindsPresent.includes(view.kindFilter) ? view.kindFilter : null);
  const inScope = (caseId: number) => caseFilter === null || caseId === caseFilter;
  const filtered = $derived(allRows.filter((r) => inScope(r.caseId) && (kindFilter === null || r.kind === kindFilter)));
  const sorted = $derived(sortRows(filtered, view.sort, view.descending, caseOrder));

  /** Each group's loads, one table per kind, in the order the list sorts them. */
  const blocks = $derived(groupRows(sorted, view.group, caseOrder).map((g) => ({
    key: g.key,
    rows: g.rows,
    tables: LOAD_LIST_KINDS.flatMap((kind) => {
      const loads = g.rows.filter((r) => r.kind === kind).map((r) => byId.get(r.id)).filter((l): l is Load => !!l);
      return loads.length ? [{ kind, loads }] : [];
    }),
  })));

  let collapsed = $state(new Set<string>());
  const open = (key: string) => view.group === 'none' || !collapsed.has(key);
  /** Rows before each table, for the progressive budget. */
  const offsets = $derived.by(() => {
    let n = 0;
    return blocks.map((b) => b.tables.map((tb) => { const at = n; if (open(b.key)) n += tb.loads.length; return at; }));
  });
  const visibleOrder = $derived(blocks.flatMap((b) => (open(b.key) ? b.tables.flatMap((tb) => tb.loads.map((l) => l.data.id)) : [])));
  // Thirty a frame: a distributed load's row is ten inputs, and a hundred took 50–80 ms a frame.
  const budget = progressiveLimit(() => visibleOrder.length, 30, 30, 300);

  const selected = $derived(new Set([...uiStore.selectedLoads].filter((id) => byId.has(id))));
  const shownIds = $derived(filtered.map((r) => r.id));
  const allShownSelected = $derived(shownIds.length > 0 && shownIds.every((id) => selected.has(id)));

  function setSelection(ids: Iterable<number>) {
    uiStore.selectMode = 'loads';
    uiStore.selectedLoads = new Set(ids);
  }
  let anchor: number | null = null;
  function pick(id: number, e: MouseEvent) {
    const target = e.target as HTMLElement;
    const box = target instanceof HTMLInputElement && target.type === 'checkbox';
    if (!box && target.closest('input, select, textarea, button')) return;
    if (e.shiftKey && anchor !== null) {
      const [i, j] = [visibleOrder.indexOf(anchor), visibleOrder.indexOf(id)].sort((a, b) => a - b);
      setSelection(new Set([...selected, ...visibleOrder.slice(i, j + 1)]));
      return;
    }
    anchor = id;
    if (e.metaKey || e.ctrlKey || box) {
      const next = new Set(selected);
      if (next.has(id)) next.delete(id); else next.add(id);
      setSelection(next);
    } else setSelection([id]);
  }
  function pickGroup(rows: LoadRow[]) {
    const ids = new Set(rows.map((r) => r.id));
    const all = [...ids].every((id) => selected.has(id));
    setSelection(all ? [...selected].filter((id) => !ids.has(id)) : new Set([...selected, ...ids]));
  }
  function toggle(key: string) {
    const next = new Set(collapsed);
    if (next.has(key)) next.delete(key); else next.add(key);
    collapsed = next;
  }

  let wrap = $state<HTMLDivElement | null>(null);
  $effect(() => {
    const ids = [...uiStore.selectedLoads];
    if (ids.length !== 1) return;
    untrack(() => {
      const id = ids[0]!;
      const block = blocks.find((b) => b.rows.some((r) => r.id === id));
      if (block && collapsed.has(block.key)) { const next = new Set(collapsed); next.delete(block.key); collapsed = next; }
      void tick().then(() => {
        const i = visibleOrder.indexOf(id);
        if (i < 0) return;
        budget.reach(i);
        void tick().then(() => wrap?.querySelector('tr.selected')?.scrollIntoView({ block: 'nearest' }));
      });
    });
  });

  const kindName = (k: LoadListKind) => t(`loadList.kind.${k}`);
  function groupTitle(key: string, rows: LoadRow[]): string {
    if (view.group === 'case') return caseTitle(Number(key));
    if (view.group === 'kind') return kindName(key as LoadListKind);
    return tp(`loadList.target.${rows[0]!.target.kind}`, { id: rows[0]!.target.id });
  }

  let toCase = $state<number | null>(null);
  let factorText = $state('1');
  const factor = $derived(parseDecimal(factorText));
  const destination = $derived((toCase !== null && caseOf(toCase) ? toCase : null)
    ?? cases.find((c) => c.id !== uiStore.activeLoadCaseId)?.id ?? cases[0]?.id ?? 1);
  const own = (ids: Iterable<number>) => [...ids].filter((id) => { const l = byId.get(id); return !!l && (l.data as { fromDef?: number }).fromDef === undefined; });
  function del() {
    const mine = own(selected);
    if (mine.length < selected.size) uiStore.toast(t('floorLoad.readOnlyLoad'), 'info');
    removeLoads(mine);
    setSelection([]);
  }

  const axes = () => (axesStore.frame.identity ? undefined : axesStore.choice);
  const codeIds = $derived(selected.size ? selected : new Set(shownIds));
  async function copyCode() {
    const code = loadsToCode(modelStore.snapshot(), codeIds, axes());
    try {
      await navigator.clipboard.writeText(code);
      uiStore.toast(tpn('loadList.copied', codeIds.size), 'success');
    } catch {
      unclipped = code;
    }
  }
  /** Code the clipboard refused, shown to be copied by hand; never in the paste box, where Add would duplicate it. */
  let unclipped = $state<string | null>(null);
  let pasting = $state(false);
  let pasteText = $state('');
  let pasteErrors = $state<CodeError[]>([]);
  function addFromCode() {
    const r = addLoadsFromCode(pasteText);
    if (!r.ok) { pasteErrors = r.errors; return; }
    pasteErrors = [];
    pasting = false;
    pasteText = '';
    setSelection(r.ids);
    uiStore.toast(tpn('loadList.added', r.ids.length), 'success');
  }
  function openCode() {
    codeFocus.loads = true;
    uiStore.proActiveTab = 'code';
    uiStore.proPanelVisible = true;
  }

  const SORTS: Array<[LoadSortKey, string]> = [['id', ''], ['case', 'loadList.colCase'], ['target', 'loadList.colTarget'], ['value', 'loadList.colValue']];
  const totalsFor = $derived(caseFilter === null ? cases.map((c) => c.id) : [caseFilter]);
</script>

<section class="ll" data-testid="load-list">
  <div class="ll-bar">
    <div class="ll-line">
      <span class="ll-label">{t('loadList.groupBy')}</span>
      <div class="ll-seg" role="radiogroup" aria-label={t('loadList.groupBy')}>
        {#each [['case', 'loadList.groupCase'], ['kind', 'loadList.groupKind'], ['target', 'loadList.groupTarget'], ['none', 'loadList.groupNone']] as [k, key] (k)}
          <button type="button" role="radio" aria-checked={view.group === k} class:on={view.group === k} onclick={() => (view.group = k as LoadGroupKey)} data-testid="ll-group-{k}">{t(key)}</button>
        {/each}
      </div>
    </div>
    <div class="ll-line">
      <span class="ll-label">{t('loadList.sortBy')}</span>
      <select value={view.sort} onchange={(e) => (view.sort = e.currentTarget.value as LoadSortKey)} aria-label={t('loadList.sortBy')} data-testid="ll-sort">
        {#each SORTS as [k, key] (k)}<option value={k}>{key ? t(key) : '#'}</option>{/each}
      </select>
      <button type="button" class="ll-dir" onclick={() => (view.descending = !view.descending)} title={view.descending ? t('loadList.descending') : t('loadList.ascending')} aria-label={view.descending ? t('loadList.descending') : t('loadList.ascending')} data-testid="ll-sort-dir">{view.descending ? '▼' : '▲'}</button>
      <select value={caseFilter === null ? '' : String(caseFilter)} onchange={(e) => (view.caseFilter = e.currentTarget.value === '' ? null : Number(e.currentTarget.value))} aria-label={t('loadList.colCase')} data-testid="ll-filter-case">
        <option value="">{t('loadList.allCases')}</option>
        {#each cases as c (c.id)}<option value={String(c.id)}>{caseTitle(c.id)}</option>{/each}
      </select>
      <select value={kindFilter ?? ''} onchange={(e) => (view.kindFilter = (e.currentTarget.value || null) as LoadListKind | null)} aria-label={t('loadList.colKind')} data-testid="ll-filter-kind">
        <option value="">{t('loadList.allKinds')}</option>
        {#each kindsPresent as k (k)}<option value={k}>{kindName(k)}</option>{/each}
      </select>
    </div>
    <div class="ll-line">
      <label class="ll-all"><input type="checkbox" checked={allShownSelected} indeterminate={!allShownSelected && shownIds.some((id) => selected.has(id))}
        onchange={() => setSelection(allShownSelected ? [] : shownIds)} disabled={shownIds.length === 0} data-testid="ll-select-all" /> {t('loadList.selectAll')}</label>
      <span class="ll-count" data-testid="ll-count">{filtered.length === allRows.length ? tpn('loadList.count', allRows.length) : tpn('loadList.countOf', allRows.length, { shown: filtered.length })}</span>
    </div>
  </div>

  <LoadSelfWeightRules {inScope} />

  <div class="ll-body" bind:this={wrap} data-testid="load-tables">
    {#if allRows.length === 0}
      <p class="ll-empty">{t('loadList.empty')}</p>
    {:else if filtered.length === 0}
      <p class="ll-empty">{t('loadList.noMatch')}</p>
    {:else}
      {#if budget.before}<div use:budget.top aria-hidden="true" style="height: 1px"></div>{/if}
      {#each blocks as b, bi (b.key)}
        {#if view.group !== 'none'}
          {@const all = b.rows.every((r) => selected.has(r.id))}
          <div class="ll-group" data-testid="ll-group-row">
            <input type="checkbox" checked={all} indeterminate={!all && b.rows.some((r) => selected.has(r.id))} onchange={() => pickGroup(b.rows)} aria-label={t('loadList.selectGroup')} />
            <button type="button" class="ll-fold" onclick={() => toggle(b.key)} aria-expanded={open(b.key)}>
              <span aria-hidden="true">{open(b.key) ? '▾' : '▸'}</span> {groupTitle(b.key, b.rows)}
            </button>
            <span class="ll-n">{b.rows.length}</span>
          </div>
        {/if}
        {#if open(b.key)}
          {#each b.tables as tb, ti (tb.kind)}
            {@const rows = budget.slice(tb.loads, offsets[bi]![ti]!)}
            {#if rows.length}
              {#if view.group !== 'kind'}<div class="ll-kind">{kindName(tb.kind)}</div>{/if}
              <LoadTypeTable kind={tb.kind} loads={rows} showCase={view.group !== 'case'} {selected} onpick={pick} />
            {/if}
          {/each}
        {/if}
      {/each}
      {#if budget.after}<div use:budget.end aria-hidden="true" style="height: 1px"></div>{/if}
    {/if}
  </div>

  {#if selected.size > 0}
    <div class="ll-ops" data-testid="lt-ops">
      <span class="ll-ops-n">{tpn('loadList.selected', selected.size)}</span>
      <select value={destination} onchange={(e) => (toCase = Number(e.currentTarget.value))} aria-label={t('loadTables.toCase')} data-testid="lt-ops-case">
        {#each cases as c (c.id)}<option value={c.id}>{caseNameShown(c)}</option>{/each}
      </select>
      <label class="ll-k">× <input type="text" bind:value={factorText} data-testid="lt-ops-factor" /></label>
      <button type="button" class="pk-btn" disabled={factor === null} onclick={() => copyLoadsToCase([...selected], destination, factor ?? 1)} data-testid="lt-ops-copy">{t('loadTables.copy')}</button>
      <button type="button" class="pk-btn" onclick={() => moveLoadsToCase(own(selected), destination)} data-testid="lt-ops-move">{t('loadTables.move')}</button>
      <button type="button" class="pk-btn" disabled={factor === null} onclick={() => scaleLoads(own(selected), factor ?? 1)} data-testid="lt-ops-scale">{t('loadTables.scale')}</button>
      <button type="button" class="pk-btn ll-danger" onclick={del} data-testid="lt-ops-delete">{t('loadTables.delete')}</button>
    </div>
  {/if}

  {#if totalsFor.length}<LoadCaseTotals caseIds={totalsFor} />{/if}

  <div class="ll-code" data-testid="ll-code">
    <span class="ll-code-title">{t('loadList.code')}<InfoTip text={t('loadList.codeHint')} /></span>
    <button type="button" class="pk-btn" disabled={codeIds.size === 0} onclick={copyCode} data-testid="ll-copy-code">{selected.size ? tp('loadList.copySelected', { n: selected.size }) : tp('loadList.copyShown', { n: shownIds.length })}</button>
    <button type="button" class="pk-btn" class:on={pasting} onclick={() => { pasting = !pasting; pasteErrors = []; }} data-testid="ll-paste-code">{t('loadList.pasteCode')}</button>
    <button type="button" class="pk-btn" onclick={openCode} data-testid="ll-open-code">{t('loadList.openCode')} →</button>
  </div>
  {#if unclipped !== null}
    <div class="ll-paste">
      <textarea readonly value={unclipped} rows="4" spellcheck="false" onfocus={(e) => e.currentTarget.select()} aria-label={t('loadList.copyByHand')} data-testid="ll-unclipped"></textarea>
      <div class="ll-paste-actions"><span class="ll-hint">{t('loadList.copyByHand')}</span><button type="button" class="pk-btn" onclick={() => (unclipped = null)}>{t('ribbon.close')}</button></div>
    </div>
  {/if}
  {#if pasting}
    <div class="ll-paste">
      <textarea bind:value={pasteText} rows="5" spellcheck="false" placeholder={'load nodal3d 1 nodeId=4 fx=0 fy=0 fz=-10 mx=0 my=0 mz=0 caseId=1'} data-testid="ll-paste-text"></textarea>
      {#if pasteErrors.length}
        <ul class="ll-errors" data-testid="ll-paste-errors">
          {#each pasteErrors.slice(0, 6) as e, k (k)}<li>{tp('loadList.errorLine', { line: e.line })} {e.message}</li>{/each}
        </ul>
      {/if}
      <div class="ll-paste-actions">
        <button type="button" class="pk-btn ll-go" disabled={!pasteText.trim()} onclick={addFromCode} data-testid="ll-paste-add">{t('loadList.addFromCode')}</button>
        <button type="button" class="pk-btn" onclick={() => { pasting = false; pasteErrors = []; }}>{t('calcReport.cancel')}</button>
      </div>
    </div>
  {/if}
</section>

<style>
  .ll { display: flex; flex-direction: column; gap: 10px; padding: 8px 10px; font-size: 0.76rem; color: var(--st-text-2); min-height: 0; }
  .ll-bar { display: flex; flex-direction: column; gap: 6px; }
  .ll-line { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .ll-label { color: var(--st-text-3); min-width: 3.5rem; }
  .ll-seg { display: inline-flex; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); overflow: hidden; }
  .ll-seg button { padding: 3px 9px; border: none; background: none; color: var(--st-text-2); font: inherit; cursor: pointer; }
  .ll-seg button + button { border-left: 1px solid var(--st-hair); }
  .ll-seg button.on { background: var(--st-selected-bg, var(--st-surface-3)); color: var(--st-accent); }
  .ll-line select { font: inherit; padding: 2px 4px; max-width: 12rem; background: var(--st-bg); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); }
  .ll-dir { padding: 2px 7px; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); background: none; color: var(--st-accent); font: inherit; font-size: 0.66rem; cursor: pointer; }
  .ll-all { display: inline-flex; align-items: center; gap: 4px; cursor: pointer; }
  .ll-count { margin-left: auto; color: var(--st-text-3); font-family: var(--st-mono); font-size: 0.7rem; }
  .ll-empty { margin: 12px 0; color: var(--st-text-3); font-style: italic; text-align: center; }
  .ll-body { max-height: min(56vh, 620px); overflow: auto; border: 1px solid var(--st-hair); border-radius: var(--st-radius); background: var(--st-surface-2); }
  .ll-group { position: sticky; top: 0; z-index: 3; display: flex; align-items: center; gap: 8px; padding: 5px 8px; background: var(--st-surface); border-top: 1px solid var(--st-hair-strong); border-bottom: 1px solid var(--st-hair); }
  .ll-group input { margin: 0; }
  .ll-fold { display: inline-flex; gap: 6px; align-items: center; padding: 0; border: none; background: none; color: var(--st-text); font: inherit; font-weight: 600; cursor: pointer; }
  .ll-n { color: var(--st-text-3); font-family: var(--st-mono); font-size: 0.7rem; }
  .ll-kind { padding: 6px 8px 2px; font-size: 0.64rem; letter-spacing: 0.06em; text-transform: uppercase; color: var(--st-text-3); }
  .ll-ops, .ll-code { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .ll-ops { padding: 6px 8px; border: 1px solid var(--st-accent); border-radius: var(--st-radius); background: var(--st-surface); }
  .ll-ops-n { font-weight: 600; color: var(--st-text); margin-right: 4px; }
  .ll-ops select { font: inherit; max-width: 8rem; }
  .ll-k input { width: 3.5rem; font: inherit; }
  .ll-danger { color: var(--st-danger, #e06c6c); }
  .ll-code { padding-top: 6px; border-top: 1px solid var(--st-hair); }
  .ll-code-title { display: inline-flex; align-items: center; gap: 3px; margin-right: 4px; font-family: var(--st-mono); font-size: 0.66rem; letter-spacing: 0.1em; text-transform: uppercase; color: var(--st-text-3); }
  .pk-btn.on { border-color: var(--st-accent); color: var(--st-text); }
  .ll-paste { display: flex; flex-direction: column; gap: 6px; }
  .ll-paste textarea { width: 100%; box-sizing: border-box; font-family: var(--st-mono); font-size: 0.72rem; padding: 6px; resize: vertical; background: var(--st-bg); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); }
  .ll-errors { margin: 0; padding-left: 1rem; color: var(--st-danger, #e06c6c); font-size: 0.72rem; }
  .ll-paste-actions { display: flex; gap: 6px; }
  .ll-go { border-color: var(--st-accent); color: var(--st-text); }
  .ll-hint { flex: 1; color: var(--st-text-3); align-self: center; }
</style>
