<script lang="ts">
  import { t } from '../../../lib/i18n';
  import type { Schedule } from '../../../lib/building/works/schedule';
  import { daysBetween } from '../../../lib/building/works/strength';

  let { plan, now, date }: { plan: Schedule; now: string; date: (iso: string) => string } = $props();
  let width = $state(600), over = $state<number | null>(null);
  const H = 210, L = 42, R = 14, T = 12, B = 26;
  const first = $derived(plan.curve[0]!.date), span = $derived(Math.max(1, daysBetween(first, plan.curve.at(-1)!.date)));
  const x = (iso: string) => L + (daysBetween(first, iso) / span) * (width - L - R), y = (v: number) => T + (1 - v) * (H - T - B);
  const path = (k: 'planned' | 'done') => plan.curve.filter((p) => p[k] !== null).map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)} ${y(p[k]!).toFixed(1)}`).join('');
  const last = $derived([...plan.curve].reverse().find((p) => p.done !== null));
  const count = $derived(Math.max(2, Math.min(6, Math.floor(width / 120))));
  const ticks = $derived([...Array(count).keys()].map((i) => plan.curve[Math.round((i / (count - 1)) * (plan.curve.length - 1))]!));
  const pct = (v: number) => `${Math.floor(v * 100 + 1e-9)} %`;
  const shown = $derived(over === null ? null : plan.curve[over]!);
  function near(clientX: number, box: DOMRect) { const at = clientX - box.left; let k = 0; plan.curve.forEach((p, i) => { if (Math.abs(x(p.date) - at) < Math.abs(x(plan.curve[k]!.date) - at)) k = i; }); over = k; }
  function onkey(e: KeyboardEvent) { const k = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!k) return; e.preventDefault(); over = Math.min(plan.curve.length - 1, Math.max(0, (over ?? plan.curve.findIndex((p) => p.date === now)) + k)); }
</script>

<div class="legend"><span><i class="p"></i>{t('works.plan.planned')}</span><span><i class="d"></i>{t('works.plan.done')}</span></div>
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div class="box" bind:clientWidth={width} role="img" tabindex="0" aria-label={`${t('works.plan.planned')} ${pct(plan.planned)}, ${t('works.plan.done')} ${pct(plan.done)}`} onpointermove={(e) => near(e.clientX, e.currentTarget.getBoundingClientRect())} onpointerleave={() => (over = null)} onblur={() => (over = null)} onkeydown={onkey} data-testid="schedule-curve">
  <svg {width} height={H} aria-hidden="true">
    {#each [0, 0.25, 0.5, 0.75, 1] as v (v)}<line class="grid" x1={L} x2={width - R} y1={y(v)} y2={y(v)} /><text x={L - 7} y={y(v) + 4} text-anchor="end">{(v * 100).toFixed(0)}</text>{/each}
    {#each ticks as p, i (p.date)}<text x={x(p.date)} y={H - 7} text-anchor={i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'}>{date(p.date)}</text>{/each}
    {#if last && now <= plan.curve.at(-1)!.date}<line class="now" x1={x(now)} x2={x(now)} y1={T} y2={H - B} />{/if}
    <path class="p" d={path('planned')} /><path class="d" d={path('done')} />
    {#if last}<circle class="d" cx={x(last.date)} cy={y(last.done!)} r="4.5" />{/if}
    {#if shown}<line class="hair" x1={x(shown.date)} x2={x(shown.date)} y1={T} y2={H - B} /><circle class="p" cx={x(shown.date)} cy={y(shown.planned)} r="4.5" />{#if shown.done !== null}<circle class="d" cx={x(shown.date)} cy={y(shown.done)} r="4.5" />{/if}{/if}
  </svg>
  {#if shown}<div class="tip" style:left="{Math.min(width - 150, Math.max(4, x(shown.date) + 10))}px"><b>{date(shown.date)}</b><span><i class="p"></i>{t('works.plan.planned')} <b>{pct(shown.planned)}</b></span>{#if shown.done !== null}<span><i class="d"></i>{t('works.plan.done')} <b>{pct(shown.done)}</b></span>{/if}</div>{/if}
</div>

<style>
  .box { position: relative; outline-offset: 2px; touch-action: pan-y; } svg { display: block; } text { font-size: 11px; fill: var(--st-text-2); font-variant-numeric: tabular-nums; }
  path { fill: none; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; } path.p { stroke: var(--st-text-3); } path.d { stroke: var(--st-info); } circle { stroke: var(--st-surface); stroke-width: 2; } circle.p { fill: var(--st-text-3); } circle.d { fill: var(--st-info); }
  .grid { stroke: var(--st-hair); } .now { stroke: var(--st-text-2); stroke-width: 1.5; stroke-dasharray: 6 4; } .hair { stroke: var(--st-hair-strong); }
  .legend { display: flex; gap: 16px; font-size: 0.76rem; color: var(--st-text-2); } .legend span, .tip span { display: flex; align-items: center; gap: 7px; } i { width: 14px; height: 3px; border-radius: 2px; } i.p { background: var(--st-text-3); } i.d { background: var(--st-info); }
  .tip { position: absolute; top: 8px; pointer-events: none; display: grid; gap: 3px; padding: 7px 10px; font-size: 0.74rem; white-space: nowrap; background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); box-shadow: 0 6px 18px rgba(0, 0, 0, 0.25); }
</style>
