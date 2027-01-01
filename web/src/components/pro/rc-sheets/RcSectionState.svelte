<script lang="ts">
  /** A section at its strength: the part above the neutral axis, the bars pulled and pressed, and the strains along its depth. */
  import { i18n, tp } from '../../../lib/i18n';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import type { SectionShape } from '../../../lib/rc-sheets/interaction';
  import { compressedPart, depthFrom, neutralAxis, strainAt, type P, type SectionState } from '../../../lib/rc-sheets/section-state';

  let { shape, state: s, title, zone = 0, wide = 300 }: { shape: SectionShape; state: SectionState; title: string; /** How far a boundary element reaches from the compressed edge, m. */ zone?: number; wide?: number } = $props();
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  const PAD = 12, TALL = 120, STRIP = 34;
  const box = $derived.by(() => { const xs = shape.outer.map((p) => p.x), ys = shape.outer.map((p) => p.y); return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; });
  const k = $derived(Math.min((wide - 2 * PAD) / (box.x1 - box.x0), TALL / (box.y1 - box.y0)));
  const w = $derived((box.x1 - box.x0) * k), h = $derived((box.y1 - box.y0) * k);
  const X = (x: number) => PAD + (x - box.x0) * k, Y = (y: number) => PAD + (box.y1 - y) * k;
  const pts = (ps: readonly P[]) => ps.map((p) => `${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ');
  const depth = $derived(depthFrom(shape.outer, s.theta));
  const whole = $derived(Math.max(...shape.outer.map(depth)));
  const pressed = $derived(compressedPart(shape.outer, s.theta, s.c));
  const held = $derived(zone > 0 ? compressedPart(shape.outer, s.theta, zone) : []);
  const axis = $derived(neutralAxis(shape.outer, s.theta, s.c));

  const top = $derived(PAD + h + 16);
  const far = $derived(Math.max(Math.abs(s.strain.edge), Math.abs(s.strain.far), 1e-9));
  const run = $derived(Math.min(w, wide - 2 * PAD)), flipped = $derived(Math.cos(s.theta) > 0.999);
  const D = (d: number) => PAD + (flipped ? run - (d / whole) * run : (d / whole) * run);
  const E = (e: number) => top + STRIP - (e / far) * (STRIP - 6);
  const permille = (e: number) => `${fmt(e * 1000, 1)} ‰`;
  const last = $derived(strainAt(s, s.dt));
  const height = $derived(top + 2 * STRIP + 24);
</script>

<figure data-testid="rc-section-state" data-c={s.c} data-theta={s.theta}>
  <figcaption>{title}</figcaption>
  <svg viewBox="0 0 {Math.max(w + 2 * PAD, 150)} {height}" width={Math.max(w + 2 * PAD, 150)} {height} role="img" aria-label="{title}: c = {fmt(s.c * 100, 1)} cm">
    <polygon points={pts(shape.outer)} class="conc" />
    {#if pressed.length}<polygon points={pts(pressed)} class="pressed" data-testid="rc-state-pressed" />{/if}
    {#if held.length}<polygon points={pts(held)} class="held" data-testid="rc-state-boundary" />{/if}
    {#each shape.bars as b, i (i)}
      {@const e = strainAt(s, depth(b))}
      <circle cx={X(b.x)} cy={Y(b.y)} r={Math.max(1.6, Math.sqrt(b.area / Math.PI) * k)} class={e >= 0 ? 'push' : 'pull'} />
    {/each}
    {#if axis}<line x1={X(axis[0].x)} y1={Y(axis[0].y)} x2={X(axis[1].x)} y2={Y(axis[1].y)} class="na" data-testid="rc-state-axis" />{/if}

    <line x1={D(0)} y1={E(0)} x2={D(whole)} y2={E(0)} class="base" />
    <polygon points="{D(0)},{E(0)} {D(0)},{E(s.strain.edge)} {D(Math.min(s.c, s.dt))},{E(strainAt(s, Math.min(s.c, s.dt)))} {D(Math.min(s.c, s.dt))},{E(0)}" class="ec" />
    {#if s.c < s.dt}<polygon points="{D(s.c)},{E(0)} {D(s.dt)},{E(last)} {D(s.dt)},{E(0)}" class="es" />{/if}
    <text x={D(0)} y={top - 2} class="t" class:end={flipped}>εc = {permille(s.strain.edge)}</text>
    <text x={D(whole)} y={last < 0 ? E(last) + 11 : E(0) + 11} class="t" class:end={!flipped}>εs = {permille(last)}</text>
    {#if s.c < whole}
      <line x1={D(0)} y1={height - 12} x2={D(s.c)} y2={height - 12} class="dim" /><line x1={D(0)} y1={height - 15} x2={D(0)} y2={height - 9} class="dim" /><line x1={D(s.c)} y1={height - 15} x2={D(s.c)} y2={height - 9} class="dim" />
    {/if}
  </svg>
  <p>{tp('rcSheets.pm.axis', { c: fmt(s.c * 100, 1) })}{#if zone > 0} · {tp('rcSheets.pm.zone', { l: fmt(zone * 100, 0) })}{/if}</p>
</figure>

<style>
  figure { margin: 0; min-width: 0; }
  figcaption { font-size: 0.7rem; font-weight: 600; color: var(--st-text-2); padding-left: 4px; }
  svg { display: block; max-width: 100%; height: auto; }
  p { margin: 0; font-size: 0.68rem; color: var(--st-text-2); font-family: var(--st-mono); padding-left: 4px; }
  .conc { fill: color-mix(in srgb, var(--st-section-grey) 14%, transparent); stroke: var(--st-text-3); stroke-width: 1; }
  .pressed { fill: color-mix(in srgb, var(--st-info) 26%, transparent); }
  .held { fill: none; stroke: var(--st-rc-bent); stroke-width: 1.6; stroke-dasharray: 5 3; }
  .na { stroke: var(--st-text); stroke-width: 1.4; stroke-dasharray: 7 3 2 3; }
  .push { fill: var(--st-info); }
  .pull { fill: var(--st-danger); }
  .base { stroke: var(--st-text-3); stroke-width: 0.8; }
  .ec { fill: color-mix(in srgb, var(--st-info) 30%, transparent); stroke: var(--st-info); stroke-width: 1; }
  .es { fill: color-mix(in srgb, var(--st-danger) 20%, transparent); stroke: var(--st-danger); stroke-width: 1; }
  .t { font-size: 9.5px; font-family: var(--st-mono); fill: var(--st-text-2); }
  .t.end { text-anchor: end; }
  .dim { stroke: var(--st-text-2); stroke-width: 0.9; }
</style>
