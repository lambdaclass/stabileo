const byId = (id) => document.getElementById(id);
const archive = JSON.parse(byId("study").textContent);
const policies = {
  separation: "Separate likely answers",
  variance: "Largest variance",
  pattern: "Pattern model",
  response: "Supervised model",
  jepa: "JEPA model",
  roof_jepa: "Roof + JEPA",
  roof: "Fixed roof corners",
  random: "Random joints",
};
const options = (items) =>
  Object.entries(items)
    .map(([v, label]) => '<option value="' + v + '">' + label + "</option>")
    .join("");
byId("frame").innerHTML = options(archive.frames.map((x) => x.id));
byId("method").innerHTML = options(policies);
byId("frame").value = "1";
byId("method").value = "response";
let n = 0,
  revealed = false;
function update() {
  const row = archive.frames[Number(byId("frame").value)],
    method = byId("method").value;
  const scenario = byId("condition").value,
    restored = Number(byId("truth").value);
  const path = row.paths[method][scenario][restored],
    actual = restored ? row.truth : null;
  const [node, pick, xyz] = path[n];
  const sensors = path.slice(0, n + 1).map(([v], j) => [v, String(j + 1)]);
  byId("diagram").innerHTML = drawReview(
    row,
    pick,
    Number(byId("angle").value),
    true,
    revealed ? actual : null,
    sensors,
  );
  byId("step").textContent = "Reading " + (n + 1) + " of 4";
  byId("where").textContent = "Measure joint " + node;
  byId("status").textContent = xyz
    .map((d, k) => "XYZ"[k] + " " + d.toFixed(3) + " mm")
    .join("  ·  ");
  const member = (k) =>
    row.gaps[k].kind + " between joints " + row.gaps[k].ends.join(" and ");
  byId("guess").textContent =
    pick === null
      ? "The evidence is too weak or inconsistent to suggest a member."
      : "The policy suggests the " + member(pick) + ".";
  byId("previous").disabled = n === 0;
  byId("next").disabled = n === 3;
  byId("reveal").textContent = revealed
    ? "Hide the answer"
    : "Reveal the answer";
  const verdict =
    pick === actual
      ? actual === null
        ? "Correctly withheld."
        : "Correct suggestion."
      : pick === null
        ? "The policy abstained."
        : actual === null
          ? "False alarm."
          : "Wrong suggestion.";
  byId("answer").textContent = revealed
    ? (actual === null
        ? "The reference has no additional member. "
        : "The reference contains the " + member(actual) + ". ") + verdict
    : "";
  byId("heading").textContent =
    "What happens after " + (n + 1) + (n === 0 ? " reading?" : " readings?");
  byId("sample").textContent =
    archive.buildings.toLocaleString("en-US") +
    " frames, eight noise draws per frame. The first three columns use restored frames. False alarms use the same frames unchanged.";
  const pct = (v) => ((v * 100) / archive.trials).toFixed(1) + "%";
  byId("metrics").innerHTML = Object.entries(policies)
    .map(([key, title]) => {
      const r = archive.totals[key][scenario];
      return (
        '<tr class="' +
        (method === key ? "highlight" : "") +
        '"><th>' +
        title +
        "</th>" +
        ["correct", "wrong", "abstained", "false_alarm"]
          .map((k) => "<td>" + pct(r[k][n]) + "</td>")
          .join("") +
        "</tr>"
      );
    })
    .join("");
}
byId("previous").onclick = () => {
  n = Math.max(0, n - 1);
  update();
};
byId("next").onclick = () => {
  n = Math.min(3, n + 1);
  update();
};
byId("reveal").onclick = () => {
  revealed = !revealed;
  update();
};
byId("angle").oninput = update;
for (const id of ["frame", "method", "truth", "condition"])
  byId(id).onchange = () => {
    revealed = false;
    update();
  };
update();

function confirmResults() {
  const study = archive.confirmation;
  const scenario = byId("challenge").value;
  const names = {
    response: "Supervised",
    adjusted_response: "Supervised + three extra solves",
    scaled_response: "Supervised + scaling and extra solves",
    scaled_jepa: "JEPA + scaling and extra solves",
    three_response: "Supervised shortlist + extra solves",
  };
  const pct = (count) =>
    ((count * 100) / study.trials_per_condition).toFixed(2) + "%";
  const falseAlarm = (name) => pct(study.counts[name][scenario].false_alarm[1]);
  byId("finding").textContent =
    "With the supervised model the false alarm rate is " +
    falseAlarm("response") +
    ". With three extra solves it is " +
    falseAlarm("adjusted_response") +
    ". Scaling the site score as well gives " +
    falseAlarm("scaled_response") +
    ".";
  byId("confirmation").innerHTML = Object.entries(names)
    .map(([key, name]) => {
      const row = study.counts[key][scenario],
        solves = study.mean_forecasts[study.methods.indexOf(key)];
      return (
        "<tr><th>" +
        name +
        "</th><td>" +
        solves.toFixed(1) +
        "</td>" +
        ["correct", "wrong", "abstained", "false_alarm"]
          .map((k) => "<td>" + pct(row[k][1]) + "</td>")
          .join("") +
        "</tr>"
      );
    })
    .join("");
  byId("sampleSize").textContent =
    study.frames.toLocaleString("en-US") +
    " retained frames. The linearity screen excluded " +
    study.excluded.length +
    ". Each rate uses eight noise draws per frame. Correct, wrong and withheld use restored references. False alarms use unchanged controls.";
}
function stoppingResults() {
  const { frames, trials_per_condition: total, results } = archive.stopping;
  const scenario = byId("challenge").value;
  const methods = results[byId("stopModel").value].counts;
  const rows = [
    ["Fourth reading only", methods.fourth[scenario]],
    ["First suggestion", methods.first[scenario]],
    [
      "First suggestion, calibrated across four readings",
      methods.calibrated_first[scenario],
    ],
  ];
  const pct = (count) => ((100 * count) / total).toFixed(2) + "%";
  byId("stopFinding").textContent =
    "On unchanged frames, stopping at the first suggestion gives " +
    pct(rows[1][1].false_alarm) +
    " false alarms. Calibrating across four readings gives " +
    pct(rows[2][1].false_alarm) +
    ".";
  byId("decisions").innerHTML = rows
    .map(
      ([name, r]) =>
        "<tr><th>" +
        name +
        "</th>" +
        ["correct", "wrong", "withheld", "false_alarm"]
          .map((k) => "<td>" + pct(r[k]) + "</td>")
          .join("") +
        ["changed_readings", "unchanged_readings"]
          .map((k) => "<td>" + (r[k] / total).toFixed(2) + "</td>")
          .join("") +
        "</tr>",
    )
    .join("");
  byId("stopSample").textContent =
    frames.toLocaleString("en-US") +
    " retained frames. Each rate uses " +
    total.toLocaleString("en-US") +
    " trials. Reading counts are means. A wrong first decision stays wrong even if a later reading could correct it. All three rules pay the same solver cost up front.";
}
byId("challenge").onchange = () => {
  confirmResults();
  stoppingResults();
};
byId("stopModel").onchange = stoppingResults;
byId("challenge").onchange();
