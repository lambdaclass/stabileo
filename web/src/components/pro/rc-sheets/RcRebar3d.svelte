<script lang="ts">
  import InfoTip from '../../InfoTip.svelte';
  import { onDestroy, untrack } from 'svelte';
  import { t, tp, tpn, i18n } from '../../../lib/i18n';
  import type { SheetRows } from '../../../lib/store/rc-sheets.svelte';
  import { REBAR_FAMILIES, rebarView, saveColourPreference, saveGhostPreference, sheetBars3d, sheetGhosts3d, shownBars, shownGhosts, unverifiedShown } from '../../../lib/store/rc-rebar-3d.svelte';
  import { sceneHost } from '../../../lib/viewport3d/scene-host.svelte';
  import { BY_TONE, byDiameter, createRebarLayer, diameterColours, tokenColour } from '../../../lib/three/rebar-3d-layer';
  import { boxPlanes, pointerRay, setBoxPlanes } from '../../../lib/three/section-box';
  import { barBounds, boxAt, diameterTotals, pickBar, setOf, type BoxShare } from '../../../lib/rc-sheets/rebar-view';
  import type { Rebar3d } from '../../../lib/rc-sheets/rebar-3d';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import { tabOf, type SheetTab } from '../../../lib/rc-sheets/types';
  import { theme } from '../../../lib/store/theme.svelte';
  import RcRebarBox from './RcRebarBox.svelte';
  import RcRebarCard from './RcRebarCard.svelte';
  import { createGhostLayer } from '../../../lib/three/rebar-ghost-layer';
  import Icon from '../../ribbon/Icon.svelte';
  import { floorsOf, storeyLabel, storeysUp } from '../../../lib/rc-sheets/storeys';

  let { rows, onopen = () => {} }: { rows: SheetRows | null; onopen?: (tab: SheetTab, row: string) => void } = $props();
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));

  let share = $state.raw<BoxShare | null>(null);
  let picked = $state.raw<{ bar: Rebar3d; x: number; y: number } | null>(null);
  let painted = $state(theme.current);
  const planes = boxPlanes();
  const cut = () => (share ? planes : null);
  const layer = createRebarLayer(() => ({ ...(rebarView.colour === 'role' ? BY_TONE : byDiameter(colours)), planes: cut() }));
  const pickedLayer = createRebarLayer(() => ({ key: () => 'picked', colour: () => tokenColour('--st-accent', '#e8553a'), planes: cut(), radius: 1.5 }));
  const ghostLayer = createGhostLayer(cut);

  const all = $derived(rebarView.on && rows ? sheetBars3d(rows) : []);
  const levels = $derived(storeysUp(all.map((b) => b.storey ?? b.level ?? ''), rows ? floorsOf(rows) : []));
  const inScope = $derived(rebarView.on ? shownBars(all, rebarView) : []);
  const totals = $derived(diameterTotals(inScope));
  const colours = $derived(diameterColours(all.map((b) => b.dia), theme.current === 'dark'));
  const shown = $derived(rebarView.hidden.length ? inScope.filter((b) => !rebarView.hidden.includes(b.dia)) : inScope);
  const boxed = $derived(!!share);
  const bounds = $derived(boxed ? barBounds(inScope) : null);
  const box = $derived(share && bounds ? boxAt(bounds, share) : null);
  const pickedSet = $derived(picked && shown.includes(picked.bar) ? setOf(shown, picked.bar) : []);
  const unverified = $derived(rows ? unverifiedShown(shown, rows) : []);
  const ghosts = $derived(rebarView.on && rebarView.ghost && rows ? shownGhosts(sheetGhosts3d(rows), shown, rebarView) : []);

  // The page takes the theme's colours after these effects run; read before that, the tokens are the old theme's.
  $effect(() => { const now = theme.current; queueMicrotask(() => (painted = now)); });
  $effect(() => { if (!rebarView.on) rebarView.hidden = []; });

  $effect(() => {
    const host = sceneHost.current;
    const on = rebarView.on && !!rows;
    untrack(() => sceneHost.setSolo(on));
    void boxed; void rebarView.colour; void colours; void painted;
    const bars = shown;
    if (on) untrack(() => layer.show(host, bars));
    else layer.clear(host);
  });

  $effect(() => {
    if (!box) return;
    setBoxPlanes(planes, box);
    sceneHost.current?.redraw();
  });

  $effect(() => {
    const host = sceneHost.current;
    void boxed; void painted;
    if (pickedSet.length) untrack(() => pickedLayer.show(host, pickedSet));
    else pickedLayer.clear(host);
  });

  $effect(() => {
    const eye = rebarView.on ? sceneHost.current?.eye?.() : undefined;
    if (!eye) return;
    let down: { x: number; y: number; id: number } | null = null;
    const press = (e: PointerEvent) => { down = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null; picked = null; };
    const lift = (e: PointerEvent) => {
      const from = down;
      down = null;
      if (!from || e.pointerId !== from.id || Math.hypot(e.clientX - from.x, e.clientY - from.y) > 5) return;
      const now = sceneHost.current?.eye?.(), at = now && pointerRay(now, e.clientX, e.clientY, e.pointerType === 'touch' ? 16 : 8);
      const bar = at ? pickBar(shown, at.ray, at.reach, box) : null;
      picked = bar ? { bar, x: e.clientX, y: e.clientY } : null;
    };
    eye.canvas.addEventListener('pointerdown', press, true);
    window.addEventListener('pointerup', lift, true);
    return () => { eye.canvas.removeEventListener('pointerdown', press, true); window.removeEventListener('pointerup', lift, true); picked = null; };
  });

  const NAMED = ['line', 'beam', 'column', 'wall', 'slab', 'punching', 'footing', 'stair'] as const;
  const rowOf = (b: Rebar3d) => {
    for (const f of rows ? NAMED : []) { const r = rows![f].find((x) => x.key === b.element || b.rows.includes(x.key)); if (r) return r; }
    return undefined;
  };
  function isolate(b: Rebar3d) { rebarView.row = { key: b.element, name: rowOf(b)?.name ?? b.element }; picked = null; }
  function openSheet(b: Rebar3d) { const r = rowOf(b); picked = null; if (r) onopen(tabOf(b.family), r.key); }
  const toggleDia = (d: number) => (rebarView.hidden = rebarView.hidden.includes(d) ? rebarView.hidden.filter((x) => x !== d) : [...rebarView.hidden, d]);

  $effect(() => {
    const host = sceneHost.current;
    void boxed; void painted;
    if (ghosts.length) untrack(() => ghostLayer.show(host, ghosts));
    else ghostLayer.clear(host);
  });

  $effect(() => saveGhostPreference(rebarView.ghost));
  $effect(() => saveColourPreference(rebarView.colour));

  onDestroy(() => { layer.clear(sceneHost.current); pickedLayer.clear(sceneHost.current); ghostLayer.clear(sceneHost.current); sceneHost.setSolo(false); rebarView.on = false; });
