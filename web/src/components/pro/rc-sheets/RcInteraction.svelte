<script lang="ts">
  /** A section's interaction diagram with every combination on it. The curves come from the functions that verify the row. */
  import InfoTip from '../../InfoTip.svelte';
  import { t, tp, i18n } from '../../../lib/i18n';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import { axialPlots, chosenPlots, type InteractionSource, type Plot } from '../../../lib/rc-sheets/interaction-view';
  import RcInteractionPlot from './RcInteractionPlot.svelte';

  let { source, selected, onpick }: { source: InteractionSource; selected: number; onpick: (at: number) => void } = $props();
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  let hovered = $state<number | null>(null);
  const fixed = $derived(axialPlots(source));
  const plots = $derived([...fixed, ...chosenPlots(source, selected)]);
  const shown = $derived(source.combos[hovered ?? selected] ?? source.combos[selected]);
  const name = (at: number) => { const c = source.combos[at]; return c?.state ? `${c.combo} · ${fmt(c.state.ratio, 2)}` : c?.combo ?? ''; };
  const title = (p: Plot) => (p.key === 'ring' ? tp('rcSheets.pm.at', { n: fmt(source.combos[selected]?.state?.n ?? 0, 0) }) : p.key === 'm' && source.kind === 'pier' ? t('rcSheets.pm.along') : `${p.y} – ${p.x}`);
</script>

{#if plots.length}
  <section class="ri" aria-label={t('rcSheets.pm.title')} data-testid="rc-interaction">
    <h6>{t('rcSheets.pm.title')} <InfoTip text={t('rcSheets.pm.hint')} /></h6>
    <div class="ri-plots">
      {#each plots as p (p.key)}
        <RcInteractionPlot plot={p} title={title(p)} {selected} names={name} onpick={(at) => { hovered = null; onpick(at); }} onhover={(at) => (hovered = at)} />
      {/each}
    </div>
    {#if shown?.state}
      {@const s = shown.state}
      <p class="ri-read" class:bad={s.ratio > 1 + 1e-6} data-testid="rc-interaction-reading">
        <strong>{shown.combo}</strong>
        <span>N {fmt(s.n, 1)} kN</span>
        {#if source.kind === 'wall'}<span>M {fmt(s.my, 1)} kN·m</span>{:else}<span>Mx {fmt(s.mx, 1)}</span><span>My {fmt(s.my, 1)} kN·m</span>{/if}
        <span class="r">{t('rcSheets.col.ratio')} {fmt(s.ratio, 2)}</span>
      </p>
    {/if}
  </section>
{/if}

<style>
  .ri { padding: 6px 8px; border: 1px solid var(--st-hair); border-radius: 6px; background: var(--st-surface-2); min-width: 0; max-width: 100%; }
  h6 { margin: 0 0 4px; font-size: 0.74rem; font-weight: 600; color: var(--st-text-2); display: flex; align-items: center; gap: 4px; }
  .ri-plots { display: flex; flex-wrap: wrap; gap: 6px 12px; }
  .ri-read { display: flex; flex-wrap: wrap; gap: 2px 12px; margin: 6px 0 0; font-size: 0.74rem; color: var(--st-text-2); font-family: var(--st-mono); }
  .ri-read strong { color: var(--st-text); font-family: var(--st-sans); }
  .ri-read.bad .r { color: var(--st-danger); font-weight: 600; }
</style>
