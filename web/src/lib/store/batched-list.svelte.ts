export function batchedList<T>() {
  let published = $state<T[]>([]);
  let working: T[] | undefined;
  let written = false;

  return {
    get value(): T[] { return working ?? published; },
    set value(next: T[]) {
      if (working) { working = next; written = true; }
      else published = next;
    },
    begin(): { from: T[]; to: T[] } {
      const from = published;
      working = [...from];
      written = false;
      return { from, to: working };
    },
    publish(): { from: T[]; to: T[] } | undefined {
      const kept = working && !written ? { from: working, to: published } : undefined;
      if (working && written) published = working;
      working = undefined;
      written = false;
      return kept;
    },
    append(items: readonly T[]) {
      if (working) {
        for (const item of items) working.push(item);
        written ||= items.length > 0;
      } else {
        published = [...published, ...items];
      }
    },
  };
}
