const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const html = fs.readFileSync("policy.html", "utf8");
assert.doesNotMatch(
  html,
  /TRANSFER_DATA|TRANSFER_VIEW|DRAW_FRAME|MEMBER_CSS|https?:\/\//,
);
const [data, script] = [
  ...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g),
].map((m) => m[1]);
const study = JSON.parse(data);
const elements = Object.fromEntries(
  [...html.matchAll(/id="(\w+)"/g)].map((m) => [m[1], {}]),
);
const $ = (id) => elements[id];
$("study").textContent = data;
$("group").value = "policy";
$("angle").value = "31";
vm.runInNewContext(script, { document: { getElementById: $ } });
assert.equal($("method").value, "mixed");
assert.deepEqual(study.seeds, [73, 101, 137]);
let evaluations = 0;
for (const [group, n] of [
  ["policy", 384],
  ["policy_tall", 168],
]) {
  const g = study.cases[group];
  assert.equal(g.source.solves, n * 925);
  assert.equal(g.examples.length, n);
  assert.equal(new Set(g.examples.map((r) => r.id)).size, n);
  $("group").value = group;
  $("group").onchange();
  assert.equal(($("scores").innerHTML.match(/<tr/g) || []).length, 9);
  for (const [name, m] of Object.entries(g.metrics)) {
    const hits = [0, 0, 0];
    let total = 0,
      exact = 0,
      worst = 0;
    for (const r of g.examples) {
      assert.equal(r.stacks.length, 12);
      const optimal = r.drift[r.best];
      assert.equal(optimal, Math.min(...Object.values(r.drift)));
      for (const [i, choices] of r.choices[name].entries()) {
        assert.equal(choices.length, 3);
        assert.equal(new Set(choices).size, 3);
        assert.ok(
          choices.every((x) => Number.isInteger(x) && x >= 0 && x < 924),
        );
        const delta = Math.min(...choices.map((x) => r.drift[x])) / optimal - 1;
        assert.ok(Number.isFinite(delta) && delta >= 0);
        if (delta <= 0.01) hits[i]++;
        if (delta === 0) exact++;
        total += delta;
        worst = Math.max(worst, delta);
        evaluations++;
      }
    }
    assert.deepEqual(hits, m.within_by_seed);
    assert.equal(hits.reduce((a, b) => a + b) / (3 * n), m.within);
    assert.equal(exact / (3 * n), m.exact);
    assert.ok(Math.abs(total / (3 * n) - m.mean_excess) < 1e-12);
    assert.equal(worst, m.worst.excess);
    $("method").value = name;
    $("method").onchange();
    assert.equal(($("choices").innerHTML.match(/<button/g) || []).length, 3);
    for (const i of g.examples[0].choices[name][0]) {
      $("choices").onclick({
        target: { closest: () => ({ dataset: { id: String(i) } }) },
      });
      $("angle").value = String(i % 360);
      $("angle").oninput();
      assert.doesNotMatch(
        $("frame").innerHTML + $("map").innerHTML + $("value").textContent,
        /undefined|NaN|Infinity/,
      );
      assert.equal(
        ($("frame").innerHTML.match(/<line/g) || []).length,
        52 * g.examples[0].layout[2],
      );
      assert.equal(($("map").innerHTML.match(/<text/g) || []).length, 12);
    }
    if (!$("reveal").disabled) $("reveal").onclick();
    assert.match($("value").textContent, /Best of 924/);
  }
  const d = g.mixed_minus.direct;
  assert.ok(
    Math.abs(d.points[0] - g.metrics.mixed.within + g.metrics.direct.within) <
      1e-12,
  );
  for (const s of [0, 1, 2]) {
    $("seed").value = String(s);
    $("seed").onchange();
    assert.equal(
      d.gained[s] - d.lost[s],
      g.metrics.mixed.within_by_seed[s] - g.metrics.direct.within_by_seed[s],
    );
    for (const button of ["gain", "loss"]) {
      assert.equal(
        $(button).disabled,
        (button === "gain" ? d.gained : d.lost)[s] === 0,
      );
      if ($(button).disabled) continue;
      $(button).onclick();
      const r = g.examples[+$("case").value];
      const hit = (m) =>
        Math.min(...r.choices[m][s].map((i) => r.drift[i])) / r.drift[r.best] -
          1 <=
        0.01;
      assert.equal(hit("mixed"), button === "gain");
      assert.equal(hit("direct"), button === "loss");
    }
  }
  $("seed").value = "0";
}
console.log(
  evaluations,
  "three-layout decisions and all policy controls passed",
);
