const el = (id) => document.getElementById(id);
const data = JSON.parse(el("data").textContent);
const { loose, joint, states, baseline } = data;
const [brace, beam, a, b] = data.gaps;
const names = ["Brace", "Beam", "Removed brace", "Removed brace"];
el("focus").innerHTML = data.gaps
  .map(
    ({ id }, i) =>
      '<option value="' + i + '">' + names[i] + " " + id + "</option>",
  )
  .join("");
el("joinLabel").textContent =
  "Connect brace " + brace.id + " to joint " + joint;
el("restoreLabel").textContent =
  "Restore the original connection on beam " + beam.id;
const movement = (r) => r.peakMm.toFixed(4) + " mm";
const moment = (r) => r.moment.toFixed(3) + " kN·m";

function schematic(joined) {
  const end = joined ? 238 : 142;
  return (
    '<path d="M238 12V102M180 49H362" fill="none" stroke="#386273" stroke-width="7"/>' +
    '<path d="M18 99L' +
    end +
    ' 49" stroke="#bf621d" stroke-width="6"/>' +
    '<circle cx="238" cy="49" r="8" fill="#196458"/>' +
    '<text x="259" y="30" font-size="15" fill="#134757">Joint ' +
    joint +
    "</text>" +
    (joined
      ? '<text x="42" y="30" fill="#196458">Shared joint</text>'
      : '<circle cx="' +
        end +
        '" cy="49" r="8" stroke="#bf621d" stroke-width="3" fill="#eef4f3"/>' +
        '<text x="69" y="29" font-size="15" fill="#813706">Joint ' +
        loose +
        "</text>") +
    '<text x="264" y="86" font-size="14" fill="#134757">Frame</text>' +
    '<text x="103" y="103" font-size="14" fill="#813706">Brace ' +
    brace.id +
    "</text>"
  );
}

function update() {
  const joined = el("join").checked,
    restored = el("restore").checked;
  const index = Number(joined) + 2 * Number(restored);
  const state = states[index],
    result = state.result;
  const findings = el("note").checked ? state.logged : state.unlogged;
  const id = Number(el("focus").value);
  const replaced = ([i, j, ...rest]) => [
    i,
    joined && j === loose ? joint : j,
    ...rest,
  ];
  const gaps = data.gaps.map((g) => ({ ...g, ends: replaced(g.ends) }));
  const row = { ...data, gaps, braces: data.braces.map(replaced) };
  el("frame").innerHTML = drawReview(
    row,
    id,
    Number(el("angle").value),
    el("whole").checked,
    null,
  );
  el("caption").textContent =
    "Story " +
    gaps[id].story +
    " · The dashed amber line " +
    (id > 1
      ? "marks the former position of removed brace " + gaps[id].id + "."
      : id === 1
        ? "marks beam " +
          beam.id +
          ". Its local y end rotation is " +
          (restored ? "shared with the joint." : "released.")
        : "marks brace " +
          brace.id +
          ". Its upper end now uses joint " +
          gaps[0].ends[1] +
          ".");
  el("connection").innerHTML = schematic(joined);
  el("detail").textContent = joined
    ? "The brace and frame share one joint. No point moved."
    : "Joints " +
      loose +
      " and " +
      joint +
      " occupy the same coordinates. Only the schematic separates them. The brace cannot transfer its force to the frame at this end.";
  el("intent").textContent =
    "Braces " +
    a.id +
    " and " +
    b.id +
    (findings.includes("approved_removal")
      ? " were removed as approved. The opening still needs analysis."
      : " are missing. Was the opening intentional?");
  el("outcome").setAttribute("data-solved", String(!result.mechanism));
  el("outcome").textContent = result.mechanism
    ? "No unique solution. Joint " +
      result.mechanism +
      " can move freely. Try connecting the brace."
    : "Rust solved this version. Peak horizontal movement is " +
      movement(result) +
      " at joint " +
      result.joint +
      ". Beam " +
      beam.id +
      " ends with My = " +
      moment(result) +
      ".";
  el("results").innerHTML = [baseline, ...states.map((s) => s.result)]
    .map((r, i) => {
      const before = i === 0,
        n = i - 1;
      return (
        '<tr aria-current="' +
        (n === index) +
        '"><th>' +
        [
          "Original",
          "As received",
          "Reconnect brace",
          "Restore beam only",
          "Both edits",
        ][i] +
        "</th><td>" +
        (before || n % 2 ? "Joined" : "Split") +
        "</td><td>" +
        (before || n >= 2 ? "Original" : "Released") +
        "</td><td>" +
        (r.mechanism ? "Mechanism" : movement(r)) +
        "</td><td>" +
        (r.mechanism ? "—" : moment(r)) +
        "</td></tr>"
      );
    })
    .join("");
}
el("interpretation").textContent =
  "The end release changes the local y bending moment on beam " +
  beam.id +
  " from " +
  moment(states[3].result) +
  " to zero. The change in peak movement is under 0.001 mm. A global movement check alone could miss the change at this connection.";
const flags = new Set(
  [baseline, ...states.map((s) => s.result)].flatMap((r) => r.warnings || []),
);
el("warnings").textContent =
  "Synthetic linear comparison under one load case. Solver warnings include " +
  [...flags].join(", ") +
  ". An accepted opening records intent only. Stability, connection details and design checks remain open.";
for (const id of ["whole", "focus", "note", "join", "restore"])
  el(id).onchange = update;
el("angle").oninput = update;
update();

function compareReports() {
  const digits = Number(el("digits").value);
  const sample = Number(el("sample").value) - 1;
  const show = (v) => v.toFixed(digits);
  const same = data.samples.map(
    (x) => show(x.originalMm) === show(x.releasedMm),
  );
  el("pair").textContent = String(sample + 1);
  el("summary").textContent =
    same.filter(Boolean).length +
    " of " +
    same.length +
    " pairs have identical rounded peak movements. The beam-end moment changes in " +
    data.samples.filter((x) => Math.abs(x.originalMoment) > 1e-7).length +
    " pairs.";
  el("cells").innerHTML = same
    .map(
      (matches, j) =>
        '<span class="' +
        (matches ? "same" : "different") +
        (sample === j ? " selected" : "") +
        '">' +
        (matches ? "=" : "≠") +
        "</span>",
    )
    .join("");
  const r = data.samples[sample];
  el("value").textContent =
    "Frame " +
    r.seed +
    " · The two reported peaks are " +
    show(r.originalMm) +
    " and " +
    show(r.releasedMm) +
    " mm. Releasing beam " +
    r.beam +
    " changes its local y end moment from " +
    r.originalMoment.toFixed(5) +
    " to zero.";
}
el("sample").oninput = compareReports;
el("digits").onchange = compareReports;
compareReports();
