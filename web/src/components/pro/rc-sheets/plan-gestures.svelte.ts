import { panBy, wheelFactor, zoomAt, type PlanView } from '../../../lib/rc-sheets/plan-view';

/** Zoom by wheel, pinch or button and pan by dragging, over a drawing that fits its frame until it is moved. */
export function planGestures(home: () => PlanView, size: () => [number, number]) {
  let moved = $state.raw<PlanView | null>(null);
  let dragged = false;
  const view = $derived(moved ?? home());
  const limits = (): [number, number] => { const { k } = home(); return [k * 0.4, Math.max(k * 40, 400)]; };

  function surface(svg: SVGSVGElement) {
    const fingers = new Map<number, { x: number; y: number }>();
    const local = (e: { clientX: number; clientY: number }) => { const r = svg.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = local(e);
      moved = zoomAt(view, p.x, p.y, wheelFactor(e.deltaY, e.deltaMode), limits());
    };
    const press = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button > 1) return;
      if (!fingers.size) dragged = false;
      fingers.set(e.pointerId, local(e));
    };
    const drag = (e: PointerEvent) => {
      const was = fingers.get(e.pointerId);
      if (!was) return;
      const now = local(e);
      if (fingers.size === 1) {
        if (!dragged && Math.hypot(now.x - was.x, now.y - was.y) < 4) return;
        if (!dragged) svg.setPointerCapture(e.pointerId);
        dragged = true;
        moved = panBy(view, now.x - was.x, now.y - was.y);
      } else if (fingers.size === 2) {
        const other = [...fingers].find(([id]) => id !== e.pointerId)![1];
        const d0 = Math.hypot(was.x - other.x, was.y - other.y), d1 = Math.hypot(now.x - other.x, now.y - other.y);
        dragged = true;
        if (d0 > 1) moved = zoomAt(panBy(view, (now.x - was.x) / 2, (now.y - was.y) / 2), (now.x + other.x) / 2, (now.y + other.y) / 2, d1 / d0, limits());
      }
      fingers.set(e.pointerId, now);
    };
    const lift = (e: PointerEvent) => { fingers.delete(e.pointerId); };
    const on = { pointerdown: press, pointermove: drag, pointerup: lift, pointercancel: lift } as const;
    svg.addEventListener('wheel', wheel, { passive: false });
    for (const [name, fn] of Object.entries(on)) svg.addEventListener(name, fn as EventListener);
    return { destroy() { svg.removeEventListener('wheel', wheel); for (const [name, fn] of Object.entries(on)) svg.removeEventListener(name, fn as EventListener); } };
  }

  return {
    get view() { return view; },
    get moved() { return moved !== null; },
    /** Whether the press that just ended moved the drawing, so that its click opens nothing. */
    get dragged() { return dragged; },
    surface,
    fit: () => { moved = null; },
    zoomBy: (f: number) => { const [w, h] = size(); moved = zoomAt(view, w / 2, h / 2, f, limits()); },
  };
}
