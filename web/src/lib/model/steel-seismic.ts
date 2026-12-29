/** The steel lateral system the project declares, read by INPRES-CIRSOC 103 Parte IV: a dual system declares both. */
export const MOMENT_FRAMES = ['special', 'intermediate', 'ordinary'] as const;
export const BRACED_FRAMES = ['special', 'ordinary'] as const;
export type MomentFrame = (typeof MOMENT_FRAMES)[number];
export type BracedFrame = (typeof BRACED_FRAMES)[number];

export interface SteelSeismicSystem { moment?: MomentFrame; braced?: BracedFrame }

export function steelSeismicOf(raw: unknown): SteelSeismicSystem | undefined {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const moment = MOMENT_FRAMES.find((k) => k === r.moment);
  const braced = BRACED_FRAMES.find((k) => k === r.braced);
  return moment || braced ? { ...(moment ? { moment } : {}), ...(braced ? { braced } : {}) } : undefined;
}
