<script lang="ts">
  import { figure, saySize } from '../../../lib/building/format';
  import { lieFlat, likeSeat, restBars } from '../../../lib/building/steel/seat-side';
  import type { SteelJoint, SteelModel } from '../../../lib/building/steel/types';
  import { t, tp } from '../../../lib/i18n';
  import { unitQ } from '../../../lib/store/display-units.svelte';

  interface Props { joint: SteelJoint; model: SteelModel }
  let { joint, model }: Props = $props();
  const ways = $derived(lieFlat(joint) ? (['up', 'down'] as const) : (['out', 'in'] as const));
  const alike = $derived(likeSeat(joint, model));
  const members = $derived(new Set(alike.flatMap((j) => j.bars.flatMap((b) => model.bars.get(b)?.elements ?? []))).size);
  const stated = $derived(joint.why !== 'sideNotStated');
  const checks = $derived([...(joint.checks ?? [])].sort((a, b) => b.ratio - a.ratio));
  const amount = (v: number, unit: string) => unit === 'mm' ? saySize(v / 1000) : `${figure(v, 'force', 2)} ${unitQ('force')}`;
</script>

{#if joint.above}<p data-testid="seat-above">{tp('bim.steel.side.above', { v: saySize(joint.above) })}</p>{/if}
{#if joint.out !== undefined}
  <div class="ask" class:known={stated} role="group" aria-label={t('bim.steel.side.ask')}><b>{t('bim.steel.side.ask')}</b><div>{#each ways as w, i (w)}<button aria-pressed={stated && joint.out === (i === 0)} onclick={() => { if (!stated || joint.out !== (i === 0)) restBars(alike, model, i === 0); }} data-testid="seat-{w}">{t(`bim.steel.side.${w}`)}</button>{/each}</div><p>{tp(stated ? 'bim.steel.side.change' : 'bim.steel.side.note', { n: members })}</p></div>
{/if}
{#if checks.length}
  <table data-testid="seat-checks"><tbody>{#each checks as c (c.labelKey)}<tr class:over={c.ratio > 1}><th scope="row">{t(c.labelKey)}<small>{c.key}</small></th><td>{c.unit ? `${amount(c.demand, c.unit)} / ${amount(c.capacity, c.unit)}` : ''}</td><td>{Math.round(c.ratio * 100)} %</td></tr>{/each}</tbody></table>
  {#if checks.some((c) => c.labelKey === 'bim.steel.check.webPull')}<p data-testid="seat-own">{t('bim.steel.check.webPullNote')}</p>{/if}
{/if}

<style>
  .ask { margin-top: 9px; padding: 9px 10px; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); background: var(--st-surface-2); } .ask b { font-weight: 600; } .ask div { display: flex; gap: 6px; margin-top: 7px; }
  button { flex: 1; min-height: 32px; font: inherit; font-weight: 600; color: var(--st-text); background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); cursor: pointer; } button:hover { background: var(--st-surface-3); } button:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
  p { margin: 7px 0 0; line-height: 1.45; color: var(--st-text-2); }
  table { width: 100%; margin-top: 9px; border-collapse: collapse; } th { text-align: left; font-weight: 400; } small { display: block; font-size: 0.68rem; color: var(--st-text-2); } th, td { padding: 4px 0; border-top: 1px solid var(--st-hair); vertical-align: top; } td { text-align: right; padding-left: 8px; font-variant-numeric: tabular-nums; white-space: nowrap; } td:nth-child(2) { color: var(--st-text-2); } .over td { color: var(--st-danger); }
  button[aria-pressed='true'] { border-color: var(--st-accent); background: var(--st-surface-3); } .known { border: 0; padding: 0; background: none; } .known p { font-size: 0.74rem; }
  @media (max-width: 767px) { button { min-height: 44px; } }
</style>
