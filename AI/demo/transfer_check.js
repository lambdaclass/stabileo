const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const html = fs.readFileSync("transfer.html", "utf8");
assert.doesNotMatch(
  html,
  /TRANSFER_DATA|TRANSFER_VIEW|DRAW_FRAME|MEMBER_CSS|https?:\/\//,
);
const [data, script] = [
  ...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g),
].map((m) => m[1]);
const study = JSON.parse(data);
const elements = Object.fromEntries(
  [...html.matchAll(/id="(\w+)"/g)].map((m) => [
    m[1],
    { value: "", textContent: "" },
  ]),
);
const $ = (id) => elements[id];
$("study").textContent = data;
$("angle").value = "32";
$("width").value = "wide";
$("scale").value = "twelve_sixes";
$("few").value = "32";
$("challenge").value = "repeat";
$("family").value = "large";
$("budget").value = "128";
vm.runInNewContext(script, { document: { getElementById: $ } });
assert.equal($("compare").value, "response");
assert.equal($("method").value, "jepa");
assert.equal(
  Object.values(study.solves).reduce((s, g) => s + g.solves, 0),
  243712,
);
for (const k of ["wide", "wide_tall"]) {
  $("width").value = k;
  $("width").onchange();
  assert.equal(($("widthScores").innerHTML.match(/<tr>/g) || []).length, 6);
  const result = study.width[k];
  assert.equal(result.source.solves, 99 * result.source.frames);
  for (const [key, size] of [
    ["six_pairs", 15],
    ["eight_pairs", 28],
    ["eight_fours", 70],
  ]) {
    assert.equal(result.sets[key].layouts, size);
    assert.ok(result.sets[key].uniform >= 3 / size - 1e-9);
    assert.ok(
      $("widthScores").innerHTML.includes(
        (100 * result.sets[key].metrics.rank_jepa.within).toFixed(2) + "%",
      ),
    );
  }
}
assert.equal(study.perimeter.source.solves, 128 * (1 + 495 + 924));
for (const [k, n] of [
  ["twelve_fours", 495],
  ["twelve_sixes", 924],
]) {
  $("scale").value = k;
  $("scale").onchange();
  const result = study.perimeter.sets[k];
  assert.equal(result.layouts, n);
  assert.equal(($("scaleScores").innerHTML.match(/<tr>/g) || []).length, 5);
  for (const [name, rates] of Object.entries(result.coverage)) {
    assert.equal(rates["3"], result.metrics[name].within);
    assert.ok(
      $("scaleScores").innerHTML.includes((100 * rates["10"]).toFixed(2) + "%"),
    );
    const values = Object.values(rates);
    assert.deepEqual(
      values,
      [...values].sort((a, b) => a - b),
    );
  }
}
assert.equal(study.mixture.source.solves, 128 * 925);
assert.equal(($("mixScores").innerHTML.match(/<tr>/g) || []).length, 3);
const mix = study.mixture.sets.twelve_sixes;
for (const [name, [d, lo, hi]] of Object.entries(mix.changes)) {
  const reference = name === "jepa_motion" ? "rank_jepa" : "four_labels";
  assert.ok(
    Math.abs(d - mix.metrics[name].within + mix.metrics[reference].within) <
      1e-12,
  );
  assert.ok(lo <= d && d <= hi);
}
const pairs = [];
for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) pairs.push([i, j]);
const pairName = (i) => pairs[i].map((k) => "ABCDEF"[k]).join(" + ");
let total = 0;
for (const family of ["large", "tall", "same"]) {
  const group = study.tests[family];
  assert.equal(group.n, study.solves[family].frames);
  $("family").value = family;
  $("family").onchange();
  for (const n of ["4", "8", "16", "32"]) {
    $("few").value = n;
    $("few").onchange();
    const r = study.probes[family].budgets[n].metrics;
    for (const row of Object.values(r)) {
      assert.ok(
        $("roofScores").innerHTML.includes(row.error_mm.toFixed(3) + " mm"),
      );
      assert.equal(row.mm_by_block.length, 8);
      assert.ok(
        Math.abs(row.mm_by_block.reduce((a, b) => a + b) / 8 - row.error_mm) <
          1e-10,
      );
    }
  }
  for (const key of ["repeat", "combined"]) {
    $("challenge").value = key;
    $("challenge").onchange();
    assert.equal(($("policies").innerHTML.match(/<tr>/g) || []).length, 8);
    assert.ok($("policyNote").textContent.includes("percentage points"));
  }
  for (const budget of ["32", "128", "1024", "0"]) {
    $("budget").value = budget;
    $("budget").onchange();
    const result = group.budgets[budget];
    for (const [k, m] of Object.entries(result.metrics)) {
      const n = m.within_by_seed.length;
      assert.equal(n, k === "motion" ? 1 : 3);
      assert.ok(
        Math.abs(
          m.within - m.within_by_seed.reduce((s, v) => s + v, 0) / n / group.n,
        ) < 1e-12,
      );
      assert.ok(m.exact <= m.within && m.within <= 1 && m.mean_excess >= 0);
    }
    assert.equal("equal_cost" in result.metrics, budget === "128");
    for (const k of Object.keys(result.jepa_minus)) {
      $("compare").value = k;
      $("compare").onchange();
      const [d, lo, hi] = result.jepa_minus[k];
      assert.ok(
        Math.abs(d - result.metrics.jepa.within + result.metrics[k].within) <
          1e-12,
      );
      assert.ok(lo <= d && d <= hi);
      for (const button of ["gain", "loss"]) {
        if (!$(button).disabled) {
          $(button).onclick();
          const r = group.frames[+$("cases").value];
          const best = (name) =>
            Math.min(...r.choices[budget][name].map((i) => r.drift[i]));
          assert.ok(
            button === "gain" ? best("jepa") < best(k) : best("jepa") > best(k),
          );
        }
      }
    }
    for (const [idx, r] of group.frames.entries()) {
      $("cases").value = String(idx);
      $("cases").onchange();
      const [nx, ny, nz] = r.layout;
      assert.equal(r.drift.length, 15);
      assert.ok(r.drift.every((x) => Number.isFinite(x) && x > 0));
      const edgeCount =
        nz * ((nx + 1) * (ny + 1) + nx * (ny + 1) + ny * (nx + 1) + 4);
      for (const [name, chosen] of Object.entries(r.choices[budget])) {
        assert.equal(new Set(chosen).size, 3);
        $("method").value = name;
        $("method").onchange();
        const min = Math.min(...chosen.map((i) => r.drift[i]));
        assert.equal(
          $("hits").textContent.startsWith("Hit"),
          min <= 1.01 * Math.min(...r.drift),
        );
        for (const i of chosen) {
          $("choices").onclick({
            target: { closest: () => ({ dataset: { layout: String(i) } }) },
          });
          $("angle").value = String(total % 360);
          $("angle").oninput();
          assert.equal(
            ($("frame").innerHTML.match(/<line/g) || []).length,
            edgeCount,
          );
          assert.doesNotMatch(
            $("frame").innerHTML + $("map").innerHTML,
            /undefined|NaN|Infinity/,
          );
          assert.ok($("current").textContent.endsWith(pairName(i)));
          assert.ok(
            $("value").textContent.includes(
              (100 * r.drift[i]).toFixed(6) + "%",
            ),
          );
          if (r.drift[i] > Math.min(...r.drift)) {
            $("reveal").onclick();
            assert.ok($("value").textContent.includes("best of 15"));
          }
          total++;
        }
      }
    }
  }
}

