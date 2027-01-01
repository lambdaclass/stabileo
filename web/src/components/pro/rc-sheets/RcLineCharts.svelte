<svelte:options namespace="svg" />

<script lang="ts">
  import { t } from '../../../lib/i18n';
  import type { Fmt } from '../../../lib/rc-sheets/format';
  import type { LineLayout } from '../../../lib/rc-sheets/beam-line';
  import { ENV_GAP, ENV_M, ENV_S, ENV_V, LEGEND, capacityPath, chartReach, filled, finite, labelPast, leastPositive, path, steelChart, type ChartKind } from '../../../lib/rc-sheets/line-charts';
  import { capacityLevels, capacityShearAlong, momentMarks, shearMarks, type CapacityLevel, type ChartMark } from '../../../lib/rc-sheets/line-chart-marks';

  let { line, X, top, left, right, kind, fmt }: { line: LineLayout; X: (x: number) => number; top: number; left: number; right: number; kind: ChartKind; fmt: Fmt } = $props();

  const M_RIGHT = 54;
  const muTop = $derived(Math.max(1e-6, ...line.envelope.flatMap((e) => [e.pos, e.neg])));
  const vuTop = $derived(Math.max(1e-6, ...line.shear.flatMap((e) => [e.vPos, e.vNeg])));
  const quake = $derived((line.capacityShear ?? []).map((s) => ({ ...s, along: capacityShearAlong(s) })));
  const veTop = $derived(Math.max(vuTop, ...quake.map((s) => s.ve)));
  const phiMTop = $derived(Math.max(0, ...line.envelope.flatMap((e) => [finite(e.phiPos), finite(e.phiNeg)])));
  const phiVTop = $derived(Math.max(0, ...line.shear.map((e) => finite(e.phiVn))));
  const mMax = $derived(chartReach(muTop, phiMTop, leastPositive(line.envelope.flatMap((e) => [e.phiPos, e.phiNeg]))));
  const vMax = $derived(chartReach(veTop, phiVTop, leastPositive(line.shear.filter((e) => e.checked !== false).map((e) => e.phiVn))));
  const yM = $derived(top + LEGEND + ENV_M / 2);
  const yV = $derived(top + LEGEND + ENV_M + ENV_GAP + ENV_V / 2);
  const mY = (m: number) => yM + (m / mMax) * (ENV_M / 2 - 4);
  const vY = (v: number) => yV - (v / vMax) * (ENV_V / 2 - 4);
  const ex = $derived(line.envelope.map((e) => X(e.x)));
  const sx = $derived(line.shear.map((e) => X(e.x)));
  const muPos = $derived(filled(ex, line.envelope.map((e) => mY(e.pos)), yM));
  const muNeg = $derived(filled(ex, line.envelope.map((e) => mY(-e.neg)), yM));
  const phiPos = $derived(capacityPath(line.envelope.map((e) => ({ x: e.x, v: finite(e.phiPos) })), mMax, X, mY));
  const phiNeg = $derived(capacityPath(line.envelope.map((e) => ({ x: e.x, v: -finite(e.phiNeg) })), mMax, X, mY));
  const vuPos = $derived(filled(sx, line.shear.map((e) => vY(e.vPos)), yV));
  const vuNeg = $derived(filled(sx, line.shear.map((e) => vY(-e.vNeg)), yV));
  const phiVPos = $derived(capacityPath(line.shear.map((e) => ({ x: e.x, v: finite(e.phiVn) })), vMax, X, vY));
  const phiVNeg = $derived(capacityPath(line.shear.map((e) => ({ x: e.x, v: -finite(e.phiVn) })), vMax, X, vY));

  const yS = $derived(top + LEGEND + ENV_S);
  function rowOf<K extends string>(items: ReadonlyArray<{ k: K; text: string }>): Array<{ k: K; text: string; x: number }> {
    let x = left;
    return items.map((g) => { const at = x; x += 30 + g.text.length * 5.7 + 18; return { ...g, x: at }; });
  }
  const legend = $derived(rowOf((['provided', 'required', 'strength'] as const).map((k) => ({ k, text: t(`rcSheets.line.steel.${k}`) }))));
  const forces = $derived(rowOf([
    { k: 'mu pos' as const, text: 'Mu⁺' }, { k: 'mu neg' as const, text: 'Mu⁻' }, { k: 'vu' as const, text: 'Vu' }, { k: 'phim' as const, text: 'φMn, φVn' },
    ...(quake.length ? [{ k: 've' as const, text: t('rcSheets.line.ve') }] : []),
  ]));

  const LH = 9, CH = 5.7;
  interface Label { x: number; y: number; text: string; cls: string }
  const written = (marks: readonly ChartMark[], y: (v: number) => number, axis: number, max: number): Label[] => marks.map((m) => {
    const tip = y(m.side * m.v), cap = Number.isFinite(m.cap) && m.cap <= max ? y(m.side * m.cap) : NaN, text = fmt(m.v, m.v < 10 ? 1 : 0), half = (text.length * CH) / 2;
    return { x: Math.min(right - half, Math.max(left + half, X(m.x))), y: labelPast(tip, cap, axis, LH), text, cls: 'val' };
  });
  /** A capacity on each stretch it holds, where the stretch has room and no value already stands there. */
  function levels(list: readonly CapacityLevel[], side: 1 | -1, y: (v: number) => number, max: number, taken: readonly Label[]): Label[] {
    return list.flatMap((l) => {
      const text = fmt(l.v, 0), a = X(l.from), b = X(l.to), w = text.length * CH;
      if (b - a < w + 14) return [];
      const at = y(side * Math.min(l.v, max)), ly = at + side * (side > 0 ? LH : 3) + (l.v > max ? -side * (LH + 4) : 0);
      const free = [0.5, 0.35, 0.65, 0.2, 0.8].map((k) => a + k * (b - a)).find((x) => x - w / 2 >= a && x + w / 2 <= b
        && !taken.some((q) => Math.abs(q.x - x) < (w + q.text.length * CH) / 2 + 3 && Math.abs(q.y - ly) < LH + 1));
      return free === undefined ? [] : [{ x: free, y: ly, text, cls: 'cap' }];
    });
  }
  const labels = $derived.by(() => {
    const m = written(momentMarks(line), mY, yM, mMax), v = written(shearMarks(line), vY, yV, vMax);
    return {
      moment: [...m, ...levels(capacityLevels(line.envelope.map((e) => ({ x: e.x, v: finite(e.phiPos) }))), 1, mY, mMax, m), ...levels(capacityLevels(line.envelope.map((e) => ({ x: e.x, v: finite(e.phiNeg) }))), -1, mY, mMax, m)],
      shear: [...v, ...levels(capacityLevels(line.shear.map((e) => ({ x: e.x, v: finite(e.phiVn) }))), -1, vY, vMax, v)],
    };
  });
  const steel = $derived(kind === 'steel' ? steelChart(line, X, yS, ENV_S) : null);
