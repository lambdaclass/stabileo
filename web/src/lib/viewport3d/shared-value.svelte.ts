/**
 * `compute()` as one value for every effect that reads it: worked out again when something it read
 * changes, not once per reader. Each reader depends on the value alone, so it runs again only when
 * the value differs.
 */
export function sharedValue<T>(compute: () => T): () => T {
  const value = $derived.by(compute);
  return () => value;
}
