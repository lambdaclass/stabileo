<script lang="ts">
  import { cardTable } from '../../../lib/ui/card-table';
  import { i18n, t } from '../../../lib/i18n';
  import { modelStore } from '../../../lib/store';
  import { architecture } from '../../../lib/store/architecture';
  import { downloadText } from '../../../lib/store/file';
  import { toQ, toVolume, unitQ, volumeUnit } from '../../../lib/store/display-units.svelte';
  import { figure, inUnit, volumeFigure } from '../../../lib/building/format';
  import { currentBuilding } from '../../../lib/building/project';
  import { csv, openingRows, roomRows, takeoff } from '../../../lib/building/quantities';
  import { currentNetwork } from '../../../lib/building/network/current';
  import { networkTally } from '../../../lib/building/network/tally';
  import { currentSteel } from '../../../lib/building/steel/current';
  import NetworkTable from './network/NetworkTable.svelte';
  import SteelShop from './steel/SteelShop.svelte';
  import { bimUi } from '../../../lib/building/ui.svelte';

  let table = $state<'takeoff' | 'rooms' | 'openings' | 'network' | 'shop'>('takeoff');
  let levelId = $state('');
  const b = $derived(currentBuilding()), steel = $derived(currentSteel()), tabs = $derived(steel.bars.size ? (['takeoff', 'rooms', 'openings', 'network', 'shop'] as const) : (['takeoff', 'rooms', 'openings', 'network'] as const));
  $effect(() => { if (table === 'shop' && !steel.bars.size) table = 'takeoff'; });
  const rows = $derived(takeoff(b, architecture(), (id) => modelStore.materials.get(id)?.rho, levelId || undefined));
  const rooms = $derived(roomRows(b).filter((r) => !levelId || r.levelId === levelId));
  const openings = $derived(openingRows(levelId ? { ...b, elements: b.elements.filter((e) => e.levelId === levelId) } : b));
  const levelOf = $derived(new Map(currentNetwork().elements.map((e) => [e.uid, e.levelId]))), tally = $derived(networkTally(currentNetwork().placed, (id) => !levelId || levelOf.get(id) === levelId));
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const show = (uids: string[]) => { const e = b.byUid.get(uids[0]!); if (e) bimUi.levelId = e.levelId; bimUi.view = 'plan'; bimUi.pick(uids); };
  const levelName = (id: string) => b.levels.find((l) => l.id === id)?.name ?? '';
  const total = $derived(rooms.reduce((s, r) => s + r.area, 0));

  function save() {
    const name = (modelStore.model.name || 'project').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'project', L = unitQ('length'), A = unitQ('planArea'), V = volumeUnit(), F = unitQ('force');
    const len = (v: number) => r2(toQ(v, 'length')), ar = (v: number) => r2(toQ(v, 'planArea'));
    const text = table === 'takeoff'
      ? csv([t('bim.kindLabel'), t('bim.typeLabel'), t('bim.count'), `${t('bim.length')} (${L})`, `${t('bim.area')} (${A})`, `${t('bim.volume')} (${V})`, `${t('bim.weight')} (${F})`], rows.map((r) => [t(`bim.kind.${r.kind}`), r.type, r.count, len(r.length), ar(r.area), r2(toVolume(r.volume)), r.weight === null ? '' : r2(toQ(r.weight, 'force'))]), i18n.locale)
      : table === 'rooms'
        ? csv([t('bim.number'), t('bim.name'), t('bim.level'), `${t('bim.area')} (${A})`, `${t('bim.perimeter')} (${L})`, `${t('bim.height')} (${L})`, t('bim.finish.floor'), t('bim.finish.walls'), t('bim.finish.ceiling')], rooms.map((r) => [r.number, r.name, levelName(r.levelId), ar(r.area), len(r.perimeter), len(r.height), r.finishes.floor ?? '', r.finishes.walls ?? '', r.finishes.ceiling ?? '']), i18n.locale)
        : table === 'network'
          ? csv([t('bim.net.system'), t('bim.net.piece'), t('bim.net.size'), `${t('bim.length')} (${L})`, t('bim.count')], [...tally.runs.map((r) => [r.system.name, t('bim.net.run'), r.size, len(r.length), '']), ...tally.fittings.map((f) => [f.system.name, `${t(`bim.net.fitting.${f.kind}`)}${f.turn === undefined ? '' : ` ${f.turn}°`}`, f.size, '', f.count])], i18n.locale)
        : csv([t('bim.kindLabel'), t('bim.typeLabel'), `${t('bim.width')} (${L})`, `${t('bim.height')} (${L})`, `${t('bim.sill')} (${L})`, t('bim.count'), t('bim.mark')], openings.map((r) => [t(`bim.kind.${r.kind}`), r.type, len(r.width), len(r.height), len(r.sill), r.count, r.marks.join(' ')]), i18n.locale);
    downloadText(text, `${name}-${t(`bim.table.${table}`)}.csv`, 'text/csv');
  }
