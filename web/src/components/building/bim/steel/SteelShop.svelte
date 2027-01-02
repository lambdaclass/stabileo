<script lang="ts">
  import { cardTable } from '../../../../lib/ui/card-table';
  import { t, tp } from '../../../../lib/i18n';
  import { modelStore } from '../../../../lib/store';
  import { downloadBlob, downloadText } from '../../../../lib/store/file';
  import { figure, inUnit, massUnit, sayArea, sayLength } from '../../../../lib/building/format';
  import { currentShop, freshMarks, gradeOf, hasFile, keepMarks, kilos, mainOf, nameOf, shopCsv, shopZip, SHOP_LISTS, STOCK, type ShopList } from '../../../../lib/building/steel/shop/current';
  import type { Single, Unit } from '../../../../lib/building/steel/shop/units';
  import type { SteelModel } from '../../../../lib/building/steel/types';
  import { sheetItems } from '../../../../lib/building/sheets';
  import { bimUi } from '../../../../lib/building/ui.svelte';

  let { model }: { model: SteelModel } = $props();
  let list = $state<ShopList>('units'), open = $state(''), sent = $state('');
  const shop = $derived(currentShop(model)), fresh = $derived(freshMarks(shop));
  const unread = $derived(model.joints.some((j) => j.state === 'unread')), loose = $derived(model.joints.filter((j) => j.state !== 'holds').length), long = $derived(shop.singles.filter((x) => x.length > STOCK + 1e-6));
  const weight = $derived(shop.units.reduce((w, u) => w + u.weight * u.places.length, 0)), paint = $derived(shop.units.reduce((w, u) => w + u.paint * u.places.length, 0)), bolts = $derived(shop.bolts.reduce((n, b) => n + b.count, 0));
  const kg = (kN: number, d = 0) => kilos(kN).toFixed(d), totals = $derived([`${shop.units.reduce((n, u) => n + u.places.length, 0)} ${t('bim.shop.units').toLocaleLowerCase()}`, `${kg(weight)} ${massUnit()}`, tp('bim.shop.toPaint', { a: sayArea(paint) }), tp('bim.shop.nBolts', { n: bolts })]);
  const project = () => (modelStore.model.name || 'project').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'project';
  const show = (id: string) => { bimUi.steel.on = true; bimUi.steel.picked = id.split('#')[0]!; bimUi.view = 'space'; };
  const showUnit = (u: Unit) => show(u.places[0]!.ids[0]!);
  const unitWith = (s: Single): Unit | undefined => shop.units.find((u) => u.parts.some((p) => p.single === s));
  function toSheets() { bimUi.sheets.off = sheetItems(tp).map((i) => i.id).filter((i) => !i.startsWith('steel:')); bimUi.sheets.seen = ''; bimUi.sheets.at = 0; bimUi.view = 'sheets'; }
  function saveList() { downloadText(shopCsv(shop, list), `${project()}-${t(`bim.shop.${list}`)}.csv`, 'text/csv'); keepMarks(shop); sent = ''; }
  function saveAll() { const { bytes, files } = shopZip(shop, project()); downloadBlob(new Blob([bytes], { type: 'application/zip' }), `${project()}-${t('bim.table.shop')}.zip`); keepMarks(shop); sent = files === shop.singles.length ? tp('bim.shop.sentAll', { n: files }) : tp('bim.shop.sent', { n: files, m: shop.singles.length - files }); }
</script>

