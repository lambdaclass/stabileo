export function batchedList<T>() {
  let published = $state<readonly T[]>([]);
  let working: T[] | undefined;
  let owned = false;
  let written = false;

  function own(): T[] {
    if (!owned) { working = [...working!]; owned = true; }
    return working!;
  }

  return {
    get value(): readonly T[] { return working ?? published; },
    set value(next: readonly T[]) {
      if (working) { working = next as T[]; owned = false; written = true; }
      else published = next;
    },
    begin(): { from: readonly T[]; to: readonly T[] } {
      const from = published;
      working = [...from];
      owned = true;
      written = false;
      return { from, to: working };
    },
    publish(): { from: readonly T[]; to: readonly T[] } | undefined {
      const kept = working && !written ? { from: working, to: published } : undefined;
      if (working && written) published = working;
      working = undefined;
      written = false;
      return kept;
    },
    replaceAt(index: number, item: T) {
      const list = working ?? published;
      if (!Number.isInteger(index) || index < 0 || index >= list.length) return;
      if (working) {
        own()[index] = item;
        written = true;
      } else {
        published = published.map((current, i) => i === index ? item : current);
      }
    },
    removeAt(index: number) {
      const list = working ?? published;
      if (!Number.isInteger(index) || index < 0 || index >= list.length) return;
      if (working) {
        own().splice(index, 1);
        written = true;
      } else {
        published = published.filter((_, i) => i !== index);
      }
    },
    append(items: readonly T[]) {
      if (working) {
        if (items.length === 0) return;
        const list = own();
        for (const item of items) list.push(item);
        written = true;
      } else {
        published = [...published, ...items];
      }
    },
  };
}
