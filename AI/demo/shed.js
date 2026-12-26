const el = (id) => document.getElementById(id);
const study = JSON.parse(el("data").textContent);
let selection = 1;
const fixed = (v, n = 1) =>
  Math.abs(v) < 0.5 * 10 ** -n ? (0).toFixed(n) : v.toFixed(n);
const kg = (v) =>
  v.toLocaleString("en-US", { maximumFractionDigits: 1 }) + " kg";
const label = (k) =>
  k >= 30
    ? "Vertical " + (k - 29)
    : ["Top", "Bottom", "Diagonal"][k % 3] + " " + (1 + Math.floor(k / 3));
const color = (f) =>
  Math.abs(f) < 1e-5 ? "#91a2a9" : f < 0 ? "#ae501d" : "#17669c";

function section(nodes, bars, load, cut, left) {
  const keep = (i) => nodes[i][0] < cut === left;
  const crosses = [];
  const total = [0, 0, 0];
  let external = 0,
    moment = 0;
  for (const [i, [x]] of nodes.entries()) {
    if (!keep(i)) continue;
    const f =
      load.loads[i] +
      (i === 0 ? load.reactions[0] : i === 10 ? load.reactions[1] : 0);
    external += f;
    moment += (x - cut) * f;
  }
  total[1] = external;
  total[2] = moment;
  for (const [k, pair] of bars.entries()) {
    let [i, j] = pair;
    if (keep(i) === keep(j)) continue;
    if (!keep(i)) [i, j] = [j, i];
    const [x, z] = nodes[i],
      dx = nodes[j][0] - x,
      dz = nodes[j][1] - z;
    const n = load.axial[k],
      scale = n / Math.hypot(dx, dz);
    const vals = [dx * scale, dz * scale, ((x - cut) * dz - z * dx) * scale];
    vals.forEach((v, a) => (total[a] += v));
    crosses.push({ k, n, vals });
  }
  return { crosses, total, external, moment };
}

