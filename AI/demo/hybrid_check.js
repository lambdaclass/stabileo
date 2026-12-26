const assert = require("node:assert/strict");
const html = require("node:fs").readFileSync("demo.html", "utf8");
const study = JSON.parse(
  html.match(
    /<script id="study" type="application\/json">([\s\S]*?)<\/script>/,
  )[1],
);
const elements = {};
const $ = (id) => (elements[id] ??= { value: 33, add() {} });
const buttons = [{ dataset: { story: "1" } }];
const document = {
  defaultView: { Option: class {} },
  getElementById: $,
  querySelectorAll: () => buttons,
};
require("./hybrid_view.js")(document, study);
assert.equal(study.data.length, study.report.n);
for (const method of Object.keys(study.report.scores)) {
  $("method").value = method;
  let near = 0;
  for (const [i, r] of study.data.entries()) {
    $("case").value = i;
    $("case").onchange();
    const result = r.after[method];
    near += Number(result.excess <= 0.01);
    const peak = result.stories.reduce((a, b) =>
      a.peak_mm >= b.peak_mm ? a : b,
    );
    assert.ok(
      $("caption").textContent.includes(
        "Column " + peak.column_id + " · " + peak.peak_mm.toFixed(3),
      ),
    );
    assert.equal(
      ($("frame").innerHTML.match(/#62f1c8/g) || []).length,
      6 * r.before.length,
    );
    assert.equal(($("frame").innerHTML.match(/#ffc16d/g) || []).length, 1);
    assert.ok(!$("frame").innerHTML.includes("NaN"));
    buttons[0].onclick();
    $("toggle").onclick();
    assert.ok(
      $("caption").textContent.includes(
        "No braces · Story 1 · Column " + r.before[0].column_id + " ·",
      ),
    );
    assert.ok(!$("frame").innerHTML.includes("#62f1c8"));
  }
  assert.equal(
    near / study.data.length,
    study.report.scores[method].within_1pct,
  );
  assert.ok($("rate").textContent.includes(near + " of " + study.data.length));
  $("next").onclick();
  assert.equal($("case").value, 0);
  $("miss").onclick();
  assert.ok(study.data[$("case").value].after[method].excess > 0.01);
  $("case").value = 0;
  $("shift").onclick();
  assert.match($("peak").textContent, /shifts/);
  console.log(method, "· first shift", study.data[$("case").value].id);
}
