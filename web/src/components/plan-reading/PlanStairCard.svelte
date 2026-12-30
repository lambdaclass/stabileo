<script lang="ts">
  import { localQ, unitQ } from '../../lib/store/display-units.svelte';
  import { t, tp, i18n } from '../../lib/i18n';
  import { dist } from '../../lib/plan-reading/geometry';
  import { stairRise } from '../../lib/plan-reading/stairs';
  import { laidLayout } from '../../lib/plan-reading/stair-study';
  import type { PlanSheet, RegionItem, StairEdit } from '../../lib/plan-reading/types';
  import InfoTip from '../InfoTip.svelte';
  import type { TopStair } from '../../lib/plan-reading/stair-study';

  let { sheet, region, floors, topStorey = null, roof = null, onEdit }: {
    sheet: PlanSheet;
    region: RegionItem;
    floors: Array<{ name: string; heightM: number }>;
    /** The building's top storey, when this plan is its plan: its stair climbs no further unless taken on to the roof. */
    topStorey?: string | null;
    /** What the top storey's plan says of this stair and the roof: asked or declined by the engineer, or inferred, arriving or in doubt. */
    roof?: TopStair | null;
    onEdit: (edit: StairEdit) => void;
  } = $props();

  const k = $derived(sheet.scale.metresPerUnit);
  const layout = $derived(laidLayout(sheet, region));
  const cm = (m: number) => (m * 100).toLocaleString(i18n.locale, { maximumFractionDigits: 1 });
  /** In metres: the sentence that carries it (`tp`) says it in the project's units. */
  const m = (v: number) => v.toLocaleString(i18n.locale, { maximumFractionDigits: 2, minimumFractionDigits: 2 });
  const edit = $derived(region.stairEdit ?? {});
  const climbsToRoof = $derived(roof?.roof === 'asked' || roof?.roof === 'inferred');
  const climbs = $derived(floors.filter((f) => f.name !== topStorey || climbsToRoof));
  const why = $derived(roof && roof.why !== 'edit' ? `planRead.stair.why.${roof.why}` : null);
  const heights = $derived([...new Map(climbs.map((f) => [f.heightM.toFixed(3), f])).values()]);
</script>

