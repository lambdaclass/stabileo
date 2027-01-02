<script lang="ts">
  import { saySize, sayForce, sayLength } from '../../../lib/building/format';
  import type { Meeting } from '../../../lib/building/network/clashes';
  import { goToJoint } from '../../../lib/building/network/aim';
  import { currentNetwork } from '../../../lib/building/network/current';
  import type { SteelClash } from '../../../lib/building/steel/clash';
  import { barWeight, boltsOf, cutLength, partsWeight, platesOf } from '../../../lib/building/steel/figures';
  import type { FabBar } from '../../../lib/building/steel/fab';
  import { STATE_COLOUR } from '../../../lib/building/steel/look';
  import { depthOf } from '../../../lib/building/steel/profile';
  import { currentShop } from '../../../lib/building/steel/shop/current';
  import { seenFrom } from '../../../lib/building/steel/seen';
  import SeatSection from './SeatSection.svelte';
  import { JOINT_STATES, type SteelJoint, type SteelModel } from '../../../lib/building/steel/types';
  import { bimUi } from '../../../lib/building/ui.svelte';
  import type { Vec3 } from '../../../lib/building/solids';
  import { t, tp } from '../../../lib/i18n';

  interface Props { model: SteelModel; clashes: readonly SteelClash[]; /** What runs through the building and meets a joint. */ runs: readonly Meeting[]; onshow: (at: Vec3, r: number, side?: Vec3) => void; onclose: () => void }
  let { model, clashes, runs, onshow, onclose }: Props = $props();
  const MANY = 150;
  let side = $state<HTMLElement>();
  $effect(() => { if (bimUi.steel.picked) side?.scrollTo({ top: 0 }); });
  let tab = $state<'pending' | 'all'>('pending');
  const joints = $derived(new Map(model.joints.map((j) => [j.id, j])));
  const profile = (b: FabBar): string => [...new Set([b.profile, b.end].sort((p, q) => depthOf(q) - depthOf(p)).map((p) => p.name))].join(' → ');
  const name = (id: string): string => model.bars.has(id) ? profile(model.bars.get(id)!) : (joints.has(id) ? t(`bim.steel.kind.${joints.get(id)!.kind}`) : id);
  const who = (ids: readonly (string | null | undefined)[]) => [...new Set(ids.filter((x): x is string => !!x).map(name))].join(' · ');
  const alike = <T,>(list: readonly T[], of: (x: T) => string): T[][] => { const by = new Map<string, T[]>(); for (const x of list) { const k = of(x); by.set(k, [...(by.get(k) ?? []), x]); } return [...by.values()]; };
  const colour = (j: SteelJoint) => j.state === 'open' && !j.parts.length ? 'var(--st-danger)' : `#${STATE_COLOUR[j.state].toString(16).padStart(6, '0')}`;
  const pending = $derived(model.joints.filter((j) => j.state === 'open' || j.state === 'over' || j.state === 'unresolved'));
  const listed = $derived(tab === 'pending' ? pending : model.joints), bolts = $derived(model.joints.reduce((n, j) => n + j.bolts.length, 0));
  const joint = $derived(joints.get(bimUi.steel.picked)), bar = $derived(model.bars.get(bimUi.steel.picked)), held = $derived(bar ? model.joints.filter((j) => j.on === bar.id || j.bars.includes(bar.id)) : []);
  const mark = $derived(bar ? currentShop(model).unitOf.get(bar.id) : undefined);
  const weight = $derived([...model.bars.values()].reduce((w, b) => w + barWeight(b), 0) + model.joints.reduce((w, j) => w + partsWeight(j), 0));
  const counts = $derived(JOINT_STATES.map((s) => ({ s, n: model.joints.filter((j) => j.state === s).length })).filter((c) => c.n));
  const likeness = (j: SteelJoint): string => [j.kind, j.state, j.why, j.reason, who([j.on, ...j.bars]), j.state === 'over' || j.state === 'holds' ? j.ratio?.toFixed(2) : ''].join('|');
  const groups = $derived(alike(listed, likeness));
  const groupOf = (j: SteelJoint): SteelJoint[] => model.joints.filter((o) => likeness(o) === likeness(j));
  const hits = $derived(alike(clashes, (c) => [name(c.a), name(c.b)].sort().join('|')));
  const next = <T,>(list: readonly T[], now: number): T => list[(now + 1) % list.length]!;
  let hit = $state('');
  const toClash = (list: readonly SteelClash[]) => { const c = next(list, list.findIndex((x) => `${x.a}|${x.b}` === hit)); hit = `${c.a}|${c.b}`; bimUi.steel.picked = c.a; onshow(c.at, 0.8); };
  const runHits = $derived(alike(runs, (m) => `${currentNetwork().runs.get(m.run)?.system.id}|${m.joint!.kind}|${m.joint!.bolt}`));
  const toRun = (list: readonly Meeting[]) => { const m = next(list, list.findIndex((x) => x.id === hit)); hit = m.id; goToJoint(m); };
  const show = (j: SteelJoint) => { bimUi.steel.picked = j.id; onshow(j.at, 1.1, seenFrom(j, model)); };
