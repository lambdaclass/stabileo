<script lang="ts">
  /** The deck's cross-section to scale: slab, barriers, sidewalks, girders or box, and the design lanes on the roadway. */
  import { t, tp } from '../../../lib/i18n';
  import { boxOutline, iOutline } from '../../../lib/bridge/girders';
  import { designLanes, girderDims, girderOffsets, roadway, type DeckSpec } from '../../../lib/bridge/spec';

  let { deck }: { deck: DeckSpec } = $props();

  const geo = $derived.by(() => {
    const W = deck.width, road = roadway(deck);
    const depth = deck.type === 'girders' ? deck.slab + deck.haunch + girderDims(deck).h : deck.type === 'box' ? deck.box.h : deck.slab;
    const k = 300 / Math.max(W + 1, depth * 3);
    const cx = 160, top = 30;
    const X = (tt: number) => cx - tt * k;
    const Y = (z: number) => top + z * k;
    const lanes = designLanes(road.width);
    const lw = lanes > 0 ? Math.min(3.6, road.width / lanes) : 0;
    const girders = deck.type === 'girders'
      ? girderOffsets(deck).map((o) => iOutline(girderDims(deck)).map(([x, y]) => `${X(o - x)},${Y(deck.slab + deck.haunch + girderDims(deck).h - y)}`).join(' '))
      : [];
    const box = deck.type === 'box' ? (() => { const b = boxOutline({ ...deck.box, top: W }); const f = (p: [number, number][]) => p.map(([x, y]) => `${X(-x)},${Y(deck.box.h - y)}`).join(' '); return { outer: f(b.outer), hole: f(b.hole) }; })() : null;
    return {
      k, X, Y, W, road, lanes, lw, girders, box, height: Y(depth) + 26,
      slab: deck.type === 'box' ? null : { x: X(W / 2), y: Y(0), w: W * k, h: deck.slab * k },
    };
  });
</script>

<svg class="bx" viewBox="0 0 320 {geo.height}" aria-label={t('bridge.deck.section')} data-testid="bridge-cross-section">
  {#each Array.from({ length: geo.lanes }, (_, i) => i) as i (i)}
    {@const left = geo.road.left - i * geo.lw}
    <rect x={geo.X(left)} y={geo.Y(0) - 16} width={geo.lw * geo.k} height="12" class="bx-lane" class:alt={i % 2 === 1} />
    <text x={geo.X(left - geo.lw / 2)} y={geo.Y(0) - 7} class="bx-tl">{tp('bridge.deck.lane', { n: i + 1 })}</text>
  {/each}
  {#if geo.slab}<rect x={geo.slab.x} y={geo.slab.y} width={geo.slab.w} height={geo.slab.h} class="bx-slab" />{/if}
  {#if geo.box}<polygon points={geo.box.outer} class="bx-slab" /><polygon points={geo.box.hole} class="bx-hole" />{/if}
  {#each geo.girders as g, i (i)}<polygon points={g} class="bx-girder" />{/each}
  <rect x={geo.X(geo.W / 2)} y={geo.Y(0) - 0.9 * geo.k} width={deck.barrierLeft * geo.k} height={0.9 * geo.k} class="bx-barrier" />
  <rect x={geo.X(-geo.W / 2 + deck.barrierRight)} y={geo.Y(0) - 0.9 * geo.k} width={deck.barrierRight * geo.k} height={0.9 * geo.k} class="bx-barrier" />
  {#if deck.sidewalkLeft > 0}<rect x={geo.X(geo.W / 2 - deck.barrierLeft)} y={geo.Y(0) - 0.2 * geo.k} width={deck.sidewalkLeft * geo.k} height={0.2 * geo.k} class="bx-walk" />{/if}
  {#if deck.sidewalkRight > 0}<rect x={geo.X(geo.road.right)} y={geo.Y(0) - 0.2 * geo.k} width={deck.sidewalkRight * geo.k} height={0.2 * geo.k} class="bx-walk" />{/if}
  <line x1={geo.X(geo.road.left)} y1={geo.height - 12} x2={geo.X(geo.road.right)} y2={geo.height - 12} class="bx-dim" />
  <text x="160" y={geo.height - 3} class="bx-tl">{tp('bridge.deck.roadway', { w: geo.road.width.toFixed(2), n: geo.lanes })}</text>
</svg>

<style>
  .bx { width: 100%; height: auto; background: var(--st-surface-2); border-radius: var(--st-radius); margin-top: 6px; }
  .bx-slab { fill: var(--st-text-3); }
  .bx-hole { fill: var(--st-surface-2); }
  .bx-girder { fill: var(--st-text-2); }
  .bx-barrier { fill: var(--st-text-2); }
  .bx-walk { fill: var(--st-plan-fill); stroke: var(--st-text-3); stroke-width: 0.5; }
  .bx-lane { fill: var(--st-selected-bg); stroke: var(--st-accent); stroke-width: 0.6; }
  .bx-lane.alt { fill: var(--st-surface-3); }
  .bx-tl { font-size: 7px; fill: var(--st-text-2); text-anchor: middle; }
  .bx-dim { stroke: var(--st-text-3); stroke-width: 0.6; }
</style>
