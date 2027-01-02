<script lang="ts">
  import { figure, saySize } from '../../../lib/building/format';
  import { lieFlat, restBars } from '../../../lib/building/steel/seat-side';
  import type { SteelJoint, SteelModel } from '../../../lib/building/steel/types';
  import { t, tp } from '../../../lib/i18n';
  import { unitQ } from '../../../lib/store/display-units.svelte';

  interface Props { joint: SteelJoint; /** Those like it, which are told together. */ alike: readonly SteelJoint[]; model: SteelModel }
  let { joint, alike, model }: Props = $props();
  const ways = $derived(lieFlat(joint) ? (['up', 'down'] as const) : (['out', 'in'] as const));
  const members = $derived(new Set(alike.flatMap((j) => j.bars.flatMap((b) => model.bars.get(b)?.elements ?? []))).size);
  const checks = $derived([...(joint.checks ?? [])].sort((a, b) => b.ratio - a.ratio));
  const amount = (v: number, unit: string) => unit === 'kN' ? `${figure(v, 'force', 2)} ${unitQ('force')}` : saySize(v / 1000);
</script>

{#if joint.why === 'sideNotStated'}
  <div class="ask" role="group" aria-label={t('bim.steel.side.ask')}><b>{t('bim.steel.side.ask')}</b><div>{#each ways as w, i (w)}<button onclick={() => restBars(alike, model, i === 0)} data-testid="seat-{w}">{t(`bim.steel.side.${w}`)}</button>{/each}</div><p>{tp('bim.steel.side.note', { n: members })}</p></div>
{:else if checks.length}
  <table data-testid="seat-checks"><tbody>{#each checks as c (c.labelKey)}<tr class:over={c.ratio > 1}><th scope="row">{t(c.labelKey)}<small>{c.key}</small></th><td>{c.unit ? `${amount(c.demand, c.unit)} / ${amount(c.capacity, c.unit)}` : ''}</td><td>{Math.round(c.ratio * 100)} %</td></tr>{/each}</tbody></table>
{/if}

<style>
  .ask { margin-top: 9px; padding: 9px 10px; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); background: var(--st-surface-2); } .ask b { font-weight: 600; } .ask div { display: flex; gap: 6px; margin-top: 7px; }
  button { flex: 1; min-height: 32px; font: inherit; font-weight: 600; color: var(--st-text); background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); cursor: pointer; } button:hover { background: var(--st-surface-3); } button:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
  p { margin: 7px 0 0; line-height: 1.45; color: var(--st-text-2); }
  table { width: 100%; margin-top: 9px; border-collapse: collapse; } th { text-align: left; font-weight: 400; } small { display: block; font-size: 0.68rem; color: var(--st-text-2); } th, td { padding: 4px 0; border-top: 1px solid var(--st-hair); vertical-align: top; } td { text-align: right; padding-left: 8px; font-variant-numeric: tabular-nums; white-space: nowrap; } td:nth-child(2) { color: var(--st-text-2); } .over td { color: var(--st-danger); }
  @media (max-width: 767px) { button { min-height: 44px; } }
</style>
