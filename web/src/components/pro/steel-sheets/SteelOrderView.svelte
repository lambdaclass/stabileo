<script lang="ts">
  /** The order to the mill: a line per profile and grade with its weight, opening to how many pieces of each length it is cut into. */
  import { num } from '../../../lib/steel-sheets/format';
  import { t, tp } from '../../../lib/i18n';
  import { modelStore } from '../../../lib/store';
  import { cutSettings, orderRounding, setCutSettings } from '../../../lib/store/steel-sheets.svelte';
  import { STOCK_LENGTHS } from '../../../lib/steel-sheets/cut-list';
  import { cutPiecesOf } from '../../../lib/steel-sheets/export';
  import { ORDER_STEPS, byFamily, orderLines, orderTotal, sortLines, type OrderLine, type OrderSort } from '../../../lib/steel-sheets/order';
  import { ROLE_ORDER, type SteelRole } from '../../../lib/steel-sheets/groups';
  import type { SheetPiece } from '../../../lib/steel-sheets/sheet';
  import Tip from './Tip.svelte';

  let { pieces, levels, onopen }: { pieces: readonly SheetPiece[]; levels: readonly string[]; onopen: (p: SheetPiece) => void } = $props();

  let group = $state<'profile' | 'family'>('profile');
  let sort = $state<OrderSort>('weight');
  let role = $state<SteelRole | ''>('');
  let level = $state('');
  let opened = $state<ReadonlySet<string>>(new Set());

  const settings = $derived.by(() => { void modelStore.designData; return { ...cutSettings(), round: orderRounding() }; });
  const byKey = $derived(new Map(pieces.map((p) => [p.key, p])));
  const cut = $derived(cutPiecesOf(pieces, t));
  const keyOfName = $derived(new Map(cut.map((p) => [p.name, p.key])));
  const lines = $derived(sortLines(orderLines(cut, settings, { ...(role ? { role } : {}), ...(level ? { level } : {}) }), sort));
  const families = $derived(group === 'family' ? byFamily(lines).map((f) => ({ ...f, lines: sortLines(f.lines, sort) })) : null);
  const total = $derived(orderTotal(lines));
  const unverified = $derived(cut.filter((p) => p.verdict !== 'ok').length);
  const kg = (x: number) => num(x, 0);
  function toggle(k: string) { const n = new Set(opened); if (n.has(k)) n.delete(k); else n.add(k); opened = n; }
  function onWaste(e: Event) { const x = Number((e.currentTarget as HTMLInputElement).value); if (Number.isFinite(x) && x >= 0 && x <= 50) setCutSettings({ waste: x / 100 }); }
  const open = (name: string) => { const p = byKey.get(keyOfName.get(name) ?? ''); if (p) onopen(p); };
</script>

