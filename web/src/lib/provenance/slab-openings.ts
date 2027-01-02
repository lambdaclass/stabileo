type At = { x: number; y: number; z?: number };

/** Whether shells lying flat leave an opening among them: a connected sheet of V nodes, E sides and F shells with no hole has V − E + F = 1, and each hole takes one off. */
export function leavesAnOpening(shells: ReadonlyArray<readonly number[]>, nodes: ReadonlyMap<number, At>): boolean {
  const parent = new Map<number, number>();
  const top = (n: number): number => { let k = n; while (parent.get(k)! !== k) k = parent.get(k)!; parent.set(n, k); return k; };
  const sides = new Set<string>();
  let faces = 0;
  for (const shell of shells) {
    const p = shell.map((n) => nodes.get(n));
    if (shell.length < 3 || p.some((k) => !k) || !flat(p as At[])) continue;
    faces++;
    shell.forEach((a, i) => {
      const b = shell[(i + 1) % shell.length]!;
      for (const n of [a, b]) if (!parent.has(n)) parent.set(n, n);
      parent.set(top(a), top(b));
      sides.add(a < b ? `${a},${b}` : `${b},${a}`);
    });
  }
  const sheets = [...parent.keys()].filter((n) => top(n) === n).length;
  return parent.size - sides.size + faces < sheets;
}

function flat(p: readonly At[]): boolean {
  let x = 0, y = 0, z = 0;
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length]!, az = a.z ?? 0, bz = b.z ?? 0;
    x += (a.y - b.y) * (az + bz); y += (az - bz) * (a.x + b.x); z += (a.x - b.x) * (a.y + b.y);
  });
  return Math.abs(z) > Math.hypot(x, y);
}
