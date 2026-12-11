/**
 * The share of the deformed scale an animated frame draws: from the structure at rest to the full
 * scale and back, never past rest, so gravity loads never show the structure deflecting upward.
 */
export function deformedAnimationShare(nowMs: number, speed: number): number {
  return (1 - Math.cos(nowMs / (500 / speed))) / 2;
}
