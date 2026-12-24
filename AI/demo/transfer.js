const $ = (id) => document.getElementById(id);
const study = JSON.parse($("study").textContent);
const labels = {
  motion: "Motion rule",
  gnn: "Small graph network",
  auxiliary: "Small graph + JEPA",
  scratch: "From scratch",
  response: "Direct response",
  jepa: "Graph JEPA",
  equal_cost: "More pair labels",
  four_labels: "Trained on fours",
  random_probe: "Frozen random",
  response_probe: "Frozen response",
  jepa_probe: "Frozen JEPA",
};
const percent = (x) => (100 * x).toFixed(2) + "%";
const drift = (x) => (100 * x).toFixed(6) + "%";
const points = (x) => (x > 0 ? "+" : "") + (100 * x).toFixed(2);
const originalExplanation = $("explanation").textContent;
function combinations(count, size, prefix = [], start = 0) {
  if (prefix.length === size) return [prefix];
  const out = [];
  for (let i = start; i < count; i++)
    out.push(...combinations(count, size, [...prefix, i], i + 1));
  return out;
}
const two = combinations(6, 2),
  four = combinations(8, 4);
const extended = () => Object.hasOwn(study.width, $("family").value);
const layouts = () => (extended() ? four : two);
const nameOf = (i) =>
  layouts()
    [i].map((j) => "ABCDEFGH"[j])
    .join(" + ");
const data = () =>
  extended() ? study.width[$("family").value] : study.tests[$("family").value];
const outcome = () =>
  extended() ? data().sets.eight_fours : data().budgets[$("budget").value];
const cases = () => (extended() ? outcome().examples : data().frames);
const currentFrame = () => cases()[Number($("cases").value)];
const shortlist = (r, m) =>
  extended() ? r.choices[m] : r.choices[$("budget").value][m];
const graphKey = () => (extended() ? "rank_jepa" : "jepa");
Object.assign(labels, {
  rank_only: "Ranking only",
  rank_response: "Rank + response",
  rank_jepa: "Rank + JEPA",
});
const bestIndex = (r, ids) =>
  ids.reduce((a, b) => (r.drift[b] < r.drift[a] ? b : a));
const delta = (r, i) => r.drift[i] / Math.min(...r.drift) - 1;
const winner = (r, m) => bestIndex(r, shortlist(r, m));

