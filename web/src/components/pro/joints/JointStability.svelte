<script lang="ts">
  /**
   * What the analyses besides strength answer: the modes of buckling of each combination, the
   * multiple of its forces at which each starts (one picked is drawn on the joint), and the
   * moment–rotation curve of the connection asked for, with its initial stiffness, the moment it
   * reaches its limit at and how EN 1993-1-8 and AISC 360 classify it; its stiffness can be given
   * to the model's member.
   */
  import { t, tp } from '../../../lib/i18n';
  import type { StabilityRun } from '../../../lib/store/joint-studies.svelte';

  let { run, stale = false, caseName, picked = null, onpick, onapply, applicable }: {
    run: StabilityRun;
    /** Found for the joint as it was, before a change since. */
    stale?: boolean;
    caseName: (id: string) => string;
    /** The mode drawn: its combination and index. */
    picked?: { caseId: string; mode: number } | null;
    onpick: (pick: { caseId: string; mode: number } | null) => void;
    onapply?: () => void;
    applicable: boolean;
  } = $props();

  const INITIAL = 'Sj,ini', RATIO = 'Sj,ini·Lb/(E·Ib)';
  const fmt = (x: number) => (!Number.isFinite(x) ? '∞' : Math.abs(x) >= 1000 ? x.toFixed(0) : Math.abs(x) >= 100 ? x.toFixed(1) : x.toFixed(2));
  const lowest = $derived(run.buckling ? Math.min(...run.buckling.cases.flatMap((c) => c.modes.map((m) => m.factor))) : null);
  const s = $derived(run.stiffness);
  const chart = $derived.by(() => {
    if (!s || s.curve.length < 2) return null;
    const W = 300, H = 180, x0 = 44, y0 = 10, x1 = W - 10, y1 = H - 28;
    const maxR = Math.max(...s.curve.map((p) => p.rotation), 1e-9), maxM = Math.max(...s.curve.map((p) => p.moment), s.limit ?? 0, 1e-9);
    const X = (r: number) => x0 + (r / maxR) * (x1 - x0), Y = (m: number) => y1 - (m / maxM) * (y1 - y0);
    const line = s.curve.map((p) => `${X(p.rotation).toFixed(1)},${Y(p.moment).toFixed(1)}`).join(' ');
    const initialEnd = Number.isFinite(s.initial) ? Math.min(maxR, maxM / s.initial) : 0;
    return { W, H, x0, y0, x1, y1, line, maxR, maxM, X, Y, initialEnd };
  });
</script>

