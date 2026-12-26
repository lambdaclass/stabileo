const $ = (id) => document.getElementById(id);
const study = JSON.parse($("study").textContent);
const cases = study.frames;
let mode = "jepa",
  trial = 0;
const frame = () => cases[+$("building").value];
const kg = (x) => Math.round(x.kg).toLocaleString("en-US") + " kg";
const press = (id, on) => $(id).setAttribute("aria-pressed", String(on));
const text = (id, value) => {
  $(id).textContent = value;
};
const option = (i) =>
  i === 0 ? frame().base : frame().tested[frame().orders[mode][i - 1]];
function detail(i) {
  trial = i;
  const r = frame(),
    x = option(i),
    h = r.layout[2],
    name = i ? "Trial " + i : "Original";
  for (let j = 0; j <= 3; j++) press("pick" + j, j === i);
  text("caption", name + " · " + h + " stories · " + kg(x));
  text("detail", name);
  const width = x.sizes.map((pair) =>
    Array.from(
      { length: h },
      (_, z) => study.sizes[pair[+(z >= Math.ceil(h / 2))]][0] / 27.5,
    ),
  );
  drawFrame($, braceGeometry(r), r.edit, r.height, null, width);
  const size = (id) => study.sizes[id].join("×");
  $("tubes").innerHTML = x.sizes
    .map(
      ([a, b], j) =>
        "<div><strong>" +
        "ABCDEFGH"[r.edit[j]] +
        "</strong>" +
        size(a) +
        " <span>→</span> " +
        size(b) +
        "</div>",
    )
    .join("");
  const cell = (key, k, n) => {
    const before = r.base[key][k],
      after = x[key][k];
    return (
      '<td class="' +
      (after > before + 1e-6 ? "bad" : "") +
      '">' +
      before.toFixed(n) +
      " → " +
      after.toFixed(n) +
      "</td>"
    );
  };
  $("rows").innerHTML = r.cases
    .map(
      ([deg, value], k) =>
        "<tr><td>" +
        Math.round(deg) +
        "° · " +
        Math.round(value) +
        " kN</td>" +
        cell("mm", k, 3) +
        cell("compression", k, 2) +
        "</tr>",
    )
    .join("");
  const reason = x.failures.length
    ? "Exceeds the limit for " + x.failures.join(" and ") + "."
    : i
      ? "Meets the study limits for all three loads."
      : "These values set the limits for the three trials.";
  text(
    "answer",
    reason +
      " Brace stress reaches " +
      x.stress.toFixed(1) +
      " MPa and compression reaches " +
      (100 * x.ratio).toFixed(1) +
      "% of the ideal Euler load.",
  );
  $("answer").className = x.failures.length ? "bad" : "good";
  text(
    "warnings",
    "Rust warnings for this selection include " +
      Object.keys(x.warnings).join(", ") +
      ". Separate second-order review is required.",
  );
}
function render() {
  const r = frame(),
    key = r.winners[mode],
    winner = r.orders[mode].indexOf(key) + 1;
  for (const id of ["fixed", "direct", "jepa"]) press(id, id === mode);
  text(
    "hint",
    mode === "fixed"
      ? "Three common patterns, chosen by building height."
      : "Trial 1 is a common pattern. The model chooses trials 2 and 3.",
  );
  const best = option(winner);
  text(
    "result",
    winner
      ? (100 * (1 - best.kg / r.base.kg)).toFixed(1) + "% less brace steel"
      : "Keep the original",
  );
  text(
    "decision",
    winner
      ? "Trial " +
          winner +
          " cuts brace mass from " +
          kg(r.base) +
          " to " +
          kg(best) +
          "."
      : "None of the three changes met every limit. Other options may still work.",
  );
  for (let i = 0; i < 4; i++) {
    const v = option(i),
      state =
        i === 0
          ? "Starting design"
          : v.failures.length
            ? "Over limit"
            : i === winner
              ? "Selected"
              : "Within limits";
    $("pick" + i).innerHTML =
      "<strong>" +
      (i ? "Trial " + i : "Original") +
      " · " +
      kg(v) +
      '</strong><span class="' +
      (v.failures.length ? "bad" : "good") +
      '">' +
      state +
      "</span>";
  }
  detail(winner || 1);
}
$("building").innerHTML = cases
  .map((r, i) => '<option value="' + i + '">Frame ' + r.id + "</option>")
  .join("");
$("building").value = "0";
$("building").onchange = render;
for (const id of ["fixed", "direct", "jepa"])
  $(id).onclick = () => {
    mode = id;
    render();
  };
for (const [id, step] of [
  ["prev", -1],
  ["next", 1],
])
  $(id).onclick = () => {
    $("building").value = String(
      (+$("building").value + cases.length + step) % cases.length,
    );
    render();
  };
for (let i = 0; i <= 3; i++) $("pick" + i).onclick = () => detail(i);
$("angle").oninput = () => detail(trial);
render();