</script>

{#snippet row(list: readonly SteelJoint[])}
  {@const j = list[0]!}{@const at = list.findIndex((x) => x.id === bimUi.steel.picked)}
  <button class="row" class:on={at >= 0} onclick={() => show(next(list, at))} data-testid="steel-joint"><i style:background={colour(j)}></i><span><b>{t(`bim.steel.kind.${j.kind}`)}</b><small>{who([j.on, ...j.bars])}</small>{#if j.why}<small class="why">{t(`bim.steel.why.${j.why}`)}</small>{:else if j.reason}<small class="why">{t(j.reason)}</small>{/if}</span><em>{#if list.length > 1}<b>{at >= 0 ? `${at + 1} / ` : '× '}{list.length}</b>{/if}{j.ratio !== undefined && j.state !== 'unresolved' ? `${Math.round(j.ratio * 100)} %` : t(`bim.steel.state.${j.state}`)}</em></button>
{/snippet}

<aside bind:this={side} data-testid="steel-panel">
  <header><strong>{t('bim.steel.title')}</strong><button class="x" onclick={onclose} aria-label={t('account.close')}>×</button></header>
  {#if joint}
    <section class="one" data-testid="steel-one">
      <h3>{t(`bim.steel.kind.${joint.kind}`)}<em style:--c={colour(joint)}>{t(`bim.steel.state.${joint.state}`)}</em></h3>
      {#if joint.why}<p class="why">{t(`bim.steel.why.${joint.why}`)}</p>{/if}
      {#if joint.reason}<p class="why">{t(joint.reason)}</p>{/if}
      <dl>
        <dt>{t('bim.steel.members')}</dt><dd>{#each [joint.on, ...joint.bars].filter((x): x is string => !!x) as id (id)}<button class="link" onclick={() => (bimUi.steel.picked = id)}>{name(id)}</button>{/each}</dd>
        {#if joint.parts.length}<dt>{t('bim.steel.plates')}</dt><dd>{#each platesOf(joint) as p, i (i)}<span>{p.n > 1 ? `${p.n} × ` : ''}{saySize(p.w)} × {saySize(p.h)} × {saySize(p.t)}</span>{/each}</dd>{/if}
        {#if joint.bolts.length}<dt>{t('bim.steel.bolts')}</dt><dd>{boltsOf(joint).map((b) => `${b.n} M${b.d}`).join(' + ')}</dd>{/if}
        {#if joint.welds.length}<dt>{t('bim.steel.weld')}</dt><dd>{saySize(joint.welds[0]!.leg)}</dd>{/if}
        {#if joint.off !== undefined}<dt>{t('bim.steel.off')}</dt><dd>{saySize(joint.off)}</dd>{/if}
        {#if joint.ratio !== undefined}<dt>{t('bim.steel.ratio')}</dt><dd>{Math.round(joint.ratio * 100)} %</dd>{/if}
      </dl>
      {#if joint.kind === 'seat'}<SeatSection {joint} {model} alike={groupOf(joint)} />{/if}
      {#if joint.kind === 'crossing' && joint.state !== 'unchecked'}<p>{t('bim.steel.crossingNote')}</p>{/if}
      {#if joint.state === 'unread'}<p>{t('bim.steel.solveFirst')}</p>{/if}
    </section>
  {:else if bar}
    <section class="one" data-testid="steel-one">
      <h3>{profile(bar)}</h3>
      <dl>{#if mark}<dt>{t('bim.shop.mark')}</dt><dd data-testid="steel-mark">{mark.mark}{mark.places.length > 1 ? ` × ${mark.places.length}` : ''}</dd>{/if}<dt>{t('bim.length')}</dt><dd>{sayLength(cutLength(bar))}</dd><dt>{t('bim.weight')}</dt><dd>{sayForce(barWeight(bar))}</dd><dt>{t('bim.steel.joints')}</dt><dd>{#each held as j (j.id)}<button class="link" onclick={() => show(j)}>{t(`bim.steel.kind.${j.kind}`)}</button>{/each}</dd></dl>
    </section>
  {/if}
  <p class="sum" data-testid="steel-sum">{tp('bim.steel.sum', { b: model.bars.size, j: model.joints.length, n: bolts })}<br />{t('bim.weight')}: {sayForce(weight)}</p>
  <div class="states">{#each counts as c (c.s)}<span><i style:background={`#${STATE_COLOUR[c.s].toString(16).padStart(6, '0')}`}></i>{t(`bim.steel.state.${c.s}`)} <b>{c.n}</b></span>{/each}</div>
  {#if model.left.length}<p class="why">{tp('bim.steel.left', { n: model.left.length })}</p>{/if}
  <div class="tabs" role="tablist">{#each ['pending', 'all'] as const as k (k)}<button role="tab" aria-selected={tab === k} class:on={tab === k} onclick={() => (tab = k)} data-testid="steel-tab-{k}">{t(`bim.steel.tab.${k}`)} {k === 'pending' ? pending.length + clashes.length + runs.length : model.joints.length}</button>{/each}</div>
  {#if tab === 'pending'}
    {#each hits.slice(0, MANY) as list (`${list[0]!.a}|${list[0]!.b}`)}{@const at = list.findIndex((c) => `${c.a}|${c.b}` === hit)}<button class="row" class:on={at >= 0} onclick={() => toClash(list)} data-testid="steel-clash"><i style:background="var(--st-danger)"></i><span><b>{t('bim.steel.clash')}</b><small>{who([list[0]!.a, list[0]!.b])}</small></span><em>{#if list.length > 1}<b>{at >= 0 ? `${at + 1} / ` : '× '}{list.length}</b>{/if}{saySize(list[Math.max(0, at)]!.depth)}</em></button>{/each}
    {#each runHits.slice(0, MANY) as list (list[0]!.id)}{@const m = list[0]!}{@const at = list.findIndex((x) => x.id === hit)}<button class="row" class:on={at >= 0} onclick={() => toRun(list)} data-testid="steel-run"><i style:background="var(--st-danger)"></i><span><b>{t('bim.steel.clash')}</b><small>{currentNetwork().runs.get(m.run)?.system.name} · {t(`bim.steel.kind.${m.joint!.kind}`)}, {t(m.joint!.bolt ? 'bim.steel.bolts' : 'bim.steel.plates').toLocaleLowerCase()}</small></span>{#if list.length > 1}<em><b>{at >= 0 ? `${at + 1} / ` : '× '}{list.length}</b></em>{/if}</button>{/each}
    {#if !pending.length && !clashes.length && !runs.length}<p class="none">{t('bim.steel.nothing')}</p>{/if}
  {/if}
  {#each groups.slice(0, MANY) as list (list[0]!.id)}{@render row(list)}{/each}
  {#if groups.length > MANY}<p class="none">{tp('bim.steel.more', { n: groups.length - MANY })}</p>{/if}
</aside>

<style>
  aside { width: 300px; box-sizing: border-box; flex: none; border-left: 1px solid var(--st-hair); background: var(--st-surface); overflow-y: auto; padding: 0 12px 16px; font-size: 0.78rem; }
  header { position: sticky; top: 0; z-index: 1; background: var(--st-surface); padding: 10px 0 8px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--st-hair); } strong { font-size: 0.86rem; }
  .x { border: none; background: none; color: var(--st-text-2); font-size: 1.2rem; line-height: 1; width: 28px; height: 28px; cursor: pointer; }
  .one { padding: 10px 0; border-bottom: 1px solid var(--st-hair); } h3 { margin: 0 0 7px; font-size: 0.84rem; display: flex; justify-content: space-between; gap: 8px; align-items: center; } h3 em { font-style: normal; font-size: 0.72rem; padding: 2px 8px; border-radius: 99px; border: 1px solid var(--c); color: var(--st-text); white-space: nowrap; }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 5px 12px; margin: 0; } dt { color: var(--st-text-2); } dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 2px 8px; }
  p { margin: 8px 0 0; line-height: 1.45; color: var(--st-text-2); } .why { color: var(--st-warn); } .sum { color: var(--st-text); }
  .link { border: none; background: none; padding: 0; font: inherit; color: var(--st-accent); cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }
  .states { display: flex; flex-wrap: wrap; gap: 4px 12px; margin: 8px 0; color: var(--st-text-2); } .states span { display: flex; align-items: center; gap: 5px; } i { width: 9px; height: 9px; border-radius: 3px; flex: none; } .states b { color: var(--st-text); font-variant-numeric: tabular-nums; }
  .tabs { display: flex; gap: 4px; margin: 10px 0 6px; } .tabs button { flex: 1; min-height: 30px; font: inherit; color: var(--st-text-2); background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); cursor: pointer; } .tabs .on { background: var(--st-selected-bg); color: var(--st-accent); font-weight: 600; }
  .row { width: 100%; display: flex; align-items: flex-start; gap: 8px; text-align: left; padding: 7px 6px; border: none; border-top: 1px solid var(--st-hair); background: none; font: inherit; color: var(--st-text); cursor: pointer; } .row:hover { background: var(--st-surface-3); } .row.on { background: var(--st-selected-bg); }
  .row i { margin-top: 4px; } .row span { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; } .row b { font-weight: 600; } small { color: var(--st-text-2); font-size: 0.72rem; } small.why { color: var(--st-warn); } .row em { font-style: normal; color: var(--st-text-2); font-variant-numeric: tabular-nums; white-space: nowrap; font-size: 0.72rem; display: flex; flex-direction: column; align-items: flex-end; } .row em b { color: var(--st-text); }
  button:focus-visible { outline: 2px solid var(--st-focus); outline-offset: -2px; }
  @media (max-width: 767px) { aside { position: absolute; left: 0; right: 0; bottom: 0; width: auto; max-height: 50%; border-left: none; border-top: 1px solid var(--st-hair-strong); z-index: 5; } .x { width: 44px; height: 44px; } .tabs button, .row { min-height: 44px; } .link { min-height: 32px; } }
</style>
