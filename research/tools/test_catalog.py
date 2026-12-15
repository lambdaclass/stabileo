"""Negative tests for catalog.py: each mutation of a valid entry must be rejected.

  python3 -I research/tools/test_catalog.py [--online]
"""
import hashlib
import base64
import copy
import importlib.util
import json
from pathlib import Path
import os
import subprocess
import sys
import tempfile

import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
CATALOG = os.path.join(os.path.dirname(HERE), "papers.yaml")


def run(papers, *flags):
    with tempfile.NamedTemporaryFile("w", suffix=".yaml", delete=False) as f:
        yaml.safe_dump({"papers": papers}, f)
    env = dict(os.environ, RESEARCH_CATALOG=f.name)
    r = subprocess.run([sys.executable, "-I", os.path.join(HERE, "catalog.py"), "check", *flags],
                       env=env, capture_output=True, text=True)
    os.unlink(f.name)
    return r.returncode, r.stdout


def main():
    online = "--online" in sys.argv
    papers = yaml.safe_load(open(CATALOG))["papers"]
    base = [p for p in papers if p["id"] == "shauer-2025"]
    flags = () if online else ("--offline",)
    code, out = run(base, *flags)
    assert code == 0, out

    def mutated(f):
        m = copy.deepcopy(base)
        f(m[0])
        return m

    code, out = run(mutated(lambda p: p.update(status="published-figures-compared")), *flags)
    assert code != 0, out
    print("ok   rejects published-figures-compared without published evidence")

    spec = importlib.util.spec_from_file_location("catalog", os.path.join(HERE, "catalog.py"))
    catalog = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(catalog)
    urls = []
    catalog.get_json = lambda url: urls.append(url) or {"license": {"spdx_id": "MIT"}}
    errors = []
    catalog.check_links(base[0], errors)
    assert not errors, errors
    assert urls == [c["url"].replace("https://github.com/", "https://api.github.com/repos/")
                    + "/license?ref=" + c["commit"] for c in base[0]["code"]], urls
    assert base[0]["code"][0]["commit"] == json.loads((Path(CATALOG).parent / base[0]["implementation"] / "reference-results/MANIFEST.json").read_text())["reference_code"]["commit"]
    print("ok   licence requests use pinned commits, including the reproduced manifest revision")
    bsd = base64.b64encode(b"BSD 3-Clause License\n\nRedistributions of source code must retain the above copyright notice, ...\nRedistributions in binary form must reproduce the above copyright notice, ...\nNeither the name of the copyright holder nor the names of its\n   contributors ...\n\nThird-party: exprtk, MIT").decode()
    entry = copy.deepcopy(base[0])
    entry["code"] = [dict(entry["code"][0], license="BSD-3-Clause")]
    for content, expected in [(bsd, 0), (base64.b64encode(b"BSD 3-Clause License").decode(), 1)]:
        catalog.get_json = lambda url: {"license": {"spdx_id": "NOASSERTION"}, "content": content}
        errors = []
        catalog.check_links(entry, errors)
        assert len(errors) == expected, errors
    print("ok   a licence GitHub cannot classify is accepted only when the file holds every clause")

    doi = "10.5281/zenodo.24876324"
    crossref_url = "https://api.crossref.org/works/10.5281/zenodo.24876324"
    datacite_url = "https://api.datacite.org/dois/10.5281/zenodo.24876324"
    record = {"data": {"attributes": {
        "titles": [{"title": "Shear envelopes", "titleType": "Subtitle"}, {"title": "Mitigating  upper-story collapse (v8.3.0)"}],
        "creators": [
            {"name": "Carrone, Federico", "nameType": "Personal", "givenName": "Federico", "familyName": "Carrone"},
            {"name": "Stabileo Research", "nameType": "Organizational"},
        ],
        "publicationYear": "2026",
        "publisher": "Zenodo",
        "container": {},
    }}}
    datacite_block = {"title": "Mitigating upper-story collapse (v8.3.0)", "authors": ["Federico Carrone", "Stabileo Research"],
                      "year": 2026, "venue": "Zenodo"}

    def registry(responses):
        urls = []
        catalog.get_json = lambda url: urls.append(url) or copy.deepcopy(responses.get(url))
        return urls

    urls = registry({datacite_url: record})
    assert catalog.registry_block(doi) == ("DataCite", datacite_block)
    assert urls == [crossref_url, datacite_url], urls
    crossref_hit = {"message": {"title": ["A Crossref title"], "author": [{"given": "Ana", "family": "Paz"}],
                                "issued": {"date-parts": [[2025]]}, "container-title": ["A Journal"]}}
    urls = registry({crossref_url: crossref_hit, datacite_url: record})
    assert catalog.registry_block(doi) == ("Crossref", {"title": "A Crossref title", "authors": ["Ana Paz"], "year": 2025, "venue": "A Journal"})
    assert urls == [crossref_url], urls
    in_container = copy.deepcopy(record)
    in_container["data"]["attributes"].update(publisher={"name": "Zenodo"}, container={"title": "A Proceedings"})
    registry({datacite_url: in_container})
    assert catalog.registry_block(doi)[1]["venue"] == "A Proceedings"
    in_container["data"]["attributes"]["container"] = {}
    registry({datacite_url: in_container})
    assert catalog.registry_block(doi)[1]["venue"] == "Zenodo"
    print("ok   a DOI Crossref does not have is read from DataCite, with the main title, given-family authors and the publisher as venue")

    entry = {"id": "carrone-2026", "doi": doi, "crossref": dict(datacite_block)}
    registry({datacite_url: record})
    errors = []
    catalog.check_crossref(entry, errors)
    assert not errors, errors
    for field, wrong in [("title", "Mitigating upper-story collapse"), ("authors", ["Federico Carrone"]), ("year", 2025), ("venue", "arXiv")]:
        errors = []
        catalog.check_crossref(dict(entry, crossref=dict(datacite_block, **{field: wrong})), errors)
        assert len(errors) == 1 and f"crossref.{field}" in errors[0] and "DataCite says" in errors[0], (field, errors)
    registry({})
    errors = []
    catalog.check_crossref(entry, errors)
    assert errors == [f"carrone-2026: DOI {doi} not found in Crossref or DataCite"], errors
    print("ok   DataCite metadata must match the entry field by field, and a DOI in neither registry is rejected")
    marked = copy.deepcopy(base)
    marked[0]["crossref"]["title"] = "A <i>phase-field</i> method"
    assert json.loads(catalog.export_text(marked))["papers"][0]["crossref"]["title"] == "A phase-field method"
    assert marked[0]["crossref"]["title"] == "A <i>phase-field</i> method"
    with tempfile.TemporaryDirectory() as tmp:
        catalog.ROOT = os.path.join(tmp, "research")
        implementation = Path(catalog.ROOT) / base[0]["implementation"]
        (implementation / "reference-results").mkdir(parents=True)
        reference = implementation / "reference-results/data.csv"
        reference.write_text("reference")
        manifest = implementation / "reference-results/MANIFEST.json"
        manifest_text = json.dumps({"files_sha256": {"data.csv": hashlib.sha256(reference.read_bytes()).hexdigest()}})
        manifest.write_text(manifest_text)
        (implementation / "VALIDATION.json").write_text(json.dumps({"checks": [{"passed": True, "metric": "error", "observed": 0, "tolerance": 0.01}]}))
        comparison = implementation / "PUBLISHED_COMPARISON.json"
        good_row = {"name": "peak load", "source": "paper figure 3", "reference": 2.0, "computed": 2.002, "unit": "kN", "metric": "relative error", "observed": 0.001, "tolerance": 0.01, "passed": True}
        comparison.write_text(json.dumps({"checks": [good_row]}))
        entry = mutated(lambda p: p.update(status="published-figures-compared", reproduced_published_results=True))[0]
        errors = []
        catalog.check_entry(entry, errors)
        assert not errors, errors
        (implementation / "reference-results/published_comparison.json").write_text(json.dumps([{"row": "paper data, not a check list"}]))
        catalog.check_entry(entry, errors)
        assert not errors, errors
        comparison = comparison.replace(implementation / "reference-results/published_comparison.json")
        catalog.check_entry(entry, errors)
        assert not errors, errors
        entry["reproduced_published_results"] = False
        catalog.check_entry(entry, errors)
        assert errors
        entry["reproduced_published_results"] = True
        comparison.write_text('{"checks": []}')
        errors = []
        catalog.check_entry(entry, errors)
        assert errors
        for change in [{"name": ""}, {"computed": 2.2}, {"metric": "error"}, {"reference": 0.0, "computed": 0.0}, {"reference": None}]:
            comparison.write_text(json.dumps({"checks": [{**good_row, **change}]}))
            errors = []
            catalog.check_entry(entry, errors)
            assert errors, change
        curve = {k: v for k, v in good_row.items() if k not in ("reference", "computed")}
        for points, expected in [(37, 1), (1, 1), (None, 1)]:
            comparison.write_text(json.dumps({"checks": [{**curve, "points": points}]}))
            errors = []
            catalog.check_entry(entry, errors)
            assert len(errors) == expected, (points, errors)
        absolute = {**good_row, "metric": "absolute error", "observed": 0.002}
        comparison.write_text(json.dumps({"checks": [absolute]}))
        errors = []
        catalog.check_entry(entry, errors)
        assert not errors, errors
        entry["reproduced_published_results"] = False
        for bad in [{}, {"files_sha256": {}}, {"files_sha256": {"data.csv": "invalid"}}, {"files_sha256": {"data.csv": "0" * 64}}]:
            manifest.write_text(json.dumps(bad))
            errors = []
            catalog.check_entry(entry, errors)
            assert errors, bad
        manifest.write_text(manifest_text)
        (implementation / "VALIDATION.json").write_text('{"checks": []}')
        errors = []
        catalog.check_entry(entry, errors)
        assert errors, "empty validation checks"
        for change in [{"passed": "false"}, {"passed": 1}, {"tolerance": -1}, {"observed": True}, {"observed": 1}, {"observed": float("nan")}]:
            check = {"passed": True, "metric": "error", "observed": 0, "tolerance": 0.01, **change}
            (implementation / "VALIDATION.json").write_text(json.dumps({"checks": [check]}))
            errors = []
            catalog.check_entry(entry, errors)
            assert errors, change
    print("ok   validates status-specific evidence and strips display title markup")

    for host in ["github.com", "gitlab.com", "zenodo.org", "doi.org"]:
        code, out = run(mutated(lambda p: p["code"][0].update(url=f"https://{host}/example")), "--offline")
        assert code == 0, out
    for url in ["javascript:alert(1)", "data:text/html,test", "http://github.com/example",
                "https://unknown.example/repo", "https://github.com.evil.example/repo",
                "https://github.com@evil.example/repo", "https://github.com:invalid/repo", None]:
        code, out = run(mutated(lambda p: p["code"][0].update(url=url)), "--offline")
        assert code != 0 and "code URL must use HTTPS" in out, (url, out)
        print("ok   rejects code URL", repr(url))

    cases = {
        "string boolean": lambda p: p.update(reproduced_published_results="false"),
        "integer boolean": lambda p: p.update(reproduced_published_results=1),
        "published claim without comparison": lambda p: p.update(status="published-figures-compared", reproduced_published_results=True),
        "interactive is not a status": lambda p: p.update(status="interactive"),
        "missing code commit": lambda p: p["code"][0].pop("commit"),
        "mutable code ref": lambda p: p["code"][0].update(commit="main"),
        "unknown area": lambda p: p.update(area="astrology"),
        "unknown status": lambda p: p.update(status="certified"),
        "missing summary": lambda p: p.pop("summary"),
        "contact without source": lambda p: p.update(contacts=[{"name": "X"}]),
        "validated without evidence": lambda p: p.update(status="numerically-validated", implementation="templates"),
        "duplicate id": None,
        "summary from reference code": lambda p: p.update(summary="unsupported summary", summary_source="reference-code"),
        "summary from memory": lambda p: p.update(summary="unsupported summary", summary_source="title and prior knowledge"),
        "summary without source": lambda p: p.update(summary="unsupported summary", summary_source=None),
        "non-boolean final review": lambda p: p.update(final_review="yes"),
        "final review without a numbered round": lambda p: p.update(final_review=True, reviews=[]),
    }
    if online:
        zenodo = [p for p in papers if p["doi"].startswith("10.5281/zenodo.")][:1]
        assert zenodo, "no DataCite-registered entry to check online"
        code, out = run(zenodo)
        assert code == 0, out
        wrong = copy.deepcopy(zenodo)
        wrong[0]["crossref"]["year"] = 1999
        code, out = run(wrong)
        assert code != 0 and "DataCite says" in out, out
        print("ok   a Zenodo DOI is verified against DataCite online")
        cases["wrong year"] = lambda p: p["crossref"].update(year=1999)
        cases["wrong author"] = lambda p: p["crossref"].update(authors=["Someone Else"])
        cases["unknown DOI"] = lambda p: p.update(doi="10.9999/does-not-exist-stabileo")
    failures = 0
    for name, f in cases.items():
        papers_m = base + copy.deepcopy(base) if f is None else mutated(f)
        code, out = run(papers_m, *flags)
        ok = code != 0
        failures += not ok
        print(("ok  " if ok else "FAIL"), "rejects", name)
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
