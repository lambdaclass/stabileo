<script lang="ts">
  import { bimUi } from '../../../../lib/building/ui.svelte';
  import { currentBuilding } from '../../../../lib/building/project';
  import { currentNetwork, fallsDown, zoneOf } from '../../../../lib/building/network/current';
  import { COLOUR, saySection } from '../../../../lib/building/network/look';
  import { extentOf, TRADE } from '../../../../lib/building/network/types';
  import type { PlacedRun } from '../../../../lib/building/network/solids';
  import type { P2 } from '../../../../lib/building/wall-bodies';

  let { px, move = null, marks = false }: { px: number; /** How far the chosen runs are being carried. */ move?: P2 | null; marks?: boolean } = $props();
  const net = $derived(currentNetwork());
  const zone = $derived(zoneOf(currentBuilding().levels, bimUi.levelId));
  const flatOf = (r: PlacedRun) => Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]);
  const lo = (r: PlacedRun) => Math.min(r.a[2], r.b[2]), hi = (r: PlacedRun) => Math.max(r.a[2], r.b[2]);
  const here = $derived(net.placed.runs.filter((r) => !r.system.hidden && hi(r) > zone.z0 && lo(r) < zone.z1));
  const level = $derived(here.filter((r) => flatOf(r) > 1e-3 && (lo(r) + hi(r)) / 2 < zone.z1));
  const risers = $derived(here.filter((r) => flatOf(r) <= 1e-3 && hi(r) > zone.floor));
  const wide = (r: PlacedRun) => Math.max(extentOf(r.size).w, 3 * px);
  const line = (r: PlacedRun) => `M${r.a[0]} ${-r.a[1]}L${r.b[0]} ${-r.b[1]}`;
  const groups = $derived.by(() => {
    const out = new Map<string, { key: string; first: PlacedRun; under: boolean; d: string }>();
    for (const r of level) { const under = (lo(r) + hi(r)) / 2 < zone.floor, key = `${r.system.id}|${saySection(r.size)}|${under}`, g = out.get(key) ?? { key, first: r, under, d: '' }; g.d += line(r); out.set(key, g); }
    return [...out.values()].sort((a, b) => Number(b.under) - Number(a.under));
  });
  const pads = $derived.by(() => {
    const out = new Map<string, { r: PlacedRun; up: boolean; down: boolean }>();
    for (const r of risers) { const key = [r.system.id, ...r.a.slice(0, 2).map((v) => Math.round(v * 100))].join('|'), was = out.get(key); out.set(key, { r: was?.r ?? r, up: !!was?.up || hi(r) >= zone.z1 - 0.01, down: !!was?.down || lo(r) < zone.floor - 0.01 }); }
    return [...out.values()];
  });
  const seen = $derived(marks ? net.meetings.filter((m) => m.kind !== 'inside' && m.at[2] >= zone.z0 && m.at[2] < zone.z1) : []);
  const text = $derived(11 * px);
</script>

