// Whether two engine binaries differ only where each records its commit: every byte that differs must
// lie inside an occurrence of the first's commit in the first binary and of the second's in the second.
//   node engine-diff.mjs <a.wasm> <commit a> <b.wasm> <commit b>
import { readFileSync } from 'node:fs';
const [a, ca, b, cb] = process.argv.slice(2);
const x = readFileSync(a), y = readFileSync(b);
const spans = (buf, s) => { const out = []; let i = -1; while ((i = buf.indexOf(s, i + 1)) >= 0) out.push([i, i + s.length]); return out; };
const sa = spans(x, ca), sb = spans(y, cb);
const within = (i, s) => s.some(([lo, hi]) => i >= lo && i < hi);
let diff = 0, outside = 0;
if (x.length !== y.length) { console.log(JSON.stringify({ same_length: false, a: x.length, b: y.length })); process.exit(1); }
for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) { diff++; if (!within(i, sa) || !within(i, sb)) outside++; }
console.log(JSON.stringify({ same_length: true, bytes: x.length, differing_bytes: diff, outside_the_recorded_commit: outside, commit_occurrences: [sa.length, sb.length] }));
process.exit(outside === 0 ? 0 : 1);
