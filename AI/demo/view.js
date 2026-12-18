function mountStudy(document, { data, pairs }) {
  const $ = (id) => document.getElementById(id);
  const names = (i) => pairs[i].map((j) => "ABCDEF"[j]).join(" + "),
    fmt = (v) => (100 * v).toFixed(5) + "%";
  data.forEach((r, i) =>
    $("case").add(
      new document.defaultView.Option(
        "#" + r.id + " · " + r.plan[0] + "×" + r.plan[1] + " bays",
        i,
      ),
    ),
  );
  $("case").value = 96;
  let active, scene;
  function shortlist(r) {
    return r.order[$("method").value].slice(0, 3);
  }
  function gap(r) {
    return Math.min(...shortlist(r).map((i) => r.y[i])) / Math.min(...r.y) - 1;
  }
  function render() {
    scene = data[+$("case").value];
    const r = scene,
      s = shortlist(r),
      all = r.y.map((v, i) => i).sort((a, b) => r.y[a] - r.y[b]);
    $("layout").textContent =
      r.plan[0] + " × " + r.plan[1] + " bays · " + r.plan[2] + " stories";
    $("gap").textContent =
      gap(r) === 0
        ? "Best layout found"
        : (100 * gap(r)).toFixed(3) + "% above minimum";
    const row = (i, label) =>
      '<button class="row" data-id="' +
      i +
      '"><span>' +
      label +
      "</span><b>" +
      fmt(i < 0 ? r.base : r.y[i]) +
      "</b></button>";
    $("picks").innerHTML = s
      .map((i, j) => row(i, j + 1 + ". " + names(i)))
      .join("");
    $("reference").innerHTML =
      row(-1, "Unbraced") + row(all[0], "Best · " + names(all[0]));
    $("more").innerHTML = all.map((i) => row(i, names(i))).join("");
    document
      .querySelectorAll(".row")
      .forEach((btn) => (btn.onclick = () => draw(+btn.dataset.id)));
    draw(all.find((i) => s.includes(i)));
  }
  function draw(id) {
    active = id;
    $("chosen").textContent = id < 0 ? "Unbraced" : "Bays " + names(id);
    document
      .querySelectorAll(".row")
      .forEach((b) => b.classList.toggle("on", +b.dataset.id === id));
    const a = (+$("angle").value * Math.PI) / 180,
      c = Math.cos(a),
      s = Math.sin(a);
    const pts = scene.nodes.map(([x, y, z]) => [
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
    const lines = (edges, color, w) =>
      edges
        .map(
          ([i, j]) =>
            '<line x1="' +
            xy[i - 1][0] +
            '" y1="' +
            xy[i - 1][1] +
            '" x2="' +
            xy[j - 1][0] +
            '" y2="' +
            xy[j - 1][1] +
            '" stroke="' +
            color +
            '" stroke-width="' +
            w +
            '" stroke-linecap="round"/>',
        )
        .join("");
    document.querySelector("svg").innerHTML =
      lines(scene.edges, "#90aebc", 2) +
      (id < 0
        ? ""
        : pairs[id].map((i) => lines(scene.braces[i], "#62f1c8", 4)).join(""));
  }
  $("angle").oninput = () => draw(active);
  $("case").onchange = $("method").onchange = render;
  function advance(miss) {
    for (let j = 1; j <= data.length; j++) {
      let i = (+$("case").value + j) % data.length;
      if (!miss || gap(data[i]) > 0.01) {
        $("case").value = i;
        render();
        break;
      }
    }
  }
  $("next").onclick = () => advance(false);
  $("fail").onclick = () => advance(true);
  render();

  return { shortlist, gap, draw };
}
if (typeof module !== "undefined") module.exports = mountStudy;
else
  mountStudy(
    document,
    JSON.parse(document.getElementById("study").textContent),
  );
