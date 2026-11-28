const contributors = new WeakMap<object, readonly object[]>();

export function recordEnvelopeSources<E extends object>(envelope: E | null, sources: readonly object[]): E | null {
  if (envelope) contributors.set(envelope, [...sources]);
  return envelope;
}

export function envelopeSources(envelope: object | null) {
  return envelope && contributors.get(envelope);
}

export function transferEnvelopeSources<E extends object>(before: E, after: E, published: ReadonlyMap<object, object>): E {
  const sources = envelopeSources(before);
  if (sources?.length) {
    const tracked = new Set(sources);
    for (const source of sources) {
      const result = published.get(source);
      if (result) tracked.add(result);
    }
    recordEnvelopeSources(after, [...tracked]);
  }
  return after;
}
