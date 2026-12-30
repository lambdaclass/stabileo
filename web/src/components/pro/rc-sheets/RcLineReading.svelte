<script lang="ts">
  import type { Fmt } from '../../../lib/rc-sheets/format';
  import type { LineReading } from '../../../lib/rc-sheets/line-read';

  let { reading: r, fmt }: { reading: LineReading; fmt: Fmt } = $props();
  const num = (v: number | undefined, digits: number) => (v !== undefined && Number.isFinite(v) ? fmt(v, digits) : '—');
  const pair = (a: number, b: number) => `${num(a, 1)} / ${num(b, 1)}`;
  const steel = (f: 'top' | 'bottom', arrow: string) => {
    const { needed, provided } = r.steel[f];
    return needed === undefined
      ? { id: `as-${f}`, name: `As${arrow}`, value: `${num(provided, 2)} cm²` }
      : { id: `as-${f}`, name: `As,req${arrow} / As${arrow}`, value: `${num(needed, 2)} / ${num(provided, 2)} cm²` };
  };
  const rows = $derived([
    ...(r.moment ? [
      { id: 'm-pos', name: 'Mu⁺ / φMn⁺', value: `${pair(r.moment.pos, r.moment.phiPos)} kN·m` },
      { id: 'm-neg', name: 'Mu⁻ / φMn⁻', value: `${pair(r.moment.neg, r.moment.phiNeg)} kN·m` },
    ] : []),
    ...(r.shear ? [{ id: 'v', name: 'Vu / φVn', value: `${pair(r.shear.vu, r.shear.phiVn)} kN` }] : []),
    steel('bottom', '↓'), steel('top', '↑'),
  ]);
</script>

<dl class="read" data-testid="rc-line-reading" data-x={r.x.toFixed(3)}>
  <div class="where"><dt>{r.span}</dt><dd>x = {fmt(r.fromSupport)} m</dd></div>
  {#each rows as q (q.id)}
    <div data-testid="rc-read-{q.id}"><dt>{q.name}</dt><dd>{q.value}</dd></div>
  {/each}
</dl>

<style>
  .read { display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 0 0 8px; font-family: var(--st-mono); font-size: 0.72rem; }
  .read div { display: flex; gap: 6px; white-space: nowrap; }
  dt { color: var(--st-text-2); }
  dd { margin: 0; color: var(--st-text); font-variant-numeric: tabular-nums; }
  .where dt { color: var(--st-text); font-weight: 700; }
  .where dd { min-width: 10ch; }
</style>
