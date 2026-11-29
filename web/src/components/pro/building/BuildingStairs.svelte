<script lang="ts">
  /**
   * Stairs and ramps, one tool: the walking line is drawn on the plan, each side a flight of steps
   * or a stretch of ramp, each corner a landing, from one storey to another. The panel shows the
   * stair being drawn in section as it grows: its levels at the foot and the head, each riser, each
   * slope, and its pieces in order, where a flight's risers can be set by hand. The stairs already
   * drawn are designed below, in the desk's editor.
   */
  import { t, tp } from '../../../lib/i18n';
  import Hint from '../Hint.svelte';
  import StairsEditor from '../desk/stairs/StairsEditor.svelte';
  import { planDraw } from '../../../lib/store/plan-draw.svelte';
  import type { CirculationLayout } from '../../../lib/model/building/circulation';
  import { deleteCirculation } from '../../../lib/model/building/circulation-on-plan';
  import { modelStore } from '../../../lib/store/model.svelte';
  import { buildingView } from '../../../lib/store/building-view.svelte';

  let { report }: { report?: (text: string) => void } = $props();
  const st = planDraw.stair;
  const c = $derived(planDraw.circulation);

  function draw() {
    planDraw.start('stair');
    report?.(t('planDraw.started.stair'));
  }
  const cm = (m: number) => Math.round(m * 1000) / 10;
  const placed = $derived.by(() => {
    void modelStore.model.groups;
    return [...modelStore.model.groups.values()].flatMap((g) => {
      const d = g.data as { kind?: string; circulation?: { zFrom: number; zTo: number; asLoads?: unknown } } | undefined;
      return (d?.kind === 'stair' || d?.kind === 'ramp') && d.circulation ? [{ id: g.id, name: g.name, from: d.circulation.zFrom, to: d.circulation.zTo, loads: !!d.circulation.asLoads }] : [];
    });
  });

  /** The stair unrolled along its walking line, in section: run along, rise up, to fit the box. */
  const W = 300, H = 120, PAD = 14;
  function section(lay: CirculationLayout, z0: number, z1: number) {
    const runs: Array<{ x0: number; x1: number; z0: number; z1: number; kind: string; risers?: number }> = [];
    let x = 0;
    lay.flights.forEach((f, i) => {
      runs.push({ x0: x, x1: x + f.length, z0: f.zA, z1: f.zB, kind: f.kind, ...(f.risers ? { risers: f.risers } : {}) });
      x += f.length;
      if (i < lay.landings.length) { const l = lay.landings[i]!; runs.push({ x0: x, x1: x + 1.0, z0: l.z, z1: l.z, kind: 'landing' }); x += 1.0; }
    });
    const span = Math.max(x, 0.5), rise = Math.max(Math.abs(z1 - z0), 0.5);
    const k = Math.min((W - 2 * PAD) / span, (H - 2 * PAD) / rise);
    const sx = (v: number) => PAD + v * k, sz = (v: number) => H - PAD - (v - Math.min(z0, z1)) * k;
    const paths = runs.map((r) => {
      if (r.kind !== 'stairs' || !r.risers) return `M${sx(r.x0)} ${sz(r.z0)} L${sx(r.x1)} ${sz(r.z1)}`;
      const n = r.risers, dz = (r.z1 - r.z0) / n, dx = n > 1 ? (r.x1 - r.x0) / (n - 1) : r.x1 - r.x0;
      let d = `M${sx(r.x0)} ${sz(r.z0)}`, cx = r.x0, cz = r.z0;
      for (let s = 0; s < n; s++) { cz += dz; d += ` L${sx(cx)} ${sz(cz)}`; if (s < n - 1) { cx += dx; d += ` L${sx(cx)} ${sz(cz)}`; } }
      return d;
    });
    return { paths, runs, sx, sz, total: x };
  }
  const drawn = $derived(c && c.layout.flights.length ? section(c.layout, c.spec.zFrom, c.spec.zTo) : null);
</script>

