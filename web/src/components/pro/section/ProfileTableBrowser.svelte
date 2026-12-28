<script lang="ts">
  import { plainNumber } from '../../../lib/utils/units';
  /**
   * The catalogue as a table: every column the property card has, for every profile of the
   * chosen families, sortable by any of them and exportable.
   *
   * The values are `profileProperties`, the same the card shows, so a modulus derived from the
   * outline says so here too (in the cell's title) and an absent J is a dash, never a zero.
   * Computing them resolves each outline, about 0.7 ms a profile, so the table opens on one
   * family and keeps what it has computed.
   */
  import { untrack } from 'svelte';
  import { t } from '../../../lib/i18n';
  import type { ProfileSource, ProfileEntry, ProfileId } from '../../../lib/profiles/catalogue';
  import { sortableWhenCapped, tableRows } from '../../../lib/profiles/table-sort';
  import { scopeFamilies, scopeQuery, type CatalogueScope } from '../../../lib/profiles/catalogue-scope';
  import CatalogueScopeSelect from '../../catalogue/CatalogueScopeSelect.svelte';
  import FamilyCombobox from '../../catalogue/FamilyCombobox.svelte';
  import { profileProperties, PROPERTY_ORDER, type ProfileProperties, type PropertyKey } from '../../../lib/profiles/properties';
  import type { ProfileFamily } from '../../../lib/data/steel-profiles';
  import { downloadText } from '../../../lib/store/file';

  interface Props {
    source: ProfileSource;
    selected: ProfileId;
    onPick: (id: ProfileId) => void;
  }
  const { source, selected, onPick }: Props = $props();

  const initialFamily = untrack(() => source.byId(selected)?.family ?? source.families()[0]!);
  let families = $state<ProfileFamily[]>([initialFamily]);
  let scope = $state<CatalogueScope>('all');
  const scoped = $derived(scopeFamilies(source, scope));
  $effect(() => {
    const keep = families.filter((f) => scoped.includes(f));
    if (keep.length !== families.length) families = keep.length > 0 ? keep : scoped.slice(0, 1);
  });
  let text = $state('');
  let hMin = $state<number | null>(null);
  let hMax = $state<number | null>(null);
  const bound = (v: number | null) => (v === null || !Number.isFinite(v) ? undefined : v);
  let search: HTMLInputElement | undefined = $state();
  let wrapEl: HTMLDivElement | undefined = $state();
  let sortKey = $state<PropertyKey | 'name'>('height');
  let ascending = $state(true);

  const cache = new Map<ProfileId, ProfileProperties>();
  const propsOf = (e: ProfileEntry) => {
    let p = cache.get(e.id);
    if (!p) { p = profileProperties(e); cache.set(e.id, p); }
    return p;
  };

  // A typed name is looked for in every family in scope; the family filter is for browsing.
  const matched = $derived(source.list({
    families: text.trim() ? [] : families,
    text,
    ...scopeQuery(scope),
    heightMinMm: bound(hMin),
    heightMaxMm: bound(hMax),
  }));
  /** Resolving an outline costs about 0.7 ms, so a search across the whole catalogue is capped. */
  const SHOWN = 400;
  const capped = $derived(matched.length > SHOWN);
  const sortable = (k: PropertyKey | 'name') => !capped || sortableWhenCapped(k);
  const rows = $derived(tableRows(matched, sortKey, ascending, SHOWN, propsOf));

  let cursor = $state(-1);
  $effect(() => {
    const list = rows;
    cursor = untrack(() => Math.max(0, list.findIndex((r) => r.e.id === selected)));
  });
  $effect(() => {
    search?.focus();
  });
  $effect(() => {
    void cursor;
    wrapEl?.querySelector('[data-cursor="true"]')?.scrollIntoView({ block: 'nearest' });
  });
  function keydown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') { e.preventDefault(); cursor = Math.min(cursor + 1, rows.length - 1); return; }
    if (e.key === 'ArrowUp') { e.preventDefault(); cursor = Math.max(cursor - 1, 0); return; }
    if (e.key === 'Enter' && rows[cursor]) { e.preventDefault(); onPick(rows[cursor].e.id); }
  }

  const MARK: Partial<Record<string, string>> = { derivedFromTable: '†', derivedFromGeometry: '‡' };

  const SHORT: Record<PropertyKey, string> = {
    height: 'h', width: 'b', thickness: 't', rootRadius: 'r', area: 'A', mass: 'G',
    iy: 'Iy', iz: 'Iz', wy: 'Wy', wz: 'Wz', ry: 'ry', rz: 'rz', j: 'J',
  };
  const UNIT: Record<string, string> = { cm2: 'cm²', cm3: 'cm³', cm4: 'cm⁴', cm: 'cm', mm: 'mm', 'kg/m': 'kg/m' };
  const unitOf = (k: PropertyKey) => {
    const first = rows[0]?.p[k];
    return first ? UNIT[first.unit] ?? first.unit : '';
  };
  const fmt = (v: number | null) =>
    v == null ? '—' : plainNumber(v, v >= 100 ? 0 : v >= 10 ? 1 : 2);

  function sortBy(k: PropertyKey | 'name') {
    if (sortKey === k) ascending = !ascending;
    else { sortKey = k; ascending = true; }
  }
  function exportCsv() {
    const head = ['name', 'family', 'standard', ...PROPERTY_ORDER.map((k) => `${SHORT[k]} (${unitOf(k)})`)];
    const body = matched.map((e) => { const p = propsOf(e); return [e.name, e.family, e.standard, ...PROPERTY_ORDER.map((k) => p[k].value ?? '')]; });
    const csv = [head, ...body].map((r) => r.map((c) => (typeof c === 'string' && /[",;]/.test(c) ? `"${c.replace(/"/g, '""')}"` : String(c))).join(',')).join('\n');
    downloadText(csv, 'profiles.csv', 'text/csv');
  }
</script>

<div class="browser" data-testid="profile-table-browser">
  <div class="bar">
    <input type="search" bind:this={search} bind:value={text} onkeydown={keydown} placeholder={t('profileTable.search')}
           role="combobox" aria-expanded="true" aria-controls="profile-table-rows"
           aria-activedescendant={rows[cursor] ? `profile-row-${cursor}` : undefined} data-testid="profile-search" />
    <button type="button" onclick={exportCsv} data-testid="profile-table-csv">CSV</button>
  </div>
  <div class="filters">
    <CatalogueScopeSelect value={scope} codes={source.designCodes()} onchange={(v) => (scope = v)} testid="profile-table-scope" />
    <FamilyCombobox
      {source}
      families={scoped}
      value={families}
      onchange={(v) => (families = v)}
      multiple
      allowEmpty={false}
      showStandard={scope === 'all'}
      testid="profile-table-family"
    />
  </div>
  <div class="depth">
    <span>{t('steel.profileSelector.depthRange')}</span>
    <input type="number" min="0" step="10" bind:value={hMin} placeholder="min"
           aria-label={t('steel.profileSelector.depthMin')} data-testid="profile-hmin" />
    <input type="number" min="0" step="10" bind:value={hMax} placeholder="max"
           aria-label={t('steel.profileSelector.depthMax')} data-testid="profile-hmax" />
    <span>mm</span>
    <p class="count" role="status" data-testid="profile-count">
      {t('profileTable.count').replace('{n}', String(matched.length))}{capped ? ` · ${t('profileTable.capped').replace('{n}', String(SHOWN))}` : ''}
    </p>
  </div>
  <div class="wrap" bind:this={wrapEl}>
    <table>
      <thead>
        <tr>
          <th><button type="button" onclick={() => sortBy('name')}>{t('profileTable.name')}{sortKey === 'name' ? (ascending ? ' ▲' : ' ▼') : ''}</button></th>
          {#each PROPERTY_ORDER as k (k)}
            <th title={t(`steel.props.label.${k}`)}>
              <button type="button" data-testid="profile-table-sort-{k}" onclick={() => sortBy(k)} disabled={!sortable(k)}
                      title={sortable(k) ? undefined : t('profileTable.sortCapped').replace('{n}', String(SHOWN))}>
                {SHORT[k]}{sortKey === k ? (ascending ? ' ▲' : ' ▼') : ''}
              </button>
              <span class="u">{unitOf(k)}</span>
            </th>
          {/each}
        </tr>
      </thead>
      <tbody id="profile-table-rows" role="listbox">
        {#each rows as r, i (r.e.id)}
          <tr id="profile-row-{i}" role="option" aria-selected={r.e.id === selected} class:sel={r.e.id === selected} class:cur={i === cursor} data-cursor={i === cursor}
              data-testid="profile-table-row" onclick={() => onPick(r.e.id)} onmouseenter={() => (cursor = i)}>
            <td class="name"><button type="button" tabindex="-1" data-testid="profile-option-{r.e.id}"
                onclick={(ev) => { ev.stopPropagation(); onPick(r.e.id); }}>{r.e.name}</button>
              {#if r.e.standardDiffersFromFamily}<span class="own-std" title={r.e.standard}
                data-testid="profile-own-std-{r.e.id}">{r.e.standardsBody}</span>{/if}</td>
            {#each PROPERTY_ORDER as k (k)}
              {@const qv = r.p[k]}
              <td title={qv.basis === 'tabulated' ? '' : t(qv.noteKey ?? `steel.props.basis.title.${qv.basis}`)}
                  class:derived={qv.basis !== 'tabulated'}>{fmt(qv.value)}{#if MARK[qv.basis] && qv.value != null}<sup class="mark">{MARK[qv.basis]}</sup>{/if}</td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
    {#if rows.length === 0}
      <p class="empty" data-testid="profile-empty">{t('steel.profileSelector.empty')}</p>
    {/if}
  </div>
  <p class="legend" data-testid="profile-basis-legend">
    {#each ['derivedFromTable', 'derivedFromGeometry'] as b (b)}
      <span title={t(`steel.props.basis.title.${b}`)}><sup class="mark">{MARK[b]}</sup>{t(`steel.props.basis.${b}`)}</span>
    {/each}
  </p>
</div>

<style>
  .browser { display: flex; flex-direction: column; gap: 4px; min-height: 0; height: 100%; }
  .bar { display: flex; gap: 6px; }
  .bar input { flex: 1; }
  input, button { font-size: 0.74rem; }
  input { background: var(--st-bg); color: var(--st-text); border: 1px solid var(--st-surface-3); border-radius: 3px; padding: 3px 5px; }
  .bar button { padding: 1px 6px; background: transparent; color: var(--st-text-2); border: 1px solid var(--st-hair); border-radius: 3px; cursor: pointer; }
  .filters { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr); gap: 8px; }
  .depth { display: flex; align-items: center; gap: 4px; font-size: 0.74rem; color: var(--st-text-2); }
  .depth input { width: 3.6rem; text-align: right; }
  .count { margin: 0 0 0 auto; font-size: 0.74rem; color: var(--st-text-3); }
  tr.cur td { background: var(--st-hair); }
  .own-std {
    font-family: var(--st-mono, monospace); font-size: 0.74rem; color: var(--st-text-3);
    border: 1px solid var(--st-hair); border-radius: 2px; padding: 0 3px; margin-left: 4px;
  }
  .empty { margin: 8px; font-size: 0.74rem; color: var(--st-text-3); }
  .browser :is(button, input, select):focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
  .mark { font-size: 0.74rem; color: var(--st-text-3); margin-left: 1px; }
  .legend { display: flex; gap: 12px; margin: 0; font-size: 0.74rem; color: var(--st-text-3); }
  .wrap { overflow: auto; flex: 1; min-height: 0; max-height: 440px; border: 1px solid var(--st-hair); border-radius: 3px; }
  table { border-collapse: collapse; font-size: 0.74rem; width: 100%; }
  th { position: sticky; top: 0; background: var(--st-surface-2); color: var(--st-text-3); font-weight: normal; padding: 2px 4px; text-align: right; white-space: nowrap; }
  th:first-child { text-align: left; }
  th button:disabled { opacity: 0.45; cursor: default; }
  th button { background: none; border: none; color: var(--st-text-2); cursor: pointer; padding: 0; font-size: 0.74rem; }
  th .u { display: block; font-size: 0.74rem; }
  td { padding: 1px 4px; text-align: right; font-family: var(--st-mono, monospace); color: var(--st-text); white-space: nowrap; border-top: 1px solid var(--st-hair); }
  td.derived { color: var(--st-text-2); }
  td.name { text-align: left; }
  td.name button { background: none; border: none; padding: 0; color: inherit; font: inherit; cursor: pointer; }
  tr { cursor: pointer; }
  tr:hover td { background: var(--st-surface-2); }
  tr.sel td { background: var(--st-selected-bg); }
</style>
