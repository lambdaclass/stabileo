import json
from pathlib import Path

CASE = Path(__file__).parents[3] / 'engine/tests/benchmarks/bathe_dvorkin_1986.json'

if __name__ == '__main__':
    refs = json.loads(CASE.read_text())['references']
    assert refs['hemisphereConverged'] < refs['hemisphere'] and refs['roof'] > 0 and refs['cylinder'] > 0
    out = {k: refs[k] for k in ('roof', 'cylinder', 'hemisphere', 'hemisphereConverged', 'source')}
    (Path(__file__).parent / 'reference-results/references.json').write_text(json.dumps(out, indent=2) + '\n')
    print(json.dumps(out))
