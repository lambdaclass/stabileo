<script lang="ts">
  import { t, tp, i18n } from '../../lib/i18n';
  import { overDeflection, type OptionRow } from '../../lib/review/compare-run';
  import { OBJECTIVES, type Objective } from '../../lib/ai/knowledge/brief';
  import { STEEL_SHEET_CODES } from '../../lib/steel-sheets/codes';

  let {
    rows,
    progress = '',
    recommended = -1,
    rankedBy = 'weight',
    taken = -1,
    busy = false,
    done = true,
    hypotheses = [],
    onTake,
    onRank,
  }: {
    rows: OptionRow[] | 'running';
    progress?: string;
    recommended?: number;
    rankedBy?: Objective;
    taken?: number;
    busy?: boolean;
    /** Every option is in: the recommendation and the choice are open. */
    done?: boolean;
    /** What every option was sized on and the detail must confirm: shown with the table, never left out. */
    hypotheses?: string[];
    onTake?: (k: number) => void;
    /** Ranks what is already computed by another objective. */
    onRank?: (o: Objective) => void;
  } = $props();

  const num = (v: number, d: number) => v.toLocaleString(i18n.locale, { maximumFractionDigits: d, minimumFractionDigits: d });
  const code = $derived(rows === 'running' ? null : rows.map((r) => r.code).find((c) => c) ?? null);
  const canRank = $derived(!!onRank && done && rows !== 'running' && rows.every((r) => r.joints !== undefined && r.profiles !== undefined));
  const counted = $derived(rankedBy === 'joints' || rankedBy === 'profiles' ? rankedBy : null);
  const legacy = $derived(rows !== 'running' && rows.some((r) => !('code' in r)));
</script>

<div class="compare" data-testid="ai-compare">
  <span class="title">{t('compare.title')}</span>
  {#if rows === 'running'}
    <p class="running"><span class="spinner"></span>{progress || t('compare.starting')}</p>
  {:else}
    {#if canRank}
      <label class="rank">{t('compare.rankBy')}
        <select value={rankedBy} disabled={busy} onchange={(e) => onRank?.(e.currentTarget.value as Objective)} data-testid="ai-compare-rank">
          {#each OBJECTIVES as o (o)}<option value={o}>{t(`knowledge.objective.${o}`)}</option>{/each}
        </select>
      </label>
    {/if}
    <table>
      <thead>
        <tr><th>{t('compare.option')}</th><th class="n">{t('compare.steel')}</th><th class="n">kg/m²</th><th class="n">{t('compare.worst')}</th><th class="n">{t('compare.deflection')}</th>{#if counted}<th class="n">{t(`compare.count.${counted}`)}</th>{/if}<th></th></tr>
      </thead>
      <tbody>
        {#each rows as r, k (k)}
          <tr class:best={k === recommended && !legacy} data-testid="ai-compare-row-{k}">
            <td>
              <span class="label">{r.label}</span>
              {#if k === recommended && !legacy}<span class="badge">{rankedBy === 'weight' ? t('compare.best') : tp('compare.bestFor', { objective: t(`knowledge.objective.${rankedBy}`) })}</span>{/if}
              {#if r.unsized}<span class="note" data-testid="ai-compare-unsized-{k}">{t(`compare.unsized.${r.unsized}`)}</span>
              {:else if !r.converged}<span class="note">{t('compare.notConverged')}</span>{/if}
              {#if r.unresolved.length}<span class="note">{tp('compare.unresolved', { list: r.unresolved.join(', ') })}</span>{/if}
              {#if r.pending}<span class="note" data-testid="ai-compare-pending-{k}">{tp('compare.pending', { n: r.pending })}</span>{/if}
              {#if overDeflection(r)}<span class="note" data-testid="ai-compare-deflection-{k}">{tp('compare.overDeflection', { limit: r.deflection!.limit })}</span>
              {:else if r.deflectionUnread}<span class="note">{t('compare.deflectionUnread')}</span>{/if}
            </td>
            <td class="n">{num(r.kg / 1000, 1)} t</td>
            <td class="n">{r.perM2 !== null ? num(r.perM2, 1) : '—'}</td>
            <td class="n">{r.worst !== null ? num(r.worst, 2) : '—'}</td>
            <td class="n">{r.deflection ? `L/${r.deflection.n}` : '—'}</td>
            {#if counted}<td class="n" data-testid="ai-compare-count-{k}">{r[counted] ?? '—'}</td>{/if}
            <td class="act">
              {#if k === taken}
                <span class="taken">{t('compare.taken')}</span>
              {:else if onTake && done}
                <button type="button" class="take" disabled={busy} onclick={() => onTake?.(k)} data-testid="ai-compare-take-{k}">{t('compare.take')}</button>
              {/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
    {#each hypotheses as h (h)}<p class="hypothesis" data-testid="ai-compare-hypothesis">{h}</p>{/each}
    {#if !done}
      <p class="running"><span class="spinner"></span>{progress}</p>
    {:else}
      <p class="hint">{legacy ? t('compare.legacy') : code ? tp('compare.hint', { code: STEEL_SHEET_CODES[code].name }) : t('compare.hintUnsized')}</p>
    {/if}
  {/if}
</div>

<style>
  .compare { align-self: stretch; display: flex; flex-direction: column; gap: 0.45rem; margin-top: 0.35rem; padding: 0.55rem 0.65rem; border: 1px solid var(--st-hair-strong); border-radius: 6px; background: var(--st-surface-2); font-size: 0.7rem; color: var(--st-text); }
  .hypothesis { margin: 0; color: var(--st-warn); }
  .title { font-size: 0.6rem; text-transform: uppercase; letter-spacing: 0.06em; color: var(--st-text-3); }
  .running { margin: 0; display: flex; align-items: center; gap: 0.45rem; color: var(--st-text-2); font-variant-numeric: tabular-nums; }
  .spinner { width: 11px; height: 11px; flex: none; border-radius: 50%; border: 2px solid var(--st-hair-strong); border-top-color: var(--st-interactive); animation: spin 0.8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .rank { display: flex; align-items: center; gap: 0.4rem; color: var(--st-text-2); }
  .rank select { font: inherit; color: var(--st-text); background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: 5px; padding: 0.15rem 0.3rem; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-weight: 500; font-size: 0.6rem; color: var(--st-text-3); padding: 0.2rem 0.3rem; border-bottom: 1px solid var(--st-hair); }
  td { padding: 0.35rem 0.3rem; border-bottom: 1px solid var(--st-hair); vertical-align: top; }
  .n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  tr.best td { background: color-mix(in srgb, var(--st-ok) 8%, transparent); }
  .label { display: block; }
  .badge { display: inline-block; margin-top: 0.15rem; font-size: 0.58rem; color: var(--st-ok); }
  .note { display: block; margin-top: 0.15rem; font-size: 0.58rem; color: var(--st-warn); }
  .act { text-align: right; white-space: nowrap; }
  .take { padding: 0.2rem 0.5rem; font: inherit; border-radius: 5px; border: 1px solid var(--st-hair-strong); background: none; color: var(--st-text); cursor: pointer; }
  .take:hover:not(:disabled) { border-color: var(--st-text-3); }
  .take:disabled { opacity: 0.55; cursor: default; }
  .taken { font-size: 0.6rem; color: var(--st-ok); }
  .hint { margin: 0; font-size: 0.6rem; color: var(--st-text-3); line-height: 1.4; }
  @media (pointer: coarse) { .take, .rank select { min-height: 44px; } }
</style>
