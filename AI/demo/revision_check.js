const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const page = fs.readFileSync("revision.html", "utf8");
assert.doesNotMatch(page, /MEMBER_DATA|MEMBER_CSS|MEMBERS_JS|https?:\/\//);
const [payload, script] = [
  ...page.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g),
].map((m) => m[1]);
const fields = Object.fromEntries(
  [...page.matchAll(/id="(\w+)"/g)].map((m) => [
    m[1],
    {
      value: "0",
      checked: false,
      setAttribute(k, v) {
        this[k] = v;
      },
    },
  ]),
);
fields.data.textContent = payload;
const data = JSON.parse(payload);
vm.runInNewContext(script, {
  document: { getElementById: (id) => fields[id] },
});
assert.deepEqual(data.nodes[data.loose], data.nodes[data.joint]);
assert.equal(data.states.length, 4);
const [received, joined, beam, both] = data.states;
assert.equal(received.result.mechanism, data.loose);
assert.equal(beam.result.mechanism, data.loose);
assert.equal(joined.result.moment, 0);
assert.ok(Math.abs(both.result.moment) > 0.5);
assert.ok(Math.abs(joined.result.peakMm - both.result.peakMm) < 0.001);
assert.deepEqual(both.logged, ["approved_removal", "approved_removal"]);
assert.deepEqual(both.unlogged, ["ask_intent", "ask_intent"]);
let total = 0;
for (const [i, state] of data.states.entries()) {
  fields.join.checked = !!(i & 1);
  fields.restore.checked = !!(i & 2);
  fields.join.onchange();
  fields.restore.onchange();
  assert.equal(fields.outcome["data-solved"], String(!!(i & 1)));
  assert.equal(
    (fields.results.innerHTML.match(/aria-current="true"/g) || []).length,
    1,
  );
  assert.equal(state.logged.includes("split_endpoint"), !(i & 1));
  assert.equal(state.logged.includes("release_changed"), !(i & 2));
  const result = fields.outcome.textContent;
  for (const note of [false, true]) {
    fields.note.checked = note;
    fields.note.onchange();
    assert.equal(result, fields.outcome.textContent);
    assert.equal(fields.intent.textContent.includes("approved"), note);
    for (const [k, entry] of data.gaps.entries()) {
      fields.focus.value = String(k);
      fields.focus.onchange();
      assert.ok(fields.caption.textContent.includes(String(entry.id)));
      if (!k)
        assert.ok(
          fields.caption.textContent.includes(
            "joint " + (i & 1 ? data.joint : data.loose),
          ),
        );
      for (const whole of [false, true]) {
        fields.whole.checked = whole;
        fields.whole.onchange();
        for (const angle of [0, 32, 90, 180, 270, 360]) {
          fields.angle.value = String(angle);
          fields.angle.oninput();
          assert.match(fields.frame.innerHTML, /stroke-dasharray/);
          assert.doesNotMatch(
            fields.frame.innerHTML +
              fields.connection.innerHTML +
              fields.results.innerHTML +
              fields.outcome.textContent,
            /undefined|NaN|Infinity/,
          );
          total++;
        }
      }
    }
  }
}
console.log(total, "revision replay states passed");
