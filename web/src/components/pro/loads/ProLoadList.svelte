<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { modelStore, uiStore } from '../../../lib/store';
  import { t, tp, tpn } from '../../../lib/i18n';
  import { caseNameShown } from '../../../lib/axes/case-names';
  import { fmtQ, unitQ } from '../../../lib/store/display-units.svelte';
  import { plainNumber } from '../../../lib/utils/units';
  import { parseDecimal } from '../../../lib/utils/numeric-input';
  import { progressiveLimit } from '../../../lib/utils/progressive-rows.svelte';
  import { axesStore } from '../../../lib/axes/axes.svelte';
  import InfoTip from '../../InfoTip.svelte';
  import { groupRows, loadRow, LOAD_LIST_KINDS, sortRows, type LoadGroupKey, type LoadListKind, type LoadPart, type LoadRow, type LoadSortKey } from '../../../lib/model/loads/load-list';
  import { loadsToCode } from '../../../lib/model/code/load-code';
  import { addLoadsFromCode, moveLoadsToCase, removeLoads, scaleLoads } from '../../../lib/store/load-ops';
  import type { CodeError } from '../../../lib/model/code/format';
  import { codeFocus, loadListView as view } from '../../../lib/store/loads-panel-view.svelte';

  const cases = $derived(modelStore.model.loadCases);
  const caseIndex = $derived(new Map(cases.map((c, i) => [c.id, i])));
  const caseOrder = (id: number) => caseIndex.get(id) ?? 1e6 + id;
  const caseOf = (id: number) => cases.find((c) => c.id === id);

  const allRows = $derived(modelStore.loads.map(loadRow));
  const kindsPresent = $derived(LOAD_LIST_KINDS.filter((k) => allRows.some((r) => r.kind === k)));
  const filtered = $derived(allRows.filter((r) => (view.caseFilter === null || r.caseId === view.caseFilter) && (view.kindFilter === null || r.kind === view.kindFilter)));
  const sorted = $derived(sortRows(filtered, view.sort, view.descending, caseOrder));
  const groups = $derived(groupRows(sorted, view.group, caseOrder));

  type Item = { head: true; key: string; rows: LoadRow[] } | { head: false; row: LoadRow };
  let collapsed = $state(new Set<string>());
  const items = $derived(groups.flatMap((g): Item[] => [
    ...(view.group === 'none' ? [] : [{ head: true as const, key: g.key, rows: g.rows }]),
    ...(collapsed.has(g.key) ? [] : g.rows.map((row) => ({ head: false as const, row }))),
  ]));
  const budget = progressiveLimit(() => items.length, 40, 120);

  let wrap = $state<HTMLDivElement | null>(null);
  $effect(() => {
    const ids = [...uiStore.selectedLoads];
    if (ids.length !== 1) return;
    untrack(() => {
      const id = ids[0]!;
      const group = groups.find((g) => g.rows.some((r) => r.id === id));
      if (group && collapsed.has(group.key)) { const next = new Set(collapsed); next.delete(group.key); collapsed = next; }
      void tick().then(() => {
        const i = items.findIndex((it) => !it.head && it.row.id === id);
        if (i < 0) return;
        budget.reach(i);
        void tick().then(() => wrap?.querySelector(`tr[data-id="${id}"]`)?.scrollIntoView({ block: 'nearest' }));
      });
    });
  });

  const selected = $derived(new Set([...uiStore.selectedLoads].filter((id) => allRows.some((r) => r.id === id))));
  const shownIds = $derived(filtered.map((r) => r.id));
  const allShownSelected = $derived(shownIds.length > 0 && shownIds.every((id) => selected.has(id)));

  function setSelection(ids: Iterable<number>) {
    uiStore.selectMode = 'loads';
    uiStore.selectedLoads = new Set(ids);
  }
  let anchor: number | null = null;
  function pick(id: number, e: MouseEvent | KeyboardEvent) {
    const order = items.flatMap((it) => (it.head ? [] : [it.row.id]));
    if (e.shiftKey && anchor !== null) {
      const [i, j] = [order.indexOf(anchor), order.indexOf(id)].sort((a, b) => a - b);
      setSelection(new Set([...selected, ...order.slice(i, j + 1)]));
      return;
    }
    anchor = id;
    if (e.metaKey || e.ctrlKey || (e.target as HTMLElement).tagName === 'INPUT') {
      const next = new Set(selected);
      if (next.has(id)) next.delete(id); else next.add(id);
      setSelection(next);
    } else setSelection([id]);
  }
  function pickGroup(rows: LoadRow[]) {
    const ids = rows.map((r) => r.id);
    const all = ids.every((id) => selected.has(id));
    setSelection(all ? [...selected].filter((id) => !ids.includes(id)) : new Set([...selected, ...ids]));
  }
  function toggle(key: string) {
    const next = new Set(collapsed);
    if (next.has(key)) next.delete(key); else next.add(key);
    collapsed = next;
  }
  function sortBy(key: LoadSortKey) {
    if (view.sort === key) view.descending = !view.descending;
    else { view.sort = key; view.descending = key === 'value'; }
  }

  const kindName = (k: LoadListKind) => t(`loadList.kind.${k}`);
  const targetName = (r: LoadRow) => tp(`loadList.target.${r.target.kind}`, { id: r.target.id });
  function groupTitle(key: string, rows: LoadRow[]): string {
    if (view.group === 'case') { const c = caseOf(Number(key)); return c ? `${c.type ? `${c.type} · ` : ''}${caseNameShown(c)}` : `#${key}`; }
    if (view.group === 'kind') return kindName(key as LoadListKind);
    return targetName(rows[0]!);
  }
  const num = (p: LoadPart, v: number) => (p.quantity === 'permille' ? `${plainNumber(v, 4)} ‰` : `${fmtQ(v, p.quantity)}`);
  const unit = (p: LoadPart) => (p.quantity === 'permille' ? '' : ` ${unitQ(p.quantity)}`);
  const partText = (p: LoadPart) => `${p.label} ${num(p, p.value)}${p.to !== undefined && p.to !== p.value ? ` → ${num(p, p.to)}` : ''}${unit(p)}`;
  const atText = (r: LoadRow) => (r.at ? (r.at.b !== undefined ? `${fmtQ(r.at.a, 'length')}–${fmtQ(r.at.b, 'length')} ${unitQ('length')}` : `a = ${fmtQ(r.at.a, 'length')} ${unitQ('length')}`) : '');

  // ── On the selection ──
  let toCase = $state<number | null>(null);
  let factorText = $state('1');
  const factor = $derived(parseDecimal(factorText));
  const destination = $derived(toCase !== null && caseOf(toCase) ? toCase : (cases[0]?.id ?? 1));
  const own = (ids: Iterable<number>) => [...ids].filter((id) => !allRows.find((r) => r.id === id)?.defined);
  function del() {
    const mine = own(selected);
    if (mine.length < selected.size) uiStore.toast(t('floorLoad.readOnlyLoad'), 'info');
    removeLoads(mine);
    setSelection([]);
  }

  // ── Code ──
  const axes = () => (axesStore.frame.identity ? undefined : axesStore.choice);
  const codeIds = $derived(selected.size ? selected : new Set(shownIds));
  async function copyCode() {
    const code = loadsToCode(modelStore.snapshot(), codeIds, axes());
    try {
      await navigator.clipboard.writeText(code);
      uiStore.toast(tpn('loadList.copied', codeIds.size), 'success');
    } catch {
      pasting = true;
      pasteText = code;
    }
  }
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

  const GROUPED_COLUMN: Record<LoadGroupKey, LoadSortKey | null> = { case: 'case', kind: 'kind', target: 'target', none: null };
  const COLS: Array<{ key: LoadSortKey; label: string; cls?: string }> = $derived([
    { key: 'id' as const, label: '#', cls: 'll-id' },
    { key: 'case' as const, label: t('loadList.colCase') },
    { key: 'kind' as const, label: t('loadList.colKind') },
    { key: 'target' as const, label: t('loadList.colTarget') },
    { key: 'value' as const, label: t('loadList.colValue') },
  ].filter((c) => c.key !== GROUPED_COLUMN[view.group]));
  const shows = (key: LoadSortKey) => COLS.some((c) => c.key === key);
