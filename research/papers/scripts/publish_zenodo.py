#!/usr/bin/env python3
"""Official Zenodo REST API v1 uploader for research-structural-engineering.

Supports:
  - Full-portfolio Restricted/Embargoed/Open timestamp deposits (reads .zenodo.json)
  - Per-paper preprint + companion artifact deposits for all 19 papers (01–19)
  - Safe-by-default --draft mode (reserves permanent DOI without irrevocable publish)
  - --reserve-only mode (reserves DOI + writes metadata before building/uploading files)
  - --sandbox mode (tests against https://sandbox.zenodo.org)
  - Streaming multi-MB uploads via Zenodo's Bucket API (stdlib only, zero external deps)

Usage examples:
  # 1. Safe Restricted full-portfolio draft (prints Reserved DOI & review URL):
  ZENODO_TOKEN=... python3 scripts/publish_zenodo.py --mode portfolio --access restricted --draft

  # 2. Publish that Restricted full-portfolio timestamp permanently:
  ZENODO_TOKEN=... python3 scripts/publish_zenodo.py --mode portfolio --access restricted --publish

  # 3. Upload a single paper (manuscript PDF + artifacts zip + SHA256SUMS):
  ZENODO_TOKEN=... python3 scripts/publish_zenodo.py --mode paper --paper 01 --access restricted --draft

  # 4. Upload ALL 19 papers individually as restricted drafts (writes DOIs to dist/zenodo/zenodo_uploads_v<VER>.json):
  ZENODO_TOKEN=... python3 scripts/publish_zenodo.py --mode all-papers --access restricted --draft

  # 5. Dry-run against Zenodo Sandbox:
  ZENODO_TOKEN=... python3 scripts/publish_zenodo.py --sandbox --mode all-papers --access restricted --draft
"""

from __future__ import annotations

import argparse
import http.client
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST_ZENODO = ROOT / "dist" / "zenodo"
ZENODO_JSON = ROOT / ".zenodo.json"

DEFAULT_CREATORS = [
    {
        "name": "Carrone, Federico",
        "affiliation": "Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina; Stabileo",
    },
    {
        "name": "Chesta, Bautista",
        "affiliation": "Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina; Stabileo",
    },
    {
        "name": "Kingston, Diego",
        "affiliation": "Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina; Stabileo",
    },
]

