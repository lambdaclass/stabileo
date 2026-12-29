/**
 * The outline of a cold-formed C bent from one sheet, with the bends as arcs of inside radius r:
 * the centreline offset by ±t/2. Lengths in the caller's unit; the web's outer face at x = 0,
 * mid-depth at y = 0, the flanges towards +x. `lip` 0 is an unlipped channel.
 */
export function coldFormedChannelOutline(h: number, b: number, lip: number, t: number, r: number, arcSegments = 8): Array<[number, number]> {
  const rc = r + t / 2;
  const xw = t / 2;
  const yt = h / 2 - t / 2;
  const reach = lip > 0 ? b - t / 2 : b;
  const path: Array<[number, number]> = [];
  const arc = (cx: number, cy: number, a0: number, a1: number) => {
    for (let i = 0; i <= arcSegments; i++) {
      const a = a0 + ((a1 - a0) * i) / arcSegments;
      path.push([cx + rc * Math.cos(a), cy + rc * Math.sin(a)]);
    }
  };
  const half = Math.PI / 2;
  if (lip > 0) {
    path.push([reach, yt - (lip - t / 2)]);
    arc(reach - rc, yt - rc, 0, half);
  } else {
    path.push([reach, yt]);
  }
  arc(xw + rc, yt - rc, half, Math.PI);
  arc(xw + rc, -yt + rc, Math.PI, 1.5 * Math.PI);
  if (lip > 0) {
    arc(reach - rc, -yt + rc, 1.5 * Math.PI, 2 * Math.PI);
    path.push([reach, -yt + (lip - t / 2)]);
  } else {
    path.push([reach, -yt]);
  }
  const pts = path.filter((p, i) => i === 0 || Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]) > 1e-12 * h);
  const normal = (i: number): [number, number] => {
    const a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)];
    const dx = c[0] - a[0], dy = c[1] - a[1];
    const l = Math.hypot(dx, dy);
    return [dy / l, -dx / l];
  };
  const side = (s: number) => pts.map((p, i) => {
    const [nx, ny] = normal(i);
    return [p[0] + (s * t * nx) / 2, p[1] + (s * t * ny) / 2] as [number, number];
  });
  return [...side(1), ...side(-1).reverse()];
}
