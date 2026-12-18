function drawReview(row, id, angle, whole, answer) {
  const { nodes, gaps } = row,
    story = gaps[id].story;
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
    [gaps[id].ends],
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
  svg += line(gaps[id].ends, "#ffbd5f", 4, true);
  for (const node of gaps[id].ends) {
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
  return svg;
}

function mountMembers(document, { frames, selected }) {
  const $ = (id) => document.getElementById(id);
  const label = (g) => (g.kind === "column" ? "Column" : "Beam " + g.axis);
  const location = (g) =>
    label(g) + " · story " + g.story + " · " + g.ends.join(" → ");
  const percent = (x) => (100 * x).toFixed(3) + "%";
  frames.forEach((row, i) =>
    $("case").add(
      new document.defaultView.Option("#" + row.id + " · " + row.group, i),
    ),
  );
  $("case").value = 0;
  $("task").value = 0;
  let pick = 0,
    revealed = false;
  function draw() {
    const row = frames[+$("case").value],
      task = +$("task").value;
    const order = row.ranks[$("method").value][task];
    const current = order[pick],
      g = row.gaps[current];
    const right = task ? row.maximum : row.removed;
    const truth = row.gaps[right];
    const whole = $("whole").checked || (revealed && truth.story !== g.story);
    $("caption").textContent =
      location(g) + (whole ? " · whole frame" : " · selected story");
    $("view").innerHTML = drawReview(
      row,
      current,
      +$("angle").value,
      whole,
      revealed ? right : null,
    );
    $("legend").textContent =
      "Dashed orange · selected gap    /    Blue · braces" +
      (revealed ? "    /    Green · answer" : "");
    $("count").textContent = row.gaps.length + " gaps · top three";
    $("heading").textContent = task
      ? "Compare movement"
      : "Find the missing member";
    $("hint").textContent = task
      ? "Which addition would lower load-weighted movement most? Each guess adds one member to the original frame."
      : "The other gaps are intentional. Select a guess to inspect its endpoints and rotate the drawing.";
    $("choices").innerHTML = order
      .map((id, i) => {
        const slot = row.gaps[id];
        return (
          '<button data-pick="' +
          i +
          '" aria-pressed="' +
          (i === pick) +
          '">' +
          (i + 1) +
          ". " +
          label(slot) +
          " · story " +
          slot.story +
          "<span>" +
          slot.ends.join(" → ") +
          "</span></button>"
        );
      })
      .join("");
    document.querySelectorAll("[data-pick]").forEach(
      (b) =>
        (b.onclick = () => {
          pick = +b.dataset.pick;
          draw();
        }),
    );
    $("reveal").textContent = revealed ? "Hide answer" : "Reveal answer";
    const rank = order.indexOf(right);
    $("answer").textContent = revealed
      ? (task ? "Largest effect" : "Removed member") +
        " — " +
        location(truth) +
        ". " +
        (rank < 0 ? "Outside the top three." : "Ranked #" + (rank + 1) + ".") +
        " Adding the selected member reduces load-weighted movement by " +
        percent(g.effect) +
        ". The largest reduction is " +
        percent(row.gaps[row.maximum].effect) +
        "."
      : "";
  }
  function reset() {
    pick = 0;
    revealed = false;
    draw();
  }
  $("case").onchange = $("method").onchange = reset;
  $("task").onchange = () => {
    $("method").value = selected[+$("task").value];
    reset();
  };
  $("next").onclick = () => {
    $("case").value = (+$("case").value + 1) % frames.length;
    reset();
  };
  $("whole").onchange = $("angle").oninput = draw;
  $("reveal").onclick = () => {
    revealed = !revealed;
    draw();
  };
  $("task").onchange();
}
if (typeof module !== "undefined") module.exports = mountMembers;
else
  mountMembers(
    document,
    JSON.parse(document.getElementById("study").textContent),
  );
