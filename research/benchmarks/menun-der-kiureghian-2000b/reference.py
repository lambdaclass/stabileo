# -*- coding: utf-8 -*-
import json
import math
from pathlib import Path

here = Path(__file__).parent
case = json.loads((here.parents[2] / 'engine/tests/benchmarks/menun_der_kiureghian_2000b.json').read_text(encoding='utf-8'))
r = case['records']
G = 9.81
MASK = 0xFFFFFFFF


def imul(a, b):
    return (a * b) & MASK


def mulberry32(state):
    state = (state + 0x6D2B79F5) & MASK
    t = state
    t = imul(t ^ (t >> 15), t | 1)
    t ^= (t + imul(t ^ (t >> 7), t | 61)) & MASK
    return state, ((t ^ (t >> 14)) & MASK) / 4294967296.0


fr = r['frequencies']
df = (fr['to'] - fr['from']) / (fr['count'] - 1)
omegas = [2 * math.pi * (fr['from'] + df * k) for k in range(fr['count'])]
wg, zg = 2 * math.pi * r['groundFrequencyHz'], r['groundDamping']
wf, zf = 2 * math.pi * r['highPassHz'], r['highPassDamping']


def psd(w):
    g, h = (w / wg) ** 2, (w / wf) ** 2
    return (1 + 4 * zg * zg * g) / ((1 - g) ** 2 + 4 * zg * zg * g) * h * h / ((1 - h) ** 2 + 4 * zf * zf * h)


s = [psd(w) for w in omegas]
variance = sum(s) / 2
env = r['envelope']


def envelope(t):
    if t < env['rise']:
        return (t / env['rise']) ** 2
    if t <= env['strongEnd']:
        return 1.0
    return math.exp(-env['decay'] * (t - env['strongEnd']))


state = r['seed']
out = []
for _ in range(r['count']):
    pair = []
    for rms in (r['rmsG'], r['rmsG'] * r['minorRatio']):
        scale = rms * G / math.sqrt(variance)
        phases = []
        for _k in omegas:
            state, u = mulberry32(state)
            phases.append(2 * math.pi * u)
        series = [envelope(n * r['dt']) * scale * sum(math.sqrt(sk) * math.cos(w * n * r['dt'] + p) for w, sk, p in zip(omegas, s, phases))
                  for n in range(r['steps'] + 1)]
        strong = [a for n, a in enumerate(series) if env['rise'] <= n * r['dt'] <= env['strongEnd']]
        pair.append({'pga': max(abs(a) for a in series), 'strongRms': math.sqrt(sum(a * a for a in strong) / len(strong)),
                     'at5s': series[int(round(5 / r['dt']))]})
    out.append(pair)

result = {'records': out, 'variance': variance}
(here / 'reference-results' / 'records.json').write_text(json.dumps(result, indent=1) + '\n', encoding='utf-8')
print(f"{len(out)} record pairs, mean PGA {sum(p[0]['pga'] for p in out) / len(out) / G:.3f} g along X")