<g class="net" data-testid="network-plan" data-runs={level.length + risers.length}>
  {#each groups as g (g.key)}
    {@const c = COLOUR[g.first.system.service]}{@const w = wide(g.first)}{@const trade = TRADE[g.first.system.service]}
    {#if trade === 'duct' || w > 9 * px}
      <path class="run" d={g.d} stroke={c} stroke-width={w + 1.5 * px} opacity={g.under ? 0.6 : 1} /><path class="run ground" d={g.d} stroke-width={Math.max(0, w - 1.5 * px)} /><path class="run" d={g.d} stroke={c} stroke-width={Math.max(0, w - 1.5 * px)} opacity="0.22" />
      <path class="run" d={g.d} stroke={c} stroke-width={px} stroke-dasharray="{10 * px} {4 * px} {2 * px} {4 * px}" />
    {:else}<path class="run" d={g.d} stroke={c} stroke-width={w} stroke-dasharray={g.under ? `${9 * px} ${6 * px}` : trade === 'cable' ? `${12 * px} ${5 * px} ${1 * px} ${5 * px}` : undefined} />{/if}
  {/each}
  {#each level as r (r.run.id)}
    {@const flat = flatOf(r)}{@const u = { x: (r.b[0] - r.a[0]) / flat, y: (r.b[1] - r.a[1]) / flat }}{@const mid = { x: (r.a[0] + r.b[0]) / 2, y: (r.a[1] + r.b[1]) / 2 }}{@const on = bimUi.selected.has(r.run.id)}{@const said = saySection(r.size)}
    <path class="hit" d={line(r)} stroke-width={Math.max(wide(r), 14 * px)} data-uid={r.run.id} data-testid="run" />
    {#if on}<path class="chosen" d={line(r)} stroke-width={wide(r) + 2 * px} transform={move ? `translate(${move.x} ${-move.y})` : undefined} />{/if}
    {#if fallsDown(r.system) && flat > 26 * px && Math.abs(r.a[2] - r.b[2]) > 1e-4}{@const s = (r.b[2] < r.a[2] ? 1 : -1) * 5 * px}<path class="flow" stroke={COLOUR[r.system.service]} stroke-width={1.6 * px} d="M{mid.x - u.x * s - u.y * s} {-(mid.y - u.y * s + u.x * s)}L{mid.x + u.x * s} {-(mid.y + u.y * s)}L{mid.x - u.x * s + u.y * s} {-(mid.y - u.y * s - u.x * s)}" />{/if}
    {#if flat > (said.length * 6.4 + 16) * px}
      {@const k = (wide(r) / 2 + 8 * px) * (u.x < -1e-6 || (Math.abs(u.x) < 1e-6 && u.y < 0) ? -1 : 1)}
      <text font-size={text} stroke-width={3 * px} transform="translate({mid.x - u.y * k} {-(mid.y + u.x * k)}) rotate({(-Math.atan2(u.y, u.x) * 180) / Math.PI + (k < 0 ? 180 : 0)})">{said}</text>
    {/if}
  {/each}
  {#each pads as p (p.r.run.id)}
    {@const r = Math.max(extentOf(p.r.size).w / 2, 6 * px)}{@const x = p.r.a[0]}{@const y = -p.r.a[1]}{@const t = Math.min(r * 0.55, 5 * px)}
    <g transform={move && bimUi.selected.has(p.r.run.id) ? `translate(${move.x} ${-move.y})` : undefined}>
      <circle class="pad" class:on={bimUi.selected.has(p.r.run.id)} cx={x} cy={y} {r} stroke={COLOUR[p.r.system.service]} stroke-width={1.8 * px} data-uid={p.r.run.id} data-testid="riser" />
      {#if p.up}<path d="M{x - t} {y - t * 0.15}h{2 * t}l{-t} {-t * 1.1}z" fill={COLOUR[p.r.system.service]} />{/if}{#if p.down}<path d="M{x - t} {y + t * 0.15}h{2 * t}l{-t} {t * 1.1}z" fill={COLOUR[p.r.system.service]} />{/if}
    </g>
  {/each}
  {#each seen as m (m.id)}
    {#if m.kind === 'clash'}<g class="clash" stroke-width={2.2 * px} data-testid="mark-clash"><circle cx={m.at[0]} cy={-m.at[1]} r={9 * px} /><path d="M{m.at[0] - 4 * px} {-m.at[1] - 4 * px}l{8 * px} {8 * px}m0 {-8 * px}l{-8 * px} {8 * px}" /></g>
    {:else}<rect class="pass" x={m.at[0] - 9 * px} y={-m.at[1] - 9 * px} width={18 * px} height={18 * px} stroke-width={1.8 * px} data-testid="mark-pass" />{/if}
  {/each}
</g>

<style>
  .run, .flow { fill: none; stroke-linecap: round; stroke-linejoin: round; pointer-events: none; } .ground { stroke: var(--st-bg); } .flow { stroke-linecap: butt; }
  .hit { fill: none; stroke: transparent; stroke-linecap: round; pointer-events: stroke; }
  .chosen { fill: none; stroke: var(--st-selected); stroke-linecap: round; opacity: 0.75; pointer-events: none; }
  text { text-anchor: middle; dominant-baseline: central; fill: var(--st-text); font-family: var(--st-mono); paint-order: stroke; stroke: var(--st-bg); pointer-events: none; }
  .pad { fill: var(--st-bg); } .pad.on { fill: var(--st-selected-bg); stroke: var(--st-selected); } .pad ~ path { pointer-events: none; }
  .clash, .pass { pointer-events: none; fill: color-mix(in srgb, var(--st-bg) 70%, transparent); } .clash { stroke: var(--st-danger); } .clash path { fill: none; } .pass { stroke: var(--st-warn); fill: none; }
</style>
