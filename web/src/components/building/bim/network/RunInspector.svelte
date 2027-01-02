<script lang="ts">
  import { t, tp } from '../../../../lib/i18n';
  import { bimUi } from '../../../../lib/building/ui.svelte';
  import { currentBuilding } from '../../../../lib/building/project';
  import { sayLength } from '../../../../lib/building/format';
  import { currentNetwork, network, updateRuns } from '../../../../lib/building/network/current';
  import { COLOUR, saySection } from '../../../../lib/building/network/look';
  import { BAD, passStates } from '../../../../lib/building/network/pass-state';
  import { connected, over } from '../../../../lib/building/network/route';
  import { sameSection, TRADE } from '../../../../lib/building/network/types';
  import UnitInput from '../../../UnitInput.svelte';
  import PipeSize from './PipeSize.svelte';

  let { onremove, onclose }: { onremove: () => void; onclose: () => void } = $props();
  const now = $derived(currentNetwork()), b = $derived(currentBuilding()), ids = $derived(new Set([...bimUi.selected].filter((id) => now.runs.has(id))));
  const list = $derived([...ids].map((id) => now.runs.get(id)!)), one = $derived(list[0]!), system = $derived(list.every((r) => r.system.id === one.system.id) ? one.system : null);
  const alike = $derived(list.every((r) => sameSection(r.size, one.size))), own = $derived(list.some((r) => r.run.size));
  const low = $derived(list.reduce((m, r) => (Math.min(r.a[2], r.b[2]) < m ? Math.min(r.a[2], r.b[2]) : m), Infinity));
  const met = $derived(now.meetings.filter((m) => m.kind !== 'inside' && (ids.has(m.run) || ids.has(m.other))));
  const states = $derived(met.some((m) => m.kind === 'pass') ? passStates() : null);
  const what = (m: (typeof met)[number]) => m.what === 'run' ? now.runs.get(ids.has(m.run) ? m.other : m.run)?.system.name : m.joint ? t(`bim.steel.kind.${m.joint.kind}`) : `${t(`bim.kind.${m.what}`)} ${b.byUid.get(m.other)?.mark ?? ''}`;
</script>

{#if one}
  <aside data-testid="run-inspector">
    <header><strong><span class="dot" style:background={COLOUR[one.system.service]}></span>{system?.name ?? t('bim.net.title')}</strong><button class="x" onclick={onclose} aria-label={t('account.close')}>×</button></header>
    <dl>{#if list.length > 1}<dt>{t('bim.count')}</dt><dd>{list.length}</dd>{/if}<dt>{t('bim.length')}</dt><dd data-testid="run-length">{sayLength(list.reduce((s, r) => s + r.length, 0))}</dd></dl>
    <label>{t('bim.net.system')}<select value={system?.id ?? ''} onchange={(e) => updateRuns(new Set([...ids].flatMap((id) => [...connected(network(), id)])), { systemId: e.currentTarget.value })}>{#if !system}<option value="" disabled></option>{/if}{#each network().systems.filter((s) => TRADE[s.service] === TRADE[one.system.service]) as s (s.id)}<option value={s.id}>{s.name}</option>{/each}</select></label>
    <div class="lb">{t('bim.net.size')}<PipeSize size={one.size} shape={TRADE[one.system.service] === 'duct'} onchange={(size) => updateRuns(ids, { size })} /></div>
    {#if !alike}<p class="sub">{t('bim.net.mixed')}</p>{/if}
    {#if own}<button onclick={() => updateRuns(ids, { size: null })} data-testid="run-size-back">{tp('bim.net.asSystem', { size: saySection(one.system.size) })}</button>{/if}
    <label>{t('bim.net.height')}<span><UnitInput value={over(b.levels, bimUi.levelId, low)} qty="length" onchange={(v) => updateRuns(ids, { raise: v - over(b.levels, bimUi.levelId, low) })} testid="run-low" /></span></label>
    <button onclick={() => { bimUi.pick(connected(network(), one.run.id)); }} data-testid="run-connected">{t('bim.net.connected')}</button>
    {#if met.length}<ul>{#each met.slice(0, 20) as m (m.id)}<li class={m.kind}>{t(`bim.net.met.${m.kind}`)}: {what(m)}{#if m.opening}<small>{saySection(m.opening.round ? { d: m.opening.w } : { w: m.opening.w, h: m.opening.h })}</small>{/if}{#if states?.has(m.id)}{@const k = states.get(m.id)!}<small class="state" class:bad={BAD.has(k)}>{t(`bim.net.pass.${k}`)}</small>{/if}</li>{/each}</ul>{/if}
    <button class="del" onclick={onremove} data-testid="bim-delete">{t('bim.delete')}</button>
  </aside>
{/if}

<style>
  aside { width: 280px; box-sizing: border-box; flex: none; border-left: 1px solid var(--st-hair); background: var(--st-surface); overflow-y: auto; padding: 0 14px 16px; font-size: 0.78rem; display: flex; flex-direction: column; gap: 10px; }
  header { position: sticky; top: 0; background: var(--st-surface); padding: 11px 0 9px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--st-hair); } strong { display: flex; align-items: center; gap: 8px; font-size: 0.86rem; } .dot { width: 11px; height: 11px; border-radius: 50%; }
  .x { border: none; background: none; color: var(--st-text-2); font-size: 1.2rem; line-height: 1; width: 28px; height: 28px; cursor: pointer; }
  label, .lb { display: flex; align-items: center; justify-content: space-between; gap: 8px; color: var(--st-text-2); } label > span { display: flex; align-items: center; gap: 4px; } label :global(input) { width: 80px; } select { max-width: 160px; }
  select, aside :global(input), button:not(.x) { min-height: 30px; box-sizing: border-box; padding: 3px 9px; font: inherit; color: var(--st-text); background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); } button { cursor: pointer; } button:focus-visible, select:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
  .lb { flex-wrap: wrap; } .lb > :global(.size) { margin-left: auto; }
  dl { display: grid; grid-template-columns: 1fr auto; gap: 5px 8px; margin: 0; } dt { color: var(--st-text-2); } dd { margin: 0; font-variant-numeric: tabular-nums; } .sub { margin: 0; color: var(--st-text-2); }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 5px; } li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; padding: 6px 9px; border-radius: var(--st-radius); } .clash { color: var(--st-danger); background: var(--st-danger-bg); } .pass { color: var(--st-warn); background: var(--st-warn-bg); }
  .state { flex-basis: 100%; } .state.bad { color: var(--st-danger); }
  button.del { color: var(--st-danger); }
  @media (max-width: 767px) { aside { position: absolute; left: 0; right: 0; bottom: 0; width: auto; max-height: 52%; border-left: none; border-top: 1px solid var(--st-hair-strong); z-index: 5; } button:not(.x), select { min-height: 42px; } .x { width: 44px; height: 44px; } }
</style>
