const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const html = fs.readFileSync("index.html", "utf8");
const links = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
assert.ok(links.length > 0);
assert.equal(links.length, new Set(links).size);
for (const path of links) {
  assert.match(
    path,
    /^(preview|proposals|sizing|priority|world|revision|shed|transfer|policy|active|reliability|members\/sensors|(?:members|debugger|planner|pairs|hybrid|corners)\/demo)\.html$/,
  );
  assert.ok(fs.statSync(path).size > 1000);
}
assert.ok(
  !/FIRST_LINK|FRAME_COUNT|FRAME_DATA|DRAW_FRAME|<!--CARDS-->/.test(html),
);
const [json, script] = [
  ...html.matchAll(/<script[^>]*>([\s\S]+?)<\/script>/g),
].map((m) => m[1]);
const geometry = JSON.parse(json);
const elements = {
  angle: { value: 32 },
  geometry: { textContent: json },
  frame: {},
};
vm.runInNewContext(script, {
  document: { getElementById: (id) => elements[id] },
});
for (const value of [0, 26, 90, 180, 270, 360]) {
  elements.angle.value = value;
  elements.angle.oninput();
  const svg = elements.frame.innerHTML;
  assert.equal(
    (svg.match(/<line/g) || []).length,
    geometry.members.length + geometry.braces.length,
  );
  assert.equal((svg.match(/<circle/g) || []).length, 4);
  assert.ok(!/NaN|Infinity|undefined|stroke-dasharray/.test(svg));
}
console.log(links.length, "links and rotatable frame passed");

const table = fs.readFileSync("reliability.html", "utf8");
const [data, controller] = [
  ...table.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g),
].map((m) => m[1]);
const report = JSON.parse(data);
const fields = Object.fromEntries(
  [...table.matchAll(/id="(\w+)"/g)].map((m) => [m[1], {}]),
);
fields.study.textContent = data;
vm.runInNewContext(controller, {
  document: { getElementById: (id) => fields[id] },
});
for (const condition of [
  "same",
  "uniform",
  "split",
  "localized",
  "columns",
  "bias",
]) {
  const scores = report[condition].scores;
  for (const [name, row] of Object.entries(scores)) {
    assert.ok(
      row.correct_consistent <= row.consistent &&
        row.consistent <= row.improved &&
        row.improved <= row.alarms,
    );
    assert.ok(
      row.correct_consistent <= row.correct_improved &&
        row.correct_improved <= row.verified &&
        row.verified <= row.three &&
        row.three <= report.n,
    );
    assert.ok(
      row.null_consistent <= row.null_improved &&
        row.null_improved <= row.null_alarms &&
        row.null_alarms <= report.n,
    );
    assert.ok(name);
  }
  fields.condition.value = condition;
  fields.condition.onchange();
  for (const rule of ["consistent", "improved", "verified"]) {
    fields.rule.value = rule;
    fields.rule.onchange();
    for (const expanded of [true, false]) {
      fields.details.checked = expanded;
      fields.details.onchange();
      const markup = fields.rows.innerHTML;
      assert.equal((markup.match(/<tr/g) || []).length, expanded ? 7 : 4);
      assert.ok(
        !/NaN|Infinity|undefined/.test(markup + fields.summary.innerHTML),
      );
      const results = [...markup.matchAll(/<td>(\d+)<\/td>/g)].map((m) =>
        Number(m[1]),
      );
      assert.equal(results.length, expanded ? 28 : 16);
      for (let i = 0; i < results.length; i += 4) {
        assert.equal(results[i] + results[i + 1] + results[i + 2], report.n);
        if (rule === "verified") assert.equal(results[i + 3], report.n);
      }
      for (const rate of [1, 10, 50]) {
        fields.rate.value = rate;
        fields.rate.oninput();
        const good = rate * results[12];
        const total = good + rate * results[13] + (100 - rate) * results[15];
        if (total === 0)
          assert.match(fields.projection.textContent, /no suggestions/);
        else
          assert.ok(
            fields.projection.textContent.includes(
              ((100 * good) / total).toFixed(1) + "%",
            ),
          );
      }
      const chosen = scores[report.selected.model];
      assert.equal(
        results[12],
        rule === "verified" ? chosen.verified : chosen["correct_" + rule],
      );
      assert.equal(
        results[15],
        rule === "verified" ? report.n : chosen["null_" + rule],
      );
    }
  }
}
console.log("6 perturbations × 3 decision rules × 2 comparison views passed");
