<script lang="ts">
  import { t, tp } from '../../../../lib/i18n';
  import { uiStore } from '../../../../lib/store';
  import { bimUi } from '../../../../lib/building/ui.svelte';
  import { currentBuilding } from '../../../../lib/building/project';
  import { goToJoint } from '../../../../lib/building/network/aim';
  import { commitNetwork, currentNetwork, fallsDown, network, newSystem, removeSystem, runsOf, saveSystem, storeyAt } from '../../../../lib/building/network/current';
  import { COLOUR, saySection } from '../../../../lib/building/network/look';
  import { CLEARANCE, OPEN_FROM, SERVICES, TRADE, type Service } from '../../../../lib/building/network/types';
  import { bringPassesUpToDate, leftOver, toOpen } from '../../../../lib/building/network/passes';
  import { BAD, passStates, WAITS, type PassState } from '../../../../lib/building/network/pass-state';
  import type { Meeting } from '../../../../lib/building/network/clashes';
  import type { DrainFault } from '../../../../lib/building/network/drains';
  import UnitInput from '../../../UnitInput.svelte';
  import PipeSize from './PipeSize.svelte';

  let { onclose }: { onclose: () => void } = $props();
  const b = $derived(currentBuilding()), now = $derived(currentNetwork()), net = $derived(network());
  let tab = $state<'systems' | 'clash' | 'pass'>('systems');
  let open = $state('');
  const clashes = $derived(now.meetings.filter((m) => m.kind === 'clash')), passes = $derived(now.meetings.filter((m) => m.kind === 'pass'));
  const states = $derived(tab === 'pass' ? passStates() : new Map<string, PassState>()), due = $derived(tab === 'pass' ? toOpen() : null), stale = $derived(tab === 'pass' ? leftOver() : []);
  const waiting = $derived(due ? due.slabs.length + due.walls.length : 0), rank = (m: Meeting) => { const k = states.get(m.id); return !k ? 3 : BAD.has(k) ? 0 : WAITS.has(k) ? 1 : 2; };
  const sorted = $derived([...passes].sort((p, q) => rank(p) - rank(q)));
  let refused = $state(0);
  function update() { refused = bringPassesUpToDate().refused.length; }
  const counts = $derived({ systems: net.systems.length, clash: clashes.length + now.faults.length, pass: passes.length });
  const heightOf = (f: DrainFault, run: string): number => { const r = now.runs.get(run)!; return f.joint ? now.placed.at.get(f.joint)![2] : (r.a[2] + r.b[2]) / 2; };
  const levelName = (id: string) => b.levels.find((l) => l.id === id)?.name ?? '';
  const name = (id: string) => now.runs.get(id)?.system.name ?? '';
  const other = (m: Meeting) => { if (m.what === 'run') return name(m.other); if (m.joint) return t(`bim.steel.kind.${m.joint.kind}`); const e = b.byUid.get(m.other); return `${t(`bim.kind.${m.what}`)} ${e?.mark ?? ''}`.trim(); };
  function show(run: string, z: number) { bimUi.view = 'plan'; bimUi.use('select'); bimUi.levelId = storeyAt(b.levels, z); bimUi.pick([run]); bimUi.inspectorOpen = false; if (uiStore.isMobile) onclose(); }
  const look = (m: Meeting) => (m.joint ? goToJoint(m) : show(m.run, m.at[2]));
  function add(service: Service) { const s = newSystem(service, t(`bim.service.${service}`)); saveSystem(s); open = s.id; }
</script>

