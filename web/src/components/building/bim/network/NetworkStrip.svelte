<script lang="ts">
  import { t } from '../../../../lib/i18n';
  import { bimUi } from '../../../../lib/building/ui.svelte';
  import { currentBuilding } from '../../../../lib/building/project';
  import { currentNetwork, network, newSystem, saveSystem, usualHeight } from '../../../../lib/building/network/current';
  import { COLOUR } from '../../../../lib/building/network/look';
  import { pen } from '../../../../lib/building/network/pen.svelte';
  import { SERVICES, TRADE, type Service } from '../../../../lib/building/network/types';
  import UnitInput from '../../../UnitInput.svelte';
  import PipeSize from './PipeSize.svelte';

  let { onstop }: { onstop: () => void } = $props();
  const systems = $derived(network().systems), system = $derived(systems.find((s) => s.id === bimUi.run.systemId));
  const levels = $derived(currentBuilding().levels), index = $derived(levels.findIndex((l) => l.id === bimUi.levelId));
  const clashes = $derived(currentNetwork().meetings.filter((m) => m.kind === 'clash').length + currentNetwork().faults.length);
  $effect(() => { if (!system && systems.length) use(systems[0]!.id); });
  function use(id: string) {
    onstop();
    const s = network().systems.find((x) => x.id === id);
    if (s) bimUi.run = { systemId: id, h: usualHeight(s, bimUi.levelId), size: null };
  }
  function choose(v: string) {
    if (!v.startsWith('+')) { use(v); return; }
    const service = v.slice(1) as Service, s = newSystem(service, t(`bim.service.${service}`));
    saveSystem(s); use(s.id);
  }
</script>

<span class="dot" style:background={system ? COLOUR[system.service] : 'transparent'}></span>
<select value={system?.id ?? ''} onchange={(e) => choose(e.currentTarget.value)} aria-label={t('bim.net.system')} data-testid="run-system">
  {#if !system}<option value="" disabled>{t('bim.net.choose')}</option>{/if}
  {#each systems as s (s.id)}<option value={s.id}>{s.name}</option>{/each}
  <optgroup label={t('bim.net.add')}>{#each SERVICES.filter((k) => !systems.some((s) => s.service === k)) as k (k)}<option value="+{k}">{t(`bim.service.${k}`)}</option>{/each}</optgroup>
</select>
{#if system}
  <label>{t('bim.net.height')}<UnitInput value={bimUi.run.h} qty="length" onchange={(v) => pen.height(v)} testid="run-height" /></label>
  <PipeSize size={bimUi.run.size ?? system.size} shape={TRADE[system.service] === 'duct'} onchange={(s) => (bimUi.run.size = s)} />
  <button onclick={() => pen.storey(1)} disabled={!pen.from || index >= levels.length - 1} data-testid="run-up">▴ {t('bim.net.up')}</button>
  <button onclick={() => pen.storey(-1)} disabled={!pen.from || index <= 0} data-testid="run-down">▾ {t('bim.net.down')}</button>
  {#if pen.from}<button class="end" onclick={onstop} data-testid="run-end">{t('bim.net.end')}</button>{/if}
{/if}
{#if systems.length}<button onclick={() => (bimUi.side = bimUi.side === 'network' ? '' : 'network')} aria-pressed={bimUi.side === 'network'} data-testid="network-panel-open">{t('bim.net.panel')}{#if clashes}<b data-testid="clash-count">{clashes}</b>{/if}</button>{/if}

<style>
  .dot { flex: none; width: 11px; height: 11px; border-radius: 50%; }
  label { display: inline-flex; align-items: center; gap: 6px; font-size: 0.76rem; color: var(--st-text-2); white-space: nowrap; } label :global(input) { width: 66px; }
  button, select { height: 30px; padding: 0 11px; font: inherit; font-size: 0.78rem; color: var(--st-text); background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); cursor: pointer; white-space: nowrap; }
  button:hover:not(:disabled) { background: var(--st-surface-3); } button:disabled { opacity: 0.4; cursor: default; } button:focus-visible, select:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
  button[aria-pressed='true'] { background: var(--st-selected-bg); } .end { font-weight: 600; }
  b { margin-left: 7px; padding: 1px 6px; border-radius: 9px; font-size: 0.7rem; color: var(--st-danger); background: var(--st-danger-bg); }
  @media (max-width: 767px) { button, select { height: 40px; } }
</style>
