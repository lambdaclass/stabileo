/** Colour range of the viewer for a set of nodal values, always including zero and never empty. */
export function valueRange(values: number[]): { min: number; max: number } {
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  return max > min ? { min, max } : { min, max: min + 1 };
}
