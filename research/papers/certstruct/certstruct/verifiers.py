"""Zero-trust dispatcher for compiled Lean 4 exact-Q certificate verifiers.

Python performs ZERO mathematical validation of any certificate. It inspects
only the top-level JSON ``format`` (and optional ``mode``/``name``) header to
select the matching compiled Lean 4 binary under ``.lake/build/bin/``, invokes
that binary as an isolated subprocess, and reports Lean's exact accept/reject
verdict verbatim.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from .certificates import VerificationReport

FORMAT_REGISTRY: Dict[str, Dict[str, Any]] = {
    "frictional-cert.v1": {
        "binary": "certcheck",
        "lean_module": "FrictionalDuality.RatCheck",
        "paper_ref": "Paper 10 (2D Frictional Limit Analysis)",
        "theorem_default": "FrictionalDuality.checkTreeRat_sound",
    },
    "frictional-cert-3d.v1": {
        "binary": "certcheck3d",
        "lean_module": "FrictionalDuality.RatCheck3D",
        "paper_ref": "Paper 10 (3D Frictional Masonry Limit Analysis)",
        "theorem_default": "FrictionalDuality3D.checkCert3DRat_sound",
    },
    "geomechanics-cert.v1": {
        "binary": "certcheckgeo",
        "lean_module": "GeomechanicsLimit.RatCheckGeo",
        "paper_ref": "Paper 11 (Cohesive-Frictional Geomechanics)",
        "theorem_default": "GeomechanicsLimit.checkGeoTreeRat_sound",
    },
    "truss-cert.v1": {
        "binary": "certchecktruss",
        "lean_module": "CertifiedTrussOpt.RatCheckTruss",
        "paper_ref": "Paper 12 (Certified Truss Optimization)",
        "theorem_default": "CertifiedTrussOpt.checkTrussCertRat_sound",
        "theorem_by_mode": {
            "buckling": "CertifiedTrussOpt.checkTrussCertRat_sound",
            "kirsch_singular": "CertifiedTrussOpt.checkKirschCertRat_sound",
        },
    },
    "tensegrity-cert.v1": {
        "binary": "certchecktensegrity",
        "lean_module": "TensegrityCables.RatCheckTensegrity",
        "paper_ref": "Paper 13 (Tensegrity Superstability)",
        "theorem_default": "TensegrityCables.checkFreeSuperstabilityRat_sound",
        "theorem_by_mode": {
            "free": "TensegrityCables.checkFreeSuperstabilityRat_sound",
            "anchored": "TensegrityCables.checkAnchoredTensegrityRat_sound",
        },
    },
    "continuum-fem-cert.v1": {
        "binary": "certcheckfem",
        "lean_module": "ContinuumFEM.RatVerifier",
        "paper_ref": "Paper 8 (Zero-Trust Continuum FEM Certification — Exact-Q 2D)",
        "theorem_default": "ContinuumFEM.checkFEMCertRat_sound",
    },
    "continuum-fem-fast2d.v1": {
        "binary": "certcheckfem_fast",
        "lean_module": "ContinuumFEM.IntervalVerifier",
        "paper_ref": "Paper 8 (Zero-Trust Continuum FEM Certification — Bounded-Bit Interval 2D)",
        "theorem_default": "ContinuumFEM.checkFEMFast2D_sound",
    },
    "continuum-fem-3d.v1": {
        "binary": "certcheckfem3d",
        "lean_module": "ContinuumFEM.IntervalVerifier",
        "paper_ref": "Paper 8 (Zero-Trust Continuum FEM Certification — 3D Tetrahedral P1)",
        "theorem_default": "ContinuumFEM.checkFEMFast3D_sound",
    },
    "continuum-fem-3d-p2.v1": {
        "binary": "certcheckfem3d_p2",
        "lean_module": "ContinuumFEM.HybridVerifier3D",
        "paper_ref": "Paper 8 (Zero-Trust Continuum FEM Certification — Unstructured 3D P2 Alfeld H(div))",
        "theorem_default": "ContinuumFEM.checkFEM3DP2Hybrid_sound",
        "theorem_with_instance": "ContinuumFEM.checkFEM3DP2WithInstance_sound",
    },
    "continuum-limit.v1": {
        "binary": "certchecklimit",
        "lean_module": "ContinuumFEM.LimitVerifier",
        "paper_ref": "Paper 8 (Zero-Trust 2D & 3D Continuum Static Limit Analysis — Exact-Q)",
        "theorem_default": "ContinuumFEM.checkLimitCert3DRat_sound",
        "theorem_by_mode": {
            "2d": "ContinuumFEM.checkLimitCert2DRat_sound",
            "3d": "ContinuumFEM.checkLimitCert3DRat_sound",
        },
        "theorem_with_instance_by_mode": {
            "2d": "ContinuumFEM.checkLimit2DWithInstance_sound",
            "3d": "ContinuumFEM.checkLimit3DWithInstance_sound",
        },
    },
}

_KV_PATTERN = re.compile(r"([A-Za-z_][A-Za-z0-9_]*)=([^\s,]+)")


def inspect_certificate_header(cert_path: Path) -> Tuple[str, Optional[str], Optional[str]]:
    """Read ONLY the JSON metadata header ``(format, mode, name)`` without validating math."""
    raw = cert_path.read_text(encoding="utf-8")
    data = json.loads(raw)
    if not isinstance(data, dict):
        raise ValueError("Certificate JSON root must be an object")
    fmt = data.get("format")
    if not isinstance(fmt, str) or not fmt:
        raise ValueError("Certificate JSON is missing string field 'format'")
    mode = data.get("mode") if isinstance(data.get("mode"), str) else None
    if mode is None and isinstance(data.get("dimension"), int) and data["dimension"] in (2, 3):
        mode = f"{data['dimension']}d"
    name = data.get("name") if isinstance(data.get("name"), str) else None
    return fmt, mode, name


def locate_verifier_binary(
    binary_name: str,
    *,
    repo_root: Optional[Path] = None,
    cert_path: Optional[Path] = None,
    binary_path: Optional[Path] = None,
) -> Optional[Path]:
    """Auto-locate a compiled Lean 4 verifier executable.

    Search order:
      1. Explicit ``binary_path`` argument.
      2. ``<repo_root>/.lake/build/bin/<binary_name>`` if ``repo_root`` is supplied.
      3. ``CERTSTRUCT_BIN_DIR/<binary_name>`` or ``CERTSTRUCT_REPO_ROOT/.lake/build/bin/<binary_name>``.
      4. ``.lake/build/bin/`` or ``lean/.lake/build/bin/`` under any ancestor of ``cert_path``,
         the current working directory, and this package.
      5. Executable on ``PATH`` via ``shutil.which``.
    """
    candidates: List[Path] = []

    if binary_path is not None:
        candidates.append(Path(binary_path))

    if repo_root is not None:
        candidates.append(Path(repo_root) / ".lake" / "build" / "bin" / binary_name)

    env_bin_dir = os.environ.get("CERTSTRUCT_BIN_DIR")
    if env_bin_dir:
        candidates.append(Path(env_bin_dir) / binary_name)

    env_repo_root = os.environ.get("CERTSTRUCT_REPO_ROOT")
    if env_repo_root:
        candidates.append(Path(env_repo_root) / ".lake" / "build" / "bin" / binary_name)

    search_roots: List[Path] = []
    if cert_path is not None:
        search_roots.append(Path(cert_path).resolve().parent)
    search_roots.append(Path.cwd().resolve())
    search_roots.append(Path(__file__).resolve().parent)

    seen_dirs = set()
    for root in search_roots:
        for anc in [root, *root.parents]:
            if anc in seen_dirs:
                continue
            seen_dirs.add(anc)
            candidates.append(anc / ".lake" / "build" / "bin" / binary_name)
            candidates.append(anc / "lean" / ".lake" / "build" / "bin" / binary_name)

    for cand in candidates:
        if cand.is_file() and os.access(cand, os.X_OK):
            return cand.resolve()

    which_hit = shutil.which(binary_name)
    if which_hit:
        return Path(which_hit).resolve()

    return None


def _parse_lean_stdout(stdout: str) -> Dict[str, Any]:
    """Extract key=value summary fields printed by Lean verifiers (e.g. bound=n/d, nb=5)."""
    parsed: Dict[str, Any] = {}
    for k, v in _KV_PATTERN.findall(stdout):
        if re.fullmatch(r"-?\d+", v):
            parsed[k] = int(v)
        elif re.fullmatch(r"-?\d+/\d+", v):
            num_s, den_s = v.split("/", 1)
            num_i, den_i = int(num_s), int(den_s)
            parsed[k] = v
            if den_i != 0:
                parsed[f"{k}_float"] = num_i / den_i
        elif re.fullmatch(r"-?\d+\.\d+(?:[eE][+-]?\d+)?", v):
            parsed[k] = float(v)
        else:
            parsed[k] = v
    return parsed


def verify_certificate(
    cert_path: str | Path,
    *,
    instance_path: Optional[str | Path] = None,
    repo_root: Optional[str | Path] = None,
    binary_path: Optional[str | Path] = None,
    timeout_s: float = 120.0,
) -> VerificationReport:
    """Verify an exact-Q JSON certificate by invoking its compiled Lean 4 binary.

    Zero trust is placed in Python arithmetic: ``verified`` is ``True`` if and
    only if the compiled Lean 4 executable exits with return code ``0``.
    """
    path = Path(cert_path).resolve()
    if not path.is_file():
        return VerificationReport(
            cert_path=str(path),
            cert_format="unknown",
            cert_mode=None,
            cert_name=None,
            verifier_binary="none",
            verifier_path="",
            theorem_name="N/A",
            lean_module="N/A",
            paper_ref="N/A",
            verified=False,
            exit_code=2,
            stdout="",
            stderr=f"Certificate file not found: {path}",
            status="FILE_NOT_FOUND",
        )

    try:
        fmt, mode, name = inspect_certificate_header(path)
    except Exception as exc:
        return VerificationReport(
            cert_path=str(path),
            cert_format="invalid",
            cert_mode=None,
            cert_name=None,
            verifier_binary="none",
            verifier_path="",
            theorem_name="N/A",
            lean_module="N/A",
            paper_ref="N/A",
            verified=False,
            exit_code=1,
            stdout="",
            stderr=f"Failed to read certificate JSON header: {exc}",
            status="INVALID_JSON_HEADER",
        )

    meta = FORMAT_REGISTRY.get(fmt)
    if meta is None:
        return VerificationReport(
            cert_path=str(path),
            cert_format=fmt,
            cert_mode=mode,
            cert_name=name,
            verifier_binary="unknown",
            verifier_path="",
            theorem_name="N/A",
            lean_module="N/A",
            paper_ref="N/A",
            verified=False,
            exit_code=1,
            stdout="",
            stderr=(
                f"Unsupported certificate format '{fmt}'. "
                f"Supported formats: {', '.join(sorted(FORMAT_REGISTRY))}."
            ),
            status="UNSUPPORTED_FORMAT",
        )

    binary_name = meta["binary"]
    theorem_by_mode = meta.get("theorem_by_mode", {})
    theorem_inst_by_mode = meta.get("theorem_with_instance_by_mode", {})
    if instance_path is not None and mode and mode in theorem_inst_by_mode:
        theorem_name = theorem_inst_by_mode[mode]
    elif instance_path is not None and "theorem_with_instance" in meta:
        theorem_name = meta["theorem_with_instance"]
    else:
        theorem_name = theorem_by_mode.get(mode, meta["theorem_default"]) if mode else meta["theorem_default"]

    resolved_bin = locate_verifier_binary(
        binary_name,
        repo_root=Path(repo_root) if repo_root is not None else None,
        cert_path=path,
        binary_path=Path(binary_path) if binary_path is not None else None,
    )
    if resolved_bin is None:
        return VerificationReport(
            cert_path=str(path),
            cert_format=fmt,
            cert_mode=mode,
            cert_name=name,
            verifier_binary=binary_name,
            verifier_path="",
            theorem_name=theorem_name,
            lean_module=meta["lean_module"],
            paper_ref=meta["paper_ref"],
            verified=False,
            exit_code=127,
            stdout="",
            stderr=(
                f"Compiled Lean 4 verifier '{binary_name}' not found under .lake/build/bin/ or PATH. "
                f"Build it with `lake build {binary_name}` or pass `--repo-root <path>`."
            ),
            status="BINARY_NOT_FOUND",
        )

    cmd = [str(resolved_bin)]
    if instance_path is not None:
        inst_p = Path(instance_path).resolve()
        if not inst_p.is_file():
            return VerificationReport(
                cert_path=str(path),
                cert_format=fmt,
                cert_mode=mode,
                cert_name=name,
                verifier_binary=binary_name,
                verifier_path=str(resolved_bin),
                theorem_name=theorem_name,
                lean_module=meta["lean_module"],
                paper_ref=meta["paper_ref"],
                verified=False,
                exit_code=2,
                stdout="",
                stderr=f"Instance file not found: {inst_p}",
                status="FILE_NOT_FOUND",
            )
        cmd.extend(["--instance", str(inst_p)])
    cmd.append(str(path))

    proc = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        timeout=timeout_s,
        check=False,
    )

    verified = proc.returncode == 0
    parsed = _parse_lean_stdout(proc.stdout) if verified else {}

    return VerificationReport(
        cert_path=str(path),
        cert_format=fmt,
        cert_mode=mode,
        cert_name=name,
        verifier_binary=binary_name,
        verifier_path=str(resolved_bin),
        theorem_name=theorem_name,
        lean_module=meta["lean_module"],
        paper_ref=meta["paper_ref"],
        verified=verified,
        exit_code=proc.returncode,
        stdout=proc.stdout.strip(),
        stderr=proc.stderr.strip(),
        status="VERIFIED" if verified else "REJECTED",
        parsed_summary=parsed,
    )
