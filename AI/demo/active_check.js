const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const html = fs.readFileSync("active.html", "utf8");
assert.doesNotMatch(html, /MEMBER_DATA|MEMBER_CSS|MEMBERS_JS|https?:\/\//);
const [data, script] = [
  ...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g),
].map((m) => m[1]);
const fields = Object.fromEntries(
  [...html.matchAll(/id="(\w+)"/g)].map((m) => [m[1], { value: "0" }]),
);
fields.study.textContent = data;
fields.angle.value = "32";
fields.condition.value = "matched";
fields.challenge.value = "side";
fields.stopModel.value = "adjusted_response";
fields.method.value = "separation";
const study = JSON.parse(data);
vm.runInNewContext(script, {
  document: { getElementById: (id) => fields[id] },
});
assert.equal(study.frames.length, 3);
assert.equal(study.trials, study.buildings * 8);
let total = 0;
for (const [index, frame] of study.frames.entries()) {
  fields.frame.value = String(index);
  fields.frame.onchange();
  for (const [method, results] of Object.entries(study.totals)) {
    fields.method.value = method;
    fields.method.onchange();
    for (const [c, scores] of Object.entries(results)) {
      fields.condition.value = c;
      fields.condition.onchange();
      for (const t of [0, 1]) {
        fields.truth.value = String(t);
        fields.truth.onchange();
        assert.equal(fields.answer.textContent, "");
        const steps = frame.paths[method][c][t];
        assert.equal(new Set(steps.map((r) => r[0])).size, 4);
        for (const [n, [site, guess]] of steps.entries()) {
          assert.equal(fields.where.textContent, "Measure joint " + site);
          assert.equal(fields.next.disabled, n === 3);
          assert.equal(fields.previous.disabled, n === 0);
          assert.equal(
            scores.correct[n] + scores.wrong[n] + scores.abstained[n],
            study.trials,
          );
          assert.ok(
            scores.false_alarm[n] >= 0 && scores.false_alarm[n] <= study.trials,
          );
          assert.doesNotMatch(
            fields.diagram.innerHTML + fields.metrics.innerHTML,
            /NaN|undefined|Infinity/,
          );
          assert.equal(
            fields.diagram.innerHTML.includes("stroke-dasharray"),
            guess !== null,
          );
          total++;
          if (n < 3) fields.next.onclick();
        }
        fields.reveal.onclick();
        assert.ok(fields.answer.textContent.length > 10);
        assert.equal(fields.diagram.innerHTML.includes("#55eabc"), Boolean(t));
        for (let j = 0; j < 3; j++) fields.previous.onclick();
      }
    }
  }
}
console.log(total, "active observation replay states passed");
for (const name of ["matched", "side", "inertia", "combined", "top"]) {
  fields.challenge.value = name;
  fields.challenge.onchange();
  const stop = study.stopping;
  assert.equal(stop.trials_per_condition, stop.frames * 8);
  for (const [model, result] of Object.entries(stop.results)) {
    fields.stopModel.value = model;
    fields.stopModel.onchange();
    const total = stop.trials_per_condition;
    assert.equal((fields.decisions.innerHTML.match(/<tr>/g) || []).length, 3);
    assert.doesNotMatch(
      fields.decisions.innerHTML + fields.stopFinding.textContent,
      /NaN|Infinity|undefined/,
    );
    for (const row of Object.values(result.counts)) {
      const c = row[name];
      assert.equal(c.correct + c.wrong + c.withheld, total);
      assert.ok(c.false_alarm >= 0 && c.false_alarm <= total);
      for (const q of [c.changed_readings, c.unchanged_readings])
        assert.ok(q >= total && q <= 4 * total);
    }
    const first = result.counts.first[name],
      cal = result.counts.calibrated_first[name];
    for (const r of [first, cal]) {
      assert.ok(
        fields.stopFinding.textContent.includes(
          ((100 * r.false_alarm) / total).toFixed(2) + "%",
        ),
      );
    }
    assert.equal(result.counts.fourth[name].changed_readings, total * 4);
  }
  assert.equal((fields.confirmation.innerHTML.match(/<tr>/g) || []).length, 5);
  assert.doesNotMatch(
    fields.finding.textContent + fields.confirmation.innerHTML,
    /undefined|NaN|Infinity/,
  );
  const result = study.confirmation;
  for (const row of Object.values(result.counts)) {
    const c = row[name];
    assert.equal(
      c.correct[1] + c.wrong[1] + c.abstained[1],
      result.trials_per_condition,
    );
  }
  const expected =
    (
      (result.counts.scaled_response[name].false_alarm[1] * 100) /
      result.trials_per_condition
    ).toFixed(2) + "%";
  assert.ok(fields.finding.textContent.includes(expected));
}
