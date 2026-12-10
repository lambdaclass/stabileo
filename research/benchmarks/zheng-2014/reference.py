# -*- coding: utf-8 -*-
import json
import math
from pathlib import Path

CASE = Path(__file__).parents[3] / 'engine/tests/benchmarks/zheng_2014.json'

if __name__ == '__main__':
    case = json.loads(CASE.read_text())
    octet_struts, octet_length = 24, math.sqrt(2) / 2
    kelvin_struts, kelvin_length = 24, math.sqrt(2) / 4
    out = {
        'octet': {
            'strutsPerCell': octet_struts,
            'strutLength': octet_length,
            'connectivity': 12,
            'relativeDensityOverRadiusSquared': octet_struts * math.pi * octet_length,
            'modulusOverRelativeDensity': 1 / 9,
            'exponent': 1,
        },
        'kelvin': {
            'strutsPerCell': kelvin_struts,
            'strutLength': kelvin_length,
            'connectivity': 4,
            'relativeDensityOverRadiusSquared': kelvin_struts * math.pi * kelvin_length,
            'exponent': 2,
        },
        'maxwellConnectivity3d': 6,
        'radii': case['radii'],
    }
    (Path(__file__).parent / 'reference-results/closed_form.json').write_text(json.dumps(out, indent=2) + '\n')
    print(json.dumps(out))
