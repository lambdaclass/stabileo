import json, sys
d = json.load(open(sys.argv[1]))
d["nodes"] = [[r[0], r[1], r[2]] + [float(f"{v:.15g}") for v in r[3:]] for r in d["nodes"]]
open(sys.argv[2], "w").write(json.dumps(d, separators=(",", ":")) + "\n")
