const $ = (id) => document.getElementById(id);
const study = JSON.parse($("study").textContent);
const methods = {
  mixed: [
    "Four-stack model + JEPA + motion",
    "Four-stack model",
    "Rank + JEPA",
    "Motion rule",
  ],
  direct: [
    "Four-stack model + direct + motion",
    "Four-stack model",
    "Rank + response",
    "Motion rule",
  ],
  rank: [
    "Four-stack model + ranking + motion",
    "Four-stack model",
    "Ranking alone",
    "Motion rule",
  ],
  two_fours: [
    "Two four-stack models + motion",
    "Model A",
    "Model B",
    "Motion rule",
  ],
  jepa_repeat: [
    "Two from first model + one JEPA",
    "Four-stack model",
    "Rank + JEPA",
    "Four-stack model",
  ],
  direct_repeat: [
    "Two from first model + one direct",
    "Four-stack model",
    "Rank + response",
    "Four-stack model",
  ],
  three_fours: ["Three four-stack models", "Model A", "Model B", "Model C"],
  four: [
    "One four-stack model",
    "Model pick 1",
    "Model pick 2",
    "Model pick 3",
  ],
  motion: ["Motion alone", "Motion pick 1", "Motion pick 2", "Motion pick 3"],
};
const layouts = [];
function enumerate(s, start) {
  if (s.length === 6) layouts.push(s);
  else
    for (let i = start; i <= 12 - (6 - s.length); i++)
      enumerate([...s, i], i + 1);
}
enumerate([], 0);
const codes = (n) => layouts[n].map((i) => "ABCDEFGHIJKL"[i]).join(" ");
const percent = (v, n = 2) => (v * 100).toFixed(n) + "%";
const points = (v) => (v > 0 ? "+" : "") + (100 * v).toFixed(2);
const group = () => study.cases[$("group").value];
const method = () => $("method").value;
const row = () => group().examples[Number($("case").value)];
const picks = (r, m) => r.choices[m][Number($("seed").value)];
const excess = (r, i) => r.drift[i] / r.drift[r.best] - 1;
const best = (r, m) =>
  picks(r, m).reduce((a, b) => (r.drift[b] < r.drift[a] ? b : a));
const hit = (r, m) => excess(r, best(r, m)) <= 0.01;
const difference = (r) => Number(hit(r, "mixed")) - Number(hit(r, "direct"));
function options(id, pairs) {
  $(id).innerHTML = pairs
    .map(([v, label]) => '<option value="' + v + '">' + label + "</option>")
    .join("");
  $(id).value = String(pairs[0][0]);
}
let current;
function show(n) {
  const r = row(),
    m = method(),
    winner = best(r, m),
    gap = excess(r, n);
  current = n;
  drawFrame($, braceGeometry(r), layouts[n], r.height);
  $("bays").textContent = "Braced bays   " + codes(n);
  $("value").textContent =
    percent(r.drift[n], 6) +
    " drift · " +
    (gap === 0 ? "Best of 924" : percent(gap) + " above best");
  $("choices").innerHTML = picks(r, m)
    .map(
      (v, i) =>
        '<button data-id="' +
        v +
        '" aria-pressed="' +
        (v === n) +
        '"><span><b>' +
        methods[m][i + 1] +
        "</b>" +
        codes(v) +
        "</span><span>" +
        (v === winner ? "Lowest of three<br>" : "") +
        percent(r.drift[v], 6) +
        "</span></button>",
    )
    .join("");
  $("reveal").disabled = gap === 0 && n === winner;
  $("reveal").textContent =
    gap !== 0
      ? "Show the best of all 924"
      : n === winner
        ? "The shortlist found the best"
        : "Return to the shortlist";
}
function replay() {
  const r = row(),
    m = method(),
    winner = best(r, m);
  $("frameTitle").textContent =
    "Frame " + r.id + " · " + r.layout[2] + " stories";
  $("outcome").innerHTML =
    "<strong>" +
    (hit(r, m) ? "Hit. " : "Miss. ") +
    "</strong>" +
    (excess(r, winner) === 0
      ? "Rust found the exact minimum in these three."
      : "The best of the three is " +
        percent(excess(r, winner)) +
        " above the minimum.");
  $("hint").textContent =
    "Select a layout to inspect its braces. The original frame had " +
    percent(r.before, 6) +
    " peak drift.";
  for (const [id, sign] of [
    ["gain", 1],
    ["loss", -1],
  ])
    $(id).disabled = !group().examples.some((f) => difference(f) === sign);
  show(winner);
}
function table() {
  const g = group();
  $("scores").innerHTML = Object.entries(methods)
    .map(([k, [label]]) => {
      const t = g.metrics[k];
      return (
        '<tr class="' +
        (k === method() ? "current" : "") +
        '"><td>' +
        label +
        "</td>" +
        [t.exact, t.within, t.mean_excess, t.p95_excess, t.worst.excess]
          .map((x) => "<td>" + percent(x) + "</td>")
          .join("") +
        "</tr>"
      );
    })
    .join("");
}
function changeGroup() {
  const g = group(),
    delta = g.mixed_minus.direct;
  const [d, lo, hi] = delta.points;
  options(
    "case",
    g.examples.map((r, i) => [i, r.id]),
  );
  $("count").textContent =
    g.source.frames + " buildings · three training seeds";
  $("contrast").innerHTML = [
    ["Team with JEPA", percent(g.metrics.mixed.within), "within 1% of best"],
    [
      "Team with direct response",
      percent(g.metrics.direct.within),
      "within 1% of best",
    ],
    [
      "Difference",
      points(d) + " points",
      "Paired 95% interval from " + points(lo) + " to " + points(hi),
    ],
  ]
    .map(
      ([k, v, t]) =>
        "<div><small>" +
        k +
        "</small><b>" +
        v +
        "</b><span>" +
        t +
        "</span></div>",
    )
    .join("");
  $("paired").textContent =
    "These rates average three runs per building. The interval resamples buildings with the fitted models held fixed. The controls above change the replay. The table covers every building in the selected group.";
  $("random").textContent =
    "Three random checks would hit the target " +
    percent(g.uniform) +
    " of the time. Excess drift is measured relative to the best of all 924.";
  table();
  replay();
}
function find(sign) {
  const rows = group().examples;
  for (let i = 1; i <= rows.length; i++) {
    const j = (Number($("case").value) + i) % rows.length;
    if (difference(rows[j]) === sign) {
      $("case").value = String(j);
      $("method").value = "mixed";
      table();
      replay();
      return;
    }
  }
}
options(
  "method",
  Object.entries(methods).map(([k, [label]]) => [k, label]),
);
options(
  "seed",
  study.seeds.map((v, i) => [i, v]),
);
$("group").onchange = changeGroup;
$("seed").onchange = $("case").onchange = replay;
$("method").onchange = () => {
  table();
  replay();
};
$("angle").oninput = () => show(current);
$("choices").onclick = (e) => {
  const b = e.target.closest("button[data-id]");
  if (b) show(Number(b.dataset.id));
};
$("reveal").onclick = () =>
  show(excess(row(), current) === 0 ? best(row(), method()) : row().best);
$("gain").onclick = () => find(1);
$("loss").onclick = () => find(-1);
changeGroup();