PAPER_META = {
    "01": {
        "slug": "01-first-yield-collapse-clock",
        "title": "First Yield Sets the Small-Noise Collapse Exponent in Elastoplastic P-Delta Oscillators",
        "venue": "Journal of the Mechanics and Physics of Solids (JMPS)",
        "description": (
            "Reproducible verification artifacts, official Elsevier elsarticle JMPS Main (88 pp., "
            "Theorems 1-7, Appendices A.1-A.13) + Electronic Supplementary Material (16 pp.) bundle "
            "(with Highlights), 4-page Engineering Practice Companion, zero-sorry Lean 4 formalization "
            "(FirstYieldCollapseClock/DualFrameDichotomy.lean, 21 machine-checked finite-dimensional "
            "algebraic, matrix, and exact rational witness theorems), "
            "white-noise BAOAB/quadrature/optimal-control suite (verify_flagship_a.py, 16,500 audited "
            "trajectories), finite-correlation Ornstein-Uhlenbeck audit suite (verify_ou_extension.py, "
            "60,000+ zero-censoring paths), and kinetic hardening + coupled rank-one dual-frame dichotomy "
            "suite (verify_dual_frame_dichotomy.py, dual_frame_dichotomy_data.json, numerical Kamke "
            "box-covering audits & BAOAB-Moreau ensembles) for 'First Yield Sets the Small-Noise "
            "Collapse Exponent in Elastoplastic P-Delta Oscillators' by F. Carrone, B. Chesta, and D. Kingston."
        ),
        "keywords": [
            "elastoplastic oscillator",
            "P-Delta instability",
            "Freidlin-Wentzell large deviations",
            "Moreau sweeping process",
            "Ornstein-Uhlenbeck noise",
            "hardening phase transition",
            "dual-frame load redistribution",
            "Lean 4",
        ],
    },
    "04": {
        "slug": "04-legendre-anti-inversion-stabileo",
        "title": "Mitigating Upper-Story Seismic Collapse Localization in Steel Moment Frames via Sturm-Liouville Legendre Shear Envelopes",
        "venue": "Earthquake Engineering & Structural Dynamics (EESD)",
        "description": (
            "Reproducible verification artifacts, EESD LaTeX submission bundle (29 pp.), 4-page "
            "Engineering Practice Companion, OpenSeesPy 3.8.0 component/oracle/IDA verification "
            "scripts (verify_flagship_c.py, verify_imk_and_diaphragm.py, adjudicate_6_opensees.py), "
            "149-record / 21-earthquake strong-motion manifest, and archived 99,028-trial Stabileo "
            "Rust banded-Woodbury IMKBilin IDA campaign JSON datasets for 'Mitigating Upper-Story "
            "Seismic Collapse Localization in Steel Moment Frames via Sturm-Liouville Legendre Shear "
            "Envelopes' by F. Carrone, B. Chesta, and D. Kingston."
        ),
        "keywords": [
            "steel moment frames",
            "upper-story collapse localization",
            "Sturm-Liouville Legendre modes",
            "incremental dynamic analysis",
            "Chopra-McKenna modal damping",
            "IMKBilin",
            "OpenSeesPy",
            "Stabileo",
        ],
    },
    "14": {
        "slug": "14-rare-gap-buckling",
        "title": "Rare-Gap Buckling in Intermittently Supported Members",
        "venue": "SIAM Journal on Applied Mathematics (SIAP)",
        "description": (
            "Reproducible verification artifacts, SIAM LaTeX Main + Supplementary Materials bundle, "
            "4-page Engineering Practice Companion, Python symbolic/FEM verifier (verify_rare_gap.py), "
            "and 52-theorem zero-sorry Lean 4 library (RareGapBuckling/) for 'Rare-Gap Buckling in "
            "Intermittently Supported Members' by F. Carrone, B. Chesta, and D. Kingston."
        ),
        "keywords": [
            "rare-gap buckling",
            "symplectic transfer matrix",
            "Thompson metric",
            "Gumbel extreme value theory",
            "structural stability",
            "Lean 4",
        ],
    },
    "15": {
        "slug": "15-spectral-load-capacity-certification",
        "title": "What Can a Complete Vibration Spectrum Certify About Static Load Capacity?",
        "venue": "SIAM Journal on Applied Mathematics (SIAP)",
        "description": (
            "Reproducible verification artifacts, SIAM LaTeX Main + Supplementary Materials bundle, "
            "4-page Engineering Practice Companion, 55-digit Krawczyk interval verifier "
            "(verify_krawczyk_certificates.py, 11/11 checks), 2D FE validation archive, and 38-theorem "
            "zero-sorry Lean 4 library (SpectralLoadCapacity/) for 'What Can a Complete Vibration "
            "Spectrum Certify About Static Load Capacity?' by F. Carrone, B. Chesta, and D. Kingston."
        ),
        "keywords": [
            "inverse spectral theory",
            "structural health monitoring",
            "plastic limit analysis",
            "Jacobi matrices",
            "Krawczyk interval certification",
            "Lean 4",
        ],
    },
    "16": {
        "slug": "16-price-of-no-preview-isolation",
        "title": "The Price of Having No Preview in Stroke-Limited Seismic Isolation",
        "venue": "SIAM Journal on Control and Optimization (SICON)",
        "description": (
            "Reproducible verification artifacts, SIAM LaTeX Main + Supplementary Materials bundle, "
            "4-page Engineering Practice Companion, standalone 6-suite pure directed-rounding verifier "
            "(independent_verifier.py), 149-record / 21-earthquake benchmark manifest, and 76-theorem "
            "zero-sorry Lean 4 library (NoPreviewIsolation/) for 'The Price of Having No Preview in "
            "Stroke-Limited Seismic Isolation' by F. Carrone, B. Chesta, and D. Kingston."
        ),
        "keywords": [
            "minimax optimal control",
            "nonanticipative policies",
            "preview control",
            "delayed observation",
            "seismic base isolation",
            "Lean 4",
        ],
    },
    "17": {
        "slug": "17-sharp-seismic-joint-separation",
        "title": "Sharp Bounds on Seismic Separation under a Common Response-Spectrum Constraint",
        "venue": "SIAM Journal on Applied Mathematics (SIAP)",
        "description": (
            "Reproducible verification artifacts, SIAM siamart220329 LaTeX submission bundle, "
            "4-page Engineering Practice Companion, exact-rational primal/dual certificate archive "
            "(certificates.json) and standalone zero-tolerance directed-rounding interval verifier "
            "(verify_seismic_joint.py, mpmath.iv dps=30, 4 packages), 149-record / 21-earthquake "
            "continuous-time benchmark (run_earthquake_study.py), and 50-theorem zero-sorry Lean 4 "
            "library (SeismicJointSeparation/) for 'Sharp Bounds on Seismic Separation under a Common "
            "Response-Spectrum Constraint' by F. Carrone, B. Chesta, and D. Kingston."
        ),
        "keywords": [
            "seismic pounding",
            "building separation",
            "response spectrum constraint",
            "SRSS combination",
            "Radon measure duality",
            "two-scale convergence",
            "interval arithmetic",
            "Lean 4",
        ],
    },
    "06": {
        "slug": "06-rocking-overturning",
        "title": "Minimum Arias Intensity for Rocking Block Overturning",
        "venue": "Earthquake Engineering & Structural Dynamics (EESD)",
        "description": (
            "Reproducible verification artifacts, EESD LaTeX submission bundle, 4-page Engineering "
            "Practice Companion, 60/80-digit outward-rounded mpmath.iv witness archive "
            "(certified_witnesses.json), nonlinear shooting verifiers, and zero-sorry Lean 4 library "
            "(RockingOverturning/, 35 mapped theorems verified via #print axioms) by F. Carrone, "
            "B. Chesta, and D. Kingston."
        ),
        "keywords": [
            "rocking block",
            "Arias intensity",
            "overturning phase transition",
            "hybrid dynamics",
            "interval arithmetic",
            "Lean 4",
        ],
    },
    "07": {
        "slug": "07-friction-pendulum-arias",
        "title": "Minimum Arias Intensity for Friction-Pendulum Base Isolators",
        "venue": "Earthquake Engineering & Structural Dynamics (EESD)",
        "description": (
            "Reproducible verification artifacts, EESD LaTeX submission bundle, 4-page Engineering "
            "Practice Companion, 65-digit working-precision coexistence archive "
            "(certified_coexistence.json), Den Hartog comparison scripts, and zero-sorry Lean 4 library "
            "(FrictionIsolator/, 41 selected theorems verified via #print axioms) by F. Carrone, "
            "B. Chesta, and D. Kingston."
        ),
        "keywords": [
            "friction pendulum system",
            "base isolation",
            "Arias intensity",
            "Filippov differential inclusions",
            "phase cascade",
            "Lean 4",
        ],
    },
    "08": {
        "slug": "08-continuum-fem-prager-synge",
        "title": "Exact-Rational 3D Continuum Finite-Element Certification via Alfeld H(div) Reconstruction and Lean 4",
        "venue": "Computer Methods in Applied Mechanics and Engineering (CMAME)",
        "description": (
            "Reproducible verification artifacts, official Elsevier elsarticle CMAME submission bundle, "
            "4-page Engineering Practice Companion, 22-case 3D global/local/unsplit comparator data "
            "(v4_3d_global_comparison.json), certstruct Python SDK, and zero-sorry Lean 4 library "
            "(ContinuumFEM/, 96 audited core theorems out of 137 public + 76 private declarations) "
            "by F. Carrone, B. Chesta, and D. Kingston."
        ),
        "keywords": [
            "Prager-Synge hypercircle",
            "Alfeld split",
            "a posteriori error estimation",
            "exact rational arithmetic",
            "finite element verification",
            "Lean 4",
        ],
    },
    "02": {
        "slug": "02-continuum-rigid-plastic-commutation",
        "title": "Commutation Regimes, Tricriticality, and Radiation-Gap Noncommutation in the Dynamic Rigid-Plastic Limit of a Damped Shear Bar",
        "venue": "International Journal of Solids and Structures (IJSS) / JMPS",
        "description": (
            "Manuscript PDF, Typst source, figures, and Python verification suite (verify_flagship_b.py) "
            "for 'Commutation Regimes, Tricriticality, and Radiation-Gap Noncommutation in the Dynamic "
            "Rigid-Plastic Limit of a Damped Shear Bar' by F. Carrone, B. Chesta, and D. Kingston."
        ),
        "keywords": ["rigid-plastic limit", "continuum mechanics", "shear bar", "tricriticality", "elastoplasticity"],
    },
    "03": {
        "slug": "03-dynamic-drucker-prager",
        "title": "Singular Stiffness Limits, Dynamic Collapse-Mode Inversion, and Critical-Excitation Energy Bounds in Elastoplastic Frames",
        "venue": "IJSS / JMPS / EESD",
        "description": (
            "Manuscript PDF, 4-page Engineering Practice Companion, Typst sources, figures, and "
            "verification scripts for 'Singular Stiffness Limits, Dynamic Collapse-Mode Inversion, and "
            "Critical-Excitation Energy Bounds in Elastoplastic Frames' by F. Carrone, B. Chesta, and D. Kingston."
        ),
        "keywords": ["elastoplastic frames", "collapse-mode inversion", "singular stiffness limit", "critical excitation"],
    },
    "05": {
        "slug": "05-universal-seismic-energy",
        "title": "Worst-Case Seismic Energy of Nonlinear Structures: Action-Dissipation Quasipotentials, Phase Transitions, and the Breakdown of Equivalent Linearization",
        "venue": "EESD / Earthquake Spectra",
        "description": (
            "Manuscript PDF, Typst source, figures, and numerical verification suite for 'Worst-Case "
            "Seismic Energy of Nonlinear Structures: Action-Dissipation Quasipotentials, Phase "
            "Transitions, and the Breakdown of Equivalent Linearization' by F. Carrone, B. Chesta, and D. Kingston."
        ),
        "keywords": ["seismic energy", "nonlinear structures", "quasipotentials", "equivalent linearization"],
    },
    "09": {
        "slug": "09-stochastic-fragility-risk",
        "title": "Certified Probabilistic Collapse Risk Above B*: Non-Asymptotic Weighted-Chi^2 and Sub-Gaussian Fragility Envelopes in Lean 4",
        "venue": "Structural Safety",
        "description": (
            "Manuscript PDF, 4-page Engineering Practice Companion, verification scripts, and 35-theorem "
            "zero-sorry Lean 4 library (StochasticFragility/) for 'Certified Probabilistic Collapse Risk "
            "Above B*' by F. Carrone, B. Chesta, and D. Kingston."
        ),
        "keywords": ["stochastic fragility", "sub-Gaussian concentration", "spectral bandwidth", "Lean 4"],
    },
    "10": {
        "slug": "10-frictional-limit-analysis",
        "title": "Unloadable Contacts, Split-Slip Discontinuities, and End-to-End Certified Lower Bounds for Non-Associative Frictional Limit Analysis",
        "venue": "IJSS / CMAME",
        "description": (
            "Manuscript PDF, 4-page Engineering Practice Companion, Rust frictional limit-analysis solver, "
            "exact-rational 2D/3D certificates, and zero-sorry Lean 4 library (FrictionalDuality/) for "
            "'Unloadable Contacts, Split-Slip Discontinuities, and End-to-End Certified Lower Bounds for "
            "Non-Associative Frictional Limit Analysis' by F. Carrone, B. Chesta, and D. Kingston."
        ),
        "keywords": ["frictional limit analysis", "dry-joint masonry", "non-associative plasticity", "Lean 4"],
    },
    "11": {
        "slug": "11-geomechanics-limit-analysis",
        "title": "End-to-End Certified Lower Bounds for Non-Associative Cohesive-Frictional Geomechanics: General Dilation Angle, Davis Equivalence Breakdown, and Exact-Q Certification",
        "venue": "Computers and Geotechnics",
        "description": (
            "Manuscript PDF, 4-page Engineering Practice Companion, exact-rational certificates, and "
            "zero-sorry Lean 4 library (GeomechanicsLimit/) for 'End-to-End Certified Lower Bounds for "
            "Non-Associative Cohesive-Frictional Geomechanics' by F. Carrone, B. Chesta, and D. Kingston."
        ),
        "keywords": ["geomechanics", "non-associative plasticity", "Davis equivalence", "limit analysis", "Lean 4"],
    },
    "12": {
        "slug": "12-certified-truss-opt",
        "title": "Globally Certified Minimum-Weight Truss Optimization with Euler Buckling and Singular Optima",
        "venue": "Structural and Multidisciplinary Optimization (SMO)",
        "description": (
            "Manuscript PDF, exact-rational Positivstellensatz certificates, verification code, and "
            "zero-sorry Lean 4 library (CertifiedTrussOpt/) for 'Globally Certified Minimum-Weight Truss "
            "Optimization with Euler Buckling and Singular Optima' by F. Carrone, B. Chesta, and D. Kingston."
        ),
        "keywords": ["truss optimization", "Euler buckling", "singular optima", "Positivstellensatz", "Lean 4"],
    },
    "13": {
        "slug": "13-tensegrity-cables",
        "title": "Formally Verified Static Tensegrity Superstability and 1-DOF Unilateral Cable Snap-Back Bounds",
        "venue": "IJSS / Journal of Sound and Vibration (JSV)",
        "description": (
            "Manuscript PDF, exact-rational LDL^T stress-matrix certificates, verification code, and "
            "zero-sorry Lean 4 library (TensegrityCables/) for 'Formally Verified Static Tensegrity "
            "Superstability and 1-DOF Unilateral Cable Snap-Back Bounds' by F. Carrone, B. Chesta, and D. Kingston."
        ),
        "keywords": ["tensegrity", "superstability", "unilateral cables", "LDL^T certification", "Lean 4"],
    },
    "18": {
        "slug": "18-3d-biaxial-torsion",
        "title": "Energy Lower Bounds for Idealized Biaxial Yielding and Elastic Diaphragm Torsion under Two-Component Excitation (Working Preprint)",
        "venue": "Engineering Structures (pre-audit working draft)",
        "description": (
            "Working preprint PDF, verification scripts, and zero-sorry Lean 4 library (BiaxialTorsion/) "
            "for 'Energy Lower Bounds for Idealized Biaxial Yielding and Elastic Diaphragm Torsion under "
            "Two-Component Excitation' by F. Carrone, B. Chesta, and D. Kingston."
        ),
        "keywords": ["biaxial yielding", "diaphragm torsion", "two-component excitation", "Lean 4"],
    },
    "19": {
        "slug": "19-nonlinear-seismic-pounding",
        "title": "Inelastic Seismic Separation Bounds: Exact Equal-Period Yield-Asymmetry Pounding, Play-Operator Difference Bounds, and Breakdown of Equivalent-Linear Rules",
        "venue": "Earthquake Engineering & Structural Dynamics (EESD)",
        "description": (
            "Reproducible verification artifacts, EESD LaTeX submission bundle (18 pp.), Engineering Practice "
            "Companion (4 pp.), 149-record / 21-earthquake nonlinear pounding benchmark suite across four "
            "hysteretic families (EPP, bilinear kinematic, Modified Clough RC, Christopoulos/"
            "OpenSees flag-shaped SelfCentering) with discrete-velocity-balanced EN 1998-1 Soil C & ASCE/SEI 7-22 "
            "delta=0 pulses screened across 1,000 log-spaced periods + T=0 PGA (run_nonlinear_pounding_study.py, "
            "verified_nonlinear_pounding.json, 0/2,384 running-substep bound violations), independent OpenSeesPy 3.8.0 "
            "SDOF parity and tapered 1D shear-chain MDOF 149-record verification with explicit -doRayleigh 1 "
            "(verify_opensees_pounding.py, verified_opensees_pounding.json, 1,341 histories / 894 pairs), and "
            "43-theorem zero-sorry Lean 4 library (NonlinearPounding/, strict allow-list axiom check) by "
            "F. Carrone, B. Chesta, and D. Kingston."
        ),
        "keywords": [
            "seismic pounding",
            "inelastic building separation",
            "yield asymmetry",
            "play operator",
            "self-centering hysteresis",
            "SRSS",
            "Eurocode 8",
            "Kasai DDC",
            "OpenSeesPy",
            "Lean 4",
        ],
    },
}


