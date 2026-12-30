<script lang="ts">
  /** A wall storey's openings in elevation, with the bars round each and the lintels over them, and each lintel's section and checks. */
  import { t, tp, i18n } from '../../../lib/i18n';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import { beamSection } from '../../../lib/rc-sheets/drawing';
  import { sideBarsPlaced } from '../../../lib/rc-sheets/side-bars';
  import type { WallRow } from '../../../lib/rc-sheets/wall-row';
  import RcSectionSvg from './RcSectionSvg.svelte';
  import RcChecks from './RcChecks.svelte';

  let { row }: { row: WallRow } = $props();
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  const boxes = $derived(row.demand.openings ?? []);
  const L = $derived(row.demand.storey?.length ?? row.length), H = $derived(row.demand.storey?.height ?? row.height);
  const W = 380, PAD = 22, HMAX = 200;
  const k = $derived(Math.min((W - 2 * PAD) / Math.max(L, 0.1), HMAX / Math.max(H, 0.1)));
  const X = (u: number) => PAD + u * k, Y = (z: number) => PAD + (H - z) * k;
  const bars = $derived(row.openingBars);
  const lintelOf = (i: number) => row.lintels?.find((l) => l.key.endsWith(`:l${i}`));
  const clip = (v: number, hi: number) => Math.min(hi, Math.max(0, v));
</script>

<figure class="rwo" data-testid="rc-wall-openings">
  <figcaption>{tp('rcSheets.openings.title', { name: row.name })}</figcaption>
  <svg viewBox="0 0 {W} {H * k + 2 * PAD}" width={W} role="img" aria-label={tp('rcSheets.openings.title', { name: row.name })}>
    <rect class="wall" x={X(0)} y={Y(H)} width={L * k} height={H * k} />
    {#each boxes as b, i (i)}
      <rect class="hole" x={X(b.u0)} y={Y(b.z1)} width={(b.u1 - b.u0) * k} height={(b.z1 - b.z0) * k} />
      {#if bars}
        {@const e = bars.extend}
        <line class="trim" x1={X(clip(b.u0 - e, L))} y1={Y(b.z1) - 3} x2={X(clip(b.u1 + e, L))} y2={Y(b.z1) - 3} data-testid="rc-opening-trim" />
        {#if b.z0 > 1e-3}<line class="trim" x1={X(clip(b.u0 - e, L))} y1={Y(b.z0) + 3} x2={X(clip(b.u1 + e, L))} y2={Y(b.z0) + 3} />{/if}
        <line class="trim" x1={X(b.u0) - 3} y1={Y(clip(b.z1 + e, H))} x2={X(b.u0) - 3} y2={Y(clip(b.z0 - e, H))} />
        <line class="trim" x1={X(b.u1) + 3} y1={Y(clip(b.z1 + e, H))} x2={X(b.u1) + 3} y2={Y(clip(b.z0 - e, H))} />
      {/if}
      {#if lintelOf(i)}<text class="tag" x={X((b.u0 + b.u1) / 2)} y={Y((b.z1 + H) / 2)}>{lintelOf(i)!.name}</text>{/if}
      <text class="dim" x={X((b.u0 + b.u1) / 2)} y={Y(b.z0) - 4}>{fmt((b.u1 - b.u0) * 100, 0)}×{fmt((b.z1 - b.z0) * 100, 0)}</text>
    {/each}
  </svg>
  {#if bars}<p class="note" data-testid="rc-opening-bars">{tp('rcSheets.openings.bars', { n: bars.perSide, dia: bars.dia, extend: fmt(bars.extend * 100, 0), clause: bars.clause })}</p>{/if}
</figure>
{#each row.lintels ?? [] as l (l.key)}
  <section class="rwo-lintel" data-testid="rc-lintel" data-status={l.status}>
    <h5>{tp('rcSheets.openings.lintel', { name: l.name, b: fmt(l.demand.b * 100, 0), h: fmt(l.demand.h * 100, 0), span: fmt(l.demand.length, 2) })}</h5>
    <RcSectionSvg drawing={beamSection(l.demand.b, l.demand.h, row.cover, l.adopted.top, l.adopted.bottom, l.adopted.stirrups, undefined, sideBarsPlaced(l.adopted))} title={l.name} />
    <RcChecks lines={l.verifications} kind="beam" />
  </section>
{/each}

<style>
  .rwo { margin: 0; display: flex; flex-direction: column; gap: 4px; }
  figcaption, h5 { font-size: 0.72rem; font-weight: 600; color: var(--st-text); margin: 0; }
  svg { max-width: 100%; height: auto; }
  .wall { fill: var(--st-surface-2); stroke: var(--st-text-2); stroke-width: 1; }
  .hole { fill: var(--st-surface); stroke: var(--st-text-2); stroke-width: 1; }
  .trim { stroke: var(--st-accent); stroke-width: 1.6; }
  .tag { font-size: 9px; text-anchor: middle; fill: var(--st-text); font-weight: 600; }
  .dim { font-size: 8px; text-anchor: middle; fill: var(--st-text-3); }
  .note { margin: 0; font-size: 0.68rem; color: var(--st-text-2); }
  .rwo-lintel { display: flex; flex-direction: column; gap: 4px; margin-top: 6px; }
</style>
