<script lang="ts">
  /**
   * The deck's cross-section to scale: slab, barriers, sidewalks, girders or box, the lanes as the
   * analysis loads them, and the dimensions of every field of the deck step under the same names.
   */
  import { t, tp } from '../../../lib/i18n';
  import { bridgeUi } from '../../../lib/store/bridge.svelte';
  import { boxOutline, iOutline } from '../../../lib/bridge/girders';
  import { girderDims, girderOffsets, laneBands, roadway, type DeckSpec } from '../../../lib/bridge/spec';
  import BridgeDim from './BridgeDim.svelte';

  let { deck }: { deck: DeckSpec } = $props();

  const geo = $derived.by(() => {
    const W = deck.width, road = roadway(deck);
    const gh = deck.type === 'girders' ? girderDims(deck).h : 0;
    const depth = deck.type === 'girders' ? deck.slab + deck.haunch + gh : deck.type === 'box' ? deck.box.h : deck.slab;
    const k = 270 / Math.max(W, depth * 3);
    const cx = 160, top = 58;
    const X = (tt: number) => cx - tt * k;
    const Y = (z: number) => top + z * k;
    const lanes = laneBands(deck);
    const offs = deck.type === 'girders' ? girderOffsets(deck) : [];
    const girders = deck.type === 'girders'
      ? offs.map((o) => iOutline(girderDims(deck)).map(([x, y]) => `${X(o - x)},${Y(depth - y)}`).join(' '))
      : [];
    const box = deck.type === 'box' ? (() => { const b = boxOutline({ ...deck.box, top: W }); const f = (p: [number, number][]) => p.map(([x, y]) => `${X(-x)},${Y(deck.box.h - y)}`).join(' '); return { outer: f(b.outer), hole: f(b.hole) }; })() : null;
    return { k, X, Y, W, road, lanes, offs, girders, box, depth, gh, bottom: Y(depth), height: Y(depth) + 30 };
  });
  const f2 = (v: number) => v.toFixed(2);
  const barH = 0.9;
</script>