function draw(nodes, design, load, cut, left, member) {
  const x = (v) => 66 + 27.6 * v,
    y = (v) => 219 - 27.6 * v;
  const X = (i) => x(nodes[i][0]),
    Y = (i) => y(nodes[i][1]);
  let svg = "";
  function line(a, b, c, d, stroke, width, extra = "") {
    svg +=
      '<line x1="' +
      a +
      '" y1="' +
      b +
      '" x2="' +
      c +
      '" y2="' +
      d +
      '" stroke="' +
      stroke +
      '" stroke-width="' +
      width +
      '" ' +
      extra +
      "/>";
  }
  function text(a, b, content, fill = "#193c49") {
    svg +=
      '<text x="' +
      a +
      '" y="' +
      b +
      '" fill="' +
      fill +
      '" text-anchor="middle" font-size="15">' +
      content +
      "</text>";
  }
  const limit = x(cut),
    free = el("view").value === "free";
  el("legend").textContent = free
    ? "Colored arrows show cut forces in kN. Gray arrows show roof loads. Weight is included in the table."
    : "Arrows show roof load direction before self-weight";
  svg +=
    '<rect x="' +
    (left ? 0 : limit) +
    '" width="' +
    (left ? limit : 960 - limit) +
    '" height="306" fill="#f0f6f3"/>';
  if (free) {
    svg +=
      '<defs><clipPath id="body"><rect x="' +
      (left ? 0 : limit) +
      '" width="' +
      (left ? limit : 960 - limit) +
      '" height="306"/></clipPath></defs><g clip-path="url(#body)">';
  }
  if (!free && nodes[5][1] > 0) {
    svg +=
      '<rect x="' +
      X(4) +
      '" y="' +
      Y(5) +
      '" width="' +
      (X(6) - X(4)) +
      '" height="' +
      (219 - Y(5)) +
      '" fill="#a5e7d4"/>';
    text(X(5), 245, "+" + nodes[5][1] + " m");
  }
  line(32, 219, 928, 219, "#b9c6c5", 1);
  for (const [k, [i, j]] of design.bars.entries()) {
    const f = load.axial[k];
    const w = 1.8 + Math.min(5, Math.abs(f) / 65);
    if (!free && k === member)
      line(X(i), Y(i), X(j), Y(j), "#102d3b", w + 6, 'stroke-dasharray="5 4"');
    line(X(i), Y(i), X(j), Y(j), color(f), w);
  }
  for (let i = 0; i < nodes.length; i++) {
    svg += '<circle cx="' + X(i) + '" cy="' + Y(i) + '" r="4" fill="#102d3b"/>';
    if (i >= 11) {
      const sign = load.loads[i] > 0 ? -1 : 1;
      const tip = Y(i) - (sign === 1 ? 10 : 38);
      line(X(i), tip - 26 * sign, X(i), tip, "#324c5b", 2);
      for (const d of [-5, 5])
        line(X(i) + d, tip - 7 * sign, X(i), tip, "#324c5b", 2);
    }
  }
  for (const [j, i] of [0, 10].entries()) {
    svg +=
      '<path d="M ' +
      X(i) +
      ' 222 l -10 14 h 20 z" stroke="#102d3b" fill="white" stroke-width="2"/>';
    if (j) line(X(i) - 12, 241, X(i) + 12, 241, "#102d3b", 2);
    const r = load.reactions[j];
    text(X(i), 270, (r > 0 ? "↑ " : "↓ ") + fixed(Math.abs(r)) + " kN");
  }
  if (free) svg += "</g>";
  line(limit, 16, limit, 260, "#197467", 2, 'stroke-dasharray="7 5"');
  text(limit, 286, "Cut " + (cut / 3 + 0.5), "#17655d");
  if (free) {
    for (const { k, n } of section(nodes, design.bars, load, cut, left)
      .crosses) {
      let [i, j] = design.bars[k];
      if (X(i) < limit !== left) [i, j] = [j, i];
      const mid = (Y(i) + Y(j)) / 2;
      const angle = (Math.atan2(Y(j) - Y(i), X(j) - X(i)) * 180) / Math.PI;
      const span = k % 3 === 2 ? 24 : 40;
      const tip = n > 0 ? span : 0,
        tail = span - tip,
        head = tip - Math.sign(n) * 9;
      svg +=
        '<g data-bar="' +
        k +
        '" transform="translate(' +
        limit +
        " " +
        mid +
        ") rotate(" +
        angle +
        ')">';
      if (Math.abs(n) > 1e-5) {
        line(tail, 0, tip, 0, color(n), 3.5);
        svg +=
          '<path fill="' +
          color(n) +
          '" d="M ' +
          tip +
          " 0 L " +
          head +
          " -6 L " +
          head +
          ' 6 Z"/>';
      }
      svg += "</g>";
      text(limit + (left ? 1 : -1) * 72, mid + 4, fixed(n), color(n));
    }
  }
  el("plot").innerHTML = svg;
}