</script>

<div class="tables" data-testid="bim-tables">
  <div class="bar">
    <div class="seg" role="tablist">{#each tabs as k (k)}<button role="tab" aria-selected={table === k} class:on={table === k} onclick={() => (table = k)} data-testid="table-{k}">{t(`bim.table.${k}`)}</button>{/each}</div>
    {#if table !== 'shop'}
      <select bind:value={levelId} aria-label={t('bim.level')}><option value="">{t('bim.wholeBuilding')}</option>{#each b.levels as l (l.id)}<option value={l.id}>{l.name}</option>{/each}</select>
      <button class="csv" onclick={save}>CSV</button>
    {/if}
  </div>
  <div class="scroll">
    {#if table === 'takeoff'}
      <table class="st-cards" use:cardTable>
        <thead><tr><th>{t('bim.kindLabel')}</th><th>{t('bim.typeLabel')}</th><th class="n">{t('bim.count')}</th><th class="n">{inUnit(t('bim.length'), 'length')}</th><th class="n">{inUnit(t('bim.area'), 'planArea')}</th><th class="n">{inUnit(t('bim.volume'), 'volume')}</th><th class="n">{inUnit(t('bim.weight'), 'force')}</th></tr></thead>
        {#each ['architecture', 'structure'] as const as g (g)}
          {@const list = rows.filter((r) => r.group === g)}
          {#if list.length}
            <tbody>
              <tr class="g"><th colspan="7">{t(`bim.${g}`)}</th></tr>
              {#each list as r (r.key)}<tr onclick={() => show(r.uids)} data-testid="takeoff-row"><td>{t(`bim.kind.${r.kind}`)}</td><td class="nm">{r.type}</td><td class="n">{r.count}</td><td class="n" data-empty={r.length ? undefined : ''}>{r.length ? figure(r.length, 'length', 2) : '—'}</td><td class="n" data-empty={r.area ? undefined : ''}>{r.area ? figure(r.area, 'planArea', 2) : '—'}</td><td class="n" data-empty={r.volume ? undefined : ''}>{r.volume ? volumeFigure(r.volume) : '—'}</td><td class="n" data-empty={r.weight ? undefined : ''}>{r.weight ? figure(r.weight, 'force', 1) : '—'}</td></tr>{/each}
            </tbody>
          {/if}
        {/each}
      </table>
      {#if !rows.length}<p>{t('bim.emptyTable')}</p>{/if}
    {:else if table === 'rooms'}
      <table class="st-cards" use:cardTable>
        <thead><tr><th>{t('bim.number')}</th><th>{t('bim.name')}</th><th>{t('bim.level')}</th><th class="n">{inUnit(t('bim.area'), 'planArea')}</th><th class="n">{inUnit(t('bim.perimeter'), 'length')}</th><th class="n">{inUnit(t('bim.height'), 'length')}</th><th>{t('bim.finish.floor')}</th><th>{t('bim.finish.walls')}</th><th>{t('bim.finish.ceiling')}</th></tr></thead>
        <tbody>
          {#each rooms as r (r.uid)}<tr onclick={() => show([r.uid])} data-testid="room-row"><td>{r.number}</td><td class="nm">{r.name}{#if !r.closed}<span class="open">{t('bim.roomOpenShort')}</span>{/if}</td><td>{levelName(r.levelId)}</td><td class="n">{figure(r.area, 'planArea', 2)}</td><td class="n">{figure(r.perimeter, 'length', 2)}</td><td class="n">{figure(r.height, 'length', 2)}</td><td>{r.finishes.floor ?? ''}</td><td>{r.finishes.walls ?? ''}</td><td>{r.finishes.ceiling ?? ''}</td></tr>{/each}
        </tbody>
        {#if rooms.length > 1}<tfoot><tr><th colspan="3">{t('bim.total')}</th><th class="n">{figure(total, 'planArea', 2)}</th><th colspan="5"></th></tr></tfoot>{/if}
      </table>
      {#if !rooms.length}<p>{t('bim.emptyRooms')}</p>{/if}
    {:else if table === 'shop'}<SteelShop model={steel} />
    {:else if table === 'network'}<NetworkTable {tally} onshow={(runs) => { bimUi.levelId = levelOf.get(runs[0]!) ?? bimUi.levelId; bimUi.view = 'plan'; bimUi.use('select'); bimUi.pick(runs); }} />
    {:else}
      <table class="st-cards" use:cardTable>
        <thead><tr><th>{t('bim.kindLabel')}</th><th>{t('bim.typeLabel')}</th><th class="n">{inUnit(t('bim.width'), 'length')}</th><th class="n">{inUnit(t('bim.height'), 'length')}</th><th class="n">{inUnit(t('bim.sill'), 'length')}</th><th class="n">{t('bim.count')}</th><th>{t('bim.mark')}</th></tr></thead>
        <tbody>{#each openings as r, i (i)}<tr onclick={() => show(r.uids)}><td>{t(`bim.kind.${r.kind}`)}</td><td class="nm">{r.type}</td><td class="n">{figure(r.width, 'length', 2)}</td><td class="n">{figure(r.height, 'length', 2)}</td><td class="n">{figure(r.sill, 'length', 2)}</td><td class="n">{r.count}</td><td>{r.marks.join(', ')}</td></tr>{/each}</tbody>
      </table>
      {#if !openings.length}<p>{t('bim.emptyTable')}</p>{/if}
    {/if}
  </div>
</div>

<style>
  .tables { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
  .bar { display: flex; gap: 8px; align-items: center; padding: 10px 14px; flex-wrap: wrap; }
  .seg { display: flex; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); overflow: hidden; }
  button, select { height: 30px; padding: 0 11px; font: inherit; font-size: 0.78rem; color: var(--st-text-2); background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); cursor: pointer; }
  .seg button { border: none; border-radius: 0; } .seg button + button { border-left: 1px solid var(--st-hair); }
  .seg .on { background: var(--st-selected-bg); color: var(--st-accent); font-weight: 600; }
  .csv { margin-left: auto; color: var(--st-text); }
  .scroll { flex: 1; overflow: auto; padding: 0 14px 20px; }
  table { border-collapse: collapse; width: 100%; font-size: 0.79rem; font-variant-numeric: tabular-nums; }
  th { text-align: left; font-weight: 600; color: var(--st-text-2); white-space: nowrap; } thead th { position: sticky; top: 0; background: var(--st-bg); z-index: 1; }
  th, td { padding: 7px 10px; border-bottom: 1px solid var(--st-hair); }
  .n { text-align: right; white-space: nowrap; }
  tbody tr:not(.g) { cursor: pointer; } tbody tr:not(.g):hover { background: var(--st-surface-2); }
  .g th { padding-top: 16px; color: var(--st-text); font-family: var(--st-display); }
  .open { margin-left: 8px; color: var(--st-warn); font-size: 0.72rem; }
  p { color: var(--st-text-2); font-size: 0.82rem; }
  @media (max-width: 767px) { .n { text-align: left; } .g { margin: 6px 0 0 !important; padding: 0 !important; border: 0 !important; background: none !important; } .g th { padding: 8px 0 4px; border: 0; } tfoot th:empty { display: none; } tfoot th { border: 0; padding: 0; } button, select { height: 40px; } .bar { padding: 8px 10px; } .scroll { padding: 0 10px 16px; } }
</style>
