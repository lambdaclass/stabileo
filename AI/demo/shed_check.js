const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const page = fs.readFileSync("shed.html", "utf8");
assert.doesNotMatch(page, /SHED_DATA|SHED_CONTROLLER|https?:\/\//);
const [data, script] = [
  ...page.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g),
].map((m) => m[1]);
const fields = Object.fromEntries(
  [...page.matchAll(/id="(\w+)"/g)].map((m) => [
    m[1],
    {
      value: "0",
      setAttribute(k, v) {
        this[k] = v;
      },
    },
  ]),
);
fields.data.textContent = data;
fields.side.value = "left";
fields.cut.value = "3";
fields.budget.value = "1700";
const context = vm.createContext({
  document: { getElementById: (id) => fields[id] },
});
vm.runInContext(script, context);
assert.match(fields.conflict.textContent, /requirements conflict/);
assert.match(fields.challenge.innerHTML, /Fail/);
const study = JSON.parse(data);
let checks = 0;
for (const [i, row] of study.results.entries()) {
  fields.lift.value = String(i);
  fields.lift.onchange();
  for (const [j, k] of row.indices.entries()) {
    const d = row.options[k];
    fields["design" + j].onclick();
    assert.equal(fields["design" + j]["aria-pressed"], "true");
    for (const [a, load] of d.cases.entries()) {
      fields.load.value = String(a);
      fields.load.onchange();
      for (const m of [0, 14, 40]) {
        fields.member.value = String(m);
        fields.member.onchange();
        assert.doesNotMatch(
          fields.response.textContent,
          /undefined|NaN|Infinity/,
        );
      }
      for (let panel = 1; panel <= 10; panel++) {
        fields.cut.value = String(panel);
        fields.cut.oninput();
        const sections = [];
        for (const side of ["left", "right"]) {
          fields.side.value = side;
          fields.side.onchange();
          assert.doesNotMatch(
            fields.plot.innerHTML + fields.forces.innerHTML,
            /undefined|NaN|Infinity/,
          );
          assert.equal(
            (fields.plot.innerHTML.match(/<circle/g) || []).length,
            22,
          );
          fields.view.value = "free";
          fields.view.onchange();
          assert.equal(
            (fields.plot.innerHTML.match(/data-bar=/g) || []).length,
            3,
          );
          assert.doesNotMatch(fields.plot.innerHTML, /NaN|Infinity|undefined/);
          fields.view.value = "whole";
          fields.view.onchange();
          const result = context.section(
            row.nodes,
            d.bars,
            load,
            (panel - 0.5) * 3,
            side === "left",
          );
          assert.equal(result.crosses.length, 3);
          assert.ok(result.total.every((v) => Math.abs(v) < 1e-6));
          sections.push(result.crosses);
          checks++;
        }
        for (const [n, bar] of sections[0].entries()) {
          assert.equal(bar.k, sections[1][n].k);
          assert.ok(
            bar.vals.every(
              (v, h) => Math.abs(v + sections[1][n].vals[h]) < 1e-8,
            ),
          );
        }
      }
    }
  }
  fields.budget.value = "1000";
  fields.budget.oninput();
  assert.match(fields.conflict.textContent, /alone rules out/);
  fields.budget.value = "4000";
  fields.budget.oninput();
  assert.match(fields.conflict.textContent, /Yes/);
}
console.log(checks, "section cuts and interactive design controls passed");