{#snippet line(l: OrderLine)}
  {@const isOpen = opened.has(l.key)}
  <tr class="ol" class:open={isOpen} onclick={() => toggle(l.key)} data-testid="steel-order-line" data-profile={l.profile}>
    <td class="pf"><button type="button" aria-expanded={isOpen}>{isOpen ? '▾' : '▸'} {l.profile}</button></td>
    <td>{l.grade}</td>
    <td class="n">{l.count}</td>
    <td class="br">{#each l.lengths.slice(0, 4) as x (x.cutLength)}<span class="chip">{x.count} × {num(x.cutLength, 2)}</span>{/each}{#if l.lengths.length > 4}<span class="dim">+{l.lengths.length - 4}</span>{/if}</td>
    <td class="n">{num(l.length, 1)}</td>
    <td class="n">{kg(l.netKg)}</td>
    <td class="n" data-testid="steel-order-bars">{l.bars}{#if l.tooLong}<span class="bad"> +{l.tooLong}</span>{/if}</td>
    <td class="n big" data-testid="steel-order-kg">{kg(l.orderKg)}</td>
  </tr>
  {#if isOpen}
    <tr class="od"><td colspan="8">
      <table class="sub" data-testid="steel-order-breakdown">
        <thead><tr><th class="n">{t('steelSheet.cut.cutLength')}</th><th class="n">{t('steelSheet.cut.count')}</th><th class="n">kg</th><th>{t('steelSheet.cut.pieces')}</th></tr></thead>
        <tbody>
          {#each l.lengths as x (x.cutLength)}
            <tr><td class="n">{num(x.cutLength, 3)}</td><td class="n">{x.count}</td><td class="n">{kg(x.kg)}</td>
              <td class="pcs">{#each x.names as name (name)}<button type="button" class="link" onclick={(e) => { e.stopPropagation(); open(name); }} data-testid="steel-order-piece">{name}</button>{/each}</td></tr>
          {/each}
        </tbody>
      </table>
      {#if l.tooLong}<p class="bad">{tp('steelSheet.order.special', { n: l.tooLong, L: settings.stock })}</p>{/if}
    </td></tr>
  {/if}
{/snippet}

<section class="sov" data-testid="steel-order">
  <div class="bar">
    <div class="seg" role="tablist" aria-label={t('steelSheet.order.groupBy')}>
      {#each ['profile', 'family'] as const as g (g)}<button type="button" role="tab" aria-selected={group === g} class:on={group === g} onclick={() => (group = g)} data-testid="steel-order-group-{g}">{t(`steelSheet.order.by.${g}`)}</button>{/each}
    </div>
    <label>{t('steelSheet.order.sort')}
      <select bind:value={sort} data-testid="steel-order-sort">
        {#each ['weight', 'profile', 'count'] as const as s (s)}<option value={s}>{t(`steelSheet.order.sort.${s}`)}</option>{/each}
      </select>
    </label>
    <select bind:value={role} aria-label={t('steelSheet.col.fn')} data-testid="steel-order-role">
      <option value="">{t('steelSheet.order.allRoles')}</option>
      {#each ROLE_ORDER as r (r)}<option value={r}>{t(`steelSheet.role.${r}`)}</option>{/each}
    </select>
    {#if levels.length > 1}
      <select bind:value={level} aria-label={t('steelSheet.col.level')} data-testid="steel-order-level">
        <option value="">{t('steelSheet.allLevels')}</option>
        {#each levels as l (l)}<option value={l}>{l}</option>{/each}
      </select>
    {/if}
    <span class="sep"></span>
    <label>{t('steelSheet.cut.stock')}
      <select value={settings.stock} onchange={(e) => setCutSettings({ stock: Number(e.currentTarget.value) })} data-testid="steel-cut-stock">
        {#each STOCK_LENGTHS as s (s)}<option value={s}>{s} m</option>{/each}
      </select>
    </label>
    <label>{t('steelSheet.cut.waste')} <input type="number" min="0" max="50" step="1" value={Math.round(settings.waste * 1000) / 10} onchange={onWaste} data-testid="steel-cut-waste" /></label>
    <label>{t('steelSheet.order.round')}
      <select value={settings.round} onchange={(e) => setCutSettings({ round: Number(e.currentTarget.value) })} data-testid="steel-order-round">
        {#each ORDER_STEPS as s (s)}<option value={s}>{s ? `${num(s / 1000, 1)} t` : t('steelSheet.order.round.none')}</option>{/each}
      </select>
    </label>
    <Tip text={t('steelSheet.order.hint')} />
  </div>
  {#if unverified}<p class="warn" role="alert" data-testid="steel-cut-unverified">{tp('steelSheet.cut.unverified', { n: unverified })}</p>{/if}

  {#if !lines.length}
    <p class="dim" data-testid="steel-order-empty">{t('steelSheet.cut.empty')}</p>
  {:else}
    <table class="tbl" data-testid="steel-order-table">
      <thead><tr>
        <th>{t('steelSheet.col.profile')}</th><th>{t('steelSheet.col.grade')}</th><th class="n">{t('steelSheet.cut.count')}</th><th>{t('steelSheet.order.breakdown')}</th>
        <th class="n">m</th><th class="n">{t('steelSheet.order.net')}</th><th class="n">{tp('steelSheet.cut.bars', { L: settings.stock })}</th><th class="n">{t('steelSheet.order.kg')}</th>
      </tr></thead>
      {#if families}
        {#each families as f (f.family)}
          <tbody data-testid="steel-order-family">
            <tr class="fh"><td colspan="2">{f.family}</td><td class="n">{f.count}</td><td></td><td></td><td class="n">{kg(f.netKg)}</td><td class="n">{f.bars}</td><td class="n big">{kg(f.orderKg)}</td></tr>
            {#each f.lines as l (l.key)}{@render line(l)}{/each}
          </tbody>
        {/each}
      {:else}
        <tbody>{#each lines as l (l.key)}{@render line(l)}{/each}</tbody>
      {/if}
      <tfoot><tr class="sum"><td colspan="2">{t('steelSheet.cut.total')}</td><td class="n">{total.count}</td><td></td><td></td><td class="n">{kg(total.netKg)}</td><td class="n">{total.bars}</td>
        <td class="n big" data-testid="steel-order-total">{kg(total.orderKg)} <span class="dim">({num(total.orderKg / 1000, 2)} t)</span></td></tr></tfoot>
    </table>
  {/if}
</section>

<style>
  .sov { display: flex; flex-direction: column; gap: 8px; font-size: 0.74rem; }
  .bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
  .sep { flex: 1; }
  .seg { display: flex; }
  .seg button { font: inherit; font-size: 0.74rem; padding: 4px 10px; border: 1px solid var(--st-hair-strong); background: var(--st-surface); color: var(--st-text-2); cursor: pointer; }
  .seg button:first-child { border-radius: 4px 0 0 4px; }
  .seg button:last-child { border-radius: 0 4px 4px 0; border-left: 0; }
  .seg button.on { background: var(--st-selected-bg); color: var(--st-text); border-color: var(--st-interactive); }
  label { display: inline-flex; align-items: center; gap: 4px; color: var(--st-text-2); }
  input, select { font: inherit; font-size: 0.74rem; height: 26px; background: var(--st-bg); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 4px; }
  input { width: 56px; }
  .seg button:focus-visible, input:focus-visible, select:focus-visible, .link:focus-visible, .pf button:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
  .warn { margin: 0; padding: 5px 8px; border-radius: 4px; background: color-mix(in srgb, var(--st-warn) 12%, transparent); color: var(--st-text); }
  .tbl { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  .tbl th { text-align: left; font-weight: 500; font-size: 0.64rem; letter-spacing: 0.04em; text-transform: uppercase; color: var(--st-text-3); padding: 6px; border-bottom: 1px solid var(--st-hair-strong); white-space: nowrap; position: sticky; top: 0; background: var(--st-surface); }
  .tbl td { padding: 5px 6px; border-bottom: 1px solid var(--st-hair); }
  .n { text-align: right; white-space: nowrap; }
  .big { font-weight: 600; }
  .ol { cursor: pointer; }
  .ol:hover { background: var(--st-surface-2); }
  .ol.open { background: var(--st-selected-bg); }
  .pf button { background: none; border: 0; padding: 0; font: inherit; font-weight: 600; color: var(--st-text); cursor: pointer; white-space: nowrap; }
  .br { display: flex; flex-wrap: wrap; gap: 4px; }
  .chip { padding: 0 6px; border-radius: 8px; background: var(--st-surface-3); color: var(--st-text-2); white-space: nowrap; }
  .fh td { background: var(--st-surface-2); font-weight: 600; }
  .od > td { background: var(--st-surface-2); padding: 6px 10px 8px 24px; }
  .sub { border-collapse: collapse; min-width: 320px; }
  .sub th { font-size: 0.62rem; text-transform: uppercase; color: var(--st-text-3); font-weight: 500; padding: 2px 8px; text-align: left; }
  .sub td { padding: 2px 8px; border-bottom: 1px solid var(--st-hair); }
  .pcs { display: flex; flex-wrap: wrap; gap: 4px; }
  .link { background: none; border: 0; padding: 0 2px; font: inherit; color: var(--st-interactive); cursor: pointer; text-decoration: underline; }
  .sum td { font-weight: 600; border-top: 1px solid var(--st-hair-strong); }
  .dim { color: var(--st-text-3); font-weight: 400; }
  .bad { color: var(--st-red-text); margin: 4px 0 0; }
</style>
