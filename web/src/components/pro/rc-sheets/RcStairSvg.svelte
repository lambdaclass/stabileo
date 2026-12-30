<script lang="ts">
  import { t, tp } from '../../../lib/i18n';
  import InfoTip from '../../InfoTip.svelte';
  import type { Fmt } from '../../../lib/rc-sheets/format';
  import type { StairRow } from '../../../lib/rc-sheets/stair-row';
  import { stairFigure, stairFlights, stairForces, type P2 } from '../../../lib/rc-sheets/stair-figure';

  let { row, all, fmt, onopen }: { row: StairRow; all: readonly StairRow[]; fmt: Fmt; onopen?: (key: string) => void } = $props();

  let room = $state(900), hot = $state<string | null>(null);
  const cm = (m: number) => fmt(m * 100, Math.abs(m * 100 - Math.round(m * 100)) < 0.05 ? 0 : 1);
  const fig = $derived(stairFigure(stairFlights(all, row), row, {
    width: Math.max(620, Math.min(1180, Math.floor(room / 20) * 20)), ...(row.demand.bearings ? { bearings: row.demand.bearings } : {}),
    text: { len: cm, bar: (b) => `Ø${b.dia} c/${cm(b.spacing)}`, level: (z) => `${z < -0.0005 ? '−' : z > 0.0005 ? '+' : '±'}${fmt(Math.abs(z), 2)}`, steps: (n, size) => `${n} × ${cm(size)}` },
  }));
  const forces = $derived(stairForces(row));
  const pts = (ps: readonly P2[]) => ps.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

  const M = 92, V = 78, GAP = 34, TOP = 22;
  const s = $derived(row.strength);
  const mTop = $derived(Math.max(1e-6, ...(forces?.points.map((p) => p.m) ?? []), Number.isFinite(s?.bottom) ? s!.bottom : 0));
  const mNeg = $derived(s && s.muNeg > 0 ? Math.max(s.muNeg, s.top) : 0);
  const vTop = $derived(Math.max(1e-6, ...(forces?.points.map((p) => Math.abs(p.v)) ?? [])));
  const m0 = $derived(fig.height + TOP + (mNeg / (mTop + mNeg)) * M);
  const mY = (m: number) => m0 + (m * M) / (mTop + mNeg);
  const v0 = $derived(fig.height + TOP + M + GAP + V / 2);
  const vY = (v: number) => v0 - ((v / vTop) * V) / 2;
  const line = (f: (p: { s: number; m: number; v: number }) => number) => (forces?.points ?? []).map((p): P2 => [fig.run.x(p.s), f(p)]);
  const area = (ps: readonly P2[], y0: number) => (ps.length ? pts([[ps[0]![0], y0], ...ps, [ps.at(-1)![0], y0]]) : '');
  const total = $derived(forces ? fig.height + TOP + M + GAP + V + 18 : fig.height);
  const x0 = $derived(Math.min(fig.run.foot, fig.run.head)), x1 = $derived(Math.max(fig.run.foot, fig.run.head));
  const peak = $derived(forces ? forces.points.reduce((a, b) => (b.m > a.m ? b : a)) : null);
  const ends = $derived(forces ? [forces.points[0]!, forces.points.at(-1)!] : []);
  const tick = (d: { a: P2; b: P2 }, p: P2): string => { const l = Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]) || 1, u = [(d.b[0] - d.a[0]) / l, (d.b[1] - d.a[1]) / l] as const, x = (u[0] - u[1]) * 2.8, y = (u[1] + u[0]) * 2.8; return `M${p[0] - x} ${p[1] - y}L${p[0] + x} ${p[1] + y}`; };
</script>

