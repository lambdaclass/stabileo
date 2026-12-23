<script lang="ts">
  /**
   * What a ground analysis answers, in the numbers the study is made for: settlement and safety
   * of a footing beside the classical bearing capacity, the wall and its props dig by dig, the
   * factor of safety of a slope. Then every stage with how far it got.
   */
  import { t, tp } from '../../../lib/i18n';
  import type { GroundPlan } from '../../../lib/ground/build';
  import { digestExcavation, digestFooting, digestSlope, type SafetyDigest } from '../../../lib/ground/digest';
  import type { SoilResult } from '../../../lib/ground/engine-types';
  import type { GroundStudy } from '../../../lib/ground/study';
  import { bearingEstimates } from '../../../lib/ground/theories';
  import { stageLabel } from '../../../lib/ground/stage-names';

  let { study, plan, result, stageId, onstage, canApply = false, onapply }: {
    study: GroundStudy;
    plan: GroundPlan;
    result: SoilResult;
    stageId: string | null;
    onstage: (id: string) => void;
    /** The study reads a soil profile of the project its subgrade modulus can be written to. */
    canApply?: boolean;
    onapply?: (modulus: number) => void;
  } = $props();

  const mm = (v: number | null) => (v === null || !Number.isFinite(v) ? '—' : (1000 * v).toFixed(1));
  const safety = (s: SafetyDigest | null) => (s ? `${s.bounded ? '' : '> '}${s.factor.toFixed(2)}` : '—');
  const footing = $derived(study.kind === 'footing' && plan.kind === 'footing' ? digestFooting(study, plan, result) : null);
  const excavation = $derived(study.kind === 'excavation' && plan.kind === 'excavation' ? digestExcavation(study, plan, result) : null);
  const slope = $derived(plan.kind === 'slope' ? digestSlope(plan, result) : null);
  const stageName = (id: string) => stageLabel(study, id, t);
</script>

