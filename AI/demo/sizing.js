const $ = (id) => document.getElementById(id);
const study = JSON.parse($("study").textContent);
const frames = study.frames;
const rules = {
  taper:
    "Keep the original bays. Use smaller tubes upstairs while limiting movement and peak column compression for each original load.",
  combined:
    "Keep the two-zone limits and also check peak movement and brace forces across all uniform wind directions.",
  peak: "Keep the worst movement across the three original loads at or below the original peak.",
  guarded:
    "Also limit peak movement across all uniform wind directions and check the braces under that wind.",
  case: "Keep each of the three original loads at or below its own movement limit.",
  strict:
    "For each original load, keep both movement and maximum column compression at or below their original levels.",
};
let mode = "peak",
  original = false;
const text = (id, value) => {
  $(id).textContent = value;
};
const fixed = (x, n = 2) => x.toFixed(n);
const pct = (x) =>
  (x > 0.05 ? "+" : "") + fixed(Math.abs(x) < 0.05 ? 0 : x, 1) + "%";
const kg = (x) => Math.round(x).toLocaleString("en-US");
const frame = () => frames[+$("building").value];
const solution = (key) => frame().solutions[frame().ids[key]];
const press = (id, value) => $(id).setAttribute("aria-pressed", String(value));
function renderFrame() {
  const row = frame(),
    choice = solution(original ? "original" : mode);
  drawFrame(
    $,
    braceGeometry(row),
    choice.edit,
    row.height,
    null,
    choice.sizes.map((s, i) =>
      Array.from(
        { length: row.layout[2] },
        (_, z) =>
          study.sizes[
            choice.upper && z >= Math.ceil(row.layout[2] / 2)
              ? choice.upper[i]
              : s
          ][0] / 27.5,
      ),
    ),
  );
  press("before", original);
  press("after", !original);
  text(
    "geometry",
    row.layout[2] +
      " stories · " +
      row.layout.slice(0, 2).join(" × ") +
      " bays",
  );
  text(
    "dimensions",
    fixed(row.bay, 1) + " m bays · " + fixed(row.height, 1) + " m floors",
  );
  text("shown", kg(choice.kg) + " kg of braces");
  text(
    "sectionCaption",
    choice.upper ? "Lower → upper tubes, mm" : "Tube width × wall, mm",
  );
  $("stage").style.gridTemplateColumns = choice.upper ? "1fr" : "1fr 1fr";
  $("stage").innerHTML = choice.edit
    .map(
      (id, i) =>
        "<span><b>" +
        "ABCDEFGH"[id] +
        "</b>" +
        study.sizes[choice.sizes[i]].join("×") +
        (choice.upper ? " → " + study.sizes[choice.upper[i]].join("×") : "") +
        "</span>",
    )
    .join("");
}
function renderWind() {
  const a = solution("original"),
    b = solution(mode),
    deg = +$("wind").value,
    k = deg / 5;
  const max = Math.max(a.max, b.max) * 1.12;
  const x = (i) => 42 + (i * 455) / 72,
    y = (v) => 141 - (127 * v) / max;
  let markup = "";
  for (const f of [0, 0.5, 1]) {
    markup +=
      '<path d="M42 ' +
      y(max * f) +
      ' h455" stroke="#d6e2e3"/><text x="35" y="' +
      (y(max * f) + 4) +
      '" text-anchor="end">' +
      fixed(max * f) +
      "</text>";
  }
  for (let i = 0; i <= 72; i += 18)
    markup +=
      '<text x="' +
      x(i) +
      '" y="163" text-anchor="middle">' +
      i * 5 +
      "°</text>";
  const path = (r, color, dash) =>
    '<polyline points="' +
    [...r.wind, r.wind[0]].map((v, i) => x(i) + "," + y(v)).join(" ") +
    '" fill="none" stroke="' +
    color +
    '" stroke-width="3" stroke-dasharray="' +
    dash +
    '"/>';
  markup += path(a, "#657f93", "6 4") + path(b, "#007968", "none");
  markup +=
    '<path d="M' +
    x(k) +
    ' 9V142" stroke="#b34f21" stroke-width="1.5"/><circle cx="' +
    x(k) +
    '" cy="' +
    y(b.wind[k]) +
    '" r="5" fill="#007968" stroke="white" stroke-width="1.5"/>';
  $("plot").innerHTML = '<g fill="#58717a" font-size="13">' + markup + "</g>";
  text("heading", deg + "° uniform wind");
  text(
    "instant",
    fixed(a.wind[k], 3) +
      " → " +
      fixed(b.wind[k], 3) +
      " mm at this angle (" +
      pct(100 * (b.wind[k] / a.wind[k] - 1)) +
      ")",
  );
}
function jump() {
  const a = solution("original"),
    b = solution(mode);
  const diff = b.wind.map((v, i) => v - a.wind[i]);
  $("wind").value = 5 * diff.indexOf(Math.max(...diff));
  renderWind();
}
function render() {
  const r = frame(),
    a = solution("original"),
    b = solution(mode);
  for (const key in rules) press(key, mode === key);
  text("explain", rules[mode]);
  const delta = 100 * (b.max / a.max - 1);
  text("saving", fixed(100 * (1 - b.kg / a.kg), 1) + "%");
  text("mass", kg(a.kg) + " → " + kg(b.kg) + " kg");
  text("change", pct(delta));
  $("change").className = delta > 0.05 ? "bad" : "";
  text("maximum", fixed(a.max, 3) + " → " + fixed(b.max, 3) + " mm");
  const same = b.kg >= a.kg;
  const message = same
    ? "No lighter design cleared this search."
    : delta > 0.05
      ? "The proposal meets the selected target, but peak movement increases as the wind turns."
      : "The sampled wind peak stays within 0.05% of the original or improves.";
  text(
    "finding",
    message +
      (!b.screen
        ? " A brace exceeds an experimental limit under uniform wind."
        : mode === "peak" && delta > 0.05
          ? " Try checking all directions."
          : ""),
  );
  $("finding").className = "note" + (delta > 0.05 || !b.screen ? " warn" : "");
  const cell = (u, v, n) =>
    "<td>" +
    fixed(u, n) +
    '</td><td class="' +
    (v > u + 0.5 * 10 ** -n ? "bad" : "") +
    '">' +
    fixed(v, n) +
    "</td>";
  $("rows").innerHTML = r.loads
    .map(
      ([d, f], i) =>
        "<tr><td>" +
        Math.round(d) +
        "° · " +
        fixed(f, 1) +
        " kN</td>" +
        cell(a.mm[i], b.mm[i], 3) +
        cell(a.compression[i], b.compression[i], 1) +
        "</tr>",
    )
    .join("");
  text(
    "checks",
    "Under the three loads the proposal reaches " +
      fixed(b.stress, 1) +
      " MPa of axial stress (screen 120 MPa) and " +
      fixed(b.euler * 100, 1) +
      "% of ideal pin-ended Euler load (screen 50%). Rust warnings include " +
      b.warnings.join(", ") +
      ".",
  );
  renderFrame();
  jump();
}
$("building").innerHTML = frames
  .map((r, i) => '<option value="' + i + '">Frame ' + r.id + "</option>")
  .join("");
$("building").value = String(
  Math.max(
    0,
    frames.findIndex((r) => r.id === 600006),
  ),
);
$("building").onchange = () => {
  original = false;
  render();
};
for (const [btn, step] of [
  ["prev", -1],
  ["next", 1],
])
  $(btn).onclick = () => {
    $("building").value = String(
      (+$("building").value + frames.length + step) % frames.length,
    );
    $("building").onchange();
  };
for (const key in rules)
  $(key).onclick = () => {
    mode = key;
    original = false;
    render();
  };
for (const btn of ["before", "after"])
  $(btn).onclick = () => {
    original = btn === "before";
    renderFrame();
  };
$("angle").oninput = renderFrame;
$("wind").oninput = renderWind;
$("jump").onclick = jump;
render();
