<script lang="ts">
  import { t, tp, i18n } from '../../../lib/i18n';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import type { SlabRow } from '../../../lib/rc-sheets/slab-row';

  let { row }: { row: SlabRow } = $props();
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  const b = $derived(row.demand.bounds ?? { x0: 0, x1: row.demand.lx, y0: 0, y1: row.demand.ly, z: 0 });
  const W = 380, PAD = 18, HMAX = 260;
  const k = $derived(Math.min((W - 2 * PAD) / Math.max(b.x1 - b.x0, 0.1), HMAX / Math.max(b.y1 - b.y0, 0.1)));
  const X = (x: number) => PAD + (x - b.x0) * k, Y = (y: number) => PAD + (b.y1 - y) * k;
  const holes = $derived((row.demand.openings ?? []).filter((h) => h.length >= 3));
  const box = (h: ReadonlyArray<{ x: number; y: number }>) => ({ x0: Math.min(...h.map((p) => p.x)), x1: Math.max(...h.map((p) => p.x)), y0: Math.min(...h.map((p) => p.y)), y1: Math.max(...h.map((p) => p.y)) });
</script>

<figure class="rso" data-testid="rc-slab-openings">
  <figcaption>{tp('rcSheets.slabOpenings.title', { name: row.name })}</figcaption>
  <svg viewBox="0 0 {W} {(b.y1 - b.y0) * k + 2 * PAD}" width={W} role="img" aria-label={tp('rcSheets.slabOpenings.title', { name: row.name })}>
    <rect class="slab" x={X(b.x0)} y={Y(b.y1)} width={(b.x1 - b.x0) * k} height={(b.y1 - b.y0) * k} />
    {#each holes as h, i (i)}
      {@const o = box(h)}
      <polygon class="hole" points={h.map((p) => `${X(p.x)},${Y(p.y)}`).join(' ')} />
      {#each (row.openingBars ?? []).filter((x) => x.opening === i) as bar (bar.face)}
        {#if bar.face.endsWith('X')}
          {#each [o.y1 + 0.05, o.y0 - 0.05] as y (y)}<line class="trim" class:top={bar.face.startsWith('top')} x1={X((o.x0 + o.x1) / 2 - bar.length / 2)} y1={Y(y)} x2={X((o.x0 + o.x1) / 2 + bar.length / 2)} y2={Y(y)} data-testid="rc-slab-trim" />{/each}
        {:else}
          {#each [o.x0 - 0.05, o.x1 + 0.05] as x (x)}<line class="trim" class:top={bar.face.startsWith('top')} x1={X(x)} y1={Y((o.y0 + o.y1) / 2 - bar.length / 2)} x2={X(x)} y2={Y((o.y0 + o.y1) / 2 + bar.length / 2)} data-testid="rc-slab-trim" />{/each}
        {/if}
      {/each}
    {/each}
  </svg>
  <ul>
    {#each row.openingBars ?? [] as bar (`${bar.opening}-${bar.face}`)}
      <li>{tp('rcSheets.slabOpenings.bars', { n: bar.perSide, dia: bar.dia, face: t(`rcSheets.face.${bar.face}`), length: fmt(bar.length, 2), clause: bar.clause })}</li>
    {/each}
  </ul>
</figure>

<style>
  .rso { margin: 0; display: flex; flex-direction: column; gap: 4px; }
  figcaption { font-size: 0.72rem; font-weight: 600; color: var(--st-text); }
  svg { max-width: 100%; height: auto; }
  .slab { fill: var(--st-surface-2); stroke: var(--st-text-2); stroke-width: 1; }
  .hole { fill: var(--st-surface); stroke: var(--st-text-2); stroke-width: 1; }
  .trim { stroke: var(--st-accent); stroke-width: 1.6; }
  .trim.top { stroke-dasharray: 4 2; }
  ul { margin: 0; padding-left: 1.1em; font-size: 0.68rem; color: var(--st-text-2); }
</style>
