function drawReview(row, id, angle, whole, answer, sensors = []) {
  const { nodes, gaps } = row,
    story = gaps[id]?.story;
  const show = ([, , s]) => whole || s === story;
  const members = row.members.filter(show),
    braces = row.braces.filter(show);
  const a = (angle * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  const points = {};
  for (const [key, [x, y, z]] of Object.entries(nodes))
    points[key] = [x * c - y * s, 0.46 * (x * s + y * c) - 0.89 * z];
  const bounds = members.concat(
    braces,
    id === null ? [] : [gaps[id].ends],
    answer === null ? [] : [gaps[answer].ends],
  );
  const ends = bounds.flatMap(([u, v]) => [u, v]);
  const extrema = [0, 1].map((k) => {
    const values = ends.map((i) => points[i][k]);
    return [Math.min(...values), Math.max(...values)];
  });
  const scale = Math.min(
    ...extrema.map(([lo, hi], i) => (i ? 344 : 500) / (hi - lo)),
  );
  const project = (i) =>
    points[i].map(
      (v, k) =>
        (k ? 206 : 290) + (v - (extrema[k][0] + extrema[k][1]) / 2) * scale,
    );
  function line([u, v], color, width, dash = false) {
    const [x, y] = project(u),
      [x2, y2] = project(v);
    return (
      '<line x1="' +
      x +
      '" y1="' +
      y +
      '" x2="' +
      x2 +
      '" y2="' +
      y2 +
      '" stroke="' +
      color +
      '" stroke-width="' +
      width +
      '" stroke-linecap="round"' +
      (dash ? ' stroke-dasharray="7 6"' : "") +
      "/>"
    );
  }
  let svg = members
    .map((edge) => line(edge, whole ? "#567888" : "#8eacb7", whole ? 1 : 1.7))
    .join("");
  svg += braces.map((edge) => line(edge, "#7ba3db", 2)).join("");
  if (answer !== null) svg += line(gaps[answer].ends, "#55eabc", 8);
  if (id !== null) svg += line(gaps[id].ends, "#ffbd5f", 4, true);
  for (const node of gaps[id]?.ends ?? []) {
    const [x, y] = project(node);
    svg +=
      '<circle cx="' +
      x +
      '" cy="' +
      y +
      '" r="5" fill="#ffbd5f"/><text x="' +
      (x + 9) +
      '" y="' +
      (y - 9) +
      '" font-size="15" stroke="#102d3b" stroke-width="4" paint-order="stroke" fill="white">' +
      node +
      "</text>";
  }
  if (whole) {
    for (const [id, name] of sensors) {
      const [x, y] = project(id);
      svg += `<circle cx="${x}" cy="${y}" r="5" fill="#9dedff"/><text x="${x}" y="${y - 10}" text-anchor="middle" font-size="13" stroke="#102d3b" stroke-width="4" paint-order="stroke" fill="white">${name}</text>`;
    }
  }
  return svg;
}

if (typeof module !== "undefined") module.exports = drawReview;