<figure class="rss" data-testid="rc-stair-figure" bind:clientWidth={room}>
  <figcaption>{row.name} · {t('rcSheets.stair.section')} <InfoTip text={t('rcSheets.stair.forcesHint')} /></figcaption>
  <svg viewBox="0 0 {fig.width} {total}" width={fig.width} height={total} role="img" aria-label="{row.name} · {t('rcSheets.stair.section')}">
    <defs><pattern id="rss-{row.key}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line y2="7" class="hatch" /></pattern></defs>
    {#each fig.flights.filter((f) => !f.open) as f (f.row.key)}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <g class="other" class:go={!!onopen} role={onopen ? 'button' : undefined} tabindex={onopen ? 0 : undefined} aria-label={onopen ? tp('rcSheets.stair.openFlight', { name: f.row.name }) : undefined}
        onclick={() => onopen?.(f.row.key)} onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onopen?.(f.row.key); } }} data-testid="rc-stair-other" data-key={f.row.key}>
        <polygon points={pts(f.outline)} class="conc" />
        {#each f.bars as b (b.bar.mark)}{#if b.pts.length}<polyline points={pts(b.pts)} class="ghost" />{/if}{/each}
        {#if f.label}<text x={f.label.at[0]} y={f.label.at[1]} class="nm">{f.label.text}</text>{/if}
      </g>
    {/each}
    {#each fig.bearings as b (b.end)}<polygon points={pts(b.pts)} class="bear" style:fill="url(#rss-{row.key})" data-testid="rc-stair-bearing" data-kind={b.kind} data-end={b.end} />{/each}
    {#each fig.flights.filter((f) => f.open) as f (f.row.key)}
      <polygon points={pts(f.outline)} class="conc" />
      {#each f.bars as b (b.bar.mark)}
        <g class="b {b.bar.role}" class:hot={hot === b.bar.mark} class:dim={hot !== null && hot !== b.bar.mark}>
          {#if b.pts.length}<polyline points={pts(b.pts)} class="bar" data-testid="rc-stair-bar" data-role={b.bar.role} />{/if}
          {#each b.dots as p, i (i)}<circle cx={p[0]} cy={p[1]} r="2.1" data-testid="rc-stair-dist" />{/each}
        </g>
      {/each}
    {/each}
    {#each fig.dims as d, i (i)}
      <g data-testid="rc-stair-dim" data-text={d.text}>
        <path d="M{d.from[0][0]} {d.from[0][1]}L{d.a[0]} {d.a[1]}M{d.from[1][0]} {d.from[1][1]}L{d.b[0]} {d.b[1]}" class="ext" />
        <path d="M{d.a[0]} {d.a[1]}L{d.b[0]} {d.b[1]}{tick(d, d.a)}{tick(d, d.b)}" class="dl" />
        <text x={d.at[0]} y={d.at[1]} transform="rotate({d.angle} {d.at[0]} {d.at[1]})" class="dt">{d.text}</text>
      </g>
    {/each}
    {#each fig.levels as l, i (i)}
      <g data-testid="rc-stair-level"><path d="M{l.at[0] - 4} {l.at[1] - 6}h8l-4 6z" class="lv" /><path d="M{l.box[0]} {l.at[1]}H{l.box[2]}" class="ext" /><text x={l.at[0] + 7} y={l.at[1] - 7} class="lt">{l.text}</text></g>
    {/each}
    {#each fig.marks as m (m.bar.mark)}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <g class="mk" onpointerenter={() => (hot = m.bar.mark)} onpointerleave={() => (hot = null)} data-testid="rc-stair-mark" data-role={m.bar.role}>
        <path d="M{m.lead[0][0]} {m.lead[0][1]}L{m.lead[1][0]} {m.lead[1][1]}" class="ext" />
        <circle cx={m.at[0]} cy={m.at[1]} r="8" /><text x={m.at[0]} y={m.at[1]} class="mn">{m.bar.mark}</text>
        <text x={m.at[0] + (m.anchor === 'start' ? 12 : -12)} y={m.at[1]} class="mt" text-anchor={m.anchor}>{m.text}</text>
      </g>
    {/each}
    {#if forces && s}
      <g data-testid="rc-stair-forces">
        {#each [x0, x1] as x (x)}<line x1={x} x2={x} y1={fig.height - 40} y2={total - 18} class="ax" />{/each}
        <polygon points={area(line((p) => mY(p.m)), m0)} class="mp" />
        {#if s.muNeg > 0}
          {#each [[0, forces.span / 4], [forces.span * 0.75, forces.span]] as [a, b], i (i)}
            <rect x={Math.min(fig.run.x(a!), fig.run.x(b!))} width={Math.abs(fig.run.x(b!) - fig.run.x(a!))} y={mY(-s.muNeg)} height={m0 - mY(-s.muNeg)} class="mn-a" />
            <line x1={fig.run.x(a!)} x2={fig.run.x(b!)} y1={mY(-s.top)} y2={mY(-s.top)} class="cap" />
          {/each}
          <text x={x1 + 6} y={mY(-s.top)} class="ft">φMn {fmt(s.top, 1)}</text>
          <text x={x0 - 6} y={mY(-s.muNeg)} class="ft" text-anchor="end" data-testid="rc-stair-m-neg" data-value={s.muNeg}>{fmt(s.muNeg, 1)}</text>
        {/if}
        <line {x1} x2={x0} y1={mY(s.bottom)} y2={mY(s.bottom)} class="cap" data-testid="rc-stair-phimn" data-value={s.bottom} />
        <line {x1} x2={x0} y1={m0} y2={m0} class="base" />
        {#if peak}<text x={fig.run.x(peak.s)} y={mY(peak.m) - 5} class="fv" data-testid="rc-stair-m" data-value={peak.m}>{fmt(peak.m, 1)}</text>{/if}
        <text x={x1 + 6} y={mY(s.bottom)} class="ft">φMn {fmt(s.bottom, 1)}</text>
        <text x={x0 - 56} y={m0} class="ft" text-anchor="end">M kN·m/m</text>
        <polygon points={area(line((p) => vY(p.v)), v0)} class="vp" />
        <line {x1} x2={x0} y1={v0} y2={v0} class="base" />
        {#each ends as p, i (i)}<text x={fig.run.x(p.s) + (fig.run.x(p.s) === x0 ? 6 : -6)} y={vY(p.v) + (p.v > 0 ? -5 : 11)} class="fv" text-anchor={fig.run.x(p.s) === x0 ? 'start' : 'end'} data-testid="rc-stair-v" data-value={p.v}>{fmt(Math.abs(p.v), 1)}</text>{/each}
        <text x={x1 + 6} y={v0} class="ft">φVc {fmt(s.shear, 1)}</text>
        <text x={x0 - 56} y={v0} class="ft" text-anchor="end">V kN/m</text>
      </g>
    {/if}
  </svg>
</figure>

<style>
  .rss { margin: 0; width: 100%; max-width: 100%; overflow-x: auto; padding: 6px 8px; border: 1px solid var(--st-hair); border-radius: 6px; background: var(--st-surface); box-sizing: border-box; }
  figcaption { font-size: 0.72rem; font-weight: 600; color: var(--st-text-2); }
  svg { display: block; margin: 0 auto; }
  text { font-family: var(--st-mono); font-size: 10px; fill: var(--st-text-2); dominant-baseline: central; }
  .conc { fill: var(--st-surface-3, rgba(128, 128, 128, 0.14)); stroke: var(--st-text-3); stroke-width: 1.1; }
  .hatch { stroke: var(--st-text-3); stroke-width: 1; }
  .bear { stroke: var(--st-text-3); stroke-width: 1; }
  .other { opacity: 0.55; outline: none; }
  .other.go { cursor: pointer; }
  .other.go:hover, .other.go:focus-visible { opacity: 0.9; }
  .other.go:focus-visible .conc { stroke: var(--st-info); stroke-width: 2; }
  .ghost { fill: none; stroke: var(--st-text-3); stroke-width: 1; }
  .nm { font-size: 12px; font-weight: 700; text-anchor: middle; paint-order: stroke; stroke: var(--st-surface); stroke-width: 4px; }
  .b { color: var(--st-text); }
  .b.main, .b.landing { color: var(--st-info); }
  .bar { fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linejoin: round; stroke-linecap: round; }
  .b circle { fill: currentColor; }
  .b.dim { opacity: 0.3; }
  .b.hot .bar { stroke-width: 3; }
  .ext { fill: none; stroke: var(--st-text-3); stroke-width: 0.7; }
  .dl { fill: none; stroke: var(--st-text-2); stroke-width: 0.9; }
  .dt { text-anchor: middle; }
  .lv { fill: none; stroke: var(--st-text-2); stroke-width: 1; }
  .mk { cursor: default; }
  .mk circle { fill: var(--st-surface); stroke: var(--st-text-2); stroke-width: 1; }
  .mn { text-anchor: middle; font-weight: 700; }
  .mt { fill: var(--st-text); }
  .ax { stroke: var(--st-text-3); stroke-width: 0.7; stroke-dasharray: 6 3 1 3; }
  .base { stroke: var(--st-text-2); stroke-width: 1; }
  .cap { stroke: var(--st-text); stroke-width: 1.1; stroke-dasharray: 5 3; }
  .mp { fill: color-mix(in srgb, var(--st-info) 18%, transparent); stroke: var(--st-info); }
  .mn-a { fill: color-mix(in srgb, var(--st-text-2) 16%, transparent); stroke: var(--st-text-3); stroke-width: 0.8; }
  .vp { fill: color-mix(in srgb, var(--st-warn) 18%, transparent); stroke: var(--st-warn); }
  .fv { text-anchor: middle; font-weight: 700; fill: var(--st-text); paint-order: stroke; stroke: var(--st-surface); stroke-width: 3px; }
</style>