function render(reset = false) {
  const i = Number(el("lift").value),
    row = study.results[i];
  const level = Number(el("level").value);
  const required = row.levels[level];
  const options = required.indices.map((k) => required.options[k]);
  const d = options[selection],
    load = d.cases[Number(el("load").value)];
  const minimum = (r, index) => {
    const t = r.levels[index];
    return t.options[t.indices[1]].mass;
  };
  const mass = options[1].mass,
    single = options[3].mass,
    extra = mass - minimum(study.results[0], level),
    increase = mass - minimum(row, 0);
  el("scale").textContent = required.percent + "%";
  el("story").textContent =
    required.count.toLocaleString("en-US") +
    " of " +
    study.total.toLocaleString("en-US") +
    " designs pass both filters at every required load. The lightest weighs " +
    kg(mass) +
    "." +
    (level
      ? " Requiring higher loads adds " + kg(increase) + " at this opening."
      : "") +
    (i
      ? " This minimum is " +
        kg(Math.abs(extra)) +
        (extra < 0 ? " lighter" : " heavier") +
        " than the flat design at the same loads."
      : " Raise the centre to compare.") +
    (level
      ? " With more area sizes the flat design becomes the lightest. See the size comparison below."
      : "");
  const rows = study.refinement.map((run) =>
    run.results.filter((r) => r.percent === required.percent),
  );
  el("grid").innerHTML = rows
    .map(
      (r, k) =>
        "<tr><th>" +
        study.refinement[k].sizes_mm2.length +
        "</th>" +
        r
          .map(
            (item, j) =>
              "<td>" +
              (j === i ? "<b>" : "") +
              kg(item.kg) +
              (j === i ? "</b>" : "") +
              "</td>",
          )
          .join("") +
        "</tr>",
    )
    .join("");
  el("gridNote").textContent = level
    ? "The 0.75 m lift saves " +
      kg(rows[0][0].kg - rows[0][1].kg) +
      " with six sizes but costs " +
      kg(rows[1][1].kg - rows[1][0].kg) +
      " more with eleven. The choice of sizes reverses the ranking."
    : "At the original loads, the flat design is lightest in all three catalogues.";
  options.forEach((o, j) => {
    el("design" + j).setAttribute("aria-pressed", String(j === selection));
    el("mass" + j).textContent = kg(o.mass);
    el("info" + j).textContent =
      "Layout " +
      o.mask +
      " · " +
      new Set(o.sizes).size +
      " size" +
      (new Set(o.sizes).size > 1 ? "s" : "");
  });
  const premium = d.mass - mass;
  el("choice").textContent =
    (premium
      ? "This rule adds " + kg(premium) + ". "
      : "This option matches the minimum. ") +
    "Areas in mm² are " +
    d.sizes[0] +
    " for the top, " +
    d.sizes[1] +
    " for the bottom and " +
    d.sizes[2] +
    " for webs.";
  const { stress, movement } = required.excluded[selection];
  el("excluded").textContent =
    "There are " +
    (stress + movement).toLocaleString("en-US") +
    " lighter designs under this rule. " +
    (movement
      ? stress.toLocaleString("en-US") +
        " exceed the stress limit. The remaining " +
        movement.toLocaleString("en-US") +
        " meet that limit but exceed the movement limit."
      : "All exceed the stress limit.") +
    " This covers only the six area sizes and 32 layouts in this catalogue.";
  const mid = load.uz[16];
  const gain = load.edits.map((v) => Math.abs(mid) - Math.abs(mid + v));
  const best = gain.indexOf(Math.max(...gain));
  if (reset) {
    el("member").innerHTML = gain
      .map(
        (_, k) =>
          '<option value="' +
          k +
          '">' +
          label(k) +
          (k === best ? " · best replay" : "") +
          "</option>",
      )
      .join("");
    el("member").value = String(best);
  }
  const member = Number(el("member").value),
    cut = (Number(el("cut").value) - 0.5) * 3,
    left = el("side").value === "left";
  el("panel").textContent = el("cut").value;
  draw(row.nodes, d, load, cut, left, member);
  const s = section(row.nodes, d.bars, load, cut, left);
  const cells = (xs) => xs.map((v) => "<td>" + fixed(v, 2) + "</td>").join("");
  el("forces").innerHTML =
    s.crosses
      .map(
        ({ k, n, vals }) =>
          "<tr><th>" + label(k) + "</th>" + cells([n, ...vals]) + "</tr>",
      )
      .join("") +
    "<tr><th>Loads + supports</th><td>—</td>" +
    cells([0, s.external, s.moment]) +
    "</tr>";
  el("balance").textContent =
    "Residuals including weight are " +
    fixed(s.total[0], 5) +
    " kN right, " +
    fixed(s.total[1], 5) +
    " kN up and " +
    fixed(s.total[2], 5) +
    " kN·m.";
  el("response").textContent =
    "The roof centre starts at " +
    fixed(mid, 3) +
    " mm. Adding 1 kg here predicts a change of " +
    fixed(load.gradient[member], 4) +
    " mm. Rust gives " +
    fixed(load.edits[member], 4) +
    " mm, for a new position of " +
    fixed(mid + load.edits[member], 3) +
    " mm.";
  el("challenge").innerHTML = d.scenarios
    .map(
      ({ passes, metrics: m }, j) =>
        "<tr><th>" +
        row.levels[j].percent +
        "%</th><td>" +
        (j <= level ? "Yes" : "No") +
        "</td>" +
        cells([Math.max(m[0], m[2]), Math.max(m[1], m[3])]) +
        '<td class="' +
        (passes ? "good" : "warn") +
        '">' +
        (passes ? "Pass" : "Fail") +
        "</td></tr>",
    )
    .join("");
  el("limit").textContent =
    "Limits are " +
    study.stress +
    " MPa and " +
    study.travel +
    " mm. The filters use unrounded values.";
  const cap = Number(el("budget").value);
  el("cap").textContent = kg(cap);
  el("conflict").textContent =
    cap >= single
      ? "Yes. Layout " +
        options[3].mask +
        " uses one size and weighs " +
        kg(single) +
        "."
      : cap < mass
        ? "Even allowing all sizes, the lightest passing design is " +
          kg(mass) +
          ". The mass cap alone rules out every design in this catalogue."
        : "The two requirements conflict in this catalogue. Dropping the size rule allows layout " +
          options[1].mask +
          " at " +
          kg(mass) +
          ". Dropping the mass cap allows one size at " +
          kg(single) +
          ".";
}
for (let j = 0; j < 4; j++)
  el("design" + j).onclick = () => {
    selection = j;
    render(true);
  };
