// Execute the actual bundled script in an isolated DOM stub.
const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const preview = process.argv[2] === "preview.html";
const html = fs.readFileSync(preview ? "preview.html" : "sensors.html", "utf8");
const [payload, script] = [
  ...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g),
].map((m) => m[1]);
const study = JSON.parse(payload);
const elements = Object.fromEntries(
  [...html.matchAll(/id="(\w+)"/g)].map((m) => [m[1], { value: 32, add() {} }]),
);
const $ = (k) => elements[k];
$("study").textContent = payload;
$("whole").checked = true;
const buttons = [0, 1, 2].map((pick) => ({ dataset: { pick } }));
const document = {
  getElementById: $,
  defaultView: { Option: class {} },
  querySelectorAll: () => buttons,
};
vm.runInNewContext(script, { document });
assert.equal(study.frames.length, preview ? 3 : 24);
assert.equal(study.frames[$("case").value].id, 34009);
let stops = 0,
  wrong = 0,
  right = 0;
const rms = (values) => Math.hypot(...values) / Math.sqrt(values.length);
for (let row = 0; row < study.frames.length; row++) {
  const sample = study.frames[$("case").value];
  assert.equal(sample.sensors.length, 4);
  assert.equal(new Set(sample.sensors.map(([id]) => id)).size, 4);
  assert.equal(Object.keys(sample.conditions).length, 6);
  for (const [name, condition] of Object.entries(sample.conditions)) {
    $("condition").value = name;
    $("condition").onchange();
    for (const [method, proposals] of Object.entries(condition.methods)) {
      $("method").value = method;
      $("method").onchange();
      assert.equal($("answer").textContent, "");
      assert.equal(new Set(proposals.map((p) => p.index)).size, 3);
      const sorted = [...proposals].sort((a, b) => rms(a.error) - rms(b.error));
      const closest = sorted[0];
      const location = (i) => sample.gaps[i].ends.join(" → ");
      assert.ok($("caption").textContent.includes(location(closest.index)));
      assert.equal(($("readings").innerHTML.match(/<tr>/g) || []).length, 4);
      for (const [i, p] of proposals.entries()) {
        buttons[i].onclick();
        assert.ok($("caption").textContent.includes(location(p.index)));
        assert.ok(!$("view").innerHTML.includes("#55eabc"));
        assert.ok($("choices").innerHTML.includes(rms(p.error).toFixed(4)));
        assert.ok(
          !/NaN|Infinity|undefined/.test(
            $("view").innerHTML + $("readings").innerHTML,
          ),
        );
      }
      $("whole").checked = false;
      $("whole").onchange();
      assert.ok(!$("view").innerHTML.includes("#9dedff"));
      $("angle").value = 90;
      $("angle").oninput();
      $("reveal").onclick();
      const text = $("answer").textContent;
      assert.ok(text.includes(location(sample.removed)));
      assert.ok($("view").innerHTML.includes("#55eabc"));
      if (
        rms(condition.before) <= condition.threshold ||
        rms(closest.error) > condition.threshold
      ) {
        assert.match(text, /No suggestion/);
        stops++;
      } else if (closest.index === sample.removed) {
        assert.match(text, /Correct match/);
        right++;
      } else {
        assert.match(text, /wrong|missed/);
        wrong++;
      }
      $("whole").checked = true;
      $("whole").onchange();
      assert.equal(($("view").innerHTML.match(/#9dedff/g) || []).length, 4);
    }
  }
  $("next").onclick();
}
assert.ok(stops > 0 && wrong > 0 && right > 0);
assert.equal($("case").value, study.start);
console.log(
  study.frames.length,
  "frames × 6 measurement conditions × 4 rankings passed",
);
