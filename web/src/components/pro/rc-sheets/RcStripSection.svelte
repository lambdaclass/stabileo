<script lang="ts">
  import { planAxis, planValue } from '../../../lib/axes/plan-names';
  import { i18n, t, tp } from '../../../lib/i18n';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import { packageLabel } from '../../../lib/rc-sheets/slab-plan';
  import type { StripSection } from '../../../lib/rc-sheets/strip-section';
  import type { StripStep } from '../../../lib/rc-sheets/slab-strips';

  let { section: s, onclose }: { section: StripSection; onclose: () => void } = $props();
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  const across = $derived(s.dir === 'x' ? 'y' as const : 'x' as const);
  let w = $state(0);
  const PAD = 34, SLAB_Y = 34, SLAB = 13, AXIS = 118, ROOM = 42, H = 178;
  const k = $derived(Math.max(1, w - 2 * PAD) / Math.max(s.to - s.from, 0.1));
  const X = (x: number) => PAD + (x - s.from) * k;
  const top = $derived(Math.max(s.mMax, ...s.spans.flatMap((p) => [p.phiMn.bottom, p.phiMn.top]).filter(Number.isFinite), 1e-6));
  const Y = (mu: number, layer: 'bottom' | 'top') => AXIS + (layer === 'bottom' ? 1 : -1) * (mu / top) * ROOM;
  const area = (steps: readonly StripStep[], layer: 'bottom' | 'top') => (steps.length
    ? `M${X(steps[0]!.from)} ${AXIS}${steps.map((q) => `L${X(q.from)} ${Y(q.mu, layer)}L${X(q.to)} ${Y(q.mu, layer)}`).join('')}L${X(steps[steps.length - 1]!.to)} ${AXIS}Z` : '');
  const edge = (x: number, side: 1 | -1) => (x === (side < 0 ? s.from : s.to) ? x + side * (s.supports.find((q) => Math.abs(q.at - x) < 0.06)?.half ?? 0) : x);
  const LAYERS = ['bottom', 'top'] as const;
  const shownBars = $derived(s.bars.map((b, i) => ({ b, row: s.bars.slice(0, i).filter((q) => q.layer === b.layer && Math.min(q.to, b.to) - Math.max(q.from, b.from) > 0.05).length % 2 })));
  const barY = (layer: 'bottom' | 'top', row: number) => (layer === 'top' ? SLAB_Y + 3 + row * 2.5 : SLAB_Y + SLAB - 3 - row * 2.5);
</script>

