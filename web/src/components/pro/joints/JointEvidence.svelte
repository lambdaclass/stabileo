<script lang="ts">
  /**
   * The evidence behind the result shown: whether the forces on the joint as a whole balance,
   * whether every step met the tolerance, whether it carried the whole of its forces, and, once
   * asked for, whether its quantities stopped depending on the mesh. Verified when all of them
   * hold; a diagnostic otherwise, with the concerns.
   */
  import { t, tp } from '../../../lib/i18n';
  import type { FeCaseResult } from '../../../lib/connection/fe/types';
  import type { MeshRun } from '../../../lib/store/joint-studies.svelte';
  import { evidenceOf, type QuantityKey } from '../../../lib/joint-study/verification';

  let { result, tolerance, geometric, mesh, fresh, whole, onverify }: {
    result: FeCaseResult;
    tolerance: number;
    geometric: boolean;
    /** The mesh study, when one was run for this combination. */
    mesh: MeshRun | null;
    /** Whether that study is of the joint as it stands. */
    fresh: boolean;
    /** Whether every member of the joint is in the analysis. */
    whole: boolean;
    onverify: () => void;
  } = $props();

  const own = $derived(mesh && fresh && mesh.caseId === result.id ? mesh : null);
  const utilization = $derived(own?.status === 'done' ? own.quantities.find((q) => q.key === 'utilization') ?? null : null);
  const evidence = $derived(evidenceOf(result, tolerance, geometric, utilization, whole));
  const sci = (x: number) => (x === 0 ? '0' : x.toExponential(1));
  const percent = (x: number | null) => (x === null ? '—' : `${(100 * x).toFixed(x < 0.01 ? 2 : 1)} %`);
  const value = (key: QuantityKey, v: number) => (key === 'turn' ? `${(1000 * v).toFixed(2)} mrad` : v.toFixed(key === 'limit' ? 2 : 3));
  const GCI = 'GCI';
  const TONE: Record<string, 'ok' | 'warn' | 'bad'> = { verified: 'ok', insensitive: 'ok', bounded: 'warn', uncorroborated: 'warn', coarse: 'bad', rejected: 'bad' };
</script>

