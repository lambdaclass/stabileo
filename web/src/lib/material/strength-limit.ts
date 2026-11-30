export function yieldExceedsUltimate(fy: number | null | undefined, fu: number | null | undefined): boolean {
  return fy != null && fu != null && fy > fu;
}