<section class="pk-card" data-testid="building-stairs">
  <div class="bs-draw">
    <button class="pk-btn pk-btn-primary" onclick={draw} data-testid="building-stairs-draw">{t('building.stairs.draw')}</button>
    <span class="pk-hint">{t('building.stairs.drawHint')}</span>
  </div>
  <div class="bs-mode" role="radiogroup" aria-label={t('building.stairs.how')}>
    {#each [false, true] as v (v)}<button class:on={st.asLoads === v} role="radio" aria-checked={st.asLoads === v} onclick={() => (st.asLoads = v)} title={t(v ? 'building.stairs.asLoadsHint' : 'building.stairs.asPlatesHint')} data-testid="building-stair-as-{v ? 'loads' : 'plates'}">{t(v ? 'building.stairs.asLoads' : 'building.stairs.asPlates')}</button>{/each}
  </div>
  <label class="bs-view" title={t('building.stairs.showStepsHint')}><input type="checkbox" checked={buildingView.stairs === 'steps'} onchange={(e) => (buildingView.stairs = e.currentTarget.checked ? 'steps' : 'ramp')} data-testid="building-stair-show-steps" /> {t('building.stairs.showSteps')}</label>
  <div class="bs-grid">
    <label>{t('planDraw.stairWidth')} (cm)<input type="number" min="60" step="5" value={cm(st.width)} onchange={(e) => { const v = Number(e.currentTarget.value); if (v > 0) st.width = v / 100; }} data-testid="building-stair-width" /></label>
    <label>{t('planDraw.riser')} (cm)<input type="number" min="10" max="22" step="0.5" value={cm(st.riserTarget)} onchange={(e) => { const v = Number(e.currentTarget.value); if (v > 0) st.riserTarget = v / 100; }} data-testid="building-stair-riser" /></label>
    <label title={t('building.stairs.firstRiserHint')}>{t('building.stairs.firstRiser')} (cm)<input type="number" step="0.5" placeholder="—" value={st.firstRiser === null ? '' : cm(st.firstRiser)} onchange={(e) => { const v = e.currentTarget.value.trim(); st.firstRiser = v === '' ? null : Number(v) / 100; }} data-testid="building-stair-first" /></label>
    <label title={t('building.stairs.lastRiserHint')}>{t('building.stairs.lastRiser')} (cm)<input type="number" step="0.5" placeholder="—" value={st.lastRiser === null ? '' : cm(st.lastRiser)} onchange={(e) => { const v = e.currentTarget.value.trim(); st.lastRiser = v === '' ? null : Number(v) / 100; }} data-testid="building-stair-last" /></label>
    <label title={t('building.stairs.maxSlopeHint')}>{t('building.stairs.maxSlope')} (%)<input type="number" min="2" max="25" step="1" value={Math.round(st.maxSlope * 100)} onchange={(e) => { const v = Number(e.currentTarget.value); if (v > 0) st.maxSlope = v / 100; }} data-testid="building-stair-slope" /></label>
    <label title={t('building.stairs.liveHint')}>{t('building.stairs.live')} (kN/m²)<input type="number" min="0" step="0.5" value={st.live} onchange={(e) => { const v = Number(e.currentTarget.value); if (v >= 0) st.live = v; }} data-testid="building-stair-live" /></label>
    <label>{t('building.stairs.waist')} (cm)<input type="number" min="8" step="1" value={cm(st.waist)} onchange={(e) => { const v = Number(e.currentTarget.value); if (v > 0) st.waist = v / 100; }} data-testid="building-stair-waist" /></label>
  </div>

  {#if c && drawn}
    <figure class="bs-fig" data-testid="building-stair-preview">
      <svg viewBox="0 0 {W} {H}" role="img" aria-label={t('building.stairs.preview')}>
        <line class="lv" x1="4" y1={drawn.sz(c.spec.zFrom)} x2={W - 4} y2={drawn.sz(c.spec.zFrom)} />
        <line class="lv" x1="4" y1={drawn.sz(c.spec.zTo)} x2={W - 4} y2={drawn.sz(c.spec.zTo)} />
        <text class="lt" x="6" y={drawn.sz(c.spec.zFrom) - 3}>{c.spec.zFrom.toFixed(2)}</text>
        <text class="lt" x="6" y={drawn.sz(c.spec.zTo) - 3}>{c.spec.zTo.toFixed(2)}</text>
        {#each drawn.paths as d, i (i)}<path class:ramp={drawn.runs[i]?.kind === 'ramp'} class:landing={drawn.runs[i]?.kind === 'landing'} {d} />{/each}
      </svg>
    </figure>
    <div class="bs-chips" data-testid="building-stair-pieces">
      <span class="bs-chip">{t('building.stairs.foot')} · {c.spec.zFrom.toFixed(2)}</span>
      {#each c.layout.flights as f, i (i)}
        <span class="bs-chip" class:ramp={f.kind === 'ramp'}>
          {#if f.kind === 'stairs'}
            {tp('building.stairs.flight', { n: i + 1 })} ·
            <input class="bs-n" type="number" min="1" value={f.risers} onchange={(e) => { const v = Math.round(Number(e.currentTarget.value)); st.risers = { ...st.risers, [i]: v }; }} aria-label={tp('building.stairs.risersOf', { n: i + 1 })} data-testid="building-stair-risers-{i}" />
            × {cm(f.riser ?? 0)} / {cm(f.tread ?? 0)} cm
          {:else}
            {tp('building.stairs.ramp', { n: i + 1 })} · {((f.slope ?? 0) * 100).toFixed(1)} %
          {/if}
        </span>
        {#if i < c.layout.landings.length}<span class="bs-chip bs-land">{tp('building.stairs.landing', { n: i + 1 })} · {c.layout.landings[i]!.z.toFixed(2)}</span>{/if}
      {/each}
      <span class="bs-chip">{t('building.stairs.head')} · {c.spec.zTo.toFixed(2)}</span>
    </div>
    {#each c.layout.issues as is, i (i)}<p class="pk-warn" data-testid="building-stair-issue">{tp(`building.stairs.issue.${is.kind}`, { n: ('flight' in is ? is.flight : 0) + 1, v: 'value' in is ? (is.kind === 'slopeSteep' ? `${(is.value * 100).toFixed(1)} %` : `${cm(is.value)} cm`) : '' })}</p>{/each}
  {:else}
    <Hint text={t('building.stairs.previewHint')} />
  {/if}
</section>

{#if placed.length}
  <section class="pk-card" data-testid="building-stairs-placed">
    <h4 class="pk-heading">{tp('building.stairs.placed', { n: placed.length })}</h4>
    <ul class="bs-list">
      {#each placed as p (p.id)}<li><span>{p.name} · {t(p.loads ? 'building.stairs.asLoads' : 'building.stairs.asPlates')} · {p.from.toFixed(2)} → {p.to.toFixed(2)}</span>
        <button class="pk-btn" onclick={() => deleteCirculation(p.id)} aria-label={tp('building.stairs.deleteOf', { name: p.name })} data-testid="building-stair-delete-{p.name}">×</button></li>{/each}
    </ul>
  </section>
{/if}

<details class="pk-card">
  <summary class="pk-heading">{t('building.stairs.design')}</summary>
  <Hint text={t('building.stairs.hint')} />
  <StairsEditor />
</details>

<style>
  .bs-draw { display: flex; flex-direction: column; gap: 3px; margin: 0 0 8px; padding-bottom: 8px; border-bottom: 1px solid var(--st-hair); }
  .bs-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(7.5rem, 1fr)); gap: 6px; margin: 4px 0 6px; }
  .bs-grid label { display: flex; flex-direction: column; gap: 2px; font-size: 0.68rem; color: var(--st-text-2); }
  .bs-grid input { font-size: 0.72rem; }
  .bs-fig { margin: 4px 0; }
  .bs-fig svg { width: 100%; height: auto; display: block; background: var(--st-surface-2); border-radius: 4px; }
  .bs-fig path { fill: none; stroke: var(--st-accent); stroke-width: 1.6; }
  .bs-fig path.ramp { stroke-dasharray: 4 2; }
  .bs-fig path.landing { stroke: var(--st-text-2); }
  .bs-fig .lv { stroke: var(--st-hair-strong); stroke-dasharray: 3 3; }
  .bs-fig .lt { font-size: 8px; fill: var(--st-text-3); }
  .bs-chips { display: flex; flex-wrap: wrap; gap: 3px; margin: 4px 0; }
  .bs-chip { display: inline-flex; align-items: center; gap: 3px; padding: 1px 6px; font-size: 0.64rem; border-radius: 10px; border: 1px solid var(--st-hair-strong); background: var(--st-surface); color: var(--st-text-2); }
  .bs-chip.ramp { border-style: dashed; }
  .bs-land { color: var(--st-text-3); }
  .bs-n { width: 3.4em; min-width: 0; padding: 0 2px; font: inherit; text-align: center; line-height: 1.3; }
  details > summary { cursor: pointer; }
  .bs-mode { display: inline-flex; gap: 2px; padding: 2px; margin: 0 0 4px; border-radius: 4px; background: var(--st-surface-2); }
  .bs-mode button { border: none; background: none; color: var(--st-text-2); font-size: 0.68rem; padding: 2px 8px; border-radius: 3px; cursor: pointer; }
  .bs-mode button.on { background: var(--st-surface-3); color: var(--st-text); }
  .bs-view { display: flex; align-items: center; gap: 4px; font-size: 0.66rem; color: var(--st-text-2); margin: 0 0 4px; }
  .bs-list { list-style: none; margin: 0; padding: 0; font-size: 0.68rem; }
  .bs-list li { display: flex; justify-content: space-between; align-items: center; gap: 6px; padding: 2px 0; border-top: 1px solid var(--st-hair); }
  .bs-list .pk-btn { padding: 0 6px; }
</style>
