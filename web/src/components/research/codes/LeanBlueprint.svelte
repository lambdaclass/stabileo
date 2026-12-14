<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { auditLocale, fill } from './i18n';
  import { LAB_STRINGS, type NodeId, type PillKind } from './lab-copy';
  import { CERTIFY, FRONTIER, IMPORTS, LIBRARIES, MATHLIB_URL, libraryUrl, type FrontierId, type Layer, type LibraryId } from './progress';
  import StatusPill from './StatusPill.svelte';

  let { selected = $bindable<NodeId | null>(null) }: { selected?: NodeId | null } = $props();

  const locale = $derived(auditLocale(publicI18n.locale));
  const b = $derived(LAB_STRINGS[locale].blueprint);

  type Node = { id: NodeId; name: string; layer: Layer; frontier?: true; declarations?: number; href: string; pill: PillKind; localized?: 'certify' | FrontierId };
  const SHORT: Partial<Record<NodeId, string>> = { codes: 'NBR · NCh · NTC +3' };
  const library = (id: LibraryId): Node => {
    const l = LIBRARIES.find((x) => x.id === id)!;
    return { id, name: id, layer: l.layer, declarations: l.declarations, href: libraryUrl(id), pill: 'proved' };
  };
  const frontier = (id: FrontierId): Node => ({ id, name: id, localized: id, layer: 3, frontier: true, href: FRONTIER.find((f) => f.id === id)!.href, pill: id === 'problems' ? 'ready' : 'spec' });
  const NODES: readonly Node[] = [
    { id: 'mathlib', name: 'Mathlib v4.34.1', layer: 0, href: MATHLIB_URL, pill: 'proved' },
    ...LIBRARIES.filter((l) => l.layer < 3).map((l) => library(l.id)),
    library('CodeContradictions'),
    frontier('codes'),
    library('BuildingCodes'),
    frontier('problems'),
    { id: 'certify', name: 'certify', localized: 'certify', layer: 3, declarations: CERTIFY.declarations, href: CERTIFY.href, pill: 'proved' },
    frontier('shells'),
  ];
  const EDGES: readonly [NodeId, NodeId, 'import' | 'frontier'][] = [...IMPORTS.map(([a, z]) => [a, z, 'import'] as [NodeId, NodeId, 'import']), ['codes', 'CodeContradictions', 'frontier'], ['shells', 'certify', 'frontier']];
  const LAYERS: readonly Layer[] = [0, 1, 2, 3];

  let width = $state(960);
  const W = $derived(Math.max(300, width - 1));
  const TRUNK = 10;
  const NH = 44;
  const GAP = 8;
  const LABEL = 26;
  const minNode = $derived(W < 560 ? 136 : 172);

  function wrapLayer(text: string, room: number): string[] {
    if (text.length * 8.6 <= room) return [text];
    const cuts = [...text.matchAll(/(?<= )/g)].map((m) => m.index!);
    if (!cuts.length) return [text];
    const cut = cuts.reduce((best, c) => (Math.abs(c - text.length / 2) < Math.abs(best - text.length / 2) ? c : best));
    return [text.slice(0, cut).trim(), text.slice(cut).trim()];
  }

  const layout = $derived.by(() => {
    const left = TRUNK + 14;
    const inner = W - left;
    const boxes = new Map<NodeId, { x: number; y: number; w: number }>();
    const bands: { layer: Layer; y: number; labelH: number; lines: string[] }[] = [];
    let y = 0;
    for (const layer of LAYERS) {
      const nodes = NODES.filter((n) => n.layer === layer);
      const lines = wrapLayer(`${layer} · ${b.layers[layer]}`, inner);
      const labelH = lines.length > 1 ? LABEL + 14 : LABEL;
      bands.push({ layer, y, labelH, lines });
      y += labelH;
      const cols = layer === 0 ? 1 : Math.max(1, Math.min(nodes.length, Math.floor((inner + GAP) / (minNode + GAP))));
      const w = (inner - GAP * (cols - 1)) / cols;
      nodes.forEach((n, i) => boxes.set(n.id, { x: left + (i % cols) * (w + GAP), y: y + Math.floor(i / cols) * (NH + GAP), w }));
      y += Math.ceil(nodes.length / cols) * (NH + GAP) + 14;
    }
    return { boxes, bands, H: y };
  });

  const box = (id: NodeId) => layout.boxes.get(id)!;
  const edgePath = (from: NodeId, to: NodeId) => {
    const a = box(from);
    const z = box(to);
    const ax = a.x + a.w / 2;
    const zx = z.x + z.w / 2;
    if (Math.abs(a.y - z.y) < 1) {
      const [left, right] = a.x < z.x ? [a, z] : [z, a];
      return `M${left.x + left.w} ${a.y + NH / 2}H${right.x}`;
    }
    const [top, bottom, tx, bx] = a.y < z.y ? [a, z, ax, zx] : [z, a, zx, ax];
    return `M${tx} ${top.y + NH}C${tx} ${(top.y + NH + bottom.y) / 2} ${bx} ${(top.y + NH + bottom.y) / 2} ${bx} ${bottom.y}`;
  };
  const current = $derived(selected ? NODES.find((n) => n.id === selected) ?? null : null);
  const nameOf = (n: Node) => (n.localized ? b.names[n.localized] : n.name);
  const label = (n: Node) => (W < 560 ? SHORT[n.id] ?? nameOf(n) : n.layer === 0 ? `${n.name} · propext · Classical.choice · Quot.sound` : nameOf(n));
  const CHAR = $derived(W < 560 ? 7.4 : 8);
  function wrap(text: string, room: number): string[] {
    if (text.length * CHAR <= room) return [text];
    const dots = [...text.matchAll(/(?<=· )/g)].map((m) => m.index!);
    const cuts = dots.length ? dots : [...text.matchAll(/(?<=[a-z])(?=[A-Z])|(?<= )/g)].map((m) => m.index!);
    if (!cuts.length) return [text];
    const cut = cuts.reduce((best, c) => (Math.abs(c - text.length / 2) < Math.abs(best - text.length / 2) ? c : best));
    return [text.slice(0, cut).trim(), text.slice(cut).trim()];
  }
  const countRoom = (n: Node) => (n.declarations === undefined ? 0 : String(n.declarations).length * CHAR + 10);

  function keyed(event: KeyboardEvent, id: NodeId) {
    const i = NODES.findIndex((n) => n.id === id);
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      selected = id;
      return;
    }
    if (!step) return;
    event.preventDefault();
    const next = NODES[(i + step + NODES.length) % NODES.length].id;
    selected = next;
    (event.currentTarget as SVGElement).parentElement?.querySelector<SVGElement>(`[data-node="${next}"]`)?.focus();
  }