def api_request(
    base_url: str,
    method: str,
    path: str,
    token: str,
    payload: dict | None = None,
    max_retries: int = 4,
) -> dict:
    url = base_url.rstrip("/") + path
    headers = {
        "Authorization": f"Bearer {token}",
        "User-Agent": "research-structural-engineering-uploader/1.0",
    }
    data = None
    if payload is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(payload).encode("utf-8")
    for attempt in range(max_retries):
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=120) as resp:
                body = resp.read().decode("utf-8")
                return json.loads(body) if body else {}
        except urllib.error.HTTPError as exc:
            err_body = exc.read().decode("utf-8", errors="replace")
            if exc.code in (429, 500, 502, 503, 504) and attempt + 1 < max_retries:
                retry_after = exc.headers.get("Retry-After") if exc.headers else None
                wait_s = int(retry_after) if (retry_after and retry_after.isdigit()) else min(30, 3 * (2 ** attempt))
                print(f"  [retry {attempt + 1}/{max_retries - 1}] HTTP {exc.code} on {method} {path}; sleeping {wait_s}s...", flush=True)
                time.sleep(wait_s)
                continue
            raise RuntimeError(f"Zenodo API {method} {url} failed ({exc.code}): {err_body}") from exc
    raise RuntimeError(f"Zenodo API {method} {url} exhausted retries")


