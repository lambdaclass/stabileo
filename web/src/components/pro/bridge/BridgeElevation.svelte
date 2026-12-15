<script lang="ts">
  /**
   * The bridge in elevation, developed along its axis: the deck on its profile, the piers and
   * abutments under it and the ground, the vertical scale stretched by a stated factor. On the
   * axis step the profile's points and the ground's drag (Delete takes an inner one off) and the
   * dimensions are elevations, distances and grades; on the spans step they are the spans and the
   * pier heights.
   */
  import { t, tp } from '../../../lib/i18n';
  import { bridgeUi } from '../../../lib/store/bridge.svelte';
  import { profileAt, groundAt } from '../../../lib/bridge/alignment';
  import { BEARING_H, pierHeights, soffitDepth, supportStations, totalLength } from '../../../lib/bridge/spec';
  import BridgeDim from './BridgeDim.svelte';

  let { mode }: { mode: 'profile' | 'spans' } = $props();

  const W = 300, PAD = 14;
  const s = $derived(bridgeUi.draft);
  const a = $derived(s.alignment);
  const L = $derived(Math.max(totalLength(s), 1));
  const at = $derived(supportStations(s));
  const depth = $derived(soffitDepth(s.deck));
  const heights = $derived(pierHeights(s));

  let frozen = $state<{ kx: number; ky: number; hi: number; top: number; ex: number; height: number } | null>(null);
  const live = $derived.by(() => {
    const zs = Array.from({ length: 61 }, (_, i) => profileAt(a, (L * i) / 60));
    const lows = s.supports.map((sp, k) => {
      const soffit = profileAt(a, at[k]!) - depth;
      return sp.kind === 'pier' ? soffit - BEARING_H - sp.pier.capDepth - (heights[k] ?? 0) : soffit - 2;
    });
    const ground = (a.ground ?? []).map((g) => g.z);
    const hi = Math.max(...zs, ...a.profile.map((p) => p.z)) + 1, lo = Math.min(...zs.map((z) => z - depth), ...lows, ...ground) - 0.5;
    const kx = (W - 2 * PAD) / L;
    const want = 90 / Math.max(hi - lo, 0.5) / kx;
    const ex = [1, 2, 5, 10, 20, 50].reduce((best, f) => (f <= want ? f : best), 1);
    const ky = kx * ex, top = 26;
    return { kx, ky, hi, top, ex, height: top + (hi - lo) * ky + 24 };
  });
  const sc = $derived(frozen ?? live);
  const X = (v: number) => PAD + v * sc.kx;
  const Y = (z: number) => sc.top + (sc.hi - z) * sc.ky;

  const deckPath = $derived.by(() => {
    const n = 80, top: string[] = [], bot: string[] = [];
    for (let i = 0; i <= n; i++) { const v = (L * i) / n, z = profileAt(a, v); top.push(`${X(v)},${Y(z)}`); bot.unshift(`${X(v)},${Y(z - depth)}`); }
    return { top: top.join(' '), fill: [...top, ...bot].join(' ') };
  });
  const groundPath = $derived.by(() => {
    if (!a.ground || a.ground.length === 0) return null;
    const pts = [0, ...a.ground.map((g) => g.s).filter((v) => v > 0 && v < L), L].sort((p, q) => p - q).map((v) => `${X(v)},${Y(groundAt(a, v)!)}`);
    return { line: pts.join(' '), fill: `${X(0)},${sc.height} ${pts.join(' ')} ${X(L)},${sc.height}` };
  });
  const supports = $derived(s.supports.map((sp, k) => {
    const v = at[k]!, soffit = profileAt(a, v) - depth;
    if (sp.kind !== 'pier') return { k, pier: false, x: X(v), top: Y(soffit - BEARING_H), cap: Y(soffit - BEARING_H), bot: Y(soffit - 2), w: 10, capW: 0, bearing: sp.bearing, joint: false, h: 0 };
    const capBot = soffit - BEARING_H - sp.pier.capDepth;
    return { k, pier: true, x: X(v), top: Y(soffit - BEARING_H), cap: Y(capBot), bot: Y(capBot - (heights[k] ?? 0)), w: Math.max(4, sp.pier.columnB * sc.kx), capW: Math.max(8, sp.pier.capWidth * sc.kx * 2), bearing: sp.bearing, joint: !sp.continuous, h: heights[k] ?? 0 };
  }));
  const grades = $derived(a.profile.slice(1).map((p, i) => {
    const q = a.profile[i]!, g = ((p.z - q.z) / Math.max(1e-9, p.s - q.s)) * 100;
    return { x: X((p.s + q.s) / 2), y: Y((p.z + q.z) / 2), g };
  }));
  const BEARING_MARK: Record<string, string> = { fixed: 'F', guided: 'G', free: 'L', elastomeric: 'E' };

  let held = $state<{ kind: 'profile' | 'ground'; i: number } | null>(null);
  function grab(kind: 'profile' | 'ground', i: number, e: PointerEvent) {
    if (mode !== 'profile') return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    frozen = { ...live };
    held = { kind, i };
  }
  function drag(e: PointerEvent & { currentTarget: SVGSVGElement }) {
    if (!held) return;
    const box = e.currentTarget.getBoundingClientRect();
    const sx = ((e.clientX - box.left) / box.width) * W, sy = ((e.clientY - box.top) / box.height) * sc.height;
    const z = Math.round((sc.hi - (sy - sc.top) / sc.ky) * 100) / 100;
    const raw = Math.round(((sx - PAD) / sc.kx) * 10) / 10;
    const { kind, i } = held;
    bridgeUi.edit((sp) => {
      const pts = kind === 'profile' ? sp.alignment.profile : sp.alignment.ground!;
      const inner = i > 0 && i < pts.length - 1;
      const v = inner ? Math.min(pts[i + 1]!.s - 2, Math.max(pts[i - 1]!.s + 2, raw)) : pts[i]!.s;
      pts[i] = { ...pts[i]!, s: v, z };
    });
  }
  function drop() { held = null; frozen = null; }
  function key(kind: 'profile' | 'ground', i: number, e: KeyboardEvent) {
    if (e.key !== 'Delete' && e.key !== 'Backspace') return;
    e.preventDefault(); e.stopPropagation();
    bridgeUi.edit((sp) => { const pts = kind === 'profile' ? sp.alignment.profile : sp.alignment.ground!; if (i > 0 && i < pts.length - 1) pts.splice(i, 1); });
  }
  const f2 = (v: number) => v.toFixed(2);
