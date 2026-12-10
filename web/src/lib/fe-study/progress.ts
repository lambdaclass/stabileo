/** Seconds left at the pace so far, once enough is behind to tell; null when it cannot be told. */
export function secondsLeft(share: number | null, elapsed: number): number | null {
  return share !== null && share >= 0.05 && share < 1 && elapsed >= 1 ? (elapsed * (1 - share)) / share : null;
}