for (const [key, group] of Object.entries(study.width)) {
  $("family").value = key;
  $("family").onchange();
  assert.equal($("pairControl").hidden, true);
  const result = group.sets.eight_fours;
  assert.equal($("curveBlock").hidden, false);
  assert.equal("four_labels" in result.metrics, key.startsWith("repeat_"));
  assert.equal(($("curve").innerHTML.match(/<tr>/g) || []).length, 5);
  for (const [name, rates] of Object.entries(result.coverage)) {
    assert.equal(rates["3"], result.metrics[name].within);
    assert.equal(rates["70"], 1);
    const hits = Object.values(rates);
    assert.deepEqual(
      hits,
      [...hits].sort((a, b) => a - b),
    );
  }
  assert.ok(html.includes('value="' + key + '"'));
  for (const [k, m] of Object.entries(result.metrics)) {
    const counts = m.within_by_seed;
    assert.equal(counts.length, k === "motion" ? 1 : 3);
    assert.ok(
      Math.abs(
        counts.reduce((a, b) => a + b, 0) /
          counts.length /
          group.source.frames -
          m.within,
      ) < 1e-12,
    );
    if (k === "rank_jepa") continue;
    const [d, lo, hi] = result.jepa_minus[k];
    assert.ok(lo <= d && d <= hi);
    assert.ok(Math.abs(d - result.metrics.rank_jepa.within + m.within) < 1e-12);
  }
  const layouts = [];
  for (let a = 0; a < 8; a++)
    for (let b = a + 1; b < 8; b++)
      for (let c = b + 1; c < 8; c++)
        for (let d = c + 1; d < 8; d++) layouts.push([a, b, c, d]);
  assert.equal(
    group.source.solves,
    group.source.frames * (key.startsWith("repeat_") ? 71 : 99),
  );
  assert.ok(
    $("bars").innerHTML.includes(
      (100 * result.metrics.rank_jepa.within).toFixed(2) + "%",
    ),
  );
  for (const [i, frame] of result.examples.entries()) {
    $("cases").value = String(i);
    $("cases").onchange();
    assert.equal(frame.drift.length, 70);
    assert.equal(($("browse").innerHTML.match(/<option /g) || []).length, 70);
    for (const [n, v] of frame.drift.entries()) {
      $("browse").value = String(n);
      $("browse").onchange();
      assert.ok($("value").textContent.includes((100 * v).toFixed(6) + "%"));
      total++;
    }
    for (const [name, choices] of Object.entries(frame.choices)) {
      $("method").value = name;
      $("method").onchange();
      const [x, y, z] = frame.layout;
      const lines = z * ((x + 1) * (y + 1) + x * (y + 1) + y * (x + 1) + 8);
      assert.equal(new Set(choices).size, 3);
      for (const n of choices) {
        $("choices").onclick({
          target: { closest: () => ({ dataset: { layout: String(n) } }) },
        });
        const text = layouts[n].map((k) => "ABCDEFGH"[k]).join(" + ");
        assert.ok($("current").textContent.endsWith(text));
        assert.equal(
          ($("frame").innerHTML.match(/<line/g) || []).length,
          lines,
        );
        assert.doesNotMatch(
          $("frame").innerHTML + $("map").innerHTML,
          /undefined|NaN|Infinity/,
        );
        if (frame.drift[n] > Math.min(...frame.drift)) {
          $("reveal").onclick();
          assert.match($("value").textContent, /best of 70/);
        }
        total++;
      }
    }
  }
}

console.log(total, "layout replays and every transfer comparison passed");