def stream_bucket_upload(bucket_url: str, filepath: Path, token: str, max_retries: int = 4) -> dict:
    """Stream a file to Zenodo's Bucket API in 4 MiB chunks without loading into RAM."""
    parsed = urllib.parse.urlparse(bucket_url.rstrip("/") + "/" + urllib.parse.quote(filepath.name))
    size = filepath.stat().st_size
    conn_cls = http.client.HTTPSConnection if parsed.scheme == "https" else http.client.HTTPConnection
    for attempt in range(max_retries):
        conn = conn_cls(parsed.netloc, timeout=600)
        try:
            conn.putrequest("PUT", parsed.path + (f"?{parsed.query}" if parsed.query else ""))
            conn.putheader("Authorization", f"Bearer {token}")
            # Zenodo's firewall answers 403 "unusual traffic" to uploads without a User-Agent.
            conn.putheader("User-Agent", "research-structural-engineering-uploader/1.0")
            conn.putheader("Content-Type", "application/octet-stream")
            conn.putheader("Content-Length", str(size))
            conn.endheaders()
            sent = 0
            chunk_size = 4 * 1024 * 1024
            with filepath.open("rb") as fh:
                while True:
                    buf = fh.read(chunk_size)
                    if not buf:
                        break
                    conn.send(buf)
                    sent += len(buf)
                    pct = (100.0 * sent / size) if size else 100.0
                    print(f"  uploading {filepath.name}: {sent / (1024*1024):.1f}/{size / (1024*1024):.1f} MiB ({pct:.1f}%)", end="\r", flush=True)
            print()
            resp = conn.getresponse()
            raw = resp.read().decode("utf-8", errors="replace")
            if resp.status in (200, 201):
                return json.loads(raw) if raw else {}
            if resp.status in (429, 500, 502, 503, 504) and attempt + 1 < max_retries:
                retry_after = resp.getheader("Retry-After")
                wait_s = int(retry_after) if (retry_after and retry_after.isdigit()) else min(30, 3 * (2 ** attempt))
                print(f"  [retry {attempt + 1}/{max_retries - 1}] Bucket PUT HTTP {resp.status} on {filepath.name}; sleeping {wait_s}s...", flush=True)
                time.sleep(wait_s)
                continue
            raise RuntimeError(f"Bucket PUT failed ({resp.status}): {raw}")
        except (OSError, http.client.HTTPException) as exc:
            if attempt + 1 < max_retries:
                wait_s = min(30, 3 * (2 ** attempt))
                print(f"\n  [retry {attempt + 1}/{max_retries - 1}] Bucket PUT network error on {filepath.name} ({exc}); sleeping {wait_s}s...", flush=True)
                time.sleep(wait_s)
                continue
            raise
        finally:
            conn.close()
    raise RuntimeError(f"Bucket PUT exhausted retries for {filepath.name}")


