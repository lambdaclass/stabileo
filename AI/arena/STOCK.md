# Installed steel and purchased steel give different answers

Option A is the lightest assembled pair in the [shorter bracing study](BRACING.md).
Option C needs less purchased steel in the illustrative 12 m stock calculation.
For 13.5 m stock the comparison reverses. B shows why a planner may want to
try a larger section even when the objective is to buy less steel.

| Layout | Installed kg | 12 m purchase kg | After resizing kg purchased | 13.5 m purchase kg | After resizing kg purchased |
| --- | ---: | ---: | ---: | ---: | ---: |
| A | 5,910 | 7,600 | 7,469 | 6,847 | 6,640 |
| B | 6,207 | 7,926 | 7,412 | 7,158 | 7,158 |
| C | 6,127 | 7,144 | 7,044 | 7,202 | 7,125 |
| D | 6,272 | 7,629 | 7,152 | 6,990 | 6,574 |
| E | 7,029 | 9,136 | 9,067 | 9,497 | 9,196 |
| Fixed ends | 6,825 | 8,774 | 8,321 | 8,503 | 8,183 |
| Reference | 7,307 | 9,681 | 9,681 | 8,976 | 8,915 |

The installed column is the starting design. The two resizing studies start
from that same assignment independently. For B with 12 m stock, the four
accepted edits increased installed mass to 6,381 kg and reduced purchases
by 514 kg. For C with 12 m stock the acceptance rule reduced both quantities.

## What was optimized

Use one uniform stock length at a time. Round each centerline length up to
the nearest mm. Allow 4 mm between pieces from the same stick and no end
trim. The [packing routine](stock.py) enumerates possible cut patterns within
each tube size and solves an integer coverage problem to minimize the number
of sticks. An independent pass checks the exact part list and every length
constraint. The [stock table](../reference/arena/stock.json) includes zero
gap, 12.1 m and 15 m sensitivities. In particular, two 6 m pieces fit on
a nominal 12 m stick only with zero loss. This matters for transverse ties.

The [local optimizer](purchase.py) tries one tube grade up or down on
one lateral member or one mirrored pair of longitudinal members. It takes
the largest reduction in purchased mass that passes the spatial static
envelope and both planar directions, then repeats. It can stop at a local
minimum. Each final result was checked afresh in Rust including all four
intact and four loads per missing member, totaling 5,528 spatial cases.
The [records](../reference/arena/purchase.json) include edit histories,
rejected attempts, final ratios and stability checks.

These lengths are illustrative. There is no supplier data, joint deduction,
connection allowance, transport limit, credit for reusable offcuts or
fabricator review. The allocation demonstrates the objective and is unsuitable
for shop instructions. No price or emissions savings are inferred from it.

From `AI/` with the solvers and requirements from the [README](README.md),
run `python -m arena.stock`, then build the spatial batch runner and run
the revision study.

```sh
cargo build --manifest-path shed/Cargo.toml --release --locked --example arena_pair
python -m arena.purchase --workers 2
```

Use `PAIR_SOLVER` for a custom target directory. Per-stick membership and
remaining allowances are written to `runs/arena/cutlists/`.