<section class="je" data-testid="joint-evidence">
  <div class="je-head">
    <span class="je-state" data-state={evidence.state} data-testid="joint-evidence-state">{t(`jointStudy.evidence.state.${evidence.state}`)}</span>
    <span class="je-dim">{t(`jointStudy.evidence.stateHint.${evidence.state}`)}</span>
  </div>
  <ul class="je-gates">
    <li data-state={evidence.balance?.passes ? 'ok' : 'bad'} data-testid="joint-evidence-balance">
      <span>{t('jointStudy.evidence.balance')}</span>
      <span class="je-v">{evidence.balance ? tp('jointStudy.evidence.balanceValue', { force: sci(evidence.balance.force), moment: sci(evidence.balance.moment) }) : '—'}</span>
    </li>
    {#if geometric && evidence.balance}
      <li data-state={evidence.concerns.includes('turn') ? 'warn' : 'ok'} data-testid="joint-evidence-turn">
        <span>{t('jointStudy.evidence.turn')}</span><span class="je-v">{(1000 * evidence.balance.turn).toFixed(1)} mrad</span>
      </li>
    {/if}
    <li data-state={evidence.concerns.includes('residual') ? 'bad' : 'ok'} data-testid="joint-evidence-residual">
      <span>{t('jointStudy.evidence.residual')}</span>
      <span class="je-v">{evidence.residual ? tp('jointStudy.evidence.residualValue', { largest: sci(evidence.residual.largest), tolerance: sci(evidence.residual.tolerance), steps: result.analysis.steps.length }) : '—'}</span>
    </li>
    <li data-state={evidence.concerns.includes('short') ? 'bad' : 'ok'}>
      <span>{t('jointStudy.evidence.carried')}</span><span class="je-v">{Math.round(100 * result.analysis.loadFactor)} %</span>
    </li>
    {#if result.analysis.imperfection}
      {@const im = result.analysis.imperfection}
      <li data-state="ok" data-testid="joint-evidence-imperfection">
        <span>{t('jointStudy.evidence.imperfection')}</span>
        <span class="je-v">{tp('jointStudy.evidence.imperfectionValue', { mode: im.mode + 1, factor: im.factor.toFixed(2), amplitude: (1000 * im.amplitude).toFixed(2), plate: im.plate })}</span>
      </li>
    {/if}
    <li data-state={evidence.concerns.includes('meshNotStudied') ? 'warn' : evidence.concerns.includes('mesh') ? 'bad' : 'ok'} data-testid="joint-evidence-mesh">
      <span>{t('jointStudy.evidence.mesh')}</span>
      <span class="je-v">
        {#if own?.status === 'running'}{t('jointStudy.evidence.meshRunning')}
        {:else if own?.status === 'failed'}{tp('jointStudy.evidence.meshFailed', { message: own.message ?? '' })}
        {:else if utilization?.study}{t(`jointStudy.evidence.verdict.${utilization.study.verdict}`)}
        {:else}{t('jointStudy.evidence.meshNotStudied')}{/if}
      </span>
    </li>
  </ul>
  {#if own?.status !== 'running'}
    <button type="button" class="je-btn" onclick={onverify} data-testid="joint-evidence-verify">{t(own ? 'jointStudy.evidence.verifyAgain' : 'jointStudy.evidence.verify')}</button>
    <p class="je-dim">{t('jointStudy.evidence.verifyHint')}</p>
  {/if}
  {#if mesh && !fresh}<p class="je-dim" data-testid="joint-evidence-stale">{t('jointFe.stale')}</p>{/if}

  {#if own?.status === 'done'}
    <table data-testid="joint-evidence-table">
      <thead><tr><th>{t('jointStudy.evidence.quantity')}</th><th class="n">{t('jointStudy.evidence.value')}</th><th class="n">{t('jointStudy.evidence.extrapolated')}</th><th class="n">{t('jointStudy.evidence.inUseError')}</th><th class="n">{GCI}</th><th class="n">p</th><th>{t('jointStudy.evidence.verdictCol')}</th></tr></thead>
      <tbody>
        {#each own.quantities as q (q.key)}
          <tr data-testid="joint-evidence-quantity" data-key={q.key} data-verdict={q.study?.verdict ?? 'missing'}>
            <td>{t(`jointStudy.evidence.q.${q.key}`)}</td>
            <td class="n">{q.grids[0] ? value(q.key, q.grids[0].value) : '—'}</td>
            <td class="n">{q.study?.extrapolated != null ? value(q.key, q.study.extrapolated) : '—'}</td>
            <td class="n" data-testid="joint-evidence-error">{percent(q.inUseError)}</td>
            <td class="n">{q.study?.verdict === 'bounded' ? `± ${percent((q.study.spread ?? 0) / 2)}` : percent(q.study?.gciFine ?? null)}</td>
            <td class="n">{q.study?.order != null ? q.study.order.toFixed(2) : '—'}</td>
            <td><span class="je-chip" data-tone={q.study ? TONE[q.study.verdict] : 'bad'}>{q.study ? t(`jointStudy.evidence.verdict.${q.study.verdict}`) : t('jointStudy.evidence.verdict.missing')}</span></td>
          </tr>
        {/each}
      </tbody>
    </table>
    <p class="je-dim" data-testid="joint-evidence-meshes">{tp('jointStudy.evidence.meshes', { list: own.meshes.map((m) => `${m.elements} (h ${(1000 * m.size).toFixed(1)} mm)`).join(' · ') })}</p>
    {#if own.quantities.some((q) => q.key === 'platePeak' && q.study && !['verified', 'insensitive', 'bounded'].includes(q.study.verdict))}
      <p class="je-note" data-testid="joint-evidence-singular">{t('jointStudy.evidence.singular')}</p>
    {/if}
  {/if}
  {#if evidence.state === 'diagnostic'}
    <ul class="je-concerns" data-testid="joint-evidence-reasons">
      {#each evidence.concerns as r (r)}<li>{t(`jointStudy.evidence.reason.${r}`)}</li>{/each}
    </ul>
  {/if}
</section>

<style>
  .je { display: flex; flex-direction: column; gap: 6px; font-size: 0.74rem; padding: 8px 0; border-bottom: 1px solid var(--st-hair); margin-bottom: 8px; }
  .je-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .je-state { font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; font-size: 0.68rem; padding: 2px 8px; border-radius: 999px; border: 1px solid var(--st-hair-strong); }
  .je-state[data-state='verified'] { color: var(--st-ok); border-color: var(--st-ok); }
  .je-state[data-state='diagnostic'] { color: var(--st-warn); border-color: var(--st-warn); }
  .je-dim { margin: 0; color: var(--st-text-3); font-size: 0.68rem; line-height: 1.4; }
  .je-note { margin: 0; color: var(--st-warn); font-size: 0.7rem; line-height: 1.4; }
  .je-gates { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
  .je-gates li { display: flex; justify-content: space-between; gap: 8px; padding: 2px 0 2px 10px; border-left: 3px solid var(--st-hair-strong); }
  .je-gates li[data-state='ok'] { border-left-color: var(--st-ok); }
  .je-gates li[data-state='warn'] { border-left-color: var(--st-warn); }
  .je-gates li[data-state='bad'] { border-left-color: var(--st-danger); }
  .je-v { color: var(--st-text-2); font-variant-numeric: tabular-nums; text-align: right; }
  .je-btn { align-self: flex-start; font: inherit; font-size: 0.72rem; padding: 3px 10px; border: 1px solid var(--st-hair-strong); border-radius: 4px; background: var(--st-surface-2); color: var(--st-text); cursor: pointer; }
  .je-btn:hover { border-color: var(--st-accent); }
  table { border-collapse: collapse; width: 100%; font-variant-numeric: tabular-nums; }
  th, td { padding: 3px 4px; border-bottom: 1px solid var(--st-hair); text-align: left; }
  .n { text-align: right; }
  .je-chip { font-size: 0.66rem; padding: 1px 6px; border-radius: 999px; border: 1px solid var(--st-hair-strong); white-space: nowrap; }
  .je-chip[data-tone='ok'] { color: var(--st-ok); border-color: var(--st-ok); }
  .je-chip[data-tone='warn'] { color: var(--st-warn); border-color: var(--st-warn); }
  .je-chip[data-tone='bad'] { color: var(--st-danger); border-color: var(--st-danger); }
  .je-concerns { margin: 0; padding-left: 16px; color: var(--st-text-2); font-size: 0.7rem; }
</style>
