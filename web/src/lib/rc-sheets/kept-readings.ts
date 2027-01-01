/** Spans kept at once, and readings of each item: a line goes back and forth between its spans and between a few cages of each. */
const SPANS = 4, READINGS = 4;

/**
 * Readings of the items of the last spans read, each kept by a key that holds all it depends on
 * besides the span and the item. A line tries many cages that differ in a few sections; the rest
 * of its stations read the same.
 */
export function keptReadings<Span extends object, Item extends object, Reading>() {
  interface Entry { span: Span; by: Map<Item, Array<{ key: string; reading: Reading }>> }
  const recent: Entry[] = [];
  return (span: Span) => {
    const at = recent.findIndex((x) => x.span === span), entry: Entry = at < 0 ? { span, by: new Map() } : recent.splice(at, 1)[0]!;
    recent.unshift(entry);
    recent.length = Math.min(recent.length, SPANS);
    return (item: Item, key: string, make: () => Reading): Reading => {
      const kept = entry.by.get(item) ?? [], hit = kept.find((x) => x.key === key);
      if (hit) return hit.reading;
      const reading = make();
      entry.by.set(item, [{ key, reading }, ...kept.slice(0, READINGS - 1)]);
      return reading;
    };
  };
}
