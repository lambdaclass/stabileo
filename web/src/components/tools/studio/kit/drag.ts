import type { Attachment } from 'svelte/attachments';

export type Point = { x: number; y: number };
export type DragHandlers = {
  start?: () => void;
  /** The pointer in the svg's own units, less where inside the handle it was grabbed; at most once per frame. */
  move: (at: Point) => void;
  end?: () => void;
  /** Arrow keys: a direction in the drawing (z upward), and whether Shift asks for a larger step. */
  nudge?: (dx: number, dz: number, large: boolean) => void;
  tap?: () => void;
};

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
const TAP = 4;

function inSvg(node: SVGElement, clientX: number, clientY: number): Point | null {
  const matrix = (node.ownerSVGElement ?? (node as SVGSVGElement)).getScreenCTM?.();
  if (!matrix) return null;
  const p = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
  return { x: p.x, y: p.y };
}

/** Drags an svg element with a mouse, a finger or the arrow keys. `origin` is where its centre is drawn. */
export function draggable(origin: () => Point, handlers: () => DragHandlers): Attachment<SVGElement> {
  return (node) => {
    let pointer: number | null = null, frame = 0;
    let offset: Point = { x: 0, y: 0 }, from: Point = { x: 0, y: 0 }, latest: Point | null = null, moved = false;

    const run = () => {
      frame = 0;
      if (latest) { const at = latest; latest = null; handlers().move(at); }
    };
    const down = (e: PointerEvent) => {
      if (pointer !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const p = inSvg(node, e.clientX, e.clientY);
      if (!p) return;
      e.preventDefault();
      e.stopPropagation();
      pointer = e.pointerId;
      const o = origin();
      offset = { x: p.x - o.x, y: p.y - o.y };
      from = { x: e.clientX, y: e.clientY };
      moved = false;
      node.setPointerCapture?.(e.pointerId);
      (node as unknown as HTMLElement).focus?.({ preventScroll: true });
      handlers().start?.();
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointer) return;
      if (!moved && Math.hypot(e.clientX - from.x, e.clientY - from.y) < TAP) return;
      moved = true;
      const p = inSvg(node, e.clientX, e.clientY);
      if (!p) return;
      latest = { x: p.x - offset.x, y: p.y - offset.y };
      frame ||= requestAnimationFrame(run);
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== pointer) return;
      pointer = null;
      if (frame) cancelAnimationFrame(frame);
      run();
      handlers().end?.();
      if (!moved && e.type === 'pointerup') handlers().tap?.();
    };
    const key = (e: KeyboardEvent) => {
      const h = handlers();
      const arrow = ARROWS[e.key];
      if (arrow && h.nudge) { e.preventDefault(); h.nudge(arrow[0], arrow[1], e.shiftKey); }
      else if ((e.key === 'Enter' || e.key === ' ') && h.tap) { e.preventDefault(); h.tap(); }
    };

    node.addEventListener('pointerdown', down);
    node.addEventListener('pointermove', move);
    node.addEventListener('pointerup', up);
    node.addEventListener('pointercancel', up);
    node.addEventListener('keydown', key);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      node.removeEventListener('pointerdown', down);
      node.removeEventListener('pointermove', move);
      node.removeEventListener('pointerup', up);
      node.removeEventListener('pointercancel', up);
      node.removeEventListener('keydown', key);
    };
  };
}
