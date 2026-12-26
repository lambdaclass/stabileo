function mountReview(document, { data, report }) {
  const renderFrame =
    typeof module !== "undefined" ? require("./frame.js") : drawFrame;
  const $ = (id) => document.getElementById(id);
  const peak = (levels) =>
    levels.reduce((a, b) => (a.peak_mm >= b.peak_mm ? a : b));
  const names = (layout) => layout.map((i) => "ABCDEF"[i]).join(" + ");
  const mm = (level) => level.peak_mm.toFixed(3);
  const methods = {
    rolling_motion: "Physics with feedback",
    static_motion: "Initial motion",
    "two_path:motion": "Two paths · physics",
    "two_path:jepa": "Two paths · JEPA",
    "direct:gnn": "Graph network",
    "direct:jepa": "Graph network + JEPA",
    corners: "Corners · supervised",
    corners_jepa: "Corners · JEPA",
    corners_diverse: "Corners · supervised · varied",
    corners_jepa_diverse: "Corners · JEPA · varied",
  };
  if (report.hybrid) methods[report.hybrid] = "Physics + JEPA";
  for (const key of Object.keys(report.scores)) {
    $("method").add(
      new document.defaultView.Option(
        methods[key] + (key === report.selected ? " (default)" : ""),
        key,
      ),
    );
  }
  $("method").value = report.selected;
  data.forEach((r, i) =>
    $("case").add(
      new document.defaultView.Option(
        "#" + r.id + " · " + r.before.length + " stories",
        i,
      ),
    ),
  );
  $("case").value = 0;
  let braced = true,
    story;
  const result = (r) => r.after[$("method").value];
  const changed = (r) => peak(r.before).story !== peak(result(r).stories).story;
  function draw() {
    const r = data[+$("case").value],
      after = result(r);
    const levels = braced ? after.stories : r.before;
    const current = levels[story - 1];
    const layout = braced ? after.layout : [];
    const height = Math.min(...r.nodes.map((p) => p[2]).filter((z) => z > 0));
    renderFrame($, r, layout, height, r.edges[current.column_id - 1]);
    $("caption").textContent =
      (braced ? names(layout) : "No braces") +
      " · Story " +
      story +
      " · Column " +
      current.column_id +
      " · " +
      mm(current) +
      " mm";
    $("toggle").textContent = braced ? "Show original" : "Show braces";
    const start = peak(r.before),
      end = peak(after.stories);
    $("peak").textContent = changed(r)
      ? "The peak shifts from story " +
        start.story +
        " to story " +
        end.story +
        "."
      : "Story " + end.story + " moves most in both frames.";
    const scale = Math.max(start.peak_mm, end.peak_mm);
    const bar = (x) =>
      '<i style="width:' + (100 * x.peak_mm) / scale + '%"></i>';
    $("stories").innerHTML = [...after.stories]
      .reverse()
      .map((level) => {
        const before = r.before[level.story - 1];
        return (
          '<button data-story="' +
          level.story +
          '" aria-pressed="' +
          (level.story === story) +
          '"><b>' +
          mm(before) +
          " → " +
          mm(level) +
          " mm</b>Story " +
          level.story +
          bar(before) +
          bar(level) +
          "</button>"
        );
      })
      .join("");
    document.querySelectorAll("[data-story]").forEach(
      (b) =>
        (b.onclick = () => {
          story = +b.dataset.story;
          draw();
        }),
    );
    $("comparison").textContent =
      "The search chose " +
      names(after.layout) +
      ". " +
      (after.excess === 0
        ? "It matched the best of all 20 layouts."
        : "Its peak movement was " +
          (100 * after.excess).toFixed(2) +
          "% above the best of all 20 (" +
          names(r.best) +
          ").");
  }
  const missed = (r) => result(r).excess > 0.01;
  function reset() {
    const count = Math.round(
      report.scores[$("method").value].within_1pct * report.n,
    );
    $("rate").textContent =
      "Within 1% of the minimum on " +
      count +
      " of " +
      report.n +
      " buildings.";
    $("miss").disabled = count === report.n;
    braced = true;
    story = peak(result(data[+$("case").value]).stories).story;
    $("shift").disabled = !data.some(changed);
    draw();
  }
  $("angle").oninput = draw;
  $("toggle").onclick = () => {
    braced = !braced;
    draw();
  };
  $("method").onchange = $("case").onchange = reset;
  function advance(matches) {
    for (let j = 1; j <= data.length; j++) {
      const i = (+$("case").value + j) % data.length;
      if (matches(data[i])) {
        $("case").value = i;
        reset();
        break;
      }
    }
  }
  $("next").onclick = () => advance(() => true);
  $("shift").onclick = () => advance(changed);
  $("miss").onclick = () => advance(missed);
  reset();
}
if (typeof module !== "undefined") module.exports = mountReview;
else
  mountReview(
    document,
    JSON.parse(document.getElementById("study").textContent),
  );