</script>

{#if kind === 'moment'}
  <g data-testid="rc-line-envelope">
    <line x1={X(0)} y1={yM} x2={X(line.length)} y2={yM} class="envaxis" />
    <path d={muPos} class="mu pos" />
    <path d={muNeg} class="mu neg" />
    <path d={phiPos.inside} class="phim" data-testid="rc-env-phimn-pos" />
    <path d={phiNeg.inside} class="phim" />
    <path d={phiPos.outside} class="phim off" />
    <path d={phiNeg.outside} class="phim off" />
    <text x={left - 6} y={yM - ENV_M / 2 + 10} class="small end">M⁻</text>
    <text x={left - 6} y={yM + ENV_M / 2 - 2} class="small end">M⁺</text>
    {#each forces as g (g.k)}
      {#if g.k === 'phim' || g.k === 've'}<line x1={g.x} y1={top + 7} x2={g.x + 22} y2={top + 7} class={g.k} />{:else}<rect x={g.x + 4} y={top + 2} width="14" height="10" rx="2" class={g.k} />{/if}
      <text x={g.x + 27} y={top + 10.5} class="small start">{g.text}</text>
    {/each}
    <line x1={X(0)} y1={yV} x2={X(line.length)} y2={yV} class="envaxis" data-testid="rc-env-v-axis" />
    <path d={vuPos} class="vu" />
    <path d={vuNeg} class="vu" />
    <path d={phiVPos.inside + ' ' + phiVNeg.inside} class="phiv" data-testid="rc-env-phivn" />
    <path d={phiVPos.outside + ' ' + phiVNeg.outside} class="phiv off" data-testid="rc-env-phivn-out" />
    {#each quake as q (q.span)}
      {#each [1, -1] as side (side)}<path d={path(q.along.map((p) => [X(p.x), vY(side * p.v)] as [number, number]))} class="ve" data-testid="rc-env-ve" data-value={q.ve} />{/each}
    {/each}
    <text x={left - 6} y={yV - ENV_V / 2 + 10} class="small end">V</text>
    {#each [...labels.moment, ...labels.shear] as q, i (i)}<text x={q.x} y={q.y} class="small {q.cls}" data-testid={q.cls === 'val' ? 'rc-env-value' : 'rc-env-capacity'}>{q.text}</text>{/each}
    <text x={right + M_RIGHT} y={yM + 4} class="small end" data-testid="rc-env-mu-scale">{fmt(muTop, 0)} kN·m</text>
    <text x={right + M_RIGHT} y={yV - 2} class="small end" data-testid="rc-env-vu-scale" data-value={vuTop}>{fmt(vuTop, 0)} kN</text>
    {#if phiMTop > mMax}<text x={right + M_RIGHT} y={yM + ENV_M / 2 - 2} class="small end" data-testid="rc-env-phimn-off">↧ {fmt(phiMTop, 0)} kN·m</text>{/if}
    {#if phiVTop > vMax}<text x={right + M_RIGHT} y={yV - ENV_V / 2 + 10} class="small end" data-testid="rc-env-phivn-off" data-value={phiVTop}>↥ {fmt(phiVTop, 0)} kN</text>{/if}
  </g>
{:else if steel}
  <g data-testid="rc-line-steel">
    {#each steel.short as s, i (i)}
      <rect x={s.x0 - 1} y={s.face === 'top' ? yS - ENV_S : yS} width={Math.max(2, s.x1 - s.x0 + 2)} height={ENV_S} class="short" data-testid="rc-steel-short" />
    {/each}
    <line x1={X(0)} y1={yS} x2={X(line.length)} y2={yS} class="envaxis" />
    <path d={steel.strength.top} class="req strength" />
    <path d={steel.strength.bottom} class="req strength" />
    <path d={steel.withMin.top} class="req" data-testid="rc-steel-required" />
    <path d={steel.withMin.bottom} class="req" />
    <path d={steel.provided.top} class="prov" data-testid="rc-steel-provided" />
    <path d={steel.provided.bottom} class="prov" />
    <text x={left - 6} y={yS - ENV_S + 10} class="small end">As↑</text>
    <text x={left - 6} y={yS + ENV_S - 2} class="small end">As↓</text>
    {#each legend as g (g.k)}
      <line x1={g.x} y1={top + 7} x2={g.x + 22} y2={top + 7} class={g.k === 'provided' ? 'prov' : g.k === 'required' ? 'req' : 'req strength'} />
      <text x={g.x + 27} y={top + 10.5} class="small start">{g.text}</text>
    {/each}
    <text x={right + 4} y={yS + 4} class="small start" data-testid="rc-steel-scale">{fmt(steel.scale, 1)} cm²</text>
    {#if steel.short.length}<text x={legend[2]!.x + 160} y={top + 10.5} class="small start req-t" data-testid="rc-steel-short-note">{t('rcSheets.line.steel.short')}</text>{/if}
  </g>
{/if}

<style>
  .small { font-size: 9.5px; fill: var(--st-text-3); text-anchor: middle; font-family: var(--st-mono); }
  .small.start { text-anchor: start; }
  .small.end { text-anchor: end; }
  .val, .cap { paint-order: stroke; stroke: var(--st-surface-2); stroke-width: 3px; }
  .val { fill: var(--st-text); font-weight: 700; }
  .cap { fill: var(--st-text-2); }
  .ve { fill: none; stroke: var(--st-rc-c3); stroke-width: 1.4; stroke-dasharray: 2 2.5; }
  .envaxis { stroke: var(--st-text-3); stroke-width: 0.7; }
  .mu.pos { fill: color-mix(in srgb, var(--st-rc-c1) 22%, transparent); stroke: var(--st-rc-c1); stroke-width: 1; }
  .mu.neg { fill: color-mix(in srgb, var(--st-rc-neg) 22%, transparent); stroke: var(--st-rc-neg); stroke-width: 1; }
  .phim, .phiv { fill: none; stroke: var(--st-text); stroke-width: 1.3; stroke-dasharray: 5 3; }
  .vu { fill: color-mix(in srgb, var(--st-rc-c3) 25%, transparent); stroke: var(--st-rc-c3); stroke-width: 1; }
  .phim.off, .phiv.off { opacity: 0.35; stroke-dasharray: 1 4; }
  .prov { fill: none; stroke: var(--st-ok); stroke-width: 1.6; }
  .req { fill: none; stroke: var(--st-danger); stroke-width: 1.4; }
  .req.strength { stroke-width: 1; stroke-dasharray: 4 3; opacity: 0.8; }
  .req-t { fill: var(--st-danger); }
  .short { fill: color-mix(in srgb, var(--st-danger) 22%, transparent); stroke: none; }
</style>
