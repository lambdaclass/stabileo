# OpenTimestamps proofs (v8.3.0)

These [OpenTimestamps](https://opentimestamps.org) proofs show that the v8.3.0 release existed no later than the Bitcoin block the proofs are anchored in.

| File | Proof | SHA-256 of the stamped file |
|---|---|---|
| [`../ZENODO_DOIS.json`](../ZENODO_DOIS.json) | [`../ZENODO_DOIS.json.ots`](../ZENODO_DOIS.json.ots) | `ff2234c687b8437b7a9fefe25b656769e8fc86993d02b03cdfcb87dedd569e78` |
| [`PORTFOLIO_SHA256SUMS_v8.3.0.txt`](PORTFOLIO_SHA256SUMS_v8.3.0.txt) | [`PORTFOLIO_SHA256SUMS_v8.3.0.txt.ots`](PORTFOLIO_SHA256SUMS_v8.3.0.txt.ots) | `bc1eeab9799bc8e2fc0c5f548935c67660c7686a3635b5694e809db064b8c2d2` |

`PORTFOLIO_SHA256SUMS_v8.3.0.txt` lists SHA-256 hashes for 1,244 files:

- `ZENODO_DOIS.json`, the full-portfolio tarball, and its `SHA256SUMS-v8.3.0.txt` (Zenodo DOI `10.5281/zenodo.24876554`)
- all 61 per-paper Zenodo files: 19 manuscripts, 4 supplements, 19 artifact zips, and 19 SHA256SUMS files
- all 1,180 public source and proof files inside the full-portfolio tarball

Timestamping that one manifest therefore timestamps every file it lists. Internal files that were excluded from the public archive are not listed.

Both proofs were submitted on 2026-12-05 to four independent public calendars:

- `alice.btc.calendar.opentimestamps.org`
- `bob.btc.calendar.opentimestamps.org`
- `finney.calendar.eternitywall.com`
- `btc.calendar.catallaxy.com`

## Verify it yourself

```bash
pip install opentimestamps-client     # provides the `ots` command

# Each .ots proof sits next to the file it stamps, so no extra flags are needed.
# (Optional) Fetch the Bitcoin attestation from the calendars. This works once
# the calendar's transaction confirms, usually within a few hours of stamping.
ots upgrade ZENODO_DOIS.json.ots
ots upgrade timestamps/PORTFOLIO_SHA256SUMS_v8.3.0.txt.ots

# Inspect the proof and check it against Bitcoin.
ots info   ZENODO_DOIS.json.ots
ots verify ZENODO_DOIS.json.ots
ots verify timestamps/PORTFOLIO_SHA256SUMS_v8.3.0.txt.ots
```

`ots verify` checks the proof against Bitcoin block headers through a Bitcoin node. You can also drop the file and its `.ots` proof into the web verifier at <https://opentimestamps.org>, which needs no node.

To check individual files against the manifest:

```bash
# Release metadata and per-paper Zenodo files: download them into dist/zenodo/, then
# run from the repository root
grep -E '  (ZENODO_DOIS.json|dist/zenodo/)' timestamps/PORTFOLIO_SHA256SUMS_v8.3.0.txt | sha256sum -c

# Source and proof files: extract the Zenodo tarball, then run from the extraction directory
grep '  research-structural-engineering-v8.3.0/' /path/to/PORTFOLIO_SHA256SUMS_v8.3.0.txt | sha256sum -c
```
