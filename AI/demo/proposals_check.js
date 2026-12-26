const assert = require("node:assert/strict"),
  vm = require("node:vm"),
  fs = require("node:fs");
const html = fs.readFileSync("proposals.html", "utf8");
const [json, script] = [
  ...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g),
].map((m) => m[1]);
const data = JSON.parse(json);
const fields = Object.fromEntries(
  [...html.matchAll(/id="(\w+)"/g)].map((m) => [
    m[1],
    {
      setAttribute(k, v) {
        this[k] = v;
      },
    },
  ]),
);
fields.study.textContent = json;
fields.angle.value = 32;
vm.runInNewContext(script, {
  document: { getElementById: (id) => fields[id] },
});
assert.equal(data.frames.length, 32);
for (const [i, r] of data.frames.entries()) {
  fields.building.value = String(i);
  fields.building.onchange();
  for (const mode of ["fixed", "direct", "jepa"]) {
    fields[mode].onclick();
    assert.equal(fields[mode]["aria-pressed"], "true");
    assert.equal(new Set(r.orders[mode]).size, 3);
    assert.equal(r.orders[mode][0], r.orders.fixed[0]);
    const valid = r.orders[mode].filter(
      (k) => r.tested[k].failures.length === 0,
    );
    const best = valid.length
      ? Math.min(...valid.map((k) => r.tested[k].kg))
      : r.base.kg;
    if (valid.length) {
      assert.equal(best, r.tested[r.winners[mode]].kg);
      assert.match(fields.result.textContent, /less brace steel/);
    } else {
      assert.equal(r.winners[mode], null);
      assert.equal(fields.result.textContent, "Keep the original");
    }
    for (let t = 0; t < 4; t++) {
      fields["pick" + t].onclick();
      fields.angle.value = 65 * t;
      fields.angle.oninput();
      assert.equal(fields["pick" + t]["aria-pressed"], "true");
      const x = t === 0 ? r.base : r.tested[r.orders[mode][t - 1]];
      assert.equal(fields.answer.className, x.failures.length ? "bad" : "good");
      assert.equal((fields.rows.innerHTML.match(/<tr>/g) || []).length, 3);
      assert.doesNotMatch(
        fields.frame.innerHTML +
          fields.rows.innerHTML +
          fields.answer.textContent +
          fields.tubes.innerHTML,
        /undefined|NaN|Infinity/,
      );
    }
  }
}
console.log(
  "32 proposal frames, three strategies and all Rust decisions passed",
);
