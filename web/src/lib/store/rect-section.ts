import { modelStore } from './model.svelte';

/** A rectangular section b × h, found among the model's or added: name, area, inertias, Saint-Venant torsion. */
export function rectSection(b: number, h: number): number {
  const r = (v: number) => Math.round(v * 100) / 100;
  b = r(b); h = r(h);
  const name = `Rect ${Math.round(b * 100)}x${Math.round(h * 100)} cm`;
  for (const s of modelStore.sections.values()) {
    if (s.shape === 'rect' && Math.abs((s.b ?? 0) - b) < 1e-6 && Math.abs((s.h ?? 0) - h) < 1e-6 && !(s as { drawn?: unknown }).drawn) return s.id;
  }
  const long = Math.max(b, h), short = Math.min(b, h), q = short / long;
  const j = long * short ** 3 * (1 / 3 - 0.21 * q * (1 - q ** 4 / 12));
  return modelStore.addSection({ name, a: b * h, iy: b * h ** 3 / 12, iz: h * b ** 3 / 12, j, b, h, shape: 'rect' } as never);
}
