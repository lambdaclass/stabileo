function mountStudy(document, { data, pairs, planner }) {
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
    const a = (+$("angle").value * Math.PI) / 180,
      c = Math.cos(a),
      s = Math.sin(a);
    const pts = r.nodes.map(([x, y, z]) => [
      x * c - y * s,
      (x * s + y * c) * 0.43 - z * 0.91,
    ]);
    const bounds = [0, 1].map((i) => {
      const vs = pts.map((p) => p[i]);
      return [Math.min(...vs), Math.max(...vs)];
    });
    const k = Math.min(
      ...bounds.map(([lo, hi], i) => (i ? 320 : 420) / (hi - lo)),
    );
    const xy = pts.map((p) =>
      p.map(
        (v, i) => (i ? 200 : 250) + k * (v - (bounds[i][0] + bounds[i][1]) / 2),
      ),
    );
    const line = ([x, y], [u, v], color, w) =>
      '<line x1="' +
      x +
      '" y1="' +
      y +
      '" x2="' +
      u +
      '" y2="' +
      v +
      '" stroke="' +
      color +
      '" stroke-width="' +
      w +
      '" stroke-linecap="round"/>';
    const lines = (edges, color, w) =>
      edges.map(([i, j]) => line(xy[i - 1], xy[j - 1], color, w)).join("");
    $("frame").innerHTML =
      lines(r.edges, "#90aebc", 2) +
      layout.map((i) => lines(r.braces[i], "#62f1c8", 4)).join("");
    const extent = [0, 1].map((i) => Math.max(...r.nodes.map((p) => p[i])));
    const zoom = Math.min(144 / extent[0], 98 / extent[1]);
    const plan = (idx) =>
      r.nodes[idx - 1]
        .slice(0, 2)
        .map(
          (x, i) => (i ? 75 : 100) + (x - extent[i] / 2) * zoom * (i ? -1 : 1),
        );
    $("map").innerHTML =
      r.edges
        .filter(
          ([i, j]) =>
            r.nodes[i - 1][2] === height && r.nodes[j - 1][2] === height,
        )
        .map(([i, j]) => line(plan(i), plan(j), "#90aebc", 1.5))
        .join("") +
      r.braces
        .map((edges, i) => {
          const [a, b] = edges[0].map(plan),
            selected = layout.includes(i);
          let x = (a[0] + b[0]) / 2,
            y = (a[1] + b[1]) / 2;
          if (a[1] === b[1]) y += y > 75 ? 15 : -15;
          else x += x > 100 ? 15 : -15;
          const color = selected ? "#62f1c8" : "#d9edef";
          return (
            line(a, b, color, selected ? 6 : 2) +
            '<text x="' +
            x +
            '" y="' +
            (y + 4) +
            '" fill="' +
            color +
            '" font-size="13" text-anchor="middle" font-weight="bold">' +
            letter(i) +
            "</text>"
          );
        })
        .join("");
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
