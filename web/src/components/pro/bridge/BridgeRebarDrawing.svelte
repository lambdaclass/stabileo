<script lang="ts">
  /**
   * An element's reinforcement drawn as the site reads it: a girder along its length with its
   * stirrup zones, end and top bars; a column's or a cap's section with its bars and hoop; a deck
   * strip's section with its top and bottom bars.
   */
  import type { RebarElement } from '../../../lib/bridge/rebar/types';

  let { e }: { e: RebarElement } = $props();

  const W = 320;
  const bar = (role: string) => e.bars.find((b) => b.role === role);
  const elevation = $derived.by(() => {
    if (e.kind !== 'girder' || !e.zones) return null;
    const k = (W - 20) / e.length, H = 46;
    return { k, H, zones: e.zones.map((z) => ({ x: 10 + z.from * k, w: Math.max(1, (z.to - z.from) * k), z, ticks: Math.max(1, Math.round((z.to - z.from) / z.spacing)) })) };
  });
  const section = $derived.by(() => {
    if (e.kind !== 'column' && e.kind !== 'cap' && e.kind !== 'diaphragm' && e.kind !== 'pedestal') return null;
    const { b, h } = e.section, s = 110 / Math.max(b, h);
    const pts: Array<[number, number]> = [];
    if (e.kind === 'column') {
      const n = bar('columnLong')?.count ?? 4, per = Math.max(2, Math.round(n / 4) + 1), c = 0.07;
      for (let i = 0; i < per; i++) { const u = c + ((b - 2 * c) * i) / (per - 1); pts.push([u, c], [u, h - c]); }
      for (let i = 1; i < per - 1; i++) { const v = c + ((h - 2 * c) * i) / (per - 1); pts.push([c, v], [b - c, v]); }
    } else if (e.kind === 'pedestal') {
      pts.push(...(e.dots ?? []));
    } else {
      const place = (count: number, y: number) => { for (let i = 0; i < count; i++) pts.push([0.08 + ((b - 0.16) * i) / Math.max(1, count - 1), y]); };
      place(bar('beamBottom')?.count ?? 2, h - 0.08);
      place(bar('beamTop')?.count ?? 2, 0.08);
    }
    return { s, w: b * s, h: h * s, pts };
  });
</script>

{#if elevation}
  <svg class="rd" viewBox="0 0 {W} {elevation.H + 26}" aria-hidden="true" data-testid="bridge-rebar-elevation">
    <rect x="10" y="8" width={W - 20} height={elevation.H} class="rd-concrete" />
    {#each elevation.zones as z, i (i)}
      <rect x={z.x} y="8" width={z.w} height={elevation.H} class="rd-zone" class:burst={z.z.why === 'bursting'} />
      {#each Array.from({ length: Math.min(z.ticks, 40) }, (_, j) => j) as j (j)}
        <line x1={z.x + ((j + 0.5) * z.w) / Math.min(z.ticks, 40)} x2={z.x + ((j + 0.5) * z.w) / Math.min(z.ticks, 40)} y1="11" y2={elevation.H + 5} class="rd-stirrup" />
      {/each}
      {#if z.w > 26}<text x={z.x + z.w / 2} y={elevation.H + 20} class="rd-t">{Math.round(z.z.spacing * 1000)}</text>{/if}
    {/each}
    <line x1="12" x2={W - 12} y1="14" y2="14" class="rd-bar" />
    <line x1="12" x2={12 + 0.12 * (W - 20)} y1={elevation.H + 2} y2={elevation.H + 2} class="rd-bar" />
    <line x1={W - 12 - 0.12 * (W - 20)} x2={W - 12} y1={elevation.H + 2} y2={elevation.H + 2} class="rd-bar" />
  </svg>
{:else if section}
  <svg class="rd sec" viewBox="0 0 {section.w + 40} {section.h + 30}" aria-hidden="true" data-testid="bridge-rebar-section">
    <rect x="20" y="10" width={section.w} height={section.h} class="rd-concrete" />
    <rect x={20 + 0.05 * section.s} y={10 + 0.05 * section.s} width={section.w - 0.1 * section.s} height={section.h - 0.1 * section.s} class="rd-hoop" />
    {#each section.pts as [x, y], i (i)}<circle cx={20 + x * section.s} cy={10 + y * section.s} r="2.4" class="rd-dot" />{/each}
    <text x={20 + section.w / 2} y={section.h + 24} class="rd-t">{Math.round(e.section.b * 1000)} × {Math.round(e.section.h * 1000)}</text>
  </svg>
{:else if e.kind === 'deck' || e.kind === 'slabDeck' || e.kind === 'box' || e.kind === 'deckPier'}
  {@const overPier = e.kind === 'deckPier'}
  {@const top = overPier ? bar('deckPierTop') : e.bars.find((b) => b.kind === 'slabTop' && b.spacing && b.role.endsWith('Trans')) ?? e.bars.find((b) => b.kind === 'slabTop')}
  {@const bot = overPier ? undefined : e.bars.find((b) => b.kind === 'slabBottom' && b.role.endsWith('Trans')) ?? e.bars.find((b) => b.kind === 'slabBottom')}
  <svg class="rd" viewBox="0 0 {W} 54" aria-hidden="true" data-testid="bridge-rebar-deck">
    <rect x="10" y="14" width={W - 20} height="22" class="rd-concrete" />
    {#if overPier}<line x1="14" x2={W - 14} y1="18" y2="18" class="rd-bar" />{:else}<polyline points="14,30 14,18 {W - 14},18 {W - 14},30" class="rd-bar" />{/if}
    {#if bot}<line x1="14" x2={W - 14} y1="32" y2="32" class="rd-bar" />{/if}
    {#each Array.from({ length: 24 }, (_, i) => i) as i (i)}<circle cx={18 + (i * (W - 36)) / 23} cy="21" r="1.4" class="rd-dot" />{#if bot}<circle cx={18 + (i * (W - 36)) / 23} cy="29" r="1.4" class="rd-dot" />{/if}{/each}
    {#if top}<text x={W / 2} y="10" class="rd-t">Ø{top.dia} @ {Math.round((top.spacing ?? 0) * 1000)}</text>{/if}
    {#if bot}<text x={W / 2} y="48" class="rd-t">Ø{bot.dia} @ {Math.round((bot.spacing ?? 0) * 1000)}</text>{/if}
  </svg>
{/if}

<style>
  .rd { width: 100%; max-width: 420px; height: auto; display: block; margin: 4px 0; background: var(--st-surface-2); border-radius: var(--st-radius); }
  .rd.sec { max-width: 200px; }
  .rd-concrete { fill: var(--st-surface-3); stroke: var(--st-text-3); stroke-width: 0.8; }
  .rd-zone { fill: transparent; stroke: var(--st-hair-strong); stroke-width: 0.5; }
  .rd-zone.burst { fill: color-mix(in srgb, var(--st-amber) 18%, transparent); }
  .rd-stirrup { stroke: var(--st-accent); stroke-width: 0.6; }
  .rd-bar { fill: none; stroke: var(--st-vermillion); stroke-width: 1.2; }
  .rd-hoop { fill: none; stroke: var(--st-accent); stroke-width: 1; }
  .rd-dot { fill: var(--st-vermillion); }
  .rd-t { font-size: 8px; fill: var(--st-text-2); text-anchor: middle; font-family: var(--st-mono); }
</style>