<section class="js" data-testid="joint-stability">
  {#if stale && run.status !== 'running'}<p class="js-dim" data-testid="joint-stability-stale">{t('jointFe.stale')}</p>{/if}
  {#if run.status === 'running'}<p class="js-dim" data-testid="joint-stability-running">{t('jointStudy.stability.running')}</p>{/if}
  {#if run.status === 'failed'}<p class="js-bad" data-testid="joint-stability-failed">{tp('jointStudy.stability.failed', { message: run.message ?? '' })}</p>{/if}

  {#if run.buckling}
    <h4>{t('jointStudy.stability.buckling')}</h4>
    {#if lowest !== null && Number.isFinite(lowest)}
      <p class="js-verdict" data-state={lowest >= 15 ? 'ok' : lowest >= 1 ? 'warn' : 'bad'} data-testid="joint-buckling-verdict">{tp(lowest >= 15 ? 'jointStudy.buckling.none' : lowest >= 1 ? 'jointStudy.buckling.gmna' : 'jointStudy.buckling.below', { factor: fmt(lowest) })}</p>
    {/if}
    <table data-testid="joint-buckling-modes">
      <thead><tr><th>{t('jointFe.combination')}</th><th class="n">{t('jointStudy.buckling.mode')}</th><th class="n">αcr</th></tr></thead>
      <tbody>
        {#each run.buckling.cases as c (c.id)}
          {#each c.modes as m, k (k)}
            <tr class:on={picked?.caseId === c.id && picked.mode === k} onclick={() => onpick(picked?.caseId === c.id && picked.mode === k ? null : { caseId: c.id, mode: k })} data-testid="joint-buckling-mode">
              <td>{caseName(c.id)}</td><td class="n">{k + 1}</td><td class="n">{fmt(m.factor)}</td>
            </tr>
          {/each}
        {/each}
      </tbody>
    </table>
    <p class="js-dim">{t('jointStudy.buckling.note')}</p>
  {/if}

  {#if s}
    <h4>{tp('jointStudy.stability.stiffness', { axis: s.axis })}</h4>
    {#if chart}
      <svg viewBox="0 0 {chart.W} {chart.H}" class="js-chart" role="img" aria-label={t('jointStudy.stiffness.chart')} data-testid="joint-stiffness-chart">
        <line x1={chart.x0} y1={chart.y1} x2={chart.x1} y2={chart.y1} class="ax" /><line x1={chart.x0} y1={chart.y0} x2={chart.x0} y2={chart.y1} class="ax" />
        {#if chart.initialEnd > 0}<line x1={chart.X(0)} y1={chart.Y(0)} x2={chart.X(chart.initialEnd)} y2={chart.Y(chart.initialEnd * s.initial)} class="ini" />{/if}
        {#if s.limit !== null}<line x1={chart.x0} x2={chart.x1} y1={chart.Y(s.limit)} y2={chart.Y(s.limit)} class="lim" />{/if}
        <polyline points={chart.line} class="curve" />
        <text x={chart.x0 - 4} y={chart.y0 + 8} text-anchor="end">{fmt(chart.maxM)}</text>
        <text x={chart.x0 - 4} y={chart.y1} text-anchor="end">0</text>
        <text x={chart.x1} y={chart.H - 12} text-anchor="end">{fmt(chart.maxR * 1000)} mrad</text>
        <text x={(chart.x0 + chart.x1) / 2} y={chart.H - 2} text-anchor="middle">φ</text>
        <text x="8" y={(chart.y0 + chart.y1) / 2} transform="rotate(-90 8 {(chart.y0 + chart.y1) / 2})" text-anchor="middle">M [kN·m]</text>
      </svg>
    {/if}
    <dl class="js-values" data-testid="joint-stiffness-values">
      <dt>{INITIAL}</dt><dd>{fmt(s.initial)} kN·m/rad</dd>
      <dt>{t('jointStudy.stiffness.secant')}</dt><dd>{fmt(s.secant)} kN·m/rad</dd>
      <dt>Mj,Rd</dt><dd>{s.limit !== null ? `${fmt(s.limit)} kN·m` : `> ${fmt(s.peak)} kN·m`}</dd>
      <dt>φ</dt><dd>{fmt(s.rotation * 1000)} mrad</dd>
      <dt>{RATIO}</dt><dd>{fmt(s.ratio)} <span class="js-dim">({tp(s.base ? 'jointStudy.stiffness.rigidBase' : 'jointStudy.stiffness.rigidFrom', { k: fmt(s.rigid) })})</span></dd>
      <dt>EN 1993-1-8</dt><dd data-testid="joint-stiffness-ec3">{t(`jointStudy.class.${s.ec3}`)}</dd>
      <dt>AISC 360</dt><dd data-testid="joint-stiffness-aisc">{t(`jointStudy.class.${s.aisc}`)}</dd>
    </dl>
    {#if applicable && onapply && !stale}<button type="button" class="js-btn" onclick={onapply} data-testid="joint-stiffness-apply">{t('jointStudy.stiffness.apply')}</button>{/if}
  {/if}
</section>

<style>
  .js { display: flex; flex-direction: column; gap: 6px; font-size: 0.74rem; }
  h4 { margin: 6px 0 0; font-size: 0.72rem; color: var(--st-text-2); text-transform: uppercase; letter-spacing: 0.04em; }
  .js-dim { margin: 0; color: var(--st-text-3); font-size: 0.68rem; line-height: 1.4; }
  .js-bad { margin: 0; color: var(--st-danger); }
  .js-verdict { margin: 0; padding: 6px 8px; border-radius: 6px; border: 1px solid var(--st-hair-strong); }
  .js-verdict[data-state='ok'] { border-color: var(--st-ok); color: var(--st-ok); }
  .js-verdict[data-state='warn'] { border-color: var(--st-warn); color: var(--st-warn); }
  .js-verdict[data-state='bad'] { border-color: var(--st-danger); color: var(--st-danger); }
  table { border-collapse: collapse; width: 100%; font-variant-numeric: tabular-nums; }
  th, td { padding: 3px 4px; border-bottom: 1px solid var(--st-hair); text-align: left; }
  .n { text-align: right; }
  tbody tr { cursor: pointer; }
  tbody tr:hover, tbody tr.on { background: var(--st-surface-3); }
  .js-chart { width: 100%; height: auto; background: var(--st-surface); border: 1px solid var(--st-hair); border-radius: 4px; }
  .js-chart text { font-size: 9px; fill: var(--st-text-2); }
  .ax { stroke: var(--st-text-3); stroke-width: 0.8; }
  .curve { fill: none; stroke: var(--st-accent); stroke-width: 1.6; }
  .ini { stroke: var(--st-text-2); stroke-width: 0.8; stroke-dasharray: 4 3; }
  .lim { stroke: var(--st-danger); stroke-width: 0.8; stroke-dasharray: 6 3; }
  .js-values { display: grid; grid-template-columns: auto 1fr; gap: 2px 10px; margin: 0; }
  .js-values dt { color: var(--st-text-2); }
  .js-values dd { margin: 0; font-variant-numeric: tabular-nums; }
  .js-btn { align-self: flex-start; font: inherit; font-size: 0.72rem; padding: 3px 10px; border: 1px solid var(--st-hair-strong); border-radius: 4px; background: var(--st-surface-2); color: var(--st-text); cursor: pointer; }
  .js-btn:hover { border-color: var(--st-accent); }
</style>
