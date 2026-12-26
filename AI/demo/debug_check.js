const fs = require("node:fs");
const assert = require("node:assert/strict");
const html = fs.readFileSync("demo.html", "utf8");
const cases = JSON.parse(
  html.match(
    /<script id="study" type="application\/json">([\s\S]*?)<\/script>/,
  )[1],
);
const elements = {},
  $ = (id) => (elements[id] ??= { add() {} });
const buttons = [0, 1, 2].map((rank) => ({ dataset: { rank } }));
const document = {
  getElementById: $,
  querySelectorAll: () => buttons,
  defaultView: { Option: class {} },
};
require("./debug_view.js")(document, cases);
assert.equal(cases.length, 24);
for (const item of cases) {
  for (const method of ["jepa", "masked_ce", "neighbors", "repeat"]) {
    $("method").value = method;
    for (const marked of [true, false]) {
      $("gaps").checked = marked;
      $("state").value = 1;
      $("state").onchange();
      buttons[2].onclick();
      assert.equal(($("faces").innerHTML.match(/<svg/g) || []).length, 4);
      assert.equal(($("faces").innerHTML.match(/#ffbc58/g) || []).length, 1);
      assert.ok(!$("faces").innerHTML.includes("#59ecc5"));
      $("reveal").onclick();
      assert.match($("faces").innerHTML, /#59ecc5/);
      assert.ok($("result").textContent.includes(item.states[1].mm.toFixed(3)));
      $("state").value = 0;
      $("state").onchange();
      assert.ok($("reveal").hidden);
      assert.match($("result").textContent, /Nothing was removed/);
    }
  }
  $("next").onclick();
}
console.log(cases.length + " paired reviews passed");
