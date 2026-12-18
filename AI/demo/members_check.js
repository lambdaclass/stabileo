const fs = require("node:fs");
const assert = require("node:assert/strict");
const html = fs.readFileSync("demo.html", "utf8");
const study = JSON.parse(
  html.match(
    /<script id="study" type="application\/json">([\s\S]*?)<\/script>/,
  )[1],
);
const elements = {};
const $ = (id) => (elements[id] ??= { value: 32, add() {} });
const buttons = [0, 1, 2].map((pick) => ({ dataset: { pick } }));
const document = {
  getElementById: $,
  defaultView: { Option: class {} },
  querySelectorAll: () => buttons,
};
require("./members.js")(document, study);
assert.equal(study.frames.length, 24);
for (const frame of study.frames) {
  const existing = new Set(frame.members.map(([a, b]) => [a, b].sort().join()));
  for (const gap of frame.gaps) {
    assert.ok(!existing.has([...gap.ends].sort().join()));
    assert.ok(gap.effect >= 0 && gap.effect <= 1);
  }
  assert.equal(
    frame.gaps[frame.maximum].effect,
    Math.max(...frame.gaps.map((g) => g.effect)),
  );
  for (const task of [0, 1]) {
    $("task").value = task;
    $("task").onchange();
    assert.equal($("method").value, study.selected[task]);
    for (const [name, lists] of Object.entries(frame.ranks)) {
      $("method").value = name;
      $("method").onchange();
      assert.equal(new Set(lists[task]).size, 3);
      assert.equal($("answer").textContent, "");
      $("whole").checked = false;
      for (const [i, index] of lists[task].entries()) {
        buttons[i].onclick();
        assert.ok(
          $("caption").textContent.includes(frame.gaps[index].ends.join(" → ")),
        );
        assert.ok(!$("view").innerHTML.includes("#55eabc"));
        assert.equal(
          ($("view").innerHTML.match(/stroke-dasharray/g) || []).length,
          1,
        );
        assert.ok(!/NaN|Infinity|undefined/.test($("view").innerHTML));
      }
      $("reveal").onclick();
      const right = frame.gaps[task ? frame.maximum : frame.removed];
      assert.ok($("answer").textContent.includes(right.ends.join(" → ")));
      assert.ok($("view").innerHTML.includes("#55eabc"));
      $("whole").checked = true;
      $("angle").value = 90;
      $("angle").oninput();
      assert.equal(
        ($("view").innerHTML.match(/<line/g) || []).length,
        frame.members.length + frame.braces.length + 2,
      );
    }
  }
  $("next").onclick();
}
console.log(study.frames.length + " frames passed both ranking tasks");