<div class="stair" data-testid="plan-stair-card">
  {#if !k}
    <p class="pk-hint">{t('planRead.noScaleShort')}</p>
  {:else if !layout}
    <p class="pk-hint warn" data-testid="plan-stair-unread">{t('planRead.stair.unread')}</p>
  {:else}
    <p class="lead" class:warn={layout.by === 'outline'} data-testid="plan-stair-lead">{t(`planRead.stair.shape.${layout.shape}`)} · {t(`planRead.stair.by.${layout.by}`)}</p>
    <dl>
      {#each layout.flights as f, i (i)}
        <dt>{tp('planRead.stair.flight', { n: i + 1 })}</dt>
        <dd data-testid="plan-stair-flight-row">{tp('planRead.stair.flightRow', { risers: f.risers, tread: f.risers > 1 ? cm((dist(f.foot, f.head) * k) / (f.risers - 1)) : '–', width: m(f.width) })}</dd>
      {/each}
      {#each layout.landings as l, i (i)}
        {@const a = dist(l[0]!, l[1]!) * k}{@const b = dist(l[1]!, l[2]!) * k}
        <dt>{t('planRead.stair.landing')}</dt><dd data-testid="plan-stair-landing-row">{localQ(Math.max(a, b), 'length', 2, true)} × {localQ(Math.min(a, b), 'length', 2, true)} {unitQ('length')}</dd>
      {/each}
    </dl>
    {#if heights.length}
      <ul class="rises">
        {#each heights as f (f.name)}
          {@const r = stairRise(layout, f.heightM, k)}
          <li class:ok={r.ok} class:warn={!r.ok} data-testid="plan-stair-rise">
            <span>{tp('planRead.stair.rise', { level: f.name, h: m(f.heightM), n: r.risers, riser: cm(r.riser) })}</span>
            {#if r.blondel !== null}<span class="blondel">{tp('planRead.stair.blondel', { v: cm(r.blondel) })}</span>{/if}
          </li>
        {/each}
      </ul>
      {#if layout.by === 'outline'}<p class="pk-hint">{t('planRead.stair.outlineRisers')}</p>{/if}
    {:else if floors.length}
      <p class="pk-hint" data-testid="plan-stair-arrives">{t('planRead.stair.arrivesOnly')}</p>
    {:else}
      <p class="pk-hint">{t('planRead.stair.noLevel')}</p>
    {/if}
    <div class="pk-row">
      <button type="button" class="pk-btn" class:on={!!edit.reverse} onclick={() => onEdit({ ...edit, reverse: !edit.reverse || undefined })} data-testid="plan-stair-reverse">{t('planRead.stair.reverse')}</button>
      {#if layout.shape === 'U' || layout.by === 'outline'}
        <button type="button" class="pk-btn" class:on={!!edit.otherEnd} onclick={() => onEdit({ ...edit, otherEnd: !edit.otherEnd || undefined })} data-testid="plan-stair-other-end">{t('planRead.stair.otherEnd')}</button>
      {/if}
    </div>
    {#if topStorey}
      <div class="roof">
        <label class="check">
          <input type="checkbox" checked={climbsToRoof} onchange={(e) => onEdit({ ...edit, toRoof: e.currentTarget.checked })} data-testid="plan-stair-to-roof" />
          <span>{t('planRead.stair.toRoof')}</span>
        </label>
        <InfoTip text={t('planRead.stair.toRoofHelp')} testid="plan-stair-to-roof-help" />
      </div>
      <p class="pk-hint" data-testid="plan-stair-roof-state">{tp(climbsToRoof ? 'planRead.stair.roofOn' : 'planRead.stair.roofOff', { level: topStorey })}</p>
      {#if roof}
        <p class="pk-hint" class:warn={roof.roof === 'doubt'} data-testid="plan-stair-roof-why" data-intent={roof.roof}>
          {roof.why === 'edit' ? t('planRead.stair.why.edit') : t(why!)}
        </p>
        {#if roof.why === 'edit'}
          <button type="button" class="pk-btn link" onclick={() => onEdit({ ...edit, toRoof: undefined })} data-testid="plan-stair-roof-auto">{t('planRead.stair.roofAuto')}</button>
        {/if}
      {/if}
    {/if}
    <p class="pk-hint">{t('planRead.stair.hint')}</p>
  {/if}
</div>

<style>
  .stair { display: flex; flex-direction: column; gap: 0.35rem; margin: 0.2rem 0 0.5rem; }
  .lead { margin: 0; font-size: 0.72rem; font-weight: 600; color: var(--st-text); }
  .lead.warn, .warn { color: var(--st-warn); }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 0.2rem 0.6rem; margin: 0; font-size: 0.7rem; }
  dt { color: var(--st-text-3); }
  dd { margin: 0; color: var(--st-text); font-family: var(--st-mono); text-align: right; }
  .rises { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.2rem; font-size: 0.7rem; }
  .rises li { display: flex; justify-content: space-between; gap: 0.5rem; padding: 0.25rem 0.4rem; border-radius: var(--st-radius); border: 1px solid var(--st-hair); }
  .rises li.ok { border-color: color-mix(in srgb, var(--st-green) 50%, transparent); }
  .rises li.warn { border-color: var(--st-warn); background: var(--st-warn-bg); color: var(--st-text); }
  .blondel { font-family: var(--st-mono); color: var(--st-text-2); white-space: nowrap; }
  .pk-row { display: flex; flex-wrap: wrap; gap: 0.3rem; }
  .pk-btn.on { border-color: var(--st-interactive); color: var(--st-interactive); }
  .roof { display: flex; align-items: center; gap: 0.3rem; }
  .check { display: flex; align-items: center; gap: 0.35rem; font-size: 0.7rem; color: var(--st-text); cursor: pointer; }
  .link { align-self: flex-start; }
</style>
