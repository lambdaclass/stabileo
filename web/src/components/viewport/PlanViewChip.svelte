<script lang="ts">
  import { fmtAt, fromQ, lengthSaid, unitQ } from '../../lib/store/display-units.svelte';
  /**
   * While the plan view is on: which level is under the camera, a way to take another one (a
   * named level, or the cut moved by hand), and the way out. A state the reader lives in for a
   * while is said on the view itself, not only in the menu that set it.
   *
   * The plan's cut is its own (`uiStore.planCutZ`): the cut plane a person sets in the view menu
   * stays as it was (QA of 20-oct: «que esa sea una función independiente»).
   */
  import { tick } from 'svelte';
  import { modelStore, uiStore } from '../../lib/store';
  import { buildingUi } from '../../lib/store/building-ui.svelte';
  import { storeyLabel } from '../../lib/model/storeys';
  import { heightValue } from '../../lib/axes/plan-names';
  import { tp, t } from '../../lib/i18n';
  import { underlayLevelFor } from '../../lib/model/osnap';
  import { masterOf } from '../../lib/model/similar-storeys';
  import { storeyScope } from '../../lib/store/storey-scope.svelte';

  const levels = $derived([...(modelStore.grid?.levels ?? [])].sort((a, b) => b.z - a.z));
  const current = $derived(levels.find((l) => Math.abs(l.z - uiStore.nodeCreateZ) < 1e-6));
  const elevation = (z: number) => { const h = heightValue(z); return `${h < 0 ? '−' : '+'}${lengthSaid(Math.abs(h))}`; };
  const level = $derived(current ? current.name : elevation(uiStore.nodeCreateZ));
  async function defineLevels() {
    buildingUi.tool = 'storeys';
    uiStore.proActiveTab = 'building';
    await tick();
    document.querySelector<HTMLInputElement>('[data-testid="grid-heights"]')?.focus();
  }
  /** The storey's template, or the one below it draws over, as the snaps do. */
  const template = $derived(current ? modelStore.underlays.find((u) => u.levelId === current.id || Math.abs(u.z - current.z) < 1e-6) : undefined);
  const borrowed = $derived.by(() => {
    if (!current || template) return undefined;
    const z = underlayLevelFor(modelStore.underlays, current.z);
    const u = z === null ? undefined : modelStore.underlays.find((x) => Math.abs(x.z - z) < 1e-6);
    const l = u && levels.find((x) => Math.abs(x.z - u.z) < 1e-6);
    return u ? { name: u.name, level: l?.name ?? lengthSaid(heightValue(u.z)) } : undefined;
  });
  /** The equal storeys the one on the plan belongs to: what is edited reaches them all when the scope says so. */
  const group = $derived.by(() => {
    if (!current) return [];
    const m = masterOf(levels, current.id);
    const g = levels.filter((l) => masterOf(levels, l.id) === m);
    return g.length > 1 ? [...g].reverse() : [];
  });
  function openTemplates() {
    buildingUi.tool = 'storeys';
    uiStore.proActiveTab = 'building';
  }
  const cutAbove = $derived((uiStore.planCutZ ?? uiStore.nodeCreateZ) - uiStore.nodeCreateZ);
  const round = (v: number) => Math.round(v * 100) / 100;
  function setCut(above: number) {
    if (Number.isFinite(above)) uiStore.planCutZ = round(uiStore.nodeCreateZ + Math.max(0, above));
  }
  function nudge(e: { shiftKey: boolean }, d: 1 | -1) { setCut(round(cutAbove + d * (e.shiftKey ? 0.5 : 0.05))); }
  let cutEl: HTMLDivElement | undefined = $state();
  $effect(() => {
    const el = cutEl;
    if (!el) return;
    let acc = 0;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      acc += e.deltaMode === 0 ? e.deltaY : e.deltaY * 40;
      while (Math.abs(acc) >= 60) { nudge(e, acc < 0 ? 1 : -1); acc -= Math.sign(acc) * 60; }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });
  /** The level over and under the one the plan is on. */
  const above = $derived([...levels].reverse().find((l) => l.z > uiStore.nodeCreateZ + 1e-6));
  const below = $derived(levels.find((l) => l.z < uiStore.nodeCreateZ - 1e-6));
  function step(d: 1 | -1) {
    const l = d > 0 ? above : below;
    if (l) uiStore.setActiveLevel(l.z);
  }
  function onKey(e: KeyboardEvent) {
    const el = e.target as HTMLElement | null;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA')) return;
    if (e.key === 'PageUp') { e.preventDefault(); step(1); }
    if (e.key === 'PageDown') { e.preventDefault(); step(-1); }
  }