def build_metadata(mode: str, paper_id: str | None, args: argparse.Namespace) -> tuple[dict, list[Path]]:
    zmeta = json.loads(ZENODO_JSON.read_text(encoding="utf-8"))
    version = args.version or zmeta.get("version", "8.3.0")

    if mode == "portfolio":
        meta = {
            "title": zmeta["title"],
            "upload_type": "software",
            "description": zmeta["description"],
            "creators": zmeta.get("creators", DEFAULT_CREATORS),
            "version": version,
            "keywords": zmeta.get("keywords", []),
            "related_identifiers": zmeta.get("related_identifiers", []),
            "prereserve_doi": True,
        }
        files = [
            DIST_ZENODO / f"research-structural-engineering-v{version}-full.tar.gz",
            DIST_ZENODO / f"SHA256SUMS-v{version}.txt",
        ]
    else:
        if paper_id not in PAPER_META:
            raise ValueError(f"Unknown --paper {paper_id!r}; choose from {sorted(PAPER_META)}")
        pm = PAPER_META[paper_id]
        meta = {
            "title": f"{pm['title']} (v{version})",
            "upload_type": "publication",
            "publication_type": "preprint",
            "description": pm["description"],
            "creators": DEFAULT_CREATORS,
            "version": version,
            "keywords": pm["keywords"],
            "notes": f"Target venue: {pm['venue']}.",
            "related_identifiers": [
                {
                    "identifier": "https://github.com/lambdaclass/stabileo",
                    "relation": "isSupplementTo",
                    "scheme": "url",
                },
                {
                    "identifier": "https://github.com/unbalancedparentheses/research-structural-engineering",
                    "relation": "isSupplementTo",
                    "scheme": "url",
                }
            ],
            "prereserve_doi": True,
        }
        files = []
        pdf_main = DIST_ZENODO / f"paper-{paper_id}-manuscript.pdf"
        if pdf_main.exists():
            files.append(pdf_main)
        pdf_supp = DIST_ZENODO / f"paper-{paper_id}-supplement.pdf"
        if pdf_supp.exists():
            files.append(pdf_supp)
        files.extend([
            DIST_ZENODO / f"paper-{paper_id}-artifacts-v{version}.zip",
            DIST_ZENODO / f"paper-{paper_id}-SHA256SUMS-v{version}.txt",
        ])

    meta["access_right"] = args.access
    if args.access == "restricted":
        meta["access_conditions"] = (
            "Restricted during peer review to protect priority across unpublished manuscripts. "
            "Private reviewer links are provided directly to journal editors; full open access "
            "is enabled upon arXiv preprint posting / journal publication."
        )
    elif args.access == "embargoed":
        if not args.embargo_date:
            raise ValueError("--embargo-date YYYY-MM-DD is required when --access embargoed")
        meta["embargo_date"] = args.embargo_date
        meta["license"] = args.license
    else:
        meta["license"] = args.license

    return meta, files


