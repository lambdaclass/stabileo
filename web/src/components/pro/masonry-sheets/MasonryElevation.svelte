<script lang="ts">
  import { t, i18n } from '../../../lib/i18n';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import type { MasonryDesign } from '../../../lib/masonry-sheets/design';

  let { design: d }: { design: MasonryDesign } = $props();
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  const dia = $derived((mm: number) => fmt(mm, Number.isInteger(mm) ? 0 : 1));
  const cm = $derived((m: number) => fmt(m * 100, Math.abs(m * 100 - Math.round(m * 100)) < 0.05 ? 0 : 1));
  const uid = $props.id();
  const w = $derived(d.wall);
  const W = 560, PAD = 46;
  const scale = $derived(Math.min((W - 2 * PAD) / w.L, 300 / w.h));
  const px = $derived((s: number) => PAD + ((W - 2 * PAD) - w.L * scale) / 2 + (s + (w.L - w.axis) / 2) * scale);
  const top = 34;
  const py = $derived((z: number) => top + (w.h - z) * scale);
  const H = $derived(top + w.h * scale + 58);
  const beam = $derived(d.beam?.d ?? 0);
  const layers = $derived(d.horizontal ? Array.from({ length: Math.max(0, Math.min(80, Math.floor((w.h - beam) / d.horizontal.s))) }, (_, i) => (i + 0.5) * d.horizontal!.s) : []);
  const middle = $derived(d.vertical ? Array.from({ length: Math.max(0, Math.min(120, Math.floor(w.L / d.vertical.s) - 1)) }, (_, i) => -((w.L - w.axis) / 2) + (i + 1) * d.vertical!.s) : []);
  const failing = $derived((part: RegExp) => d.rows.some((r) => r.status === 'fail' && part.test(r.titleKey ?? '')));
  const ties = $derived.by(() => {
    if (!d.column) return [];
    const zone = Math.max(0.45, 1.5 * d.column.d), out: number[] = [];
    for (let z = 0.05; z < w.h - beam - 0.02;) { out.push(z); z += z < zone || z > w.h - beam - zone ? d.column.s : d.column.sNormal ?? 0.25; }
    return out;
  });
  const depth = $derived(d.column?.d ?? 0);
  const spots = $derived(w.columns.map((c, i) => ({ s: c.s, c: i === 0 ? c.s - w.columns[0]!.h / 2 + depth / 2 : i === w.columns.length - 1 ? c.s + c.h / 2 - depth / 2 : c.s })));
</script>

