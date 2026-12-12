<script lang="ts">
  import { fmt, type Box, type Scale } from './explorer-kit';
  import type { PaperLocale } from './types';

  let {
    box,
    x,
    y,
    xTicks,
    yTicks,
    xLabel,
    yLabel,
    locale,
    xDigits = 1,
    yDigits = 1,
  }: {
    box: Box;
    x: Scale;
    y: Scale;
    xTicks: readonly number[];
    yTicks: readonly number[];
    xLabel: string;
    yLabel: string;
    locale: PaperLocale;
    xDigits?: number;
    yDigits?: number;
  } = $props();
</script>

<g aria-hidden="true">
  {#each yTicks as v (v)}
    <line class="ex-grid" x1={box.left} x2={box.right} y1={y(v)} y2={y(v)} />
    <text x={box.left - 6} y={y(v) + 4} text-anchor="end">{fmt(locale, v, yDigits)}</text>
  {/each}
  {#each xTicks as v (v)}
    <line class="ex-grid" x1={x(v)} x2={x(v)} y1={box.top} y2={box.bottom} />
    <text x={x(v)} y={box.bottom + 15} text-anchor="middle">{fmt(locale, v, xDigits)}</text>
  {/each}
  <path class="ex-axis" d="M{box.left} {box.top}V{box.bottom}H{box.right}" />
  <text x={(box.left + box.right) / 2} y={box.bottom + 32} text-anchor="middle">{xLabel}</text>
  <text x={box.left - 36} y={(box.top + box.bottom) / 2} text-anchor="middle" transform="rotate(-90 {box.left - 36} {(box.top + box.bottom) / 2})">{yLabel}</text>
</g>
