"""Check that docs/ holds together, and that its lineage graph and the copy gen_lineage.py reads are the ones the app runs."""

import re
import sys
from pathlib import Path

here = Path(__file__).resolve().parent
docs = here.parent / "docs"
repo = here.parents[3]
errors = []

readme = (docs / "README.md").read_text()
start = readme.index("```mermaid")
mermaid = readme[start:readme.index("```", start + 3)]
node = r'([A-Za-z0-9]+)(?:\["[^"]*"\])?'
arrow = re.compile(rf'^\s*{node}\s*(-->|-\.->|-\.\s*"([^"]*)"\s*\.->)\s*{node}\s*$')
graph = []
for line in mermaid.splitlines():
    m = arrow.match(line)
    if m:
        parent, kind, label, child = m.groups()
        graph.append(f"{parent}|{child}|solid" if kind == "-->" else f"{parent}|{child}|dotted" + (f"|{label}" if label else ""))
app = (repo / "web/src/lib/codes/lineage.ts").read_text()
if (here.parent / "stabileo-sources" / "lineage.ts").read_text() != app:
    errors.append("stabileo-sources/lineage.ts differs from web/src/lib/codes/lineage.ts; run make sync.building-codes")
registry = [f"{p}|{c}|solid" if k == "derives" else f"{p}|{c}|dotted" + (f"|{l}" if l else "")
            for k, p, c, l in re.findall(r"(derives|draws)\('([A-Za-z0-9]+)', '([A-Za-z0-9]+)'(?:, '([^']*)')?\)", app)]
if len(graph) < 30:
    errors.append(f"the README graph has {len(graph)} edges; the mermaid block was not read")
for edge in sorted(set(graph) ^ set(registry)):
    errors.append(f"edge {edge} is only in {'the README graph' if edge in graph else 'web/src/lib/codes/lineage.ts'}")

pages = sorted(p for p in docs.rglob("*.md") if "CIRSOC" not in p.relative_to(docs).parts[:-1])
for page in pages:
    for target in re.findall(r"\]\(([^)\s]+)\)", page.read_text()):
        path = target.split("#")[0]
        if path and not re.match(r"^[a-z]+:", path, re.I) and not (page.parent / path).exists():
            errors.append(f"{page.relative_to(docs)}: broken link {target}")
for page in pages:
    rel = page.relative_to(docs).as_posix()
    if rel != "README.md" and f"]({rel})" not in readme:
        errors.append(f"{rel} is not in the README index")

for name in ("COMPARISON.md", "VERIFICATION.md"):
    for path in re.findall(r"`((?:web|engine)/[^`]+\.(?:ts|rs))`", (docs / name).read_text()):
        if not (repo / path).exists():
            errors.append(f"{name} names {path}, which does not exist")
comparison = (docs / "COMPARISON.md").read_text()
computed = (repo / "web/src/lib/engine/design/other-codes/__tests__/code-comparison.test.ts").read_text()
errors += [f"COMPARISON.md does not cite {n}" for n in ("131.5", "126.2", "68.7", "114.8", "559", "538", "528", "890", "1128") if n not in comparison]
errors += [f"code-comparison.test.ts does not compute case {c}" for c in ("C1", "C2", "C3", "C5", "C6") if c not in computed]

if errors:
    sys.exit("\n".join(errors))
print(f"docs: {len(pages)} pages, {len(graph)} lineage edges, all consistent")