<div class="gr" data-testid="ground-results">
  {#if footing && study.kind === 'footing'}
    {#each footing as one, k}
      <section class="gr-case" data-testid="ground-footing-case">
        <h4>{one.name}</h4>
        {#if !one.held}
          <p class="gr-bad" data-testid="ground-not-held">{tp('ground.result.notHeld', { percent: Math.round(100 * one.reached) })}</p>
        {/if}
        <dl>
          <dt>{t('ground.result.pressure')}</dt><dd>{one.pressure.toFixed(0)} kPa</dd>
          <dt>{t('ground.result.settlement')}</dt><dd data-testid="ground-settlement">{mm(one.settlement)} mm</dd>
          {#if one.settlementLong !== null}<dt>{t('ground.result.settlementLong')}</dt><dd>{mm(one.settlementLong)} mm</dd>{/if}
          {#if one.tilt !== null}<dt>{t('ground.result.tilt')}</dt><dd>{(1000 * one.tilt).toFixed(2)} ‰</dd>{/if}
          <dt title={t('ground.result.safetyHelp')}>{t('ground.result.safety')}</dt><dd data-testid="ground-safety">{safety(one.safety)}</dd>
          {#if one.safetyLong}<dt>{t('ground.result.safetyLong')}</dt><dd>{safety(one.safetyLong)}</dd>{/if}
          {#if one.limitFactor !== null}
            <dt title={t('ground.result.limitHelp')}>{t('ground.result.limit')}</dt>
            <dd data-testid="ground-limit">{one.limitFound ? one.limitFactor.toFixed(2) : `> ${Number(one.limitFactor.toFixed(2))}`}</dd>
          {/if}
          {#if one.subgradeModulus !== null}
            <dt>{t('ground.result.subgrade')}</dt>
            <dd>{Math.round(one.subgradeModulus).toLocaleString()} kN/m³
              {#if canApply}<button class="gr-btn" onclick={() => onapply?.(one.subgradeModulus!)} data-testid="ground-apply-subgrade">{t('ground.result.applySubgrade')}</button>{/if}
            </dd>
          {/if}
        </dl>
        {#if bearingEstimates(study, study.loads[k]!).length}
          <table data-testid="ground-theories">
            <caption>{t('ground.theories.title')}</caption>
            <thead><tr><th>{t('ground.theories.by')}</th><th>{t('ground.theories.ultimate')}</th><th>{t('ground.theories.factor')}</th></tr></thead>
            <tbody>
              {#each bearingEstimates(study, study.loads[k]!) as estimate}
                <tr><td>{t(`ground.theories.${estimate.theory}`)}</td><td>{estimate.ultimate.toFixed(0)}</td><td>{estimate.loadFactor.toFixed(2)}</td></tr>
              {/each}
              {#if one.limitFactor !== null}
                <tr class="gr-fe"><td>{t('ground.theories.fe')}</td><td>—</td><td>{one.limitFound ? one.limitFactor.toFixed(2) : `> ${Number(one.limitFactor.toFixed(2))}`}</td></tr>
              {/if}
            </tbody>
          </table>
          <p class="gr-note">{t('ground.theories.note')}</p>
        {/if}
      </section>
    {/each}
  {:else if excavation}
    <dl><dt>{t('ground.result.safety')}</dt><dd data-testid="ground-safety">{safety(excavation.safety)}</dd></dl>
    <table data-testid="ground-wall">
      <thead><tr><th>{t('ground.wall.stage')}</th><th>{t('ground.wall.move')}</th><th>M (kN·m/m)</th><th>V (kN/m)</th><th>{t('ground.wall.settlement')}</th><th>{t('ground.wall.props')}</th></tr></thead>
      <tbody>
        {#each excavation.stages as s}
          <tr class:gr-bad={!s.held}>
            <td>{stageName(s.stage)}</td>
            <td>{mm(s.move)} mm</td>
            <td>{s.moment.toFixed(0)}</td>
            <td>{s.shear.toFixed(0)}</td>
            <td>{mm(s.settlement)} mm</td>
            <td>{s.props.map((p) => `${p.force.toFixed(0)}${p.yielding ? '*' : ''}`).join(' · ') || '—'}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <p class="gr-note">{t('ground.wall.note')}</p>
  {:else if slope}
    {#if !slope.held}<p class="gr-bad" data-testid="ground-not-held">{t('ground.result.slopeFalls')}</p>{/if}
    <dl>
      <dt title={t('ground.result.safetyHelp')}>{t('ground.result.safety')}</dt><dd class="gr-big" data-testid="ground-safety">{safety(slope.safety)}</dd>
      {#if slope.crest}<dt>{t('ground.result.crest')}</dt><dd>{mm(-slope.crest[1])} mm</dd>{/if}
    </dl>
  {/if}

  <h4>{t('ground.result.stages')}</h4>
  <ul class="gr-stages">
    {#each result.stages as s (s.id)}
      <li class:on={s.id === stageId}>
        <button onclick={() => onstage(s.id)} data-testid="ground-stage-{s.id}">
          <span>{stageName(s.id)}</span>
          <span class="gr-state" data-state={!s.ran ? 'skipped' : s.completed ? 'ok' : 'bad'}>{!s.ran ? t('ground.result.skipped') : s.safety ? `FS ${safety(s.safety)}` : s.completed ? '✓' : `${Math.round(100 * s.reached)} %`}</span>
        </button>
        {#if s.message && s.id === stageId}<p class="gr-note">{s.message}</p>{/if}
      </li>
    {/each}
  </ul>
</div>

<style>
  .gr { display: grid; gap: 6px; font-size: 0.72rem; color: var(--st-text); }
  h4 { margin: 4px 0 2px; font-size: 0.74rem; }
  .gr-case { border: 1px solid var(--st-hair); border-radius: 4px; padding: 6px; }
  dl { display: grid; grid-template-columns: 1fr auto; gap: 2px 10px; margin: 0; }
  dt { color: var(--st-text-2); }
  dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; }
  .gr-big { font-size: 1rem; font-weight: 600; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; font-variant-numeric: tabular-nums; }
  caption { text-align: left; color: var(--st-text-2); padding-bottom: 2px; }
  th { text-align: left; font-weight: 500; color: var(--st-text-2); border-bottom: 1px solid var(--st-hair); padding: 2px; }
  td { padding: 2px; border-bottom: 1px solid var(--st-hair); }
  .gr-fe td { font-weight: 600; }
  .gr-note { margin: 4px 0 0; color: var(--st-text-3); }
  .gr-bad { color: var(--st-red-text); }
  .gr-stages { list-style: none; margin: 0; padding: 0; }
  .gr-stages li { border-top: 1px solid var(--st-hair); }
  .gr-stages li.on { background: var(--st-surface-2); }
  .gr-stages button { width: 100%; display: flex; justify-content: space-between; gap: 6px; font: inherit; padding: 3px 4px; border: 0; background: none; color: var(--st-text); cursor: pointer; text-align: left; }
  .gr-state { color: var(--st-text-2); font-variant-numeric: tabular-nums; }
  .gr-state[data-state='bad'] { color: var(--st-red-text); }
  .gr-btn { font: inherit; font-size: 0.66rem; margin-left: 6px; padding: 1px 6px; border: 1px solid var(--st-hair-strong); border-radius: 4px; background: var(--st-surface-3); color: var(--st-text); cursor: pointer; }
  button:focus-visible { outline: 2px solid var(--st-value); outline-offset: 1px; }
</style>
