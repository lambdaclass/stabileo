const $ = (id) => document.getElementById(id);
const data = JSON.parse($("data").textContent);
const frame = braceGeometry(data);
const letters = "ABCDEFGH";
let selected = "";
function response(values) {
  const a = (+$("wind").value * Math.PI) / 180,
    k = +$("load").value / 20;
  const w = [k * Math.cos(a), k * Math.sin(a), 0, 0, 1];
  let peak = 0,
    story = 0,
    roof = 0;
  for (let line = 0; line < 9; line++) {
    let x = 0,
      y = 0;
    for (let z = 0; z < 3; z++) {
      let dx = 0,
        dy = 0;
      for (let j = 0; j < 5; j++) {
        const i = ((line * 5 + j) * 3 + z) * 2;
        dx += (w[j] * values[i]) / 10000;
        dy += (w[j] * values[i + 1]) / 10000;
      }
      x += dx;
      y += dy;
      const d = Math.hypot(dx, dy);
      if (d > peak) {
        peak = d;
        story = z + 1;
      }
    }
    if (line === +$("corner").value) roof = Math.hypot(x, y);
  }
  return { peak, story, roof };
}
function best(key) {
  let idx,
    score = Infinity;
  data.edits.forEach((e, i) => {
    if (e.length !== 4) return;
    const d = response(data[key][i]).peak;
    if (d < score) {
      score = d;
      idx = i;
    }
  });
  return idx;
}
const mm = (v) => v.toFixed(3) + " mm";
function update() {
  $("direction").textContent = $("wind").value + "°";
  $("force").textContent = $("load").value + " kN";
  $("count").textContent = selected.length + " of 4 bays selected";
  for (const b of $("bays").children) {
    const active = selected.includes(b.textContent);
    b.setAttribute("aria-pressed", String(active));
    b.disabled = selected.length === 4 && !active;
  }
  drawFrame(
    $,
    frame,
    [...selected].map((c) => letters.indexOf(c)),
    data.height,
  );
  const idx = data.edits.indexOf(selected);
  const p = response(data.pred[idx]),
    r = response(data.rust[idx]);
  $("pred").textContent = mm(p.peak);
  $("rust").textContent = mm(r.peak);
  $("predStory").textContent = "Story " + p.story;
  $("rustStory").textContent = "Story " + r.story;
  const change = 100 * (1 - r.peak / response(data.rust[0]).peak);
  $("note").textContent = selected
    ? Math.abs(change).toFixed(1) +
      "% " +
      (change >= 0 ? "less" : "more") +
      " movement than the unbraced frame in Rust."
    : "This is the unbraced frame.";
  if (selected.length === 4) {
    const optimal = best("rust");
    const excess = 100 * (r.peak / response(data.rust[optimal]).peak - 1);
    $("note").textContent +=
      " Rust’s best four bays are " +
      data.edits[optimal] +
      ". This layout is " +
      excess.toFixed(2) +
      "% above that minimum.";
  }
  $("roof").textContent =
    "At this corner JEPA predicts " +
    mm(p.roof) +
    " and Rust gives " +
    mm(r.roof) +
    ".";
}
for (const letter of letters) {
  const button = document.createElement("button");
  button.textContent = letter;
  button.onclick = () => {
    selected = selected.includes(letter)
      ? selected.replace(letter, "")
      : [...selected, letter].sort().join("");
    update();
  };
  $("bays").append(button);
}
$("suggest").onclick = () => {
  selected = data.edits[best("pred")];
  update();
};
$("reset").onclick = () => {
  selected = "";
  update();
};
for (const id of ["wind", "angle", "load", "corner"]) $(id).oninput = update;
update();
