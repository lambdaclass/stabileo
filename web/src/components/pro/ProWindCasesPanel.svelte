<script lang="ts">
  import { fmtAt, fmtBare, unitQ } from '../../lib/store/display-units.svelte';
  import InfoTip from '../InfoTip.svelte';
  import { signedAxisText } from '../../lib/axes/typed-frame';
  /**
   * The wind block's second half: which directions and which cases of Fig. 2.4-8 to generate,
   * the enclosure from the openings (§1.10), and qz against height for the inputs as typed.
   *
   * The directions are four, +X, −X, +Y and −Y, all on by default: the wind from one side and
   * from the other are different load states, each its own case, and each enters the
   * combinations on its own. Any of them can be left out.
   *
   * The profile is the one the plan integrates level by level (`load-plan.ts`), evaluated here
   * at the model's levels so the numbers can be read before anything is applied.
   */
  import { t, tp } from '../../lib/i18n';
  import QuantityInput from './loads/QuantityInput.svelte';
  import {
    classifyEnclosure, MIN_ENCLOSURE_WALLS, velocityPressure, velocityPressureExposureCoefficient, SERVICE_WIND_FACTOR,
    type Enclosure, type Exposure, type ServiceRecurrence,
  } from '../../lib/codes/cirsoc102/wind';
  const RECURRENCES: ServiceRecurrence[] = [5, 10, 25, 50, 100, 200, 500];
  import { WIND_DIRECTIONS, type WindCaseSet, type WindDirection } from '../../lib/engine/loads/wind-cases';

  interface Props {
    caseSet: WindCaseSet;
    directions: WindDirection[];
    /** Service-level wind Wa for B.4.2: the 50-year speed of Figura C AB.4.2-1 and a recurrence. */
    service: { enabled: boolean; v50: number; mri: ServiceRecurrence };
    enclosure: Enclosure;
    speed: number;
    exposure: Exposure;
    altitude: number;
    kzt: number;
    /** Level elevations above the ground, m. */
    elevations: number[];
  }
  let {
    caseSet = $bindable(), directions = $bindable(), enclosure = $bindable(), service = $bindable(),
    speed, exposure, altitude, kzt, elevations,
  }: Props = $props();

  // ── Enclosure from the openings ──
  let walls = $state(Array.from({ length: 4 }, () => ({ openings: 0, gross: 0 })));
  let roofOpenings = $state({ openings: 0, gross: 0 });
  const classification = $derived.by(() => {
    try { return { value: classifyEnclosure({ walls, roof: roofOpenings }), reason: null }; }
    catch (error) { return { value: null, reason: (error as Error).message }; }
  });
  const classified = $derived(classification.value);

  // ── qz profile ──
  const project = $derived({
    basicSpeed: speed, exposure, siteAltitudeM: altitude, kzt, kztSurveyed: true,
    structureKind: 'building' as const, enclosure, meanRoofHeight: 1, L: 1, B: 1, roofSlopeDeg: 0, rigid: true,
  });
  const rows = $derived.by(() => {
    const zs = [...new Set([...elevations.filter((z) => z > 0).map((z) => Math.round(z * 100) / 100)])].sort((a, b) => a - b);
    return zs.map((z) => ({
      z, kz: velocityPressureExposureCoefficient(z, exposure), qz: velocityPressure(z, project) / 1000,
    }));
  });

  // Plot: qz on x, z on y, one series.
  const W = 260, H = 150, PAD = { l: 34, r: 10, t: 8, b: 24 };
  const zMax = $derived(Math.max(...rows.map((r) => r.z), 1));
  const qMax = $derived(Math.max(...rows.map((r) => r.qz), 0.01));
  const px = (q: number) => PAD.l + (q / qMax) * (W - PAD.l - PAD.r);
  const py = (z: number) => H - PAD.b - (z / zMax) * (H - PAD.t - PAD.b);
  const path = $derived(rows.map((r, i) => `${i ? 'L' : 'M'}${px(r.qz).toFixed(1)},${py(r.z).toFixed(1)}`).join(' '));
  let hover = $state<number | null>(null);
</script>

