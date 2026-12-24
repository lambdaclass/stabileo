const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const html = fs.readFileSync("world.html", "utf8");
const [payload, code] = [
  ...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g),
].map((m) => m[1]);
const data = JSON.parse(payload);
assert.equal(data.edits.length, 163);
assert.equal(new Set(data.edits).size, 163);
for (const key of ["pred", "rust"]) {
  assert.equal(data[key].length, 163);
  for (const entry of data[key])
    assert.ok(entry.length === 270 && entry.every(Number.isInteger));
}
const fields = Object.fromEntries(
  [...html.matchAll(/id="(\w+)"/g)].map((m) => [m[1], { value: 0 }]),
);
fields.data.textContent = payload;
fields.load.value = 25;
fields.bays.children = [];
fields.bays.append = (b) => fields.bays.children.push(b);
vm.runInNewContext(code, {
  document: {
    getElementById: (id) => fields[id],
    createElement: () => ({
      setAttribute(k, v) {
        this[k] = v;
      },
    }),
  },
});
const buttons = fields.bays.children;
const current = () =>
  buttons
    .filter((b) => b["aria-pressed"] === "true")
    .map((b) => b.textContent)
    .join("");
assert.equal(current(), "");
const base = fields.rust.textContent;
buttons[0].onclick();
assert.equal(current(), "A");
buttons[0].onclick();
assert.equal(fields.rust.textContent, base);
for (const angle of [0, 60, 90, 225, 360]) {
  fields.wind.value = angle;
  fields.wind.oninput();
  fields.suggest.onclick();
  assert.equal(current().length, 4);
  assert.equal(buttons.filter((b) => b.disabled).length, 4);
  assert.match(fields.note.textContent, /minimum/);
  for (const id of ["frame", "map", "pred", "rust", "roof"])
    assert.doesNotMatch(
      fields[id].innerHTML || fields[id].textContent,
      /NaN|Infinity|undefined/,
    );
  fields.reset.onclick();
}
assert.equal(fields.rust.textContent, base);
console.log("World replay and brace controls passed");