function options(id, values, names, preferred) {
  const last = $(id).value;
  $(id).innerHTML = values
    .map((v, i) => '<option value="' + v + '">' + names[i] + "</option>")
    .join("");
  $(id).value = values.includes(last) ? last : preferred;
}
function compare() {
  const k = $("compare").value;
  const [point, low, high] = outcome().jepa_minus[k];
  $("delta").textContent = points(point) + " pp";
  $("interpret").textContent =
    low > 0
      ? "JEPA hit the target more often in this test."
      : high < 0
        ? labels[k] + " hit the target more often in this test."
        : "This comparison leaves the advantage uncertain.";
  $("gap").textContent =
    "95% paired interval from " +
    points(low) +
    " to " +
    points(high) +
    " percentage points. Resampled by building with the trained models held fixed.";
  $("gain").textContent = "Find a gain vs " + labels[k];
  $("loss").textContent = "Find a loss vs " + labels[k];
  const differences = cases().map((r) => difference(r, k));
  $("gain").disabled = Math.max(...differences) <= 0;
  $("loss").disabled = Math.min(...differences) >= 0;
}
function roof() {
  const studyGroup = study.probes[$("family").value];
  const result = studyGroup.budgets[$("few").value].metrics;
  $("roofScores").innerHTML = ["random", "response", "jepa"]
    .map(
      (k) =>
        "<tr><td>" +
        {
          random: "Random features",
          response: "Direct response",
          jepa: "Graph JEPA",
        }[k] +
        "</td><td>" +
        percent(result[k].within) +
        "</td><td>" +
        result[k].error_mm.toFixed(3) +
        " mm</td></tr>",
    )
    .join("");
  $("roofNote").textContent =
    studyGroup.frames.toLocaleString("en-US") +
    " frames · Averaged across eight disjoint training samples and three seeds. Predicting no change gives " +
    studyGroup.unchanged_mm.toFixed(3) +
    " mm of error. Ranking and motion use separate linear readouts.";
}
function budgetStudy() {
  const experiment = study.acquisition[$("challenge").value];
  const rows = [
    ["full", "All pairs", 128, 15],
    ["seven", "Seven random", 256, 7],
    ["three", "Three random", 512, 3],
    ["cover", "Cover all six bays", 512, 3],
    ["full_response", "All + response", 128, 15],
    ["full_jepa", "All + JEPA", 128, 15],
    ["three_response", "Three + response", 512, 3],
    ["three_jepa", "Three + JEPA", 512, 3],
  ];
  $("policies").innerHTML = rows
    .map(([key, label, n, count]) => {
      const m = experiment.metrics[key];
      return (
        "<tr><td>" +
        label +
        "</td><td>" +
        n +
        "</td><td>" +
        count +
        "</td><td>" +
        percent(m.within) +
        "</td><td>" +
        percent(m.mean_excess) +
        "</td></tr>"
      );
    })
    .join("");
  const [effect, lo, hi] = experiment.paired["three minus full"];
  $("policyNote").textContent =
    "Three random pairs versus all pairs gave " +
    points(effect) +
    " percentage points, with a 95% paired interval from " +
    points(lo) +
    " to " +
    points(hi) +
    ". Covering six bays uses three pairs that share no bays. The last four rows add a training objective on the same edits. No pretraining here. The simulated budgets use subsets of a larger saved dataset.";
}
function wideStudy() {
  const sets = study.width[$("width").value].sets;
  const names = {
    uniform: "Three random layouts",
    motion: "Motion rule",
    rank_only: "Ranking only",
    rank_response: "Rank + response",
    rank_jepa: "Rank + JEPA",
    equal_cost: "Trained on pairs",
  };
  $("widthScores").innerHTML = Object.entries(names)
    .map(
      ([key, label]) =>
        "<tr><td>" +
        label +
        "</td>" +
        ["six_pairs", "eight_pairs", "eight_fours"]
          .map(
            (k) =>
              "<td>" +
              percent(
                key === "uniform"
                  ? sets[k].uniform
                  : sets[k].metrics[key].within,
              ) +
              "</td>",
          )
          .join("") +
        "</tr>",
    )
    .join("");
  const miss = sets.eight_fours.worst.rank_jepa;
  $("widthNote").textContent =
    "The three rankers practiced on single stacks and triples. The pair model learned from 3,584 buildings. For four stacks, the largest miss by Rank + JEPA was " +
    percent(miss.excess) +
    " above the best drift on frame " +
    miss.id +
    ". Random selection shows the exact probability of at least one hit without replacement.";
}
function renderCoverage(id, result) {
  $(id).innerHTML = Object.entries(result.coverage)
    .map(
      ([k, rates]) =>
        "<tr><td>" +
        labels[k] +
        "</td>" +
        [1, 3, 5, 10, 20, 70]
          .map((n) => "<td>" + percent(rates[n]) + "</td>")
          .join("") +
        "</tr>",
    )
    .join("");
}
function mixture() {
  const result = study.mixture.sets.twelve_sixes;
  const keys = [
    ["four_labels", "four_motion", "Two from fours + motion"],
    ["rank_jepa", "jepa_motion", "Two from JEPA + motion"],
    ["four_labels", "both_motion", "Fours + JEPA + motion"],
  ];
  $("mixScores").innerHTML = keys
    .map(([key, method, title]) => {
      const [d, lo, hi] = result.changes[method];
      return (
        "<tr><td>" +
        labels[key] +
        "</td><td>" +
        percent(result.metrics[key].within) +
        "</td><td>" +
        title +
        "</td><td>" +
        percent(result.metrics[method].within) +
        "</td><td>" +
        points(d) +
        " (" +
        points(lo) +
        " to " +
        points(hi) +
        ")</td></tr>"
      );
    })
    .join("");
}
function perimeter() {
  const result = study.perimeter.sets[$("scale").value];
  renderCoverage("scaleScores", result);
  $("scaleNote").textContent =
    "Three random checks would hit the target " +
    percent(result.uniform) +
    " of the time. With three checks, the worst miss by Rank + JEPA had " +
    percent(result.worst.rank_jepa.excess) +
    " more drift than the best layout. This small test is exploratory.";
}
function summary() {
  $("pairControl").hidden = extended();
  $("roofBlock").hidden = extended();
  $("curveBlock").hidden = !extended();
  if (!extended()) roof();
  $("intro").textContent =
    (extended()
      ? "Eight bays, four stacks of X braces, 70 layouts."
      : "Six bays, two stacks of X braces, 15 layouts.") +
    " Each model sees the original frame and its movement, then chooses three layouts for Rust to check. A hit means one of those three has peak story drift within 1% of the best available. Lower drift means less sideways movement between floors.";
  const zero = extended() || $("budget").value === "0";
  labels.equal_cost = extended() ? "Trained on pairs" : "More pair labels";
  labels.scratch = zero ? "Ranking only" : "From scratch";
  labels.response = zero ? "Rank + response" : "Direct response";
  labels.jepa = zero ? "Rank + JEPA" : "Graph JEPA";
  $("explanation").textContent = zero
    ? "All three models learned to compare four single stacks and four triples separately. Two models also practiced predicting the changed response. One predicted signed motion directly, and the other predicted a learned representation using JEPA. None trained on pairs."
    : originalExplanation;

  if (extended())
    $("explanation").textContent =
      "The three rankers trained on six available bays, comparing one stack at a time or three together. One also predicted corner motion, and one predicted a learned representation of the response using JEPA. None trained on four stacks. A separate transformer learned on pairs in the initial runs or on four stacks in the confirmation runs.";
  const result = outcome();
  const keys = Object.keys(result.metrics).filter((k) => !k.endsWith("_probe"));
  if (extended()) renderCoverage("curve", result);
  const rivals = keys.filter((k) => k !== graphKey());
  options(
    "compare",
    rivals,
    rivals.map((k) => labels[k]),
    extended() ? "rank_response" : "response",
  );
  options(
    "method",
    keys,
    keys.map((k) => labels[k]),
    graphKey(),
  );
  $("cohort").textContent =
    (extended() ? data().source.frames : data().n).toLocaleString("en-US") +
    " held-out frames · three training seeds";
  $("bars").innerHTML = keys
    .map((k) => {
      const rate = result.metrics[k].within;
      return (
        '<div class="bar ' +
        (k === graphKey() ? "selected" : "") +
        '"><span>' +
        labels[k] +
        '</span><i><em style="width:' +
        percent(rate) +
        '"></em></i><b>' +
        percent(rate) +
        "</b></div>"
      );
    })
    .join("");
  $("metrics").innerHTML = Object.entries(result.metrics)
    .map(
      ([k, m]) =>
        "<tr><td>" +
        labels[k] +
        "</td>" +
        [m.exact, m.within, m.mean_excess, m.p95_excess]
          .map((v) => "<td>" + percent(v) + "</td>")
          .join("") +
        "</tr>",
    )
    .join("");
  $("cost").textContent = zero
    ? "Exploratory transfer test. All three transformers used the same 55,296 Rust analyses of single stacks, triples and initial frames. No pair labels were available for training."
    : "Graph JEPA and direct response both used 55,296 additional Rust analyses for pretraining. " +
      ($("budget").value === "128"
        ? "The extra-label control spends the same analyses on 3,456 additional buildings with all pairs solved."
        : "Select 128 buildings to see what happens when the same analyses are spent entirely on pair labels.");
  if (extended())
    $("cost").textContent =
      "The three rankers learned on one or three stacks using 55,296 analyses each. " +
      (result.metrics.four_labels
        ? "The fourth model trained directly on four stacks with the same budget. "
        : "The separate pair model used 57,344 analyses. ") +
      "All trained with six available bays. Randomly checking three layouts here would hit the target " +
      percent(result.uniform) +
      " of the time.";
  const frames = cases();
  options(
    "cases",
    frames.map((_, i) => String(i)),
    frames.map(
      (r, i) => "Frame " + r.id + " · " + (i < 3 ? "sequential" : "contrast"),
    ),
    "0",
  );
  $("selection").textContent =
    "Browse " +
    frames.length +
    " illustrations from this split. They include the first three buildings and the largest differences in both directions between JEPA and the other two transformers at each budget. The gain and loss buttons compare drift among these examples. A button is disabled when no such example is available. The rates above use every eligible building.";
  compare();
  showCase();
}

