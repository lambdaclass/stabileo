const inputs = new WeakMap<object, ReadonlyMap<number, object>>();
const contributors = new WeakMap<object, readonly object[]>();

export function recordEnvelopeSources<E extends object>(envelope: E | null, sources: readonly object[], cases?: ReadonlyMap<number, object>): E | null {
  if (envelope && cases) inputs.set(envelope, new Map(cases));
  if (envelope) contributors.set(envelope, [...sources]);
  return envelope;
}

export function envelopeCases(envelope: object) { return inputs.get(envelope); }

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
    const cases = inputs.get(before);
    recordEnvelopeSources(after, [...tracked], cases && new Map([...cases].map(([id, source]) => [id, published.get(source) ?? source])));
  }
  return after;
}
