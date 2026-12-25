const assert = require("node:assert/strict");
const fs = require("node:fs"),
  vm = require("node:vm");
const html = fs.readFileSync("sizing.html", "utf8");
const [json, script] = [
  ...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g),
].map((m) => m[1]);
const data = JSON.parse(json);
const fields = Object.fromEntries(
  [...html.matchAll(/id="(\w+)"/g)].map((m) => [
    m[1],
    {
      style: {},
      setAttribute(k, v) {
        this[k] = v;
      },
    },
  ]),
);
fields.study.textContent = json;
fields.angle.value = 31;
vm.runInNewContext(script, {
  document: { getElementById: (id) => fields[id] },
});
assert.equal(data.frames.length, 384);
const totals = {
  peak: 0,
  guarded: 0,
  case: 0,
  strict: 0,
  taper: 0,
  combined: 0,
};
for (const [i, row] of data.frames.entries()) {
  fields.building.value = String(i);
  fields.building.onchange();
  const a = row.solutions[row.ids.original];
  for (const key of Object.keys(totals)) {
    fields[key].onclick();
    const b = row.solutions[row.ids[key]];
    assert.equal(fields[key]["aria-pressed"], "true");
    assert.ok(b.kg <= a.kg);
    if (b.kg < a.kg) totals[key]++;
    assert.equal(
      fields.saving.textContent,
      (100 * (1 - b.kg / a.kg)).toFixed(1) + "%",
    );
    assert.ok(Math.max(...b.mm) <= Math.max(...a.mm));
    if (["guarded", "combined"].includes(key))
      assert.ok(b.screen && b.max <= a.max);
    if (["strict", "taper", "combined"].includes(key) || key === "case")
      assert.ok(b.mm.every((v, j) => v <= a.mm[j]));
    if (["strict", "taper", "combined"].includes(key))
      assert.ok(b.compression.every((v, j) => v <= a.compression[j]));
    assert.equal(b.wind.length, 72);
    assert.ok(b.wind.every((v) => v > 0 && v <= b.max));
    assert.equal(new Set(b.edit).size, 4);
    assert.ok(b.warnings.includes("LIN-SECOND-ORDER-UNBOUNDED"));
    for (const value of ["0", "105", "355"]) {
      fields.wind.value = value;
      fields.wind.oninput();
      assert.equal(fields.heading.textContent, value + "° uniform wind");
      assert.doesNotMatch(
        fields.plot.innerHTML +
          fields.frame.innerHTML +
          fields.rows.innerHTML +
          fields.instant.textContent,
        /NaN|undefined|Infinity/,
      );
    }
  }
}
assert.deepEqual(totals, {
  peak: 339,
  guarded: 102,
  case: 97,
  strict: 8,
  taper: 296,
  combined: 199,
});
fields.next.onclick();
assert.equal(fields.building.value, "0");
fields.prev.onclick();
assert.equal(fields.building.value, "383");
console.log("All 384 frames and six sizing rules passed");
