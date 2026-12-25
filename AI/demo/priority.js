const $ = (id) => document.getElementById(id);
const study = JSON.parse($("data").textContent);
const frames = study.frames,
  letters = "ABCDEFGH";
const names = ["moderate wind", "strong uneven wind", "gravity alone"];
const force = (n) => (n > 0 ? "+" : "") + n.toFixed(2) + " kN";
const error = (m) => Math.abs(m[3] - m[4]);
const method = () => $("method").value;
const budget = () => +$("budget").value;
const priority = (r, i) => r.rank[method()][i];
const chosen = (r, i) => {
  const mode = $("allocation").value;
  if (mode === "fixed") return priority(r, i) < budget();
  const rank = mode === "shared" ? r.shared : r.global;
  return rank[method()][i] < budget() * frames.length;
};
const current = () => frames[+$("building").value];
let revealed = false,
  original = false,
  active = 0;
function change(r, i) {
  const add = [0, 1, 2, 3, 4, 5, 6, 7].filter((x) => !r.initial.includes(x))[
    i % 4
  ];
  const drop = r.initial[Math.floor(i / 4)];
  return {
    text: letters[drop] + " → " + letters[add],
    edit: [...r.initial.filter((x) => x !== drop), add],
  };
}
function draw() {
  const r = current(),
    [c, line, z, p, t] = r.moves[active],
    move = change(r, active);
  const [nx, ny] = r.layout,
    n = (nx + 1) * (ny + 1);
  const highlight =
    revealed && !original ? [line + (z - 1) * n, line + z * n] : null;
  drawFrame(
    $,
    braceGeometry(r),
    original ? r.initial : move.edit,
    r.height,
    highlight,
  );
  $("move").textContent =
    "Frame " +
    r.id +
    " · " +
    (original ? "Original layout" : "Move " + move.text);
  $("stage").textContent = original ? "Show revision" : "Show original";
  $("legend").textContent = highlight
    ? "The orange column has the largest prediction error for this move."
    : "Green lines show the four braced bays. Each letter marks a possible bay.";
  $("detail").textContent =
    "Local priority " +
    (priority(r, active) + 1) +
    " of 16. " +
    (chosen(r, active)
      ? "Selected for review. "
      : "Outside the first checks. ") +
    (revealed
      ? "Under " +
        names[c] +
        ", the change in compression on story " +
        z +
        " at column line " +
        line +
        " was " +
        force(t) +
        " in Rust. The model predicted " +
        force(p) +
        ". Positive means more compression."
      : "Reveal the solver results to see the largest error for this move.");
}
function update() {
  const r = current(),
    k = budget();
  let total = 0,
    hits = 0,
    affected = 0,
    found = 0;
  for (const f of frames) {
    let any = false,
      seen = false;
    f.moves.forEach((m, i) => {
      if (m[5]) {
        any = true;
        total++;
        if (chosen(f, i)) {
          hits++;
          seen = true;
        }
      }
    });
    affected += any;
    found += seen;
  }
  $("summary").textContent =
    (k * frames.length).toLocaleString("en-US") +
    " checks across " +
    frames.length +
    " buildings find " +
    hits +
    " of " +
    total +
    " moves with large errors (" +
    ((100 * hits) / total).toFixed(1) +
    "%). They flag " +
    found +
    " of " +
    affected +
    " affected buildings.";
  $("fill").style.width = (100 * hits) / total + "%";
  $("amount").textContent = k + " of 16";
  $("missed").disabled = hits === total;
  $("caught").disabled = hits === 0;
  $("title").textContent =
    r.moves.filter((m, i) => chosen(r, i)).length +
    " of 16 moves selected here";
  $("grid").replaceChildren();
  r.moves.forEach((m, i) => {
    const selected = chosen(r, i),
      button = document.createElement("button");
    button.className = selected ? "chosen" : revealed && m[5] ? "miss" : "";
    button.setAttribute("aria-pressed", String(active === i));
    const caption = revealed
      ? error(m).toFixed(2) + (m[5] ? " *" : "")
      : "#" + (priority(r, i) + 1);
    button.innerHTML = change(r, i).text + "<span>" + caption + "</span>";
    button.onclick = () => {
      active = i;
      original = false;
      update();
    };
    $("grid").append(button);
  });
  $("key").textContent = revealed
    ? "Numbers show the largest absolute error in kN. An asterisk marks errors ≥ 5 kN. Green moves were selected. Peach marks large errors missed."
    : "Green moves get checked first. Numbers rank the 16 moves for this building.";
  $("reveal").textContent = revealed
    ? "Hide Rust results"
    : "Reveal Rust results";
  draw();
}
function reset() {
  active = current().rank[method()].indexOf(0);
  original = false;
  revealed = false;
  update();
}
function example(selected) {
  let largest = -1;
  frames.forEach((r, index) =>
    r.moves.forEach((m, i) => {
      if (m[5] && chosen(r, i) === selected && error(m) > largest) {
        largest = error(m);
        $("building").value = String(index);
        active = i;
      }
    }),
  );
  original = false;
  revealed = true;
  update();
}
// Allocate one first check to every building before pooling the remaining moves.
for (const r of frames) {
  r.rank = {};
  r.shared = {};
}
for (const key of Object.keys(frames[0].global)) {
  const pending = [];
  frames.forEach((r, frameIndex) => {
    const values = r.global[key];
    r.rank[key] = values.map((v) => values.filter((other) => other < v).length);
    r.shared[key] = new Array(16);
    values.forEach((v, i) => {
      if (r.rank[key][i] === 0) r.shared[key][i] = frameIndex;
      else pending.push([v, r, i]);
    });
  });
  pending
    .sort((a, b) => a[0] - b[0])
    .forEach(([, r, i], j) => (r.shared[key][i] = frames.length + j));
}
frames.forEach((r, i) => {
  const opt = document.createElement("option");
  opt.value = String(i);
  opt.textContent = String(r.id);
  $("building").append(opt);
});
$("building").value = String(
  Math.max(
    0,
    frames.findIndex(
      (r) =>
        r.moves.some((m, i) => m[5] && chosen(r, i)) &&
        r.moves.some((m, i) => m[5] && !chosen(r, i)),
    ),
  ),
);
$("building").onchange = reset;
$("method").onchange = update;
$("allocation").onchange = update;
$("budget").oninput = update;
$("angle").oninput = draw;
$("stage").onclick = () => {
  original = !original;
  draw();
};
$("reveal").onclick = () => {
  revealed = !revealed;
  original = false;
  update();
};
$("missed").onclick = () => example(false);
$("caught").onclick = () => example(true);
reset();