<section class="strip" data-testid="rc-strip-section" data-at={s.at} data-spans={s.spans.length} data-ratio={s.ratio}>
  <header>
    <b>{tp('rcSheets.strip.title', { dir: planAxis(s.dir), at: `${planAxis(across)} = ${fmt(planValue(across, s.at), 2)} m` })}</b>
    <span class="key"><i class="bottom"></i>{t('rcSheets.col.bottom')}</span><span class="key"><i class="top"></i>{t('rcSheets.col.top')}</span><span class="key"><i class="cap"></i>φMn</span>
    <span class="unit">kN·m/m</span>
    <button type="button" onclick={onclose} title={t('rcSheets.pane.close')} aria-label={t('rcSheets.pane.close')} data-testid="rc-strip-close">✕</button>
  </header>
  <div class="fit" bind:clientWidth={w}>
    {#if w}
      <svg width={w} height={H} role="img" aria-label={t('rcSheets.strip.open')}>
        {#each s.spans as p (p.key)}
          <rect x={X(edge(p.from, -1))} y={SLAB_Y} width={(edge(p.to, 1) - edge(p.from, -1)) * k} height={SLAB} class="slab" />
          {#if (p.to - p.from) * k > 40}<text x={(X(p.from) + X(p.to)) / 2} y={SLAB_Y - 20} class="name">{p.name} · {fmt(p.to - p.from, 2)} m</text>{/if}
          {#each LAYERS as l (l)}
            <path d={area(p[l], l)} class="m {l}" data-testid="rc-strip-moment" data-layer={l} />
            {#if p.phiMn[l] > 0}<line x1={X(p.from)} x2={X(p.to)} y1={Y(p.phiMn[l], l)} y2={Y(p.phiMn[l], l)} class="cap" data-testid="rc-strip-capacity" data-layer={l} />{/if}
            {@const q = p.peak[l]}
            {#if q}<text x={X(q.x)} y={Y(q.mu, l) + (l === 'bottom' ? 10 : -4)} class="v" class:bad={q.ratio > 1}>{fmt(q.mu, 1)}</text>{/if}
          {/each}
        {/each}
        {#each s.supports as q (q.at)}
          <path d="M{X(q.at) - Math.max(4, q.half * k)} {SLAB_Y + SLAB}h{2 * Math.max(4, q.half * k)}v10h{-2 * Math.max(4, q.half * k)}Z" class="post" data-testid="rc-strip-support" data-kind={q.kind} />
        {/each}
        {#each shownBars as { b, row } (b.id)}
          <line x1={X(b.from)} x2={X(b.to)} y1={barY(b.layer, row)} y2={barY(b.layer, row)} class="bar {b.layer}" data-testid="rc-strip-bar"><title>{b.mark} · {packageLabel(b, fmt)}</title></line>
          {#if (b.to - b.from) * k > 74 && row === 0}<text x={(X(b.from) + X(b.to)) / 2} y={b.layer === 'top' ? SLAB_Y - 5 : SLAB_Y + SLAB + 11} class="blabel {b.layer}">{packageLabel(b, fmt)}</text>{/if}
        {/each}
        <line x1={X(s.from)} x2={X(s.to)} y1={AXIS} y2={AXIS} class="axis" />
      </svg>
    {/if}
  </div>
</section>

<style>
  .strip { position: absolute; left: 0; right: 0; bottom: 0; border-top: 1px solid var(--st-hair); background: var(--st-surface); }
  header { display: flex; align-items: center; flex-wrap: wrap; gap: 2px 10px; padding: 4px 8px 0; font-size: 0.72rem; color: var(--st-text); }
  .key { display: inline-flex; align-items: center; gap: 4px; color: var(--st-text-2); }
  .key i { width: 10px; height: 10px; border-radius: 2px; }
  .key .bottom { background: var(--st-rc-plan-bx); }
  .key .top { background: var(--st-rc-plan-ty); }
  .key .cap { height: 0; border-top: 1.5px dashed var(--st-text); border-radius: 0; background: none; }
  .unit { color: var(--st-text-3); font-family: var(--st-mono); }
  button { margin-left: auto; width: 24px; height: 24px; border: 1px solid var(--st-hair); border-radius: 4px; background: var(--st-surface); color: var(--st-text-2); cursor: pointer; }
  .fit { overflow: hidden; }
  svg { display: block; }
  .slab { fill: var(--st-surface-2); stroke: var(--st-text-2); stroke-width: 1; }
  .post { fill: var(--st-text-3); }
  .axis { stroke: var(--st-text); stroke-width: 1; }
  .m.bottom { fill: color-mix(in srgb, var(--st-rc-plan-bx) 40%, transparent); stroke: var(--st-rc-plan-bx); }
  .m.top { fill: color-mix(in srgb, var(--st-rc-plan-ty) 40%, transparent); stroke: var(--st-rc-plan-ty); }
  .cap { stroke: var(--st-text); stroke-width: 1.2; stroke-dasharray: 5 3; }
  .bar { stroke-width: 1.8; }
  .bar.bottom { stroke: var(--st-rc-plan-bx); }
  .bar.top { stroke: var(--st-rc-plan-ty); }
  text { font-size: 10px; font-family: var(--st-mono); fill: var(--st-text); text-anchor: middle; paint-order: stroke; stroke: var(--st-surface); stroke-width: 2.5px; }
  .name { fill: var(--st-text-2); }
  .blabel.bottom { fill: var(--st-rc-plan-bx); }
  .blabel.top { fill: var(--st-rc-plan-ty); }
  .v { font-weight: 700; }
  .v.bad { fill: var(--st-danger); }
</style>
