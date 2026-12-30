/** How the drawings write several elements or several levels that are alike: three or more in a row as a range. */

/** Levels in the building's order, three or more in a row as `N1–N6`. */
export function levelRange(levels: readonly string[], order: readonly string[]): string {
  const known = [...new Set(levels)].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const runs: string[][] = [];
  for (const l of known) {
    const run = runs[runs.length - 1], i = order.indexOf(l);
    if (run && i > 0 && order[i - 1] === run[run.length - 1]) run.push(l);
    else runs.push([l]);
  }
  return runs.flatMap((r) => (r.length > 2 ? [`${r[0]}–${r[r.length - 1]}`] : r)).join(', ');
}

/** Names that are alike: `C1 = C4`, three or more numbered in a row as `C1–C12`, broken into lines of `chars` when given. */
export function nameList(names: readonly string[], chars = Infinity): string {
  const parsed = [...new Set(names)].map((name) => { const m = /^(.*?)(\d+)$/.exec(name); return { name, stem: m?.[1] ?? name, n: m ? Number(m[2]) : NaN }; });
  const runs: Array<typeof parsed> = [];
  for (const p of parsed) {
    const run = runs[runs.length - 1], last = run?.[run.length - 1];
    if (last && last.stem === p.stem && p.n === last.n + 1) run!.push(p);
    else runs.push([p]);
  }
  const parts = runs.flatMap((r) => (r.length > 2 ? [`${r[0]!.name}–${r[r.length - 1]!.name}`] : r.map((p) => p.name)));
  return parts.slice(1).reduce((s, part) => {
    const line = s.slice(s.lastIndexOf('\n') + 1);
    return line.length + 3 + part.length > chars ? `${s} =\n${part}` : `${s} = ${part}`;
  }, parts[0] ?? '');
}
