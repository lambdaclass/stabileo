#!/usr/bin/env python3
"""Rerun paper 19's independent OpenSeesPy check (SDOF parity + 4- and 8-storey shear chains) on the extended catalog.

    nix develop .#seismic --command python3.12 earthquake-benchmark/code/run_paper19_opensees_extended.py [out.json]

OpenSeesPy 3.8.0 is built for CPython 3.12, hence python3.12 rather than python3.

The paper's own outputs are untouched. Messages saying "149" come from the paper's script; counts in the JSON use
every record in the extended catalog.
"""
import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "papers/tier-a/19-nonlinear-seismic-pounding/code"))
import verify_opensees_pounding as v  # noqa: E402

DATA = ROOT / "earthquake-benchmark/data"


def load_extended():
    manifest = json.loads((DATA / "extended_catalog_manifest.json").read_text())
    npz = np.load(DATA / "extended_catalog_waveforms.npz")
    recs = []
    for r in manifest["records"]:
        raw = npz[r["record_id"]].astype(np.float64) * float(r["int16_scale_ms2"])
        dt = float(r["dt_s"])
        acc = np.zeros(len(raw) + int(round(v.TAIL_S / dt)), dtype=np.float64)
        acc[: len(raw)] = raw
        recs.append({**r, "acc": acc, "dt": dt})
    return recs


v.load_149_records = load_extended
v.OUT_JSON = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "earthquake-benchmark/results/paper19-opensees-extended.json"
v.main()