</script>

<section class="ll" data-testid="load-list">
  <div class="ll-bar">
    <div class="ll-group-by">
    <span class="ll-seg-label">{t('loadList.groupBy')}</span>
    <div class="ll-seg" role="radiogroup" aria-label={t('loadList.groupBy')}>
      {#each [['case', 'loadList.groupCase'], ['kind', 'loadList.groupKind'], ['target', 'loadList.groupTarget'], ['none', 'loadList.groupNone']] as [k, key] (k)}
        <button type="button" role="radio" aria-checked={view.group === k} class:on={view.group === k} onclick={() => (view.group = k as LoadGroupKey)} data-testid="ll-group-{k}">{t(key)}</button>
      {/each}
    </div>
    </div>
    <div class="ll-filters">
      <select value={view.caseFilter === null ? '' : String(view.caseFilter)} onchange={(e) => (view.caseFilter = e.currentTarget.value === '' ? null : Number(e.currentTarget.value))} aria-label={t('loadList.colCase')} data-testid="ll-filter-case">
        <option value="">{t('loadList.allCases')}</option>
        {#each cases as c (c.id)}<option value={String(c.id)}>{c.type ? `${c.type} · ` : ''}{caseNameShown(c)}</option>{/each}
      </select>
      <select value={view.kindFilter ?? ''} onchange={(e) => (view.kindFilter = (e.currentTarget.value || null) as LoadListKind | null)} aria-label={t('loadList.colKind')} data-testid="ll-filter-kind">
        <option value="">{t('loadList.allKinds')}</option>
        {#each kindsPresent as k (k)}<option value={k}>{kindName(k)}</option>{/each}
      </select>
      <span class="ll-count" data-testid="ll-count">{filtered.length === allRows.length ? tpn('loadList.count', allRows.length) : tpn('loadList.countOf', allRows.length, { shown: filtered.length })}</span>
    </div>
  </div>

  {#if allRows.length === 0}
    <p class="ll-empty">{t('loadList.empty')}</p>
  {:else if filtered.length === 0}
    <p class="ll-empty">{t('loadList.noMatch')}</p>
  {:else}
    <div class="ll-wrap" bind:this={wrap}>
      <table class="ll-table">
        <thead><tr>
          <th class="ll-check"><input type="checkbox" checked={allShownSelected} indeterminate={!allShownSelected && shownIds.some((id) => selected.has(id))}
            onchange={() => setSelection(allShownSelected ? [] : shownIds)} aria-label={t('loadList.selectAll')} data-testid="ll-select-all" /></th>
          {#each COLS as c (c.key)}
            <th class={c.cls} aria-sort={view.sort === c.key ? (view.descending ? 'descending' : 'ascending') : 'none'}>
              <button type="button" class="ll-sort" class:on={view.sort === c.key} onclick={() => sortBy(c.key)} data-testid="ll-sort-{c.key}">
                {c.label}<span class="ll-arrow" aria-hidden="true">{view.sort === c.key ? (view.descending ? '▼' : '▲') : '↕'}</span>
              </button>
            </th>
          {/each}
          <th>{t('loadList.colAt')}</th>
        </tr></thead>
        <tbody>
          {#each budget.slice(items) as it, i (it.head ? `g:${it.key}` : it.row.id)}
            {#if it.head}
              {@const all = it.rows.every((r) => selected.has(r.id))}
              <tr class="ll-group" data-testid="ll-group-row">
                <td class="ll-check"><input type="checkbox" checked={all} indeterminate={!all && it.rows.some((r) => selected.has(r.id))} onchange={() => pickGroup(it.rows)} aria-label={t('loadList.selectGroup')} /></td>
                <td colspan={COLS.length + 1}>
                  <button type="button" class="ll-fold" onclick={() => toggle(it.key)} aria-expanded={!collapsed.has(it.key)}>
                    <span aria-hidden="true">{collapsed.has(it.key) ? '▸' : '▾'}</span> {groupTitle(it.key, it.rows)}
                    <span class="ll-n">{it.rows.length}</span>
                  </button>
                </td>
              </tr>
            {:else}
              {@const r = it.row}
              {@const c = caseOf(r.caseId)}
              <tr class:sel={selected.has(r.id)} onclick={(e) => pick(r.id, e)} data-testid="ll-row" data-id={r.id} data-index={i}>
                <td class="ll-check"><input type="checkbox" checked={selected.has(r.id)} onclick={(e) => { e.stopPropagation(); pick(r.id, e); }} aria-label={`#${r.id}`} /></td>
                <td class="ll-id">{r.id}</td>
                {#if shows('case')}<td class="ll-case" title={c ? caseNameShown(c) : ''}>{#if c}<span class="ll-type">{c.type || '—'}</span> {caseNameShown(c)}{:else}#{r.caseId}{/if}</td>{/if}
                {#if shows('kind')}<td>{kindName(r.kind)}{#if r.defined}<span class="ll-def" title={t('loadList.defined')}>⟲</span>{/if}</td>{/if}
                {#if shows('target')}<td class="ll-target">{targetName(r)}</td>{/if}
                <td class="ll-value">{r.parts.map(partText).join(' · ')}</td>
                <td class="ll-at">{atText(r)}</td>
              </tr>
            {/if}
          {/each}
        </tbody>
      </table>
    </div>
  {/if}

  {#if selected.size > 0}
    <div class="ll-ops" data-testid="ll-ops">
      <span class="ll-ops-n">{tpn('loadList.selected', selected.size)}</span>
      <select value={destination} onchange={(e) => (toCase = Number(e.currentTarget.value))} aria-label={t('loadTables.toCase')} data-testid="ll-ops-case">
        {#each cases as c (c.id)}<option value={c.id}>{caseNameShown(c)}</option>{/each}
      </select>
      <button type="button" class="pk-btn" onclick={() => moveLoadsToCase(own(selected), destination)} data-testid="ll-ops-move">{t('loadTables.move')}</button>
      <label class="ll-k">× <input type="text" bind:value={factorText} data-testid="ll-ops-factor" /></label>
      <button type="button" class="pk-btn" disabled={factor === null} onclick={() => scaleLoads(own(selected), factor ?? 1)} data-testid="ll-ops-scale">{t('loadTables.scale')}</button>
      <button type="button" class="pk-btn ll-danger" onclick={del} data-testid="ll-ops-delete">{t('loadTables.delete')}</button>
    </div>
  {/if}

  <div class="ll-code" data-testid="ll-code">
    <span class="ll-code-title">{t('loadList.code')}<InfoTip text={t('loadList.codeHint')} /></span>
    <button type="button" class="pk-btn" disabled={codeIds.size === 0} onclick={copyCode} data-testid="ll-copy-code">{selected.size ? tp('loadList.copySelected', { n: selected.size }) : tp('loadList.copyShown', { n: shownIds.length })}</button>
    <button type="button" class="pk-btn" class:on={pasting} onclick={() => { pasting = !pasting; pasteErrors = []; }} data-testid="ll-paste-code">{t('loadList.pasteCode')}</button>
    <button type="button" class="pk-btn" onclick={openCode} data-testid="ll-open-code">{t('loadList.openCode')} →</button>
  </div>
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
  .ll { display: flex; flex-direction: column; gap: 8px; padding: 8px 10px; font-size: 0.76rem; color: var(--st-text-2); min-height: 0; }
  .ll-bar { display: flex; flex-direction: column; gap: 6px; }
  .ll-seg { display: inline-flex; align-items: center; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); overflow: hidden; }
  .ll-group-by { display: flex; align-items: center; gap: 8px; }
  .ll-seg-label { color: var(--st-text-3); }
  .ll-seg button { padding: 3px 9px; border: none; background: none; color: var(--st-text-2); font: inherit; cursor: pointer; }
  .ll-seg button + button { border-left: 1px solid var(--st-hair); }
  .ll-seg button.on { background: var(--st-selected-bg, var(--st-surface-3)); color: var(--st-accent); }
  .ll-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .ll-filters select { font: inherit; padding: 2px 4px; max-width: 13rem; background: var(--st-bg); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); }
  .ll-count { margin-left: auto; color: var(--st-text-3); font-family: var(--st-mono); font-size: 0.7rem; }
  .ll-empty { margin: 12px 0; color: var(--st-text-3); font-style: italic; text-align: center; }
  .ll-wrap { max-height: min(52vh, 560px); overflow: auto; border: 1px solid var(--st-hair); border-radius: var(--st-radius); background: var(--st-surface-2); }
  .ll-table { width: 100%; border-collapse: collapse; }
  .ll-table th { position: sticky; top: 0; z-index: 2; background: var(--st-surface-3); text-align: left; font-weight: 400; padding: 0; white-space: nowrap; }
  .ll-table th:last-child { padding: 4px 6px; color: var(--st-text-3); }
  .ll-sort { display: inline-flex; gap: 4px; align-items: center; width: 100%; padding: 4px 6px; border: none; background: none; color: var(--st-text-3); font: inherit; cursor: pointer; text-align: left; }
  .ll-sort:hover, .ll-sort.on { color: var(--st-text); }
  .ll-arrow { font-size: 0.6rem; opacity: 0.6; }
  .ll-sort.on .ll-arrow { opacity: 1; color: var(--st-accent); }
  .ll-table td { padding: 3px 6px; border-top: 1px solid var(--st-hair); white-space: nowrap; }
  .ll-table tbody tr:not(.ll-group) { cursor: pointer; }
  .ll-table tbody tr:not(.ll-group):hover { background: var(--st-surface-3); }
  .ll-table tr.sel { background: var(--st-selected-bg, var(--st-surface-3)); box-shadow: inset 2px 0 0 var(--st-accent); }
  .ll-check { width: 22px; text-align: center; padding-left: 6px !important; }
  .ll-check input { margin: 0; }
  .ll-id { width: 3rem; font-family: var(--st-mono); color: var(--st-text-3); }
  .ll-case { max-width: 11rem; overflow: hidden; text-overflow: ellipsis; color: var(--st-text); }
  .ll-type { font-family: var(--st-mono); font-size: 0.68rem; color: var(--st-accent); }
  .ll-target { font-family: var(--st-mono); }
  .ll-value { font-family: var(--st-mono); color: var(--st-text); }
  .ll-at { font-family: var(--st-mono); color: var(--st-text-3); }
  .ll-def { margin-left: 4px; color: var(--st-text-3); }
  .ll-group td { background: var(--st-surface); border-top: 1px solid var(--st-hair-strong); }
  .ll-fold { display: inline-flex; gap: 6px; align-items: center; padding: 0; border: none; background: none; color: var(--st-text); font: inherit; font-weight: 600; cursor: pointer; }
  .ll-n { font-weight: 400; color: var(--st-text-3); font-size: 0.7rem; }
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
</style>
