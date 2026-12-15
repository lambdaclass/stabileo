#!/usr/bin/env python3
"""Export the 149-record real earthquake catalog into compact little-endian binary
for Stabileo's native Rust parallel IDA engine (`stabileo_ida`)."""

import json
import os
import struct
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
NPZ_PATH = os.path.join(REPO_ROOT, "earthquake-benchmark", "data", "real_catalog_waveforms.npz")
MAN_PATH = os.path.join(REPO_ROOT, "earthquake-benchmark", "data", "catalog_manifest.json")
OUT_PATH = os.path.join(HERE, "catalog_149eq.bin")


def main():
    data = np.load(NPZ_PATH, allow_pickle=True)
    with open(MAN_PATH, "r") as f:
        recs = json.load(f)["records"]

    with open(OUT_PATH, "wb") as out:
        out.write(struct.pack("<I", len(recs)))
        for r in recs:
            rid = r["record_id"].encode("utf-8")
            ev = r["record_id"].split("_")[0].encode("utf-8")
            reg = r["regime"].encode("utf-8")
            ag = data[r["record_id"]].astype(np.float64) * float(r["int16_scale_ms2"])
            dt = float(r["dt_s"])
            out.write(struct.pack("<HHH", len(rid), len(ev), len(reg)))
            out.write(rid + ev + reg)
            out.write(struct.pack("<dI", dt, len(ag)))
            out.write(ag.tobytes())

    size_mb = os.path.getsize(OUT_PATH) / (1024 * 1024)
    print(f"Exported {len(recs)} records to {OUT_PATH} ({size_mb:.2f} MB)")


if __name__ == "__main__":
    main()