<div class="wc" data-testid="al-wind-cases">
  <div class="al-sub">
    <span class="al-sub-title">{t('autoLoad.windCasesTitle')}</span>
    <div class="al-row" role="group" aria-label={t('autoLoad.windDirections')} data-testid="al-wind-directions">
      <span class="al-label">{t('autoLoad.windDirections')}<InfoTip text={t('autoLoad.windDirectionsHint')} /></span>
      {#each WIND_DIRECTIONS as d (d)}
        <label class="al-check"><input type="checkbox" checked={directions.includes(d)}
          onchange={(e) => { directions = e.currentTarget.checked ? WIND_DIRECTIONS.filter((x) => x === d || directions.includes(x)) : directions.filter((x) => x !== d); }}
          data-testid="al-wind-dir-{d}" /> {signedAxisText(d.toUpperCase())}</label>
      {/each}
    </div>
    {#if directions.length === 0}<p class="al-warn" data-testid="al-wind-no-direction">{t('autoLoad.windNoDirection')}</p>
    {/if}
    <label class="al-field"><span class="al-label">{t('autoLoad.windCaseSet')}</span>
      <select bind:value={caseSet} data-testid="al-wind-caseset">
        {#each ['all', 'cases13', 'case1'] as const as k (k)}
          <option value={k}>{t(`autoLoad.windCaseSet.${k}`)}</option>
        {/each}
      </select>
    </label>
  </div>

  <div class="al-sub">
    <label class="al-check"><input type="checkbox" bind:checked={service.enabled} data-testid="al-wind-service" /> {t('autoLoad.windService')}</label>
    {#if service.enabled}
      <div class="al-grid">
        <label class="al-field"><span class="al-label">V₅₀</span>
          <QuantityInput bind:value={service.v50} quantity="speed" min={0} testid="al-wind-service-v50" wrap="al-unit-field" />
        </label>
        <label class="al-field"><span class="al-label">{t('autoLoad.windServiceMri')}</span>
          <select bind:value={service.mri} data-testid="al-wind-service-mri">
            {#each RECURRENCES as r (r)}<option value={r}>{r} {t('autoLoad.years')} (× {SERVICE_WIND_FACTOR[r]})</option>{/each}
          </select>
        </label>
      </div>
      <p class="al-hint">{tp('autoLoad.windServiceHint', { v: (service.v50 * SERVICE_WIND_FACTOR[service.mri]).toFixed(1) })}</p>
    {/if}
  </div>

  <details class="al-sub" data-testid="al-wind-openings">
    <summary>{t('autoLoad.windOpenings')}<InfoTip text={t('autoLoad.windOpeningsHint')} /></summary>
    <div class="wc-envelope">
      {#each walls as wall, i}
        <div class="wc-wall">
          <div class="wc-wall-title"><span>{t('autoLoad.windWall')} {i + 1}</span><button class="al-link" disabled={walls.length <= MIN_ENCLOSURE_WALLS} onclick={() => { walls = walls.filter((_, index) => index !== i); }} aria-label={`${t('autoLoad.windRemoveWall')} ${i + 1}`} data-testid="al-wind-remove-wall-{i}">{t('autoLoad.windRemoveWall')}</button></div>
          <label class="al-field"><span class="al-label">A₀</span><QuantityInput bind:value={wall.openings} quantity="planArea" min={0} ariaLabel={`${t('autoLoad.windWall')} ${i + 1} · A₀`} testid="al-wind-wall-{i}-openings" wrap="al-unit-field" /></label>
          <label class="al-field"><span class="al-label">A_g</span><QuantityInput bind:value={wall.gross} quantity="planArea" min={0} ariaLabel={`${t('autoLoad.windWall')} ${i + 1} · A_g`} testid="al-wind-wall-{i}-gross" wrap="al-unit-field" /></label>
        </div>
      {/each}
      <div class="wc-wall">
        <span class="wc-wall-title">{t('autoLoad.windRoof')}</span>
        <label class="al-field"><span class="al-label">A₀</span><QuantityInput bind:value={roofOpenings.openings} quantity="planArea" min={0} testid="al-wind-roof-openings" wrap="al-unit-field" /></label>
        <label class="al-field"><span class="al-label">A_g</span><QuantityInput bind:value={roofOpenings.gross} quantity="planArea" min={0} testid="al-wind-roof-gross" wrap="al-unit-field" /></label>
      </div>
    </div>
    <button class="al-link" onclick={() => { walls = [...walls, { openings: 0, gross: 0 }]; }}>{t('autoLoad.windAddWall')}</button>
    {#if classification.reason}<p class="al-warn" data-testid="al-wind-classification-refused">{t(classification.reason)}</p>{/if}
    {#if classified}
      <div class="al-row">
        <span data-testid="al-wind-classified">{tp('autoLoad.windOpeningsResult', { e: t(`loads.cirsoc102.enclosure.${classified}`) })}</span>
        <button class="al-link" disabled={classified === enclosure} onclick={() => { enclosure = classified!; }} data-testid="al-wind-use-classified">{t('autoLoad.windOpeningsUse')}</button>
      </div>
    {/if}
  </details>

  {#if rows.length > 0}
    <details class="al-sub" data-testid="al-wind-profile">
      <summary>{t('autoLoad.windProfile')}</summary>
      <svg viewBox="0 0 {W} {H}" class="wc-plot" role="img" aria-label={t('autoLoad.windProfile')}>
        <line class="wc-axis" x1={PAD.l} y1={H - PAD.b} x2={W - PAD.r} y2={H - PAD.b} />
        <line class="wc-axis" x1={PAD.l} y1={PAD.t} x2={PAD.l} y2={H - PAD.b} />
        <text class="wc-tick" x={PAD.l} y={H - 8}>0</text>
        <text class="wc-tick" x={W - PAD.r} y={H - 8} text-anchor="end">{fmtAt(qMax, 'areaLoad', 2)} {unitQ('areaLoad')}</text>
        <text class="wc-tick" x={PAD.l - 4} y={py(zMax) + 3} text-anchor="end">{fmtAt(zMax, 'length', 1)} {unitQ('length')}</text>
        <path class="wc-line" d={path} />
        {#each rows as r, i (r.z)}
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <circle class="wc-hit" cx={px(r.qz)} cy={py(r.z)} r="9"
            onmouseenter={() => (hover = i)} onmouseleave={() => (hover = null)} />
          <circle class="wc-dot" class:on={hover === i} cx={px(r.qz)} cy={py(r.z)} r="4" />
        {/each}
        {#if hover !== null}
          {@const r = rows[hover]}
          <text class="wc-tip" x={Math.min(px(r.qz) + 8, W - 90)} y={py(r.z) - 6}>z {fmtBare(r.z, 'length', 2)} {unitQ('length')} · {fmtAt(r.qz, 'areaLoad', 3)} {unitQ('areaLoad')}</text>
        {/if}
      </svg>
      <table class="wc-table">
        <thead><tr><th>z ({unitQ('length')})</th><th>K_z</th><th>q_z ({unitQ('areaLoad')})</th></tr></thead>
        <tbody>
          {#each rows as r (r.z)}
            <tr><td>{fmtAt(r.z, 'length', 2)}</td><td>{r.kz.toFixed(3)}</td><td>{fmtAt(r.qz, 'areaLoad', 3)}</td></tr>
          {/each}
        </tbody>
      </table>
    </details>
  {/if}
</div>

<style>
  /* Fields and subsections take the dialog's look (`ProAutoLoadsDialog`); the plot is this panel's. */
  .wc { display: flex; flex-direction: column; gap: 8px; }
  .wc-envelope { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .wc-wall { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 8px; min-width: 0; }
  .wc-wall-title { grid-column: 1 / -1; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px; }
  .wc-wall :global(.al-field), .wc-wall :global(.al-unit-field), .wc-wall :global(input) { min-width: 0; max-width: 100%; }
  .wc-plot { width: 100%; max-width: 340px; display: block; margin: 4px 0; }
  .wc-axis { stroke: var(--st-hair-strong); stroke-width: 1; }
  .wc-tick, .wc-tip { font-size: 8px; fill: var(--st-text-3); }
  .wc-tip { fill: var(--st-text); }
  .wc-line { fill: none; stroke: var(--st-accent); stroke-width: 2; }
  .wc-dot { fill: var(--st-accent); stroke: var(--st-surface); stroke-width: 2; }
  .wc-dot.on { r: 5; }
  .wc-hit { fill: transparent; }
  .wc-table { border-collapse: collapse; font-family: var(--st-mono); font-size: 0.64rem; font-variant-numeric: tabular-nums; }
  .wc-table th, .wc-table td { padding: 2px 8px; border-bottom: 1px solid var(--st-hair); text-align: right; }
  .wc-table th { color: var(--st-text-3); font-weight: 500; }
</style>
