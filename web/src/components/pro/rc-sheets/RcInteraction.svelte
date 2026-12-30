<script lang="ts">
  import { untrack } from 'svelte';
  /** A section's interaction diagram with every combination on it. The curves come from the functions that verify the row. */
  import InfoTip from '../../InfoTip.svelte';
  import { t, tp, i18n } from '../../../lib/i18n';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import { axialPlots, chosenPlots, compressedSides, stateAt, stripPlot, surfaceStepsOf, type InteractionSource, type Plot } from '../../../lib/rc-sheets/interaction-view';
  import { fullTurn, type Surface } from '../../../lib/rc-sheets/interaction-surface';
  import { nextFrame } from '../../../lib/store/mesh-progress.svelte';
  import RcInteractionPlot from './RcInteractionPlot.svelte';
  import RcInteractionSurface from './RcInteractionSurface.svelte';
  import RcSectionState from './RcSectionState.svelte';

  let { source, selected, onpick, boundary = 0 }: { source: InteractionSource; selected: number; onpick: (at: number) => void; /** The boundary element at each end of a wall, m. */ boundary?: number } = $props();
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  let hovered = $state<number | null>(null);
  const fixed = $derived(axialPlots(source));
  const plots = $derived([...fixed, ...chosenPlots(source, selected)]);
  let solid = $state(true);
  let made = $state.raw<{ of: InteractionSource; surface: Surface | null } | null>(null);
  const surface = $derived(made?.surface ?? null), making = $derived(made?.of !== source);
  const SLICE = 12;
  $effect(() => {
    const of = source;
    if (!solid || of.kind === 'wall' || untrack(() => made?.of === of)) return;
    const steps = surfaceStepsOf(of);
    let live = true;
    void (async () => {
      await nextFrame();
      for (let since = performance.now(); live;) {
        const s = steps.next();
        if (s.done) { made = { of, surface: s.value }; return; }
        if (performance.now() - since > SLICE) { await nextFrame(); since = performance.now(); }
      }
    })();
    return () => { live = false; steps.return(null); };
  });
  const ring = $derived.by(() => { const p = plots.find((q) => q.key === 'ring'); return p ? fullTurn({ ...(source.kind === 'pier' ? { signed: true as const } : {}) }, p.line.map((q) => ({ mx: q.x, my: q.y }))) : []; });
  const strip = $derived(stripPlot(source));
  const shape = $derived(source.shape?.() ?? null);
  const sides = $derived(source.kind === 'column' ? [] : compressedSides(source));
  const state = $derived(source.kind === 'column' ? stateAt(source, selected) : null);
  const SIDE = { left: '←', right: '→', top: '↑', bottom: '↓' } as const;
  const stripName = (at: number) => { const c = source.strip?.combos[at]; return c?.state ? `${c.combo} · ${fmt(c.state.ratio, 2)}` : c?.combo ?? ''; };
  const shown = $derived(source.combos[hovered ?? selected] ?? source.combos[selected]);
  const name = (at: number) => { const c = source.combos[at]; return c?.state ? `${c.combo} · ${fmt(c.state.ratio, 2)}` : c?.combo ?? ''; };
  const title = (p: Plot) => (p.key === 'ring' ? tp('rcSheets.pm.at', { n: fmt(source.combos[selected]?.state?.n ?? 0, 0) }) : p.key === 'm' && source.kind === 'pier' ? t('rcSheets.pm.along') : `${p.y} – ${p.x}`);
</script>

{#if plots.length}
  <section class="ri" aria-label={t('rcSheets.pm.title')} data-testid="rc-interaction">
    <h6>{t('rcSheets.pm.title')} <InfoTip text={t('rcSheets.pm.hint')} />
      {#if source.kind !== 'wall'}<button type="button" class="ri-3d" aria-pressed={solid} onclick={() => (solid = !solid)} data-testid="rc-interaction-3d">{t('rcSheets.pm.surface')}</button>{/if}</h6>
    <div class="ri-plots">
      {#each plots as p (p.key)}
        <RcInteractionPlot plot={p} title={title(p)} {selected} names={name} onpick={(at) => { hovered = null; onpick(at); }} onhover={(at) => (hovered = at)} />
      {/each}
      {#if strip}<RcInteractionPlot plot={strip} title={t('rcSheets.pm.outOfPlane')} {selected} names={stripName} onpick={(at) => { hovered = null; onpick(at); }} onhover={(at) => (hovered = at)} />{/if}
      {#if solid && source.kind !== 'wall' && (surface || making)}<div class="ri-solid" class:making aria-busy={making}>{#if surface}<RcInteractionSurface {surface} combos={source.combos} {ring} {selected} />{/if}</div>{/if}
      {#if shape && state}<RcSectionState {shape} {state} title={t('rcSheets.pm.state')} />{/if}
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
    {#if shape && sides.length}
      <h6 class="ri-sides">{t(source.kind === 'wall' ? 'rcSheets.pm.state' : 'rcSheets.pm.sides')} <InfoTip text={t('rcSheets.pm.sidesHint')} /></h6>
      <div class="ri-plots" data-testid="rc-compressed-sides">
        {#each sides as q (q.side)}
          <RcSectionState {shape} state={q.state} title="{SIDE[q.side]} {source.combos[q.at]?.combo ?? ''}" zone={boundary} wide={source.kind === 'wall' ? 460 : 260} />
        {/each}
      </div>
    {/if}
  </section>
{/if}

<style>
  .ri { padding: 6px 8px; border: 1px solid var(--st-hair); border-radius: 6px; background: var(--st-surface-2); min-width: 0; max-width: 100%; }
  h6 { margin: 0 0 4px; font-size: 0.72rem; font-weight: 600; color: var(--st-text-2); display: flex; align-items: center; gap: 4px; }
  .ri-plots { display: flex; flex-wrap: wrap; gap: 6px 12px; }
  .ri-solid { min-width: min(300px, 100%); min-height: 300px; }
  .ri-solid.making { opacity: 0.45; }
  .ri-sides { margin-top: 10px; }
  .ri-3d { margin-left: auto; font: inherit; font-weight: 500; padding: 2px 8px; border: 1px solid var(--st-hair); border-radius: 4px; background: var(--st-surface); color: var(--st-text); cursor: pointer; }
  .ri-3d[aria-pressed='true'] { background: var(--st-selected-bg); border-color: var(--st-text-3); }
  .ri-read { display: flex; flex-wrap: wrap; gap: 2px 12px; margin: 6px 0 0; font-size: 0.72rem; color: var(--st-text-2); font-family: var(--st-mono); }
  .ri-read strong { color: var(--st-text); font-family: var(--st-sans); }
  .ri-read.bad .r { color: var(--st-danger); font-weight: 600; }
</style>