<svg viewBox="0 0 {W} {H}" role="img" aria-label={w.name} data-testid="masonry-elevation">
  <defs>
    <pattern id="{uid}-b" width={0.25 * scale} height={0.16 * scale} patternUnits="userSpaceOnUse" patternTransform="translate({px(-(w.L - w.axis) / 2)} {top})">
      <path d="M0 0H{0.25 * scale}M0 {0.08 * scale}H{0.25 * scale}M0 0V{0.08 * scale}M{0.125 * scale} {0.08 * scale}V{0.16 * scale}" class="joint" />
    </pattern>
  </defs>
  <rect x={px(-(w.L - w.axis) / 2)} y={py(w.h)} width={w.L * scale} height={w.h * scale} class="wall" class:bad={failing(/shear|cracking|axial|thickness|panel|length|flexure/i)} />
  <rect x={px(-(w.L - w.axis) / 2)} y={py(w.h)} width={w.L * scale} height={w.h * scale} fill="url(#{uid}-b)" />
  {#each layers as z (z)}<line x1={px(-(w.L - w.axis) / 2)} x2={px(w.axis + (w.L - w.axis) / 2)} y1={py(z)} y2={py(z)} class="bar" class:bad={failing(/horizontalSteel|joint|rhoH/)} />{/each}
  {#each middle as s (s)}<line x1={px(s)} x2={px(s)} y1={py(0)} y2={py(w.h)} class="bar" />{/each}
  {#each spots as c, i (i)}
    {#if d.column}
      <rect x={px(c.c - depth / 2)} y={py(w.h)} width={depth * scale} height={w.h * scale} class="tie" class:bad={failing(/column/)} />
      {#each [-1, 1] as side (side)}<line x1={px(c.c + side * (depth / 2 - 0.03))} x2={px(c.c + side * (depth / 2 - 0.03))} y1={py(0)} y2={py(w.h - 0.03)} class="main" />{/each}
      {#each ties as z (z)}<line x1={px(c.c - depth / 2 + 0.02)} x2={px(c.c + depth / 2 - 0.02)} y1={py(z)} y2={py(z)} class="stirrup" />{/each}
    {/if}
  {/each}
  {#if d.beam}
    <rect x={px(-(w.L - w.axis) / 2)} y={py(w.h)} width={w.L * scale} height={d.beam.d * scale} class="tie" class:bad={failing(/beam/)} />
    {#each [0.03, d.beam.d - 0.03] as z (z)}<line x1={px(-(w.L - w.axis) / 2 + 0.03)} x2={px(w.axis + (w.L - w.axis) / 2 - 0.03)} y1={py(w.h - z)} y2={py(w.h - z)} class="main" />{/each}
    <text x={W / 2} y={top - 12} text-anchor="middle">{d.beam.bars} Ø{dia(d.beam.barDia)}{d.beam.tieDia ? ` · Ø${dia(d.beam.tieDia)} c/${cm(d.beam.s ?? 0)}` : ''}</text>
  {/if}
  {#each d.column ? w.columns.slice(1) : [] as c, i (c.s)}<text x={(px(w.columns[i]!.s) + px(c.s)) / 2} y={py(0) + 18} text-anchor="middle" class="dim">{fmt(c.s - w.columns[i]!.s)}</text>{/each}
  <text x={W / 2} y={py(0) + 38} text-anchor="middle" class="dim">L = {fmt(w.L)} m · h = {fmt(w.h)} m · t = {fmt(w.t * 100, 0)} cm</text>
</svg>
{#if d.column}<p class="cap">{t('masonrySheet.columns')}: {fmt(d.column.b * 100, 0)}×{fmt(d.column.d * 100, 0)} cm · {d.column.bars} Ø{dia(d.column.barDia)} · Ø{dia(d.column.tieDia)} c/{cm(d.column.s)}</p>{/if}
{#if d.horizontal}<p class="cap" data-testid="masonry-caption-horizontal">{t('masonrySheet.horizontal')}: {d.horizontal.bars} Ø{dia(d.horizontal.barDia)} c/{cm(d.horizontal.s)}</p>{/if}
{#if d.vertical}<p class="cap" data-testid="masonry-caption-vertical">{t('masonrySheet.vertical')}: {d.ends ? `2 × ${d.vertical.endBars} Ø${dia(d.vertical.endDia)} + ` : ''}Ø{dia(d.vertical.dia)} c/{cm(d.vertical.s)}</p>{/if}

<style>
  svg { width: 100%; max-width: 640px; height: auto; display: block; font-family: var(--st-mono); font-size: 11px; }
  text { fill: var(--st-text); }
  .dim { fill: var(--st-text-2); }
  .wall { fill: color-mix(in srgb, var(--st-warn) 14%, var(--st-surface)); stroke: var(--st-text-2); }
  .joint { stroke: var(--st-hair-strong); stroke-width: 0.6; fill: none; }
  .tie { fill: var(--st-surface-3); stroke: var(--st-text-2); }
  .bad { stroke: var(--st-danger); stroke-width: 2; }
  .main { stroke: var(--st-blue-text); stroke-width: 1.8; }
  .stirrup { stroke: var(--st-text-3); stroke-width: 0.7; }
  .bar { stroke: var(--st-text-2); stroke-width: 1; stroke-dasharray: 5 3; }
  .cap { margin: 4px 0 0; font-size: 0.76rem; color: var(--st-text-2); }
</style>
