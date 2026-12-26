// Replay controls against the generated data without requiring a browser.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const mountStudy = require("./view.js");
const html = fs.readFileSync("demo.html", "utf8");
const study = JSON.parse(
  html.match(
    /<script id="study" type="application\/json">([\s\S]*?)<\/script>/,
  )[1],
);
const elements = {};
const document = {
  defaultView: { Option: class {} },
  getElementById: (id) =>
    (elements[id] ??= {
      value: id === "method" ? "gnn" : id === "angle" ? 36 : 0,
      add() {},
    }),
  querySelectorAll: () => [],
  querySelector: (id) => (elements[id] ??= {}),
};
const { gap, shortlist, draw } = mountStudy(document, study);
const $ = document.getElementById;
assert.equal(study.data.length, study.planner ? 120 : 216);
for (const m of study.planner
  ? ["gnn", "jepa", "motion"]
  : ["gnn", "jepa", "mlp", "motion"]) {
  $("method").value = m;
  for (const [i, scene] of study.data.entries()) {
    $("case").value = i;
    $("case").onchange();
    assert.ok(Number.isFinite(gap(scene)));
    assert.equal($("chosen").textContent, "No braces yet");
    assert.ok($("metric").textContent.includes("mm"));
    const steps = study.planner ? 3 : 1;
    for (let j = 1; j <= steps; j++) {
      $("step").onclick();
      assert.ok(!$("frame").innerHTML.includes("NaN"));
      assert.equal(($("map").innerHTML.match(/<text /g) || []).length, 6);
      assert.equal(
        ($("frame").innerHTML.match(/#62f1c8/g) || []).length,
        (study.planner ? j : 2) * 2 * scene.plan[2],
      );
    }
    if (!study.planner) {
      assert.equal(shortlist(scene).length, 3);
      assert.deepEqual(
        [...scene.order[m]].sort((a, b) => a - b),
        Array.from({ length: 15 }, (_, i) => i),
      );
    }
    $("step").onclick();
    assert.equal($("chosen").textContent, "No braces yet");
    $("angle").oninput();
  }
  $("next").onclick();
  $("fail").onclick();
  assert.ok(gap(study.data[$("case").value]) > 0.01);
}
console.log(study.data.length + " frames passed");