{#snippet hits(list: Meeting[])}
  <ul>{#each list.slice(0, 300) as m (m.id)}<li><button onclick={() => look(m)} data-testid="meeting"><span class="dot" style:background={COLOUR[now.runs.get(m.run)!.system.service]}></span><span><b>{name(m.run)} · {other(m)}</b><small>{levelName(storeyAt(b.levels, m.at[2]))}{#if m.joint}{' · '}{t(m.joint.bolt ? 'bim.steel.bolts' : 'bim.steel.plates')}{/if}{#if m.opening}{' · '}{t('bim.net.opening')} {saySection(m.opening.round ? { d: m.opening.w } : { w: m.opening.w, h: m.opening.h })}{/if}</small>{#if states.has(m.id)}{@const k = states.get(m.id)!}<small class="state" class:bad={BAD.has(k)} class:waits={WAITS.has(k)} data-testid="pass-state" data-state={k}>{t(`bim.net.pass.${k}`)}</small>{/if}</span></button></li>{/each}</ul>
{/snippet}

<aside data-testid="network-panel">
  <header><strong>{t('bim.net.title')}</strong><button class="x" onclick={onclose} aria-label={t('account.close')}>×</button></header>
  <div class="seg" role="tablist">{#each ['systems', 'clash', 'pass'] as const as k (k)}<button role="tab" aria-selected={tab === k} class:on={tab === k} onclick={() => (tab = k)} data-testid="net-tab-{k}">{t(`bim.net.tab.${k}`)} {counts[k]}</button>{/each}</div>
  {#if tab === 'systems'}
    {#each net.systems as s (s.id)}
      <section>
        <div class="row"><input type="checkbox" checked={!s.hidden} onchange={(e) => { const { hidden: _h, ...bare } = s; saveSystem(e.currentTarget.checked ? bare : { ...bare, hidden: true }); }} aria-label={tp('bim.net.show', { name: s.name })} data-testid="system-shown" /><span class="dot" style:background={COLOUR[s.service]}></span><button class="name" onclick={() => (open = open === s.id ? '' : s.id)} aria-expanded={open === s.id} data-testid="system-row">{s.name}<small>{saySection(s.size)}</small></button></div>
        {#if open === s.id}
          <div class="edit">
            <label>{t('bim.name')}<input value={s.name} onchange={(e) => saveSystem({ ...s, name: e.currentTarget.value.trim() || s.name })} data-testid="system-name" /></label>
            <div class="lb">{t('bim.net.size')}<PipeSize size={s.size} shape={TRADE[s.service] === 'duct'} onchange={(size) => saveSystem({ ...s, size })} /></div>
            {#if fallsDown(s)}<label>{t('bim.net.fall')}<span><input type="number" min="0" max="50" step="any" value={Math.round((s.fall ?? 0) * 1e4) / 100} onchange={(e) => { const v = Number(e.currentTarget.value); if (v >= 0 && v <= 50) saveSystem({ ...s, fall: v / 100 }); }} data-testid="system-fall" />%</span></label>{/if}
            <label>{t('bim.net.insulation')}<span><UnitInput value={s.insulation ?? 0} qty="sectionDim" onchange={(v) => { if (v >= 0 && v < 0.5) saveSystem({ ...s, insulation: v || undefined }); }} /></span></label>
            <button onclick={() => removeSystem(s.id)} disabled={runsOf(s.id) > 0} title={runsOf(s.id) ? t('bim.net.inUse') : undefined}>{t('bim.delete')}</button>
          </div>
        {/if}
      </section>
    {/each}
    <label class="add">{t('bim.net.add')}<select value="" onchange={(e) => { add(e.currentTarget.value as Service); e.currentTarget.value = ''; }} data-testid="system-add"><option value="" disabled></option>{#each SERVICES as k (k)}<option value={k}>{t(`bim.service.${k}`)}</option>{/each}</select></label>
    <label>{t('bim.net.clearance')}<span><UnitInput value={net.clearance ?? CLEARANCE} qty="sectionDim" onchange={(v) => { if (v >= 0 && v < 0.5) commitNetwork({ ...net, clearance: v }); }} /></span></label>
  {:else if tab === 'clash'}
    {#if !counts.clash}<p class="sub">{t('bim.net.noClash')}</p>{/if}
    {@render hits(clashes)}
    <ul>{#each now.faults as f, i (i)}{@const run = f.run ?? now.net.runs.find((r) => r.a === f.joint || r.b === f.joint)!.id}{@const z = heightOf(f, run)}
      <li><button onclick={() => show(run, z)} data-testid="drain-fault"><span class="dot" style:background={COLOUR[now.runs.get(run)!.system.service]}></span><span><b>{name(run)} · {t(`bim.net.fault.${f.kind}`)}</b><small>{levelName(storeyAt(b.levels, z))}{#if f.kind === 'flat'}{' · '}{Math.round(f.fall! * 1e4) / 100} % / {Math.round(f.asked! * 1e4) / 100} %{/if}</small></span></button></li>{/each}</ul>
  {:else}
    <p class="sub">{t(passes.length ? 'bim.net.passAbout' : 'bim.net.noPass')}</p>
    {#if passes.length || stale.length}<label>{t('bim.net.openFrom')}<span><UnitInput value={net.openFrom ?? OPEN_FROM} qty="sectionDim" onchange={(v) => { if (v >= 0.1 && v < 5) commitNetwork({ ...net, openFrom: v }); }} testid="open-from" /></span></label>{/if}
    {#if waiting || stale.length}
      <div class="due" data-testid="passes-due">
        {#if waiting}<span>{tp('bim.net.toOpen', { n: waiting })}</span>{/if}
        {#if stale.length}<span>{tp('bim.net.toClose', { n: stale.length })}</span>{/if}
        <button onclick={update} data-testid="passes-update">{t('bim.net.update')}</button>
        <small>{t('bim.net.updateNote')}</small>
      </div>
    {/if}
    {#if refused}<p class="sub bad" data-testid="passes-refused">{tp('bim.net.refused', { n: refused })}</p>{/if}
    {@render hits(sorted)}
  {/if}
</aside>

<style>
  aside { width: 340px; max-width: 100%; box-sizing: border-box; flex: none; overflow: auto; padding: 0 14px 16px; border-left: 1px solid var(--st-hair); background: var(--st-surface); display: flex; flex-direction: column; gap: 10px; font-size: 0.8rem; }
  header { position: sticky; top: 0; z-index: 1; display: flex; align-items: center; justify-content: space-between; padding: 11px 0 9px; background: var(--st-surface); border-bottom: 1px solid var(--st-hair); }
  .x { border: none; background: none; color: var(--st-text-2); font-size: 1.2rem; line-height: 1; width: 28px; height: 28px; padding: 0; cursor: pointer; }
  .seg { display: flex; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); overflow: hidden; flex: none; } .seg button { flex: 1; min-height: 32px; border: none; border-radius: 0; color: var(--st-text-2); } .seg button + button { border-left: 1px solid var(--st-hair); } .seg .on { background: var(--st-selected-bg); color: var(--st-accent); font-weight: 600; }
  button:not(.x), select, aside :global(input:not([type='checkbox'])) { font: inherit; color: var(--st-text); background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); min-height: 30px; padding: 2px 9px; box-sizing: border-box; } button { cursor: pointer; } button:disabled { opacity: 0.4; cursor: default; }
  button:focus-visible, select:focus-visible, input:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
  section { border-bottom: 1px solid var(--st-hair); padding-bottom: 8px; } .row { display: flex; align-items: center; gap: 9px; } .dot { flex: none; width: 11px; height: 11px; border-radius: 50%; }
  .row .name { flex: 1; min-width: 0; display: flex; justify-content: space-between; gap: 8px; border: none; background: none; text-align: left; } small { color: var(--st-text-2); font-size: 0.74rem; }
  .edit { display: grid; gap: 8px; padding: 8px 0 4px 30px; } label, .lb { display: flex; align-items: center; justify-content: space-between; gap: 10px; color: var(--st-text-2); } label > span { display: flex; align-items: center; gap: 5px; } label > input { width: 150px; } label :global(input[type='number']) { width: 76px; }
  .lb { flex-wrap: wrap; } .lb > :global(.size) { margin-left: auto; }
  .state { display: block; margin-top: 2px; } .state.waits { color: var(--st-warn); } .state.bad, .sub.bad { color: var(--st-danger); } .due { display: grid; gap: 7px; padding: 10px; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); }
  .sub { margin: 0; line-height: 1.45; color: var(--st-text-2); } ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; } li button:not(.x) { width: 100%; display: flex; align-items: center; gap: 10px; padding: 8px 10px; text-align: left; } li span:last-child { display: grid; gap: 2px; } li b { font-weight: 600; }
  @media (max-width: 767px) { aside { position: absolute; inset: 0; width: auto; z-index: 12; border: none; } .x { width: 44px; height: 44px; } button:not(.x), select { min-height: 42px; } }
</style>
