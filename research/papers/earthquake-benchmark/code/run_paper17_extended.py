#!/usr/bin/env python3
"""Rerun paper 17's earthquake study on the extended catalog without touching the paper's own outputs.

    uv run --with numpy --with scipy python3 earthquake-benchmark/code/run_paper17_extended.py [out.json]

Defaults to earthquake-benchmark/results/paper17-extended.json. The study's printout says "/149" because the
denominator is hard-coded in its messages; the rates in the JSON use the real record count.
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "papers/tier-a/17-sharp-seismic-joint-separation/code"))
import run_earthquake_study as study  # noqa: E402

study.MANIFEST_PATH = study.DATA_DIR / "extended_catalog_manifest.json"
study.WAVEFORMS_PATH = study.DATA_DIR / "extended_catalog_waveforms.npz"
study.OUT_JSON = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "earthquake-benchmark/results/paper17-extended.json"
study.main()