def upload_one(base_url: str, token: str, mode: str, paper_id: str | None, args: argparse.Namespace) -> dict:
    meta, files = build_metadata(mode, paper_id, args)
    if not args.reserve_only:
        missing = [str(f) for f in files if not f.exists()]
        if missing:
            raise FileNotFoundError(
                "Required archive file(s) missing:\n  "
                + "\n  ".join(missing)
                + "\nRun `python3 scripts/package_submission_kits.py` first."
            )

    label = f"paper {paper_id}" if mode == "paper" else "full portfolio"
    print(f"\nCreating Zenodo deposit on {base_url} ({label}, access={args.access})...")
    dep = api_request(base_url, "POST", "/api/deposit/depositions", token, payload={})
    dep_id = dep["id"]
    bucket_url = dep["links"]["bucket"]

    updated = api_request(
        base_url,
        "PUT",
        f"/api/deposit/depositions/{dep_id}",
        token,
        payload={"metadata": meta},
    )
    reserved_doi = updated.get("metadata", {}).get("prereserve_doi", {}).get("doi", "unknown")
    html_url = updated.get("links", {}).get("html", f"{base_url}/uploads/{dep_id}")
    print(f"  Deposit ID   : {dep_id}")
    print(f"  Reserved DOI : {reserved_doi}")
    print(f"  Draft URL    : {html_url}")

    if not args.reserve_only:
        for fpath in files:
            stream_bucket_upload(bucket_url, fpath, token)
        print("  All files uploaded successfully.")

    result = {
        "mode": mode,
        "paper": paper_id,
        "deposit_id": dep_id,
        "doi": reserved_doi,
        "url": html_url,
        "published": False,
        "files": [f.name for f in files],
    }

    if args.publish:
        if args.reserve_only:
            raise RuntimeError("Cannot combine --reserve-only with --publish (at least one file is required).")
        pub = api_request(base_url, "POST", f"/api/deposit/depositions/{dep_id}/actions/publish", token)
        result["doi"] = pub.get("doi", reserved_doi)
        result["url"] = pub.get("links", {}).get("record_html", html_url)
        result["published"] = True
        print(f"  PUBLISHED PERMANENTLY! DOI: {result['doi']}")
        print(f"  Record URL: {result['url']}")
    else:
        print("  Saved as DRAFT (inspect at the Draft URL above before publishing).")
    return result


