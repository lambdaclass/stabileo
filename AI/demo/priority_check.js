const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  vm = require("node:vm");
const html = fs.readFileSync("priority.html", "utf8");
const [json, code] = [
  ...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g),
].map((m) => m[1]);
const data = JSON.parse(json);
const path = "world/force-study/review.json";
const results = JSON.parse(
  fs.readFileSync(
    fs.existsSync(path) ? path : __dirname + "/../reference/world-review.json",
    "utf8",
  ),
).alternatives;
const el = () => ({
  style: {},
  children: [],
  append(b) {
    this.children.push(b);
  },
  replaceChildren() {
    this.children = [];
  },
  setAttribute(k, v) {
    this[k] = v;
  },
});
const fields = Object.fromEntries(
  [...html.matchAll(/id="(\w+)"/g)].map((m) => [m[1], el()]),
);
fields.data.textContent = json;
for (const [id, v] of Object.entries({
  budget: "3",
  allocation: "fixed",
  method: "combined",
  angle: "32",
}))
  fields[id].value = v;
const ctx = vm.createContext({
  document: { createElement: el, getElementById: (id) => fields[id] },
});
vm.runInContext(code, ctx);
assert.equal(data.frames.length, results.frames);
for (const m of Object.keys(data.frames[0].global)) {
  const all = data.frames.flatMap((r) => r.global[m]);
  assert.equal(new Set(all).size, data.frames.length * 16);
  fields.method.value = m;
  fields.method.onchange();
  for (const [budget, resultsByMethod] of Object.entries(results.budgets)) {
    fields.budget.value = budget;
    fields.budget.oninput();
    assert.equal(
      fields.grid.children.filter((b) => b.className === "chosen").length,
      +budget,
    );
    assert.ok(
      fields.summary.textContent.includes(
        "find " + resultsByMethod[m].caught + " of " + results.large + " ",
      ),
    );
  }
}
fields.method.value = "combined";
fields.budget.value = 3;
for (const [key, policy] of Object.entries({
  shared: "one_then_global",
  pooled: "pooled",
  fixed: "three_each",
})) {
  fields.allocation.value = key;
  fields.allocation.onchange();
  const stats = results.allocation[policy];
  assert.ok(
    fields.summary.textContent.includes(
      "find " + stats.caught + " of " + results.large + " ",
    ),
  );
  assert.equal(
    vm.runInContext(
      "frames.reduce((n,r)=>n+r.moves.filter((m,i)=>chosen(r,i)).length,0)",
      ctx,
    ),
    stats.checked,
  );
  fields.caught.onclick();
  assert.match(fields.detail.textContent, /Selected for review/);
  fields.missed.onclick();
  assert.match(fields.detail.textContent, /Outside the first checks/);
  assert.match(fields.frame.innerHTML, /#ffc16d/);
  fields.stage.onclick();
  assert.doesNotMatch(fields.frame.innerHTML, /#ffc16d/);
  fields.reveal.onclick();
  for (const id of ["frame", "map", "summary", "detail"])
    assert.doesNotMatch(
      fields[id].innerHTML || fields[id].textContent,
      /NaN|Infinity|undefined/,
    );
}
console.log(
  data.frames.length +
    " frames, five scores and three allocation policies passed",
);
