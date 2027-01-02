<script lang="ts">
  import { t, tp, i18n } from '../../../lib/i18n';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import { beamSection } from '../../../lib/rc-sheets/drawing';
  import type { RibRow } from '../../../lib/rc-sheets/rib-row';
  import RcSectionSvg from './RcSectionSvg.svelte';
  import RcChecks from './RcChecks.svelte';
  import RcSteps from './RcSteps.svelte';

  let { ribs }: { ribs: readonly RibRow[] } = $props();
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  const drawingOf = (r: RibRow) => {
    const a = r.adopted, st = a.stirrups ?? { dia: 6, spacing: 0, legs: 0 };
    return beamSection(r.demand.bw, r.demand.h, r.cover, [{ count: a.top.count, dia: a.top.dia }], [{ count: a.bottom.count, dia: a.bottom.dia }], { dia: st.dia, spacing: st.spacing, legs: st.legs },
      { fl: { bf: r.demand.spacing, hf: r.demand.hf, sides: [1, -1], spread: r.demand.spacing } });
  };
</script>

{#each ribs as r (r.key)}
  <section class="rsr" data-testid="rc-rib" data-status={r.status}>
    <h5>{tp('rcSheets.ribs.title', { name: r.name, n: r.demand.lines.length, bw: fmt(r.demand.bw * 100, 0), h: fmt(r.demand.h * 100, 0), s: fmt(r.demand.spacing * 100, 0) })}</h5>
    <RcSectionSvg drawing={drawingOf(r)} title={r.name} />
    <p class="note" data-testid="rc-rib-bars">{tp('rcSheets.ribs.bars', { bottom: `${r.adopted.bottom.count}Ø${r.adopted.bottom.dia}`, top: `${r.adopted.top.count}Ø${r.adopted.top.dia}` })}{#if r.adopted.stirrups} · {r.adopted.stirrups.legs}·Ø{r.adopted.stirrups.dia} c/{fmt(r.adopted.stirrups.spacing * 100, 1)}{/if}{#if r.adopted.topping} · {tp('rcSheets.ribs.topping', { dia: r.adopted.topping.dia, s: fmt(r.adopted.topping.spacing * 100, 1) })}{/if}{#if r.adopted.strips} · {tp('rcSheets.ribs.strips', { dia: r.adopted.strips.dia, s: fmt(r.adopted.strips.spacing * 100, 1) })}{/if}</p>
    <RcChecks lines={r.verifications} kind="beam" />
    <RcSteps groups={r.steps} />
  </section>
{/each}
{#if !ribs.length}<p class="note">{t('rcSheets.ribs.none')}</p>{/if}

<style>
  .rsr { display: flex; flex-direction: column; gap: 4px; margin-top: 6px; }
  h5 { font-size: 0.72rem; font-weight: 600; color: var(--st-text); margin: 0; }
  .note { margin: 0; font-size: 0.68rem; color: var(--st-text-2); }
</style>