def main() -> int:
    parser = argparse.ArgumentParser(description="Create/upload Zenodo deposit(s) via official REST API v1.")
    parser.add_argument("--mode", choices=["portfolio", "paper", "all-papers"], default="portfolio")
    parser.add_argument("--paper", choices=sorted(PAPER_META.keys()), help="Required when --mode paper")
    parser.add_argument("--exclude-drafts", action="store_true", help="With --mode all-papers, skip unaudited working draft Paper 18")
    parser.add_argument("--access", choices=["restricted", "embargoed", "open"], default="restricted")
    parser.add_argument("--embargo-date", help="ISO date YYYY-MM-DD (required for --access embargoed)")
    parser.add_argument("--license", default="cc-by-4.0", help="SPDX license ID for open/embargoed deposits (default: cc-by-4.0)")
    parser.add_argument("--version", help="Override version string from .zenodo.json")
    parser.add_argument("--sandbox", action="store_true", help="Use https://sandbox.zenodo.org for testing")
    parser.add_argument("--reserve-only", action="store_true", help="Create draft & reserve DOI without uploading files")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--draft", action="store_true", default=True, help="Keep deposit as editable draft (default)")
    group.add_argument("--publish", action="store_true", help="IRREVOCABLY publish the deposit(s) after upload")
    args = parser.parse_args()

    token = os.environ.get("ZENODO_TOKEN", "").strip()
    if not token:
        print(
            "ERROR: ZENODO_TOKEN environment variable is not set.\n"
            "Create a Personal Access Token with scopes 'deposit:write' and 'deposit:actions' at:\n"
            "  https://zenodo.org/account/settings/applications/tokens/new/\n"
            "Then run (all 19 papers as safe restricted drafts):\n"
            "  ZENODO_TOKEN=... python3 scripts/publish_zenodo.py --mode all-papers --access restricted --draft",
            file=sys.stderr,
        )
        return 2

    base_url = "https://sandbox.zenodo.org" if args.sandbox else "https://zenodo.org"
    zmeta = json.loads(ZENODO_JSON.read_text(encoding="utf-8"))
    version = args.version or zmeta.get("version", "8.3.0")

    DIST_ZENODO.mkdir(parents=True, exist_ok=True)
    tag = "sandbox_" if args.sandbox else ""
    out_manifest = DIST_ZENODO / f"zenodo_uploads_{tag}v{version}.json"

    results: list[dict] = []
    if args.mode == "all-papers":
        pids = sorted(PAPER_META.keys())
        if args.exclude_drafts:
            pids = [p for p in pids if p != "18"]
        for pid in pids:
            results.append(upload_one(base_url, token, "paper", pid, args))
            out_manifest.write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")
    elif args.mode == "paper":
        if not args.paper:
            parser.error("--paper is required when --mode paper")
        results.append(upload_one(base_url, token, "paper", args.paper, args))
    else:
        results.append(upload_one(base_url, token, "portfolio", None, args))

    out_manifest.write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")
    print(f"\nSaved deposit manifest ({len(results)} record(s)) -> {out_manifest}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