<svg class="bx" viewBox="0 0 320 {geo.height}" aria-label={t('bridge.deck.section')} data-testid="bridge-cross-section">
  {#each geo.lanes.bands as l, i (i)}
    <rect x={geo.X(l.left)} y={geo.Y(0) - 13} width={(l.left - l.right) * geo.k} height="11" class="bx-lane" class:alt={i % 2 === 1} class:fixed={geo.lanes.fixed} class:hot={bridgeUi.hot === `lane${i}`} />
    <text x={geo.X((l.left + l.right) / 2)} y={geo.Y(0) - 5.5} class="bx-tl">{tp('bridge.deck.lane', { n: i + 1 })}</text>
  {/each}
  {#if deck.type !== 'box'}<rect x={geo.X(geo.W / 2)} y={geo.Y(0)} width={geo.W * geo.k} height={deck.slab * geo.k} class="bx-slab" />{/if}
  {#if geo.box}<polygon points={geo.box.outer} class="bx-slab" /><polygon points={geo.box.hole} class="bx-hole" />{/if}
  {#each geo.girders as g, i (i)}<polygon points={g} class="bx-girder" />{/each}
  <rect x={geo.X(geo.W / 2)} y={geo.Y(0) - barH * geo.k} width={deck.barrierLeft * geo.k} height={barH * geo.k} class="bx-barrier" />
  <rect x={geo.X(-geo.W / 2 + deck.barrierRight)} y={geo.Y(0) - barH * geo.k} width={deck.barrierRight * geo.k} height={barH * geo.k} class="bx-barrier" />
  {#if deck.sidewalkLeft > 0}<rect x={geo.X(geo.W / 2 - deck.barrierLeft)} y={geo.Y(0) - 0.2 * geo.k} width={deck.sidewalkLeft * geo.k} height={0.2 * geo.k} class="bx-walk" />{/if}
  {#if deck.sidewalkRight > 0}<rect x={geo.X(geo.road.right)} y={geo.Y(0) - 0.2 * geo.k} width={deck.sidewalkRight * geo.k} height={0.2 * geo.k} class="bx-walk" />{/if}
  <line x1="160" y1={geo.Y(0) - 18} x2="160" y2={geo.bottom + 4} class="bx-axis" />

  {#if bridgeUi.dims}
    {@const yChain = geo.Y(0) - barH * geo.k - 9}
    {@const xs = [geo.W / 2, geo.W / 2 - deck.barrierLeft, geo.road.left, geo.road.right, -geo.W / 2 + deck.barrierRight, -geo.W / 2]}
    {@const keys = ['barrierLeft', 'sidewalkLeft', 'roadway', 'sidewalkRight', 'barrierRight']}
    {#each keys as key, i (key)}
      {#if xs[i]! - xs[i + 1]! > 1e-6}
        <BridgeDim x1={geo.X(xs[i]!)} y1={yChain} x2={geo.X(xs[i + 1]!)} y2={yChain} off={0} size={5.5} dim={key} name={key === 'roadway' ? t('bridge.dim.roadwayName') : t(`bridge.deck.${key}`)} label={f2(xs[i]! - xs[i + 1]!)} />
      {/if}
    {/each}
    <BridgeDim x1={geo.X(geo.W / 2)} y1={yChain - 12} x2={geo.X(-geo.W / 2)} y2={yChain - 12} off={0} size={6} dim="width" name={t('bridge.deck.width')} label={f2(geo.W)} />
    <BridgeDim x1={geo.X(-geo.W / 2)} y1={geo.Y(0)} x2={geo.X(-geo.W / 2)} y2={geo.Y(deck.slab)} off={-4} size={5.5} dim="slab" label={f2(deck.slab)} />
    {#if deck.type === 'girders' && geo.offs.length > 0}
      {@const yB = geo.bottom + 8}
      {@const chain = [geo.W / 2, ...geo.offs, -geo.W / 2]}
      {#each chain.slice(1) as v, i (i)}
        {@const end = i === 0 || i === chain.length - 2}
        <BridgeDim x1={geo.X(chain[i]!)} y1={yB} x2={geo.X(v)} y2={yB} off={0} size={5.5} dim={end ? 'overhang' : 'girderSpacing'} name={end ? t('bridge.dim.overhang') : t('bridge.deck.girderSpacing')} label={f2(chain[i]! - v)} />
      {/each}
      <BridgeDim x1={geo.X(geo.offs[geo.offs.length - 1]!) + 14} y1={geo.Y(deck.slab + deck.haunch)} x2={geo.X(geo.offs[geo.offs.length - 1]!) + 14} y2={geo.bottom} off={-4} size={5.5} dim="girderType" label={`h ${f2(geo.gh)}`} />
    {:else if deck.type === 'box'}
      {@const yB = geo.bottom + 8}
      <BridgeDim x1={geo.X(deck.box.bottom / 2)} y1={yB} x2={geo.X(-deck.box.bottom / 2)} y2={yB} off={0} size={5.5} dim="boxBottom" name={t('bridge.deck.box.bottom')} label={f2(deck.box.bottom)} />
      <BridgeDim x1={geo.X(-deck.box.bottom / 2) + 10} y1={geo.Y(0)} x2={geo.X(-deck.box.bottom / 2) + 10} y2={geo.bottom} off={-4} size={5.5} dim="boxH" label={`h ${f2(deck.box.h)}`} />
    {/if}
  {/if}
  <text x="160" y={geo.height - 3} class="bx-tl">{tp(geo.lanes.fixed ? 'bridge.deck.lanesFixed' : 'bridge.deck.roadway', { w: f2(geo.road.width), n: geo.lanes.bands.length })}</text>
</svg>

<style>
  .bx { width: 100%; height: auto; background: var(--st-surface-2); border-radius: var(--st-radius); margin-top: 6px; }
  .bx-slab { fill: var(--st-text-3); }
  .bx-hole { fill: var(--st-surface-2); }
  .bx-girder { fill: var(--st-text-2); }
  .bx-barrier { fill: var(--st-text-2); }
  .bx-walk { fill: var(--st-plan-fill); stroke: var(--st-text-3); stroke-width: 0.5; }
  .bx-lane { fill: var(--st-selected-bg); stroke: var(--st-accent); stroke-width: 0.6; stroke-dasharray: 3 2; }
  .bx-lane.fixed { stroke-dasharray: none; }
  .bx-lane.alt { fill: var(--st-surface-3); }
  .bx-lane.hot { stroke-width: 1.4; }
  .bx-tl { font-size: 6px; fill: var(--st-text-2); text-anchor: middle; }
  .bx-axis { stroke: var(--st-text-3); stroke-width: 0.5; stroke-dasharray: 6 2 1 2; }
</style>
