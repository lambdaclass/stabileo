<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '../../../lib/i18n';
  import { panBy, wheelFactor, zoomAt, type PlanView } from '../../../lib/rc-sheets/plan-view';

  let { children }: { children: Snippet } = $props();
  const HOME: PlanView = { k: 1, x: 0, y: 0 }, LIMITS = [1, 12] as const;
  let v = $state.raw<PlanView>(HOME);
  let frame = $state<HTMLDivElement | null>(null);
  let inner = $state<HTMLDivElement | null>(null);
  let dragged = false;
  const fingers = new Map<number, { x: number; y: number }>();
  const local = (e: { clientX: number; clientY: number }) => { const r = frame!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

  function held(n: PlanView): PlanView {
    if (n.k <= 1 + 1e-6 || !frame || !inner) return HOME;
    const w = inner.offsetWidth * n.k, h = inner.offsetHeight * n.k, W = frame.clientWidth, H = frame.clientHeight;
    return { k: n.k, x: Math.min(0, Math.max(Math.min(0, W - w), n.x)), y: Math.min(0, Math.max(Math.min(0, H - h), n.y)) };
  }
  const zoom = (px: number, py: number, f: number) => (v = held(zoomAt(v, px, py, f, LIMITS)));
  const zoomBy = (f: number) => zoom((frame?.clientWidth ?? 0) / 2, (frame?.clientHeight ?? 0) / 2, f);

  function wheel(e: WheelEvent) {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const p = local(e);
    zoom(p.x, p.y, wheelFactor(e.deltaY * (e.ctrlKey && Math.abs(e.deltaY) < 40 ? 4 : 1), e.deltaMode));
  }
  $effect(() => {
    const el = frame;
    if (!el) return;
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });
  function press(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!fingers.size) dragged = false;
    fingers.set(e.pointerId, local(e));
  }
  function drag(e: PointerEvent) {
    const was = fingers.get(e.pointerId);
    if (!was) return;
    const now = local(e);
    if (fingers.size === 1 && v.k > 1) {
      if (!dragged && Math.hypot(now.x - was.x, now.y - was.y) < 4) return;
      if (!dragged) frame?.setPointerCapture(e.pointerId);
      dragged = true;
      v = held(panBy(v, now.x - was.x, now.y - was.y));
    } else if (fingers.size === 2) {
      const other = [...fingers].find(([id]) => id !== e.pointerId)![1];
      const d0 = Math.hypot(was.x - other.x, was.y - other.y), d1 = Math.hypot(now.x - other.x, now.y - other.y);
      dragged = true;
      if (d0 > 1) zoom((now.x + other.x) / 2, (now.y + other.y) / 2, d1 / d0);
    }
    fingers.set(e.pointerId, now);
  }
  const lift = (e: PointerEvent) => { fingers.delete(e.pointerId); };
  const swallow = (e: MouseEvent) => { if (dragged) { e.stopPropagation(); e.preventDefault(); dragged = false; } };
</script>

<div class="zf" data-zoom={v.k.toFixed(3)} data-testid="rc-zoom-frame">
  <div class="zf-view" class:in={v.k > 1} bind:this={frame} role="presentation" onpointerdown={press} onpointermove={drag} onpointerup={lift} onpointercancel={lift} onclickcapture={swallow}>
    <div class="zf-inner" bind:this={inner} style={v.k > 1 ? `transform: translate(${v.x}px, ${v.y}px) scale(${v.k})` : undefined}>{@render children()}</div>
  </div>
  <div class="zf-tools" role="group" aria-label={t('rcSheets.pane.zoom')}>
    <button type="button" onclick={() => zoomBy(1.4)} title={t('rcSheets.pane.zoomIn')} aria-label={t('rcSheets.pane.zoomIn')} data-testid="rc-zoom-in">+</button>
    {#if v.k > 1}
      <button type="button" onclick={() => zoomBy(1 / 1.4)} title={t('rcSheets.pane.zoomOut')} aria-label={t('rcSheets.pane.zoomOut')} data-testid="rc-zoom-out">−</button>
      <button type="button" onclick={() => (v = HOME)} title={t('rcSheets.pane.fit')} aria-label={t('rcSheets.pane.fit')} data-testid="rc-zoom-fit">⤢</button>
    {/if}
  </div>
</div>

<style>
  .zf { position: relative; min-width: 0; }
  .zf-view { overflow-x: auto; }
  .zf-view.in { overflow: hidden; touch-action: none; cursor: grab; }
  .zf-view.in:active { cursor: grabbing; }
  .zf-inner { transform-origin: 0 0; width: max-content; min-width: 100%; }
  .zf-tools { position: absolute; right: 6px; top: 6px; display: flex; flex-direction: column; border: 1px solid var(--st-hair); border-radius: 5px; overflow: hidden; background: var(--st-surface-2); }
  .zf-tools button { width: 26px; height: 26px; border: 0; background: none; color: var(--st-text); font-size: 0.9rem; cursor: pointer; }
  .zf-tools button + button { border-top: 1px solid var(--st-hair); }
  .zf-tools button:hover { background: var(--st-surface); }
</style>
