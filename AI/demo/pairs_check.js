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
assert.equal(study.data.length, 216);
for (const m of ["jepa", "gnn", "mlp", "motion"]) {
  $("method").value = m;
  for (const [i, scene] of study.data.entries()) {
    $("case").value = i;
    $("case").onchange();
    assert.ok(Number.isFinite(gap(scene)));
    assert.ok(!document.querySelector("svg").innerHTML.includes("NaN"));
    assert.equal(shortlist(scene).length, 3);
    assert.deepEqual(
      [...scene.order[m]].sort((a, b) => a - b),
      Array.from({ length: 15 }, (_, i) => i),
    );
    draw(-1);
    $("angle").oninput();
  }
  $("next").onclick();
  $("fail").onclick();
  assert.ok(gap(study.data[$("case").value]) > 0.01);
}
console.log(study.data.length + " frames, four ranking methods passed");