</script>

<div class="r3d" data-testid="rc-rebar-3d">
  <button type="button" class="r3d-btn" class:on={rebarView.on} aria-pressed={rebarView.on} disabled={!rows} onclick={() => (rebarView.on = !rebarView.on)} data-testid="rc-rebar-3d-toggle">
    <Icon name="view3d" size={18} />
    <span>{t(rebarView.on ? 'rcSheets.r3d.hide' : 'rcSheets.r3d.show')}</span>
    {#if rebarView.on}<span class="r3d-n" data-testid="rc-rebar-3d-count">{tpn('rcSheets.r3d.bars', shown.length)}</span>{/if}
  </button>
  {#if rebarView.on}
    <fieldset>
      <legend>{t('rcSheets.r3d.scope')}</legend>
      {#if rebarView.row}
        <div class="r3d-row">
          <span data-testid="rc-rebar-3d-row">{tp('rcSheets.r3d.only', { name: rebarView.row.name })}</span>
          <button type="button" class="r3d-link" onclick={() => (rebarView.row = null)} data-testid="rc-rebar-3d-all">{t('rcSheets.r3d.showAll')}</button>
        </div>
      {:else}
        <label class="r3d-field">
          <span>{t('rcSheets.r3d.level')}</span>
          <select bind:value={rebarView.level} data-testid="rc-rebar-3d-level">
            <option value="">{t('rcSheets.r3d.allLevels')}</option>
            {#each levels.filter(Boolean) as l (l)}<option value={l}>{storeyLabel(l, t)}</option>{/each}
          </select>
        </label>
        <div class="r3d-fams">
          {#each REBAR_FAMILIES as f (f)}
            <label><input type="checkbox" bind:checked={rebarView.families[f]} data-testid={`rc-rebar-3d-${f}`} />{t(`rcSheets.family.${f}`)}</label>
          {/each}
        </div>
      {/if}
    </fieldset>
    <fieldset>
      <legend>{t('rcSheets.r3d.colour')}</legend>
      <div class="r3d-seg" role="group" aria-label={t('rcSheets.r3d.colour')}>
        {#each ['diameter', 'role'] as const as c (c)}<button type="button" class:on={rebarView.colour === c} aria-pressed={rebarView.colour === c} onclick={() => (rebarView.colour = c)} data-testid="rc-rebar-colour-{c}">{t(`rcSheets.r3d.colour.${c}`)}</button>{/each}
      </div>
      <ul class="r3d-dias" data-testid="rc-rebar-diameters">
        {#each totals as d (d.dia)}
          {@const off = rebarView.hidden.includes(d.dia)}
          <li><button type="button" class:off aria-pressed={!off} onclick={() => toggleDia(d.dia)} data-testid="rc-rebar-dia" data-dia={d.dia}>{#if rebarView.colour === 'diameter'}<i style="background: {colours.get(d.dia)}"></i>{/if}Ø{d.dia}<span>{tpn('rcSheets.r3d.bars', d.bars)} · {fmt(d.weight, 0)} kg</span></button></li>
        {/each}
      </ul>
    </fieldset>
    <RcRebarBox bind:share />
    <label class="r3d-ghost">
      <input type="checkbox" bind:checked={rebarView.ghost} data-testid="rc-rebar-3d-ghost" />
      <span>{t('rcSheets.r3d.ghost')}</span>
    </label>
    <InfoTip text={t('rcSheets.r3d.hint')} />
    {#if unverified.length}<p class="r3d-unverified" data-testid="rc-rebar-3d-unverified">{tp('rcSheets.r3d.unverified', { names: unverified.join(', ') })}</p>{/if}
    {#if picked && pickedSet.length}
      {@const b = picked.bar}{@const r = rowOf(b)}
      <RcRebarCard bar={b} set={pickedSet} name={r?.name ?? b.element} x={picked.x} y={picked.y} onisolate={rebarView.row?.key === b.element ? undefined : () => isolate(b)} onopen={r ? () => openSheet(b) : undefined} onclose={() => (picked = null)} />
    {/if}
  {/if}
</div>

<style>
  .r3d { display: flex; flex-direction: column; gap: 6px; }
  .r3d-btn { display: flex; align-items: center; gap: 8px; width: 100%; padding: 8px 12px; border: 1px solid var(--st-accent); border-radius: var(--st-radius); background: var(--st-surface-2); color: var(--st-text); font: inherit; font-size: 0.8rem; font-weight: 600; cursor: pointer; }
  .r3d-btn:hover:not(:disabled) { background: var(--st-surface-3); color: var(--st-text); }
  .r3d-btn.on { background: var(--st-accent-fill); color: var(--st-text-on-accent); }
  .r3d-btn.on:hover:not(:disabled) { background: var(--st-accent-fill-hover); color: var(--st-text-on-accent); }
  .r3d-btn:disabled { opacity: 0.55; cursor: default; border-color: var(--st-hair-strong); }
  .r3d-btn:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 2px; }
  .r3d-n { margin-left: auto; font-size: 0.7rem; font-weight: 400; opacity: 0.85; font-family: var(--st-mono); }
  fieldset { border: 1px solid var(--st-hair); border-radius: 6px; padding: 4px 8px 6px; margin: 0; display: flex; flex-direction: column; gap: 4px; }
  legend { font-size: 0.66rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: var(--st-text-2); padding: 0 4px; }
  .r3d-row { display: flex; justify-content: space-between; gap: 8px; font-size: 0.74rem; color: var(--st-text); }
  .r3d-link { border: none; background: none; padding: 0; color: var(--st-accent, var(--st-text)); text-decoration: underline; cursor: pointer; font-size: 0.72rem; }
  .r3d-field { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 0.74rem; color: var(--st-text-2); }
  .r3d-field select { font: inherit; padding: 2px 6px; background: var(--st-surface); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 4px; }
  .r3d-fams { display: flex; flex-wrap: wrap; gap: 4px 10px; font-size: 0.72rem; color: var(--st-text-2); }
  .r3d-fams label { display: inline-flex; align-items: center; gap: 4px; cursor: pointer; }
  .r3d-seg { display: grid; grid-template-columns: 1fr 1fr; border: 1px solid var(--st-hair-strong); border-radius: 4px; overflow: hidden; }
  .r3d-seg button { font-size: 0.74rem; padding: 4px 6px; border: none; background: var(--st-surface); color: var(--st-text-2); cursor: pointer; }
  .r3d-seg button.on { background: var(--st-surface-3); color: var(--st-text); font-weight: 600; }
  .r3d-dias { list-style: none; margin: 2px 0 0; padding: 0; display: grid; }
  .r3d-dias button { display: flex; align-items: center; gap: 6px; width: 100%; padding: 3px 2px; border: none; background: none; color: var(--st-text); font-size: 0.74rem; cursor: pointer; text-align: left; }
  .r3d-dias button:hover { background: var(--st-surface-3); }
  .r3d-dias span { margin-left: auto; color: var(--st-text-2); font-family: var(--st-mono); font-size: 0.74rem; }
  .r3d-dias i { width: 14px; height: 4px; border-radius: 2px; }
  .r3d-dias .off { opacity: 0.45; text-decoration: line-through; }
  .r3d-ghost { display: flex; align-items: center; gap: 6px; font-size: 0.74rem; color: var(--st-text-2); cursor: pointer; }
  .r3d-unverified { margin: 0; padding: 4px 8px; background: color-mix(in srgb, var(--st-rc-unverified) 10%, transparent); font-size: 0.74rem; line-height: 1.4; color: var(--st-text); border-radius: var(--st-radius); }
  .r3d-hint { margin: 0; font-size: 0.68rem; line-height: 1.45; color: var(--st-text-3); }
</style>
