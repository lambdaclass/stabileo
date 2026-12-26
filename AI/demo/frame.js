function braceGeometry(r) {
  const [nx, ny, nz] = r.layout;
  const stride = (nx + 1) * (ny + 1);
  const nodes = [],
    edges = [];
  for (let z = 0; z <= nz; z++)
    for (let x = 0; x <= nx; x++)
      for (let y = 0; y <= ny; y++) {
        const i = nodes.push([r.bay * x, r.bay * y, r.height * z]);
        if (z) {
          edges.push([i - stride, i]);
          if (x) edges.push([i - ny - 1, i]);
          if (y) edges.push([i - 1, i]);
        }
      }
  const braces = r.stacks.map(([i, j]) => {
    const x = [];
    for (let k = 0; k < nz; k++)
      x.push(
        [i + k * stride, j + (k + 1) * stride],
        [j + k * stride, i + (k + 1) * stride],
      );
    return x;
  });
  return { nodes, edges, braces };
}

function drawFrame($, r, layout, height, highlight, widths) {
  const letter = (i) => "ABCDEFGHIJKL"[i];
  const a = (+$("angle").value * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  const pts = r.nodes.map(([x, y, z]) => [
    x * c - y * s,
    (x * s + y * c) * 0.43 - z * 0.91,
  ]);
  const bounds = [0, 1].map((i) => {
    const vs = pts.map((p) => p[i]);
    return [Math.min(...vs), Math.max(...vs)];
  });
  const k = Math.min(
    ...bounds.map(([lo, hi], i) => (i ? 320 : 420) / (hi - lo)),
  );
  const xy = pts.map((p) =>
    p.map(
      (v, i) => (i ? 200 : 250) + k * (v - (bounds[i][0] + bounds[i][1]) / 2),
    ),
  );
  const line = ([x, y], [u, v], color, w) =>
    '<line x1="' +
    x +
    '" y1="' +
    y +
    '" x2="' +
    u +
    '" y2="' +
    v +
    '" stroke="' +
    color +
    '" stroke-width="' +
    w +
    '" stroke-linecap="round"/>';
  const lines = (edges, color, w) =>
    edges
      .map(([i, j], k) =>
        line(
          xy[i - 1],
          xy[j - 1],
          color,
          Array.isArray(w) ? w[Math.floor(k / 2)] : w,
        ),
      )
      .join("");
  $("frame").innerHTML =
    lines(r.edges, "#90aebc", 2) +
    layout
      .map((i, j) => lines(r.braces[i], "#62f1c8", widths ? widths[j] : 4))
      .join("") +
    (highlight ? lines([highlight], "#ffc16d", 7) : "");
  const extent = [0, 1].map((i) => Math.max(...r.nodes.map((p) => p[i])));
  const zoom = Math.min(144 / extent[0], 98 / extent[1]);
  const plan = (idx) =>
    r.nodes[idx - 1]
      .slice(0, 2)
      .map(
        (x, i) => (i ? 75 : 100) + (x - extent[i] / 2) * zoom * (i ? -1 : 1),
      );
  $("map").innerHTML =
    r.edges
      .filter(
        ([i, j]) =>
          r.nodes[i - 1][2] === height && r.nodes[j - 1][2] === height,
      )
      .map(([i, j]) => line(plan(i), plan(j), "#90aebc", 1.5))
      .join("") +
    r.braces
      .map((edges, i) => {
        const [a, b] = edges[0].map(plan),
          selected = layout.includes(i);
        let x = (a[0] + b[0]) / 2,
          y = (a[1] + b[1]) / 2;
        if (a[1] === b[1]) y += y > 75 ? 15 : -15;
        else x += x > 100 ? 15 : -15;
        const color = selected ? "#62f1c8" : "#d9edef";
        return (
          line(a, b, color, selected ? 6 : 2) +
          '<text x="' +
          x +
          '" y="' +
          (y + 4) +
          '" fill="' +
          color +
          '" font-size="13" text-anchor="middle" font-weight="bold">' +
          letter(i) +
          "</text>"
        );
      })
      .join("");
}
if (typeof module !== "undefined") module.exports = drawFrame;