</script>

<svg class="be" class:drag={mode === 'profile'} role="application" viewBox="0 0 {W} {sc.height}" aria-label={mode === 'profile' ? t('bridge.axis.profile') : t('bridge.spans.title')}
     onpointermove={drag} onpointerup={drop} onpointercancel={drop} data-testid="bridge-elevation-{mode}">
  <defs>
    <pattern id="be-hatch-{mode}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="5" class="be-hatch" /></pattern>
  </defs>
  {#if groundPath}
    <polygon points={groundPath.fill} fill="url(#be-hatch-{mode})" class="be-soil" />
    <polyline points={groundPath.line} class="be-ground" />
  {/if}
  {#each supports as p (p.k)}
    {#if p.pier}
      <rect x={p.x - p.capW / 2} y={p.top} width={p.capW} height={Math.max(1, p.cap - p.top)} class="be-sub" />
      <rect x={p.x - p.w / 2} y={p.cap} width={p.w} height={Math.max(1, p.bot - p.cap)} class="be-sub" />
    {:else}
      <rect x={p.k === 0 ? p.x - p.w : p.x} y={p.top} width={p.w} height={p.bot - p.top} class="be-sub" />
    {/if}
    <text x={p.x} y={sc.height - 4} class="be-tag">{p.pier ? tp('bridge.elev.pier', { n: p.k + 1 }) : tp('bridge.elev.abutment', { n: p.k + 1 })} · {BEARING_MARK[p.bearing]}</text>
    {#if p.joint}<line x1={p.x} y1={p.top - 14} x2={p.x} y2={p.top} class="be-joint" />{/if}
  {/each}
  <polygon points={deckPath.fill} class="be-deck" />
  <polyline points={deckPath.top} class="be-axis" />

  {#if bridgeUi.dims}
    {#if mode === 'spans'}
      {#each s.spans as l, i (i)}
        <BridgeDim x1={X(at[i]!)} y1={10} x2={X(at[i + 1]!)} y2={10} off={0} name={`${t('bridge.spans.span')} ${i + 1}`} label={f2(l)} dim="span{i}" />
      {/each}
      {#each supports as p (p.k)}
        {#if p.pier}<BridgeDim x1={p.x + p.w / 2} y1={p.cap} x2={p.x + p.w / 2} y2={p.bot} off={-8} name={t('bridge.spans.height')} label={f2(p.h)} dim="ph{p.k}" />{/if}
      {/each}
    {:else}
      {#each a.profile as q, i (i)}
        <text x={X(q.s)} y={Y(q.z) - 7} class="be-z" class:hot={bridgeUi.hot === `pz${i}`}>{f2(q.z)}</text>
        {#if i > 0}<BridgeDim x1={X(a.profile[i - 1]!.s)} y1={10} x2={X(q.s)} y2={10} off={0} name={t('bridge.axis.distance')} label={f2(q.s - a.profile[i - 1]!.s)} dim="ps{i}" />{/if}
      {/each}
      {#each grades as g, i (i)}<text x={g.x} y={g.y - 9} class="be-grade">{g.g >= 0 ? '+' : '−'}{Math.abs(g.g).toFixed(2)} %</text>{/each}
      {#each a.ground ?? [] as q, i (i)}<text x={X(q.s)} y={Y(q.z) + 11} class="be-z ground" class:hot={bridgeUi.hot === `gz${i}`}>{f2(q.z)}</text>{/each}
    {/if}
  {/if}

  {#if mode === 'profile'}
    {#each a.ground ?? [] as q, i (i)}
      <rect x={X(q.s) - 3.5} y={Y(q.z) - 3.5} width="7" height="7" class="be-pt ground" role="button" tabindex="0" aria-label={tp('bridge.elev.groundPoint', { n: i + 1 })}
            onpointerdown={(e) => grab('ground', i, e)} onkeydown={(e) => key('ground', i, e)} data-testid="bridge-ground-point-{i}" />
    {/each}
    {#each a.profile as q, i (i)}
      <circle cx={X(q.s)} cy={Y(q.z)} r="4" class="be-pt" role="button" tabindex="0" aria-label={tp('bridge.elev.profilePoint', { n: i + 1 })}
              onpointerdown={(e) => grab('profile', i, e)} onkeydown={(e) => key('profile', i, e)} data-testid="bridge-profile-point-{i}" />
    {/each}
  {/if}
  <text x="4" y={sc.height - 13} class="be-scale">{tp('bridge.elev.scale', { k: sc.ex })}</text>
</svg>

<style>
  .be { width: 100%; height: auto; margin-top: 6px; background: var(--st-surface-2); border-radius: var(--st-radius); }
  .be.drag { touch-action: none; user-select: none; }
  .be-deck { fill: var(--st-text-3); opacity: 0.55; }
  .be-axis { fill: none; stroke: var(--st-accent); stroke-width: 1.6; }
  .be-sub { fill: var(--st-text-3); }
  .be-ground { fill: none; stroke: var(--st-amber); stroke-width: 1.4; }
  .be-soil { opacity: 0.6; }
  .be-hatch { stroke: var(--st-amber); stroke-width: 0.6; opacity: 0.6; }
  .be-joint { stroke: var(--st-warn); stroke-width: 1.5; }
  .be-tag { font-size: 6px; fill: var(--st-text-3); text-anchor: middle; }
  .be-z { font-size: 6.5px; fill: var(--st-text-2); text-anchor: middle; font-family: var(--st-mono); }
  .be-z.ground { fill: var(--st-amber); }
  .be-z.hot { fill: var(--st-accent); font-weight: 600; }
  .be-grade { font-size: 6px; fill: var(--st-text-3); text-anchor: middle; font-family: var(--st-mono); }
  .be-scale { font-size: 6px; fill: var(--st-text-3); }
  .be-pt { fill: var(--st-surface); stroke: var(--st-accent); stroke-width: 1.4; cursor: grab; }
  .be-pt.ground { stroke: var(--st-amber); }
  .be-pt:focus-visible { outline: none; stroke-width: 2.4; }
</style>