</script>

<svelte:window onkeydown={onKey} />

<!-- A click on the chip is not a click on the model: it would clear the selection. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="pv" role="status" data-testid="plan-view-chip" onmousedown={(e) => e.stopPropagation()} onmouseup={(e) => e.stopPropagation()} onpointerdown={(e) => e.stopPropagation()}>
  {#if levels.length}
    <select class="pv-level" value={current?.id ?? ''} onchange={(e) => { const l = levels.find((x) => x.id === e.currentTarget.value); if (l) uiStore.setActiveLevel(l.z); }}
            aria-label={t('viewport.planLevel')} title={`${t('viewport.planLevel')} (PgUp / PgDn). ${t('building.storeyHint')}`} data-testid="plan-view-level">
      {#if !current}<option value="" disabled>{tp('viewport.planChip', { level })}</option>{/if}
      {#each levels as l (l.id)}<option value={l.id}>{tp('viewport.planChip', { level: storeyLabel(levels, l, { n: (z) => fmtAt(z, 'length', 2), unit: unitQ('length') }) })}</option>{/each}
    </select>
    <button onclick={() => step(1)} disabled={!above} aria-label={t('viewport.planUp')} title={`${t('viewport.planUp')} (PgUp)`} data-testid="plan-view-up">▲</button>
    <button onclick={() => step(-1)} disabled={!below} aria-label={t('viewport.planDown')} title={`${t('viewport.planDown')} (PgDn)`} data-testid="plan-view-down">▼</button>
    {#if uiStore.analysisMode === 'pro' && current}
      {#if group.length}
        <span class="pv-sep"></span>
        <div class="pv-seg" role="radiogroup" aria-label={t('storeys.scope')} title={tp('building.storeyGroup', { names: group.map((l) => l.name).join(', ') })} data-testid="building-storey-group">
          <button role="radio" aria-checked={storeyScope.scope !== 'similar'} class:on={storeyScope.scope !== 'similar'} onclick={() => (storeyScope.scope = 'this')} data-testid="storey-scope-this">{t('building.storeyOnlyThis')}</button>
          <button role="radio" aria-checked={storeyScope.scope === 'similar'} class:on={storeyScope.scope === 'similar'} onclick={() => (storeyScope.scope = 'similar')} data-testid="storey-scope-similar">{t('building.storeyWholeGroup')} ({group.length})</button>
        </div>
      {/if}
      <span class="pv-sep"></span>
      {#if template}
        <span class="pv-tpl" title={tp('building.storeyTemplate', { name: template.name })} data-testid="building-storey-template">▤ {template.name}</span>
      {:else}
        <button class="pv-toggle pv-tpl" class:none={!borrowed} onclick={openTemplates} title={`${borrowed ? tp('building.storeyBorrowed', borrowed) : t('building.storeyNoTemplate')} · ${t('building.storeyAddTemplate')}`} data-testid="building-storey-add-template">
          ▤ <span data-testid="building-storey-borrowed">{borrowed ? tp('building.storeyBorrowed', borrowed) : t('building.storeyNoTemplate')}</span>
        </button>
      {/if}
    {/if}
  {:else}
    <span>{tp('viewport.planChip', { level })}</span>
    {#if uiStore.analysisMode === 'pro'}
      <button class="pv-toggle" onclick={defineLevels} title={t('viewport.planDefineLevelsHint')} data-testid="plan-view-define-levels">{t('viewport.planDefineLevels')}</button>
    {/if}
  {/if}
  <span class="pv-sep"></span>
  <div class="pv-cut" bind:this={cutEl} title={t('viewport.planCutHint')}>
    <span>{t('viewport.planCutField')}</span>
    <button onclick={(e) => nudge(e, -1)} aria-label="−" data-testid="plan-view-cut-down">−</button>
    <input type="text" inputmode="decimal" value={fmtAt(cutAbove, 'length', 2)} aria-label={t('viewport.planCutHint')}
           onchange={(e) => { const v = e.currentTarget.value.trim(); if (v) setCut(fromQ(+v.replace(',', '.'), 'length')); e.currentTarget.value = fmtAt(cutAbove, 'length', 2); }}
           onkeydown={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); nudge(e, e.key === 'ArrowUp' ? 1 : -1); } }}
           data-testid="plan-view-cut" />
    <button onclick={(e) => nudge(e, 1)} aria-label="+" data-testid="plan-view-cut-up">+</button>
    <span class="pv-unit">{unitQ('length')}</span>
  </div>
  <span class="pv-sep"></span>
  <button class="pv-toggle" class:on={uiStore.planBelow === 'ghost'} aria-pressed={uiStore.planBelow === 'ghost'}
          onclick={() => (uiStore.planBelow = uiStore.planBelow === 'ghost' ? 'hidden' : 'ghost')}
          title={t('viewport.planShowBelowHint')} data-testid="plan-view-below">◐ {t('viewport.planShowBelow')}</button>
  <span class="pv-sep"></span>
  <button onclick={() => (uiStore.planRotation -= 90)} aria-label={t('viewport.planRotateLeft')} title={t('viewport.planRotateLeft')} data-testid="plan-view-rotate-left">⟲</button>
  <button onclick={() => (uiStore.planRotation += 90)} aria-label={t('viewport.planRotateRight')} title={t('viewport.planRotateRight')} data-testid="plan-view-rotate-right">⟳</button>
  <span class="pv-sep"></span>
  <button onclick={() => (uiStore.planView3D = false)} aria-label={t('viewport.planExit')} title={t('viewport.planExit')} data-testid="plan-view-exit">×</button>
</div>

<style>
  .pv {
    cursor: default;
    position: absolute; top: 8px; left: 50%; transform: translateX(-50%); z-index: 6;
    display: flex; align-items: center; gap: 4px; padding: 2px 4px 2px 10px;
    font-size: 0.72rem; color: var(--st-text); white-space: nowrap;
    background: color-mix(in srgb, var(--st-surface) 92%, transparent);
    border: 1px solid color-mix(in srgb, var(--st-value) 45%, transparent); border-radius: var(--st-radius);
    width: max-content; max-width: calc(100% - 24px); flex-wrap: wrap;
  }
  .pv-sep { width: 1px; align-self: stretch; margin: 3px 2px; background: var(--st-hair-strong); }
  .pv-level { font-size: 0.72rem; margin-left: -6px; }
  select { font: inherit; font-size: 0.7rem; color: var(--st-text); background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: 4px; padding: 1px 4px; }
  .pv-cut { display: inline-flex; align-items: center; gap: 2px; color: var(--st-text-2); }
  .pv-cut > span:first-child { margin-right: 2px; }
  .pv-cut input {
    width: 3.6em; font: inherit; font-size: 0.7rem; text-align: right; font-variant-numeric: tabular-nums;
    color: var(--st-text); background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: 4px; padding: 1px 4px;
  }
  .pv-unit { color: var(--st-text-3); }
  button { border: none; background: none; color: var(--st-text-2); cursor: pointer; font-size: 0.9rem; line-height: 1; padding: 2px 4px; border-radius: 3px; }
  button:hover { color: var(--st-text); background: var(--st-surface-2); }
  .pv-toggle { font-size: 0.7rem; padding: 3px 6px; }
  .pv-toggle.on { color: var(--st-accent); background: var(--st-surface-3); box-shadow: inset 0 0 0 1px var(--st-hair-strong); }
  .pv-seg { display: inline-flex; gap: 2px; padding: 1px; border-radius: 4px; background: var(--st-surface-2); }
  .pv-seg button { font-size: 0.68rem; padding: 2px 6px; }
  .pv-seg button.on { color: var(--st-text); background: var(--st-surface-3); box-shadow: inset 0 0 0 1px var(--st-hair-strong); }
  .pv-tpl { font-size: 0.68rem; color: var(--st-text-2); max-width: 14em; overflow: hidden; text-overflow: ellipsis; }
  .pv-tpl.none { color: var(--st-text-3); }
</style>