</script>

<div class="lb">
  <figure class="lb-figure" bind:clientWidth={width}>
    <svg class="lb-svg" viewBox="0 0 {W} {layout.H}" width={W} height={layout.H} role="group" aria-label={b.label} data-testid="blueprint">
      <path class="lb-trunk" d="M{TRUNK} {layout.bands[0].labelH + NH}V{layout.bands[3].y + layout.bands[3].labelH + NH / 2}" />
      {#each layout.bands as band (band.layer)}
        {#if band.layer > 0}<path class="lb-trunk" d="M{TRUNK} {band.y + band.labelH + NH / 2}h12" />{/if}
        <text class="lb-layer" x={TRUNK + 14} y={band.y + 17}>
          {#each band.lines as line, j (j)}<tspan x={TRUNK + 14} dy={j ? 14 : 0}>{line}</tspan>{/each}
        </text>
      {/each}
      {#each EDGES as [from, to, kind] (`${from}-${to}`)}
        <path class="lb-edge lb-edge-{kind}" d={edgePath(from, to)} data-edge="{from}>{to}" />
      {/each}
      {#each NODES as node, i (node.id)}
        {@const r = box(node.id)}
        {@const lines = wrap(label(node), r.w - 20 - countRoom(node))}
        <g
          class="lb-node"
          class:lb-frontier={node.frontier}
          class:lb-base={node.layer === 0}
          role="button"
          tabindex={(selected ?? 'mathlib') === node.id ? 0 : -1}
          aria-pressed={selected === node.id}
          aria-label="{nameOf(node)} · {b.layers[node.layer]}"
          data-node={node.id}
          data-index={i}
          onclick={() => (selected = node.id)}
          onkeydown={(e) => keyed(e, node.id)}
        >
          <rect x={r.x} y={r.y} width={r.w} height={NH} rx="6" />
          <text class="lb-name" x={r.x + 10} y={r.y + NH / 2 + 4 - (lines.length - 1) * 7}>
            {#each lines as line, j (j)}<tspan x={r.x + 10} dy={j ? 14 : 0}>{line}</tspan>{/each}
          </text>
          {#if node.declarations !== undefined}<text class="lb-count" x={r.x + r.w - 10} y={r.y + NH / 2 + 4} text-anchor="end" data-count={node.id}>{node.declarations}</text>{/if}
        </g>
      {/each}
    </svg>
  </figure>

  <div class="lb-detail" aria-live="polite" data-testid="blueprint-detail">
    {#if current}
      <strong lang={current.localized ? undefined : 'en'}>{nameOf(current)}</strong>
      <StatusPill kind={current.pill} />
      {#if current.declarations !== undefined}<span class="lb-n">{fill(b.declarations, { n: current.declarations.toLocaleString(locale) })}</span>{/if}
      <span class="lb-topic">{b.topics[current.id]}</span>
      <a href={current.href} rel="noreferrer" target="_blank">{b.open} ↗</a>
    {:else}
      <span class="lb-topic">{b.hint}</span>
    {/if}
  </div>
</div>

<style>
  .lb {
    display: grid;
    gap: 0.5rem;
    min-width: 0;
  }
  .lb-figure {
    margin: 0;
    min-width: 0;
  }
  .lb-svg {
    display: block;
    width: 100%;
    height: auto;
    font: 13px var(--lp-sans);
  }
  @media (max-width: 34.99rem) {
    .lb-svg {
      font-size: 12px;
    }
  }
  .lb-trunk {
    fill: none;
    stroke: var(--fg-2);
    stroke-width: 1.5;
  }
  .lb-layer {
    fill: var(--fg-2);
    font: 600 12px var(--lp-mono);
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .lb-edge {
    fill: none;
    stroke-width: 1.5;
  }
  .lb-edge-import {
    stroke: var(--fg);
  }
  .lb-edge-frontier {
    stroke: var(--rs-warn-text);
    stroke-dasharray: 4 4;
  }
  .lb-node {
    cursor: pointer;
    outline: none;
  }
  .lb-node rect {
    fill: var(--st-surface);
    stroke: var(--ok);
    stroke-width: 1.5;
  }
  .lb-base rect {
    fill: var(--card);
    stroke: var(--fg-2);
  }
  .lb-frontier rect {
    fill: transparent;
    stroke: var(--rs-warn-text);
    stroke-dasharray: 5 4;
  }
  .lb-node[aria-pressed='true'] rect {
    stroke: var(--lp-accent);
    stroke-width: 3;
  }
  .lb-node:focus-visible rect {
    stroke: var(--lp-accent);
    stroke-width: 3;
  }
  .lb-node:hover rect {
    stroke-width: 2.5;
  }
  .lb-name {
    fill: var(--fg);
    font-weight: 600;
  }
  .lb-count {
    fill: var(--fg-2);
    font: 12px var(--lp-mono);
  }
  .lb-detail {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.2rem 0.8rem;
    min-height: 44px;
    padding: 0.25rem 0 0.25rem 0.9rem;
    border-left: 3px solid var(--lp-accent);
    font-size: 0.9rem;
    line-height: 1.45;
  }
  .lb-detail strong {
    color: var(--fg);
    font-family: var(--lp-mono);
    overflow-wrap: anywhere;
  }
  .lb-n {
    color: var(--fg);
    font: 0.85rem var(--lp-mono);
  }
  .lb-topic {
    color: var(--fg-2);
  }
  .lb-detail a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    min-width: 44px;
    color: var(--fg);
    font-weight: 600;
  }
  .lb-detail a:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
</style>
