import { VIEW } from './equal-earth';

export interface MapView { x: number; y: number; w: number; h: number }

export const MAX_ZOOM = 8;

export const FULL: MapView = { x: VIEW.x, y: VIEW.y, w: VIEW.width, h: VIEW.height };

export const zoomOf = (view: MapView) => VIEW.width / view.w;

function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

export function fit(view: MapView): MapView {
  const w = clamp(view.w, VIEW.width / MAX_ZOOM, VIEW.width);
  const h = (w * VIEW.height) / VIEW.width;
  return {
    x: clamp(view.x, VIEW.x, VIEW.x + VIEW.width - w),
    y: clamp(view.y, VIEW.y, VIEW.y + VIEW.height - h),
    w,
    h,
  };
}

/** Zooms by `factor` (above 1 goes in) keeping the point at fractions `fx`, `fy` of the view where it is. */
export function zoomAt(view: MapView, factor: number, fx = 0.5, fy = 0.5): MapView {
  const w = clamp(view.w / factor, VIEW.width / MAX_ZOOM, VIEW.width);
  const h = (w * VIEW.height) / VIEW.width;
  return fit({ x: view.x + (view.w - w) * fx, y: view.y + (view.h - h) * fy, w, h });
}

/** Moves the view by a drag of `dx`, `dy` screen pixels on a map drawn `width` pixels wide. */
export function pan(view: MapView, dx: number, dy: number, width: number): MapView {
  const k = view.w / Math.max(1, width);
  return fit({ ...view, x: view.x - dx * k, y: view.y - dy * k });
}

/** In screen pixels, not map units: the caller converts for the current zoom. */
export function cityRadius(count: number, largest: number, cities: number, width: number, zoom: number): number {
  const share = Math.sqrt(count / Math.max(largest, 10));
  const crowd = clamp(Math.sqrt(80 / Math.max(1, cities)), 0.65, 1);
  const narrow = clamp(width / 900, 0.7, 1);
  return (1.8 + 5 * share) * crowd * narrow * zoom ** 0.25;
}
