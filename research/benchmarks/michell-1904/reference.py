# -*- coding: utf-8 -*-
import json
import math
from pathlib import Path

CASE = Path(__file__).parents[3] / 'engine/tests/benchmarks/michell_1904.json'

if __name__ == '__main__':
    case = json.loads(CASE.read_text())
    a, load, stress = 1.0, 1.0, 1.0
    out = {
        'problem': 'unit load P midway between two pins 2a = 2 apart, stress limit sigma = 1',
        'leastVolume': (1 + math.pi / 2) * load * a / stress,
        'divisions': case['divisions'],
    }
    (Path(__file__).parent / 'reference-results/closed_form.json').write_text(json.dumps(out, indent=2) + '\n')
    print(out['leastVolume'])
