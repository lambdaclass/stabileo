<script lang="ts">
  /**
   * What the analysis of a joint answers for the combination shown: whether the joint carries it
   * and within its limits, the multiple at which it reaches one, and every check from the most
   * used down with the part it is on.
   */
  import { t, tp } from '../../../lib/i18n';
  import { checkShown, partLabel, rankedChecks, type MemberName } from '../../../lib/connection/fe/labels';
  import { isDetailing, type FeCaseResult } from '../../../lib/connection/fe/types';
  import { verdictOf } from '../../../lib/joint-study/run';

  let { result, seconds, onpart, name }: { result: FeCaseResult; seconds: number; onpart: (part: string | null) => void; name?: MemberName } = $props();

  let every = $state(false);
  const strength = $derived(result.checks.filter((c) => !isDetailing(c.kind)));
  const detailing = $derived(rankedChecks(result.checks.filter((c) => isDetailing(c.kind))));
  const broken = $derived(detailing.filter((c) => c.ratio > 1 + 1e-9));
  let showDetailing = $state(false);
  const checks = $derived(rankedChecks(strength, every ? Infinity : 14));
  const fmt = (x: number) => (Number.isFinite(x) ? (Math.abs(x) >= 100 ? x.toFixed(0) : Math.abs(x) >= 10 ? x.toFixed(1) : x.toFixed(2)) : '∞');
  const percent = (x: number) => Math.round(100 * x);
  const verdict = $derived(verdictOf(result));
  const unbalanced = $derived({ force: Math.hypot(...result.unbalancedForce), moment: Math.hypot(...result.unbalancedMoment) });
  const used = $derived(Math.min(1, result.utilization));
</script>

