<script lang="ts">
  import { i18n, t } from '../../../lib/i18n';
  import { theme } from '../../../lib/store/theme.svelte';
  import { plainContext } from '../../../lib/theme/ink';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import { facets, inBox, project, type Surface, type View } from '../../../lib/rc-sheets/interaction-surface';
  import type { MomentPoint } from '../../../lib/rc-sheets/interaction';
  import type { CombinationState } from '../../../lib/rc-sheets/interaction-view';

  let { surface, combos, ring, selected }: { surface: Surface; combos: readonly CombinationState[]; /** The moments the section carries at the chosen axial force. */ ring: readonly MomentPoint[]; selected: number } = $props();
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  const W = 300, H = 270, K = 92;
  let view = $state<View>({ yaw: -0.6, pitch: 0.42 });
  let canvas = $state<HTMLCanvasElement>();
  const faces = $derived(facets(surface, view));
  const at = (n: number, p: MomentPoint) => { const q = project(inBox(surface.reach, n, p), view); return [W / 2 + q.x * K, H / 2 - q.y * K] as const; };

  // The page puts the new theme's colours in place after this component's effects have run.
  let themed = $state(0);
  $effect(() => {
    void theme.current;
    const frame = requestAnimationFrame(() => { themed += 1; });
    return () => cancelAnimationFrame(frame);
  });

  $effect(() => {
    void themed;
    const ctx = canvas && plainContext(canvas);
    if (!canvas || !ctx) return;
    const css = getComputedStyle(canvas), ink = (name: string) => css.getPropertyValue(name).trim() || '#888';
    const ratio = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = W * ratio; canvas.height = H * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const line = (a: readonly [number, number], b: readonly [number, number]) => { ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); };
    const { mx, my, max, min } = surface.reach, foot = Math.min(Math.max(0, min), max);
    const side = ink('--st-info');
    for (const f of faces) {
      ctx.beginPath();
      f.at.forEach((q, i) => (i ? ctx.lineTo(W / 2 + q.x * K, H / 2 - q.y * K) : ctx.moveTo(W / 2 + q.x * K, H / 2 - q.y * K)));
      ctx.closePath();
      ctx.globalAlpha = 0.1 + 0.16 * f.light; ctx.fillStyle = side; ctx.fill();
      ctx.globalAlpha = 0.28; ctx.strokeStyle = side; ctx.lineWidth = 0.6; ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = ink('--st-text-3'); ctx.lineWidth = 0.9; ctx.setLineDash([4, 3]);
    line(at(foot, { mx: -1.2 * mx, my: 0 }), at(foot, { mx: 1.2 * mx, my: 0 }));
    line(at(foot, { mx: 0, my: -1.2 * my }), at(foot, { mx: 0, my: 1.2 * my }));
    line(at(min, { mx: 0, my: 0 }), at(max + 0.12 * (max - min), { mx: 0, my: 0 }));
    ctx.setLineDash([]);
    ctx.font = `600 11px ${css.fontFamily}`; ctx.fillStyle = ink('--st-text-2'); ctx.textAlign = 'center';
    ctx.fillText('Mx', ...at(foot, { mx: 1.32 * mx, my: 0 }));
    ctx.fillText('My', ...at(foot, { mx: 0, my: 1.32 * my }));
    ctx.fillText('N', ...at(max + 0.18 * (max - min), { mx: 0, my: 0 }));
    const chosen = combos[selected]?.state;
    if (chosen && ring.length > 1) {
      ctx.beginPath();
      ring.forEach((p, i) => (i ? ctx.lineTo(...at(chosen.n, p)) : ctx.moveTo(...at(chosen.n, p))));
      ctx.closePath(); ctx.strokeStyle = ink('--st-text'); ctx.lineWidth = 1.8; ctx.stroke();
    }
    combos.forEach(({ state: q }, i) => {
      if (!q) return;
      const [x, y] = at(q.n, q), on = i === selected;
      ctx.beginPath(); ctx.arc(x, y, on ? 5 : 2.8, 0, 2 * Math.PI);
      ctx.fillStyle = ink(q.ratio <= 1 + 1e-6 ? '--st-ok' : '--st-danger'); ctx.fill();
      ctx.strokeStyle = ink(on ? '--st-text' : '--st-surface-2'); ctx.lineWidth = on ? 1.8 : 0.8; ctx.stroke();
    });
  });

  let from: { x: number; y: number; view: View } | null = null;
  const tilt = (p: number) => Math.min(1.45, Math.max(-1.45, p));
  function down(e: PointerEvent) { (e.currentTarget as Element).setPointerCapture(e.pointerId); from = { x: e.clientX, y: e.clientY, view }; }
  function move(e: PointerEvent) { if (from) view = { yaw: from.view.yaw + (e.clientX - from.x) / 90, pitch: tilt(from.view.pitch + (e.clientY - from.y) / 90) }; }
  function key(e: KeyboardEvent) {
    const by = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15] }[e.key];
    if (!by) return;
    e.preventDefault();
    view = { yaw: view.yaw + by[0]!, pitch: tilt(view.pitch + by[1]!) };
  }
</script>

<figure data-testid="rc-interaction-surface" data-yaw={view.yaw.toFixed(3)} data-max={surface.reach.max} data-min={surface.reach.min} data-mx={surface.reach.mx} data-my={surface.reach.my}>
  <figcaption>N – Mx – My</figcaption>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <canvas bind:this={canvas} style="width: {W}px; height: {H}px" tabindex="0" role="application" aria-label={t('rcSheets.pm.surfaceLabel')}
    onpointerdown={down} onpointermove={move} onpointerup={() => (from = null)} onpointercancel={() => (from = null)} onkeydown={key}></canvas>
  <p>N {fmt(surface.reach.min, 0)} … {fmt(surface.reach.max, 0)} kN · Mx ≤ {fmt(surface.reach.mx, 0)} · My ≤ {fmt(surface.reach.my, 0)} kN·m</p>
</figure>

<style>
  figure { margin: 0; min-width: 0; }
  figcaption { font-size: 0.7rem; font-weight: 600; color: var(--st-text-2); padding-left: 4px; }
  canvas { display: block; max-width: 100%; cursor: grab; touch-action: none; font-family: var(--st-mono); }
  canvas:active { cursor: grabbing; }
  canvas:focus-visible { outline: 2px solid var(--st-focus, var(--st-info)); outline-offset: -2px; }
  p { margin: 0; font-size: 0.66rem; color: var(--st-text-3); font-family: var(--st-mono); padding-left: 4px; }
</style>