{#snippet mark(m: string)}<b class="mark">{m}</b>{#if fresh.has(m)}<span class="new">{t('bim.shop.new')}</span>{/if}{/snippet}

<div class="head">
  <div class="seg" role="tablist">{#each SHOP_LISTS as l (l)}<button role="tab" aria-selected={list === l} class:on={list === l} onclick={() => (list = l)} data-testid="shop-{l}">{t(`bim.shop.${l}`)}</button>{/each}</div>
  <p class="sum" data-testid="shop-sum">{totals.join(' · ')}</p>
  <button onclick={toSheets} data-testid="shop-sheets">{t('bim.shop.drawings')}</button>
  <button onclick={saveList} data-testid="shop-csv">CSV</button>
  <button class="go" onclick={saveAll} data-testid="shop-zip">{t('bim.shop.sendAll')}</button>
</div>
{#if long.length}<p class="warn" role="status" data-testid="shop-long">{tp('bim.shop.long', { m: long.map((x) => x.mark).join(', '), a: sayLength(STOCK) })}</p>{/if}
{#if unread}<p class="warn" role="status" data-testid="shop-loose">{t('bim.steel.solveFirst')}</p>{:else if loose}<p class="warn" role="status" data-testid="shop-loose">{tp('bim.shop.loose', { n: loose, m: model.joints.length })}</p>{/if}
{#if sent}<p role="status" data-testid="shop-sent">{sent}</p>{:else if fresh.size}<p role="status" data-testid="shop-fresh">{tp('bim.shop.fresh', { n: fresh.size })}</p>{/if}

{#if list === 'units'}
  <table class="st-cards" use:cardTable>
    <thead><tr><th>{t('bim.mark')}</th><th>{t('bim.shop.use')}</th><th>{t('bim.shop.profile')}</th><th class="n">{t('bim.count')}</th><th class="n">{inUnit(t('bim.length'), 'length')}</th><th class="n">{t('bim.weight')} ({massUnit()})</th><th class="n">{t('bim.shop.totalWeight')} ({massUnit()})</th><th class="n">{t('bim.shop.singles')}</th><th></th></tr></thead>
    <tbody>
      {#each shop.units as u (u.key)}
        <tr data-testid="shop-unit"><td>{@render mark(u.mark)}</td><td>{t(`bim.shop.use.${u.use}`)}</td><td class="nm">{mainOf(u)}</td><td class="n">{u.places.length}</td><td class="n">{figure(u.length, 'length', 3)}</td><td class="n">{kg(u.weight, 1)}</td><td class="n">{kg(u.weight * u.places.length)}</td><td class="n"><button class="link" aria-expanded={open === u.key} onclick={() => (open = open === u.key ? '' : u.key)}>{u.parts.reduce((n, p) => n + p.count, 0)} {open === u.key ? '▴' : '▾'}</button></td><td><button class="link" onclick={() => showUnit(u)}>{t('bim.shop.show')}</button></td></tr>
        {#if open === u.key}{#each u.parts as p (p.single.key)}<tr class="part" data-testid="shop-part"><td>{@render mark(p.single.mark)}</td><td></td><td class="nm">{nameOf(p.single)}</td><td class="n">{p.count}</td><td class="n">{figure(p.single.length, 'length', 3)}</td><td class="n">{kg(p.single.weight, 1)}</td><td class="n">{kg(p.single.weight * p.count, 1)}</td><td></td><td></td></tr>{/each}{/if}
      {/each}
    </tbody>
  </table>
{:else if list === 'singles'}
  <table class="st-cards" use:cardTable>
    <thead><tr><th>{t('bim.mark')}</th><th>{t('bim.shop.profile')}</th><th>{t('bim.material')}</th><th class="n">{t('bim.count')}</th><th class="n">{inUnit(t('bim.length'), 'length')}</th><th class="n">{t('bim.weight')} ({massUnit()})</th><th class="n">{t('bim.shop.totalWeight')} ({massUnit()})</th><th>{t('bim.shop.file')}</th><th></th></tr></thead>
    <tbody>{#each shop.singles as s (s.key)}<tr data-testid="shop-single"><td>{@render mark(s.mark)}</td><td class="nm">{nameOf(s)}</td><td>{gradeOf(s.materialId)}</td><td class="n">{s.count}</td><td class="n">{figure(s.length, 'length', 3)}</td><td class="n">{kg(s.weight, 2)}</td><td class="n">{kg(s.weight * s.count, 1)}</td><td>{hasFile(s) ? `${s.mark}.nc1` : t('bim.shop.noFile')}</td><td><button class="link" onclick={() => showUnit(unitWith(s)!)}>{t('bim.shop.show')}</button></td></tr>{/each}</tbody>
  </table>
{:else}
  <table class="st-cards" use:cardTable>
    <thead><tr><th>{t('bim.shop.bolt')}</th><th class="n">{t('bim.length')} (mm)</th><th>{t('bim.shop.grade')}</th><th class="n">{t('bim.count')}</th><th class="n">{t('bim.shop.washers')}</th></tr></thead>
    <tbody>{#each shop.bolts as b, i (i)}<tr data-testid="shop-bolt"><td class="nm">{b.anchor ? `${t('bim.shop.anchor')} ` : ''}M{b.d}</td><td class="n">{b.length}</td><td data-empty={b.grade ? undefined : ''}>{b.grade || '—'}</td><td class="n">{b.count}</td><td class="n">{b.anchor ? b.count : 2 * b.count}</td></tr>{/each}</tbody>
  </table>
{/if}

<style>
  .head { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding-bottom: 10px; }
  .seg { display: flex; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); overflow: hidden; }
  button { height: 30px; padding: 0 11px; font: inherit; font-size: 0.78rem; color: var(--st-text-2); background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); cursor: pointer; }
  .seg button { border: none; border-radius: 0; } .seg button + button { border-left: 1px solid var(--st-hair); } .seg .on { background: var(--st-selected-bg); color: var(--st-accent); font-weight: 600; }
  .go { background: var(--st-accent-fill); border-color: var(--st-accent-fill); color: var(--st-text-on-accent); font-weight: 600; }
  .sum { flex: 1; min-width: 220px; margin: 0; font-variant-numeric: tabular-nums; }
  p { margin: 0 0 10px; color: var(--st-text-2); font-size: 0.8rem; } .warn { color: var(--st-warn); }
  table { width: 100%; border-collapse: collapse; font-size: 0.79rem; font-variant-numeric: tabular-nums; } th, td { padding: 7px 10px; text-align: left; border-bottom: 1px solid var(--st-hair); } th { color: var(--st-text-2); font-weight: 600; white-space: nowrap; }
  thead th { position: sticky; top: 0; background: var(--st-bg); z-index: 1; } .n { text-align: right; white-space: nowrap; } .part td { background: var(--st-surface-2); } .part td:first-child { padding-left: 26px; }
  .mark { color: var(--st-text); } .new { margin-left: 6px; padding: 1px 5px; border-radius: 3px; background: var(--st-selected-bg); color: var(--st-accent); font-size: 0.68rem; }
  .link { height: auto; padding: 2px 0; border: none; background: none; color: var(--st-accent); } .link:hover { text-decoration: underline; }
  @media (max-width: 767px) { .n { text-align: left; } button { height: 40px; } .link { min-height: 32px; } .sum { order: 9; flex-basis: 100%; } .part td:first-child { padding-left: 0; } }
</style>
