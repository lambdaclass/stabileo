function mountStudy(document, { data, pairs, planner }) {
  const renderFrame =
    typeof module !== "undefined" ? require("./frame.js") : drawFrame;
  const $ = (id) => document.getElementById(id);
  const letter = (i) => "ABCDEF"[i],
    names = (layout) => layout.map(letter).join(" + ");
  const method = () => $("method").value;
  const trace = (r) => r.traces[method()];
  const shortlist = (r) => r.order[method()].slice(0, 3);
  const gap = (r) =>
    planner
      ? trace(r).paths[trace(r).winner][2].drift / r.minimum - 1
      : Math.min(...shortlist(r).map((i) => r.y[i])) / Math.min(...r.y) - 1;
  const mm = (v) => (1000 * height * v).toFixed(3) + " mm";
  const unbraced = (r) => ({ layout: [], drift: r.base });
  let scene, height, active, steps, options;
  $("intro").textContent = planner
    ? "Start with a bare frame. At each step, add X braces in one more bay, the space between two columns. The planner tries two paths. Follow the path that ends with less sideways movement."
    : "A bay is the space between two columns. We can brace two of the six bays marked A to F. The model picks three layouts. The solver tells us which one moves least.";
  $("mlp").hidden = planner;
  $("method").value = planner ? "jepa" : "gnn";
  data.forEach((r, i) =>
    $("case").add(
      new document.defaultView.Option(
        "#" + r.id + " · " + r.plan[0] + "×" + r.plan[1] + " bays",
        i,
      ),
    ),
  );
  $("case").value = planner ? 0 : 96;
  function render() {
    scene = data[+$("case").value];
    const r = scene;
    height = Math.min(...r.nodes.map((p) => p[2]).filter((z) => z > 0));
    $("layout").textContent =
      r.plan[0] + " × " + r.plan[1] + " bays · " + r.plan[2] + " stories";
    const start = unbraced(r);
    const row = (i, title) =>
      '<button class="row" data-id="' +
      i +
      '"><span>' +
      title +
      "</span><b>" +
      mm(options[i].drift) +
      "</b></button>";
    if (planner) {
      const t = trace(r);
      const best = { layout: r.best, drift: r.minimum };
      options = [start, ...t.paths[t.winner], ...t.paths[1 - t.winner], best];
      steps = [0, 1, 2, 3];
      const path = (i) =>
        row(
          i,
          "Step " + (((i - 1) % 3) + 1) + " · Add " + letter(options[i].add),
        );
      $("section").textContent = "Winning path · three additions";
      $("picks").innerHTML = row(0, "No braces") + [1, 2, 3].map(path).join("");
      $("reference").innerHTML = row(7, "Best of all 20 · " + names(r.best));
      $("summary").textContent = "Compare the second path";
      $("more").innerHTML = [4, 5, 6].map(path).join("");
    } else {
      const order = r.y.map((_, i) => i).sort((a, b) => r.y[a] - r.y[b]);
      options = [
        start,
        ...r.y.map((drift, i) => ({ layout: pairs[i], drift })),
      ];
      const picks = shortlist(r);
      const win = order.find((i) => picks.includes(i));
      steps = [0, 1 + win];
      $("section").textContent = "Three suggestions · solver results";
      $("picks").innerHTML =
        row(0, "No braces") +
        picks
          .map((i) => row(1 + i, (i === win ? "✓ " : "") + names(pairs[i])))
          .join("");
      $("reference").innerHTML = row(
        1 + order[0],
        "Best of all 15 · " + names(pairs[order[0]]),
      );
      $("summary").textContent = "Compare all 15 layouts";
      $("more").innerHTML = order
        .map((i) => row(1 + i, names(pairs[i])))
        .join("");
    }
    $("gap").textContent =
      gap(r) === 0
        ? "The search found the lowest movement."
        : "The search ended " +
          (100 * gap(r)).toFixed(2) +
          "% above the minimum.";
    document
      .querySelectorAll(".row")
      .forEach((btn) => (btn.onclick = () => draw(+btn.dataset.id)));
    draw(0);
  }
  function draw(id) {
    active = id;
    const { layout, drift } = options[id],
      r = scene;
    const labels = names(layout);
    $("chosen").textContent = id ? "Braced · " + labels : "No braces yet";
    $("metric").textContent = id
      ? Math.abs(100 * (1 - drift / r.base)).toFixed(1) +
        "% " +
        (drift > r.base ? "more" : "less") +
        " movement"
      : mm(r.base) + " before bracing";
    const bar = (label, val, cls) =>
      "<div>" +
      label +
      "<span>" +
      mm(val) +
      '</span></div><div class="bar ' +
      cls +
      '" style="width:' +
      (100 * val) / Math.max(r.base, drift) +
      '%"></div>';
    $("meters").innerHTML =
      bar("No braces", r.base, "") + (id ? bar(labels, drift, "active") : "");
    const next = steps[steps.indexOf(id) + 1] || 0;
    $("step").textContent = next
      ? planner
        ? "Add braces in bay " + letter(options[next].add) + " →"
        : "Show best suggestion →"
      : "Start over";
    $("step").onclick = () => draw(next);
    $("info").textContent = !id
      ? "The gray frame is the starting design. Use the button above to add braces."
      : planner && id >= 1 && id <= 6
        ? "The solver rechecks the whole frame after each edit. Compare the two paths after all three additions."
        : "The green braces connect adjacent columns. Compare these rows to see what the solver found.";
    document
      .querySelectorAll(".row")
      .forEach((b) => b.classList.toggle("on", +b.dataset.id === id));
    renderFrame($, r, layout, height);
  }
  $("angle").oninput = () => draw(active);
  $("case").onchange = $("method").onchange = render;
  function advance(miss) {
    for (let j = 1; j <= data.length; j++) {
      const i = (+$("case").value + j) % data.length;
      if (!miss || gap(data[i]) > 0.01) {
        $("case").value = i;
        render();
        if (miss) {
          draw(steps.at(-1));
          $("details").open = true;
        }
        break;
      }
    }
  }
  $("next").onclick = () => advance(false);
  $("fail").onclick = () => advance(true);
  render();
  return { gap, draw, shortlist };
}
if (typeof module !== "undefined") module.exports = mountStudy;
else
  mountStudy(
    document,
    JSON.parse(document.getElementById("study").textContent),
  );