for (const id of ["lift", "level", "load"])
  el(id).onchange = () => render(true);
for (const id of ["side", "member", "view"]) el(id).onchange = () => render();
for (const id of ["cut", "budget"]) el(id).oninput = () => render();
render(true);

function benchmark() {
  const group = el("spanGroup").value,
    index = Number(el("trials").value);
  const set = study.search[group];
  const row = (name, cells) =>
    "<tr><th>" +
    name +
    "</th>" +
    cells.map((v) => "<td>" + v + "</td>").join("") +
    "</tr>";
  const checks = study.search.additional_checks[index];
  el("shortlistNote").textContent =
    set.with_pass +
    " of " +
    set.briefs +
    " briefs have a passing design. Counts below use those " +
    set.with_pass +
    " briefs. The starting design passes on " +
    set.start_pass +
    ". Checking it and each alternative takes " +
    2 * (checks + 1) +
    " load cases per brief.";
  el("shortlist").innerHTML = Object.entries({
    conventional: "Conventional layout only",
    no_weight: "Equilibrium ignoring weight for selection",
    direct: "Supervised",
    jepa: "Supervised with JEPA",
    statics: "Equilibrium including weight",
  })
    .map(([key, label]) => row(label, set.counts[key][index]))
    .join("");
  const sample =
    study.confirmation.groups[group === "test" ? "regular" : "long"];
  el("samplingNote").textContent =
    sample.eligible +
    " of " +
    sample.briefs +
    " fresh briefs in this span range have a passing design. Each percentage uses those " +
    sample.eligible +
    " briefs.";
  el("sampling").innerHTML = Object.entries({
    random_jepa: "Random · JEPA",
    coverage_jepa: "Coverage · JEPA",
    coverage_direct: "Coverage · supervised",
  })
    .map(([key, label]) => {
      const counts = sample.counts[key];
      const rates = [0, 1, 2].map(
        (i) =>
          (
            (counts.reduce((sum, r) => sum + r[i], 0) * 100) /
            (sample.eligible * counts.length)
          ).toFixed(2) + "%",
      );
      return row(label, rates);
    })
    .join("");
}
el("spanGroup").onchange = benchmark;
el("trials").onchange = benchmark;
benchmark();