<section class="jr" data-testid="joint-results">
  <div class="jr-verdict" data-state={verdict} data-testid="joint-fe-verdict">
    <span class="jr-big">{verdict === 'short' ? `${percent(result.analysis.loadFactor)} %` : `η ${fmt(result.utilization)}`}</span>
    <span>
      {#if verdict === 'short'}{tp(result.analysis.stop === 'collapse' || result.analysis.gaveWay ? 'jointFe.short.collapse' : 'jointFe.short.unconverged', { percent: percent(result.analysis.loadFactor) })}
        {#if result.analysis.gaveWay}{tp('jointFe.gaveWay', { part: result.analysis.gaveWay.plate ? partLabel(result.analysis.gaveWay.plate, t, name) : t('jointFe.gaveWay.fastener') })}{/if}
      {:else}{tp(`jointFe.verdict.${verdict}`, { ratio: fmt(result.utilization) })}{/if}
    </span>
  </div>
  {#if verdict !== 'short'}<div class="jr-meter" aria-hidden="true"><span style:width="{100 * used}%" data-state={verdict}></span></div>{/if}
  {#if result.limit}<p class="jr-limit" data-testid="joint-fe-limit">{tp(result.limit.lost ? 'jointFe.limit.lost' : result.limit.reached ? 'jointFe.limit.reached' : 'jointFe.limit.beyond', { factor: fmt(result.limit.factor) })}</p>{/if}
  {#if unbalanced.force > 0.5 || unbalanced.moment > 0.5}<p class="jr-note" data-testid="joint-fe-unbalanced">{tp('jointFe.unbalanced', { force: fmt(unbalanced.force), moment: fmt(unbalanced.moment) })}</p>{/if}

  <table data-testid="joint-fe-checks">
    <thead><tr><th>{t('jointFe.col.part')}</th><th>{t('jointFe.col.check')}</th><th class="n">{t('joint.typ.demand')}</th><th class="n">{t('joint.typ.capacity')}</th><th class="n">η</th></tr></thead>
    <tbody>
      {#each checks as c, i (i)}
        {@const s = checkShown(c)}
        <tr class:bad={c.decides && c.ratio > 1} class:level={!c.decides} onmouseenter={() => onpart(c.part)} onmouseleave={() => onpart(null)}>
          <td>{partLabel(c.part, t, name)}</td><td>{t(`jointFe.check.${c.kind}`)}</td><td class="n">{fmt(s.demand)} {s.unit}</td><td class="n">{fmt(s.capacity)} {s.unit}</td>
          <td class="n"><span class="jr-ratio" style:--r={Math.min(1, c.ratio)}>{fmt(c.ratio)}</span></td>
        </tr>
      {/each}
    </tbody>
  </table>
  {#if strength.length > 14}<button type="button" class="jr-link" onclick={() => (every = !every)} data-testid="joint-fe-every">{every ? t('jointFe.fewer') : tp('jointFe.every', { n: strength.length })}</button>{/if}
  {#if detailing.length}
    <div class="jr-detailing" data-state={broken.length ? 'bad' : 'ok'} data-testid="joint-fe-detailing">
      <span>{broken.length ? tp('jointFe.detailing.broken', { n: broken.length }) : t('jointFe.detailing.ok')}</span>
      <button type="button" class="jr-link" onclick={() => (showDetailing = !showDetailing)} data-testid="joint-fe-detailing-toggle">{showDetailing ? t('jointFe.fewer') : tp('jointFe.detailing.show', { n: detailing.length })}</button>
    </div>
    {#if showDetailing}
      <table data-testid="joint-fe-detailing-checks">
        <thead><tr><th>{t('jointFe.col.part')}</th><th>{t('jointFe.col.rule')}</th><th class="n">{t('jointFe.col.actual')}</th><th class="n">{t('jointFe.col.required')}</th></tr></thead>
        <tbody>
          {#each detailing as c, i (i)}
            {@const s = checkShown(c)}
            <tr class:bad={c.ratio > 1 + 1e-9} onmouseenter={() => onpart(c.part)} onmouseleave={() => onpart(null)}>
              <td>{partLabel(c.part, t, name)}</td><td>{t(`jointFe.check.${c.kind}`)}</td><td class="n">{fmt(s.demand)} {s.unit}</td><td class="n">{c.kind.endsWith('Max') ? '≤' : '≥'} {fmt(s.capacity)} {s.unit}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  {/if}
  <p class="jr-note" data-testid="joint-fe-size">{tp('jointFe.size', { elements: result.analysis.size.elements, equations: result.analysis.size.equations, seconds: fmt(seconds) })}</p>
</section>

<style>
  .jr { display: flex; flex-direction: column; gap: 8px; }
  .jr-detailing { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 8px; border-radius: 6px; border: 1px solid var(--st-hair-strong); font-size: 0.74rem; }
  .jr-detailing[data-state='ok'] { border-color: var(--st-ok); color: var(--st-ok); }
  .jr-detailing[data-state='bad'] { border-color: var(--st-warn); color: var(--st-warn); }
  .jr-verdict { display: flex; align-items: baseline; gap: 10px; padding: 10px; border-radius: 6px; border: 1px solid var(--st-hair-strong); background: var(--st-surface-2); font-size: 0.76rem; line-height: 1.4; }
  .jr-verdict[data-state='ok'] { border-color: var(--st-ok); }
  .jr-verdict[data-state='bad'], .jr-verdict[data-state='short'] { border-color: var(--st-danger); }
  .jr-big { flex: none; font-family: var(--st-mono); font-size: 1.1rem; font-weight: 700; font-variant-numeric: tabular-nums; }
  .jr-verdict[data-state='ok'] .jr-big { color: var(--st-ok); }
  .jr-verdict[data-state='bad'] .jr-big, .jr-verdict[data-state='short'] .jr-big { color: var(--st-danger); }
  .jr-meter { height: 5px; border-radius: 3px; background: var(--st-surface-3); overflow: hidden; }
  .jr-meter span { display: block; height: 100%; background: var(--st-ok); }
  .jr-meter span[data-state='bad'] { background: var(--st-danger); }
  .jr-limit { margin: 0; color: var(--st-text-2); font-size: 0.74rem; }
  .jr-note { margin: 0; color: var(--st-text-3); font-size: 0.68rem; }
  table { border-collapse: collapse; width: 100%; font-size: 0.72rem; font-variant-numeric: tabular-nums; }
  th, td { padding: 3px 4px; border-bottom: 1px solid var(--st-hair); text-align: left; }
  th { color: var(--st-text-2); font-weight: 600; position: sticky; top: 0; background: var(--st-surface); }
  .n { text-align: right; white-space: nowrap; }
  tr.bad td { color: var(--st-danger); }
  tr.level td { color: var(--st-text-3); }
  tbody tr:hover { background: var(--st-surface-2); }
  .jr-ratio { display: inline-block; min-width: 2.6rem; padding: 0 4px; border-radius: 3px; background: linear-gradient(90deg, color-mix(in srgb, var(--st-accent) 30%, transparent) calc(var(--r) * 100%), transparent 0); }
  .jr-link { align-self: flex-start; font: inherit; font-size: 0.7rem; padding: 0; border: 0; background: none; color: var(--st-text-2); text-decoration: underline; cursor: pointer; }
</style>