function geometry(r) {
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

let displayed;
function choose(i) {
  const r = currentFrame();
  displayed = i;
  $("browse").value = String(i);
  drawFrame($, geometry(r), layouts()[i], r.height);
  $("current").textContent = "Braced bays " + nameOf(i);
  const gap = delta(r, i);
  $("value").textContent =
    drift(r.drift[i]) +
    " peak drift · " +
    (gap === 0 ? "best of " + layouts().length : percent(gap) + " above best");
  $("choices").innerHTML = shortlist(r, $("method").value)
    .map(
      (k, j) =>
        '<button data-layout="' +
        k +
        '" aria-pressed="' +
        (k === i) +
        '">' +
        (j + 1) +
        ". " +
        nameOf(k) +
        "<span>" +
        drift(r.drift[k]) +
        " drift</span></button>",
    )
    .join("");
  $("reveal").textContent =
    gap === 0
      ? "Return to the shortlist"
      : "Show the best of all " + layouts().length;
  if (gap === 0 && i === winner(r, $("method").value))
    $("reveal").textContent =
      "Best of " + layouts().length + " is already selected";
  $("reveal").disabled = gap === 0 && i === winner(r, $("method").value);
}
function showCase() {
  const r = currentFrame(),
    m = $("method").value;
  const i = winner(r, m);
  const order = layouts()
    .map((_, k) => k)
    .sort((a, b) => r.drift[a] - r.drift[b]);
  options(
    "browse",
    order.map(String),
    order.map(
      (k, rank) => rank + 1 + ". " + nameOf(k) + " · " + drift(r.drift[k]),
    ),
    String(i),
  );
  const [x, y, z] = r.layout;
  $("frameTitle").textContent = x + " × " + y + " bays · " + z + " stories";
  $("hits").textContent =
    delta(r, i) <= 0.01
      ? "Hit. A shortlisted layout is within 1% of the minimum."
      : "Miss. The best of these three is " +
        percent(delta(r, i)) +
        " above the minimum.";
  $("reason").textContent =
    "The list is in model order. Rust picked " +
    nameOf(i) +
    " from these three. The original frame had " +
    drift(r.before) +
    " peak drift.";
  choose(i);
}
function difference(r, k) {
  return delta(r, winner(r, k)) - delta(r, winner(r, graphKey()));
}
function findCase(sign) {
  const scores = cases().map((r) => sign * difference(r, $("compare").value));
  $("cases").value = String(scores.indexOf(Math.max(...scores)));
  $("method").value = graphKey();
  showCase();
}
$("family").onchange = () => {
  $("cases").value = "0";
  summary();
};
$("budget").onchange = summary;
$("compare").onchange = compare;
$("cases").onchange = showCase;
$("method").onchange = showCase;
$("gain").onclick = () => findCase(1);
$("loss").onclick = () => findCase(-1);
$("choices").onclick = (e) => {
  const b = e.target.closest("button[data-layout]");
  if (b) choose(Number(b.dataset.layout));
};
mixture();
$("scale").onchange = perimeter;
perimeter();
$("width").onchange = wideStudy;
wideStudy();
$("few").onchange = roof;
$("challenge").onchange = budgetStudy;
budgetStudy();
$("browse").onchange = () => choose(Number($("browse").value));
$("angle").oninput = () => choose(displayed);
$("reveal").onclick = () => {
  const r = currentFrame();
  choose(
    delta(r, displayed) === 0
      ? winner(r, $("method").value)
      : r.drift.indexOf(Math.min(...r.drift)),
  );
};
summary();
