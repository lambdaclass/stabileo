"""Structured machine-auditable safety certificates and verification reports.

Every analytical bound emitted by ``certstruct`` carries explicit provenance to
its machine-checked Lean 4 theorem, Lean module, monograph paper reference, and
the exact Lean kernel axiom footprint (core axioms only, zero ``sorry``).
"""

from __future__ import annotations

import json
import math
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

LEAN_CORE_AXIOMS: List[str] = ["Classical.choice", "Quot.sound", "propext"]


def _sanitize_for_json(obj: Any) -> Any:
    """Convert floats/nested structures cleanly; represent +/-inf cleanly."""
    if isinstance(obj, float):
        if math.isnan(obj):
            return None
        if math.isinf(obj):
            return "Infinity" if obj > 0 else "-Infinity"
        return obj
    if isinstance(obj, dict):
        return {k: _sanitize_for_json(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [_sanitize_for_json(v) for v in obj]
    return obj


def _fmt_value(val: Any) -> str:
    if val is None:
        return "N/A"
    if isinstance(val, bool):
        return "YES" if val else "NO"
    if isinstance(val, float):
        if math.isinf(val):
            return "+inf" if val > 0 else "-inf"
        if math.isnan(val):
            return "NaN"
        if val == 0.0:
            return "0"
        av = abs(val)
        if av >= 1e5 or av < 1e-3:
            return f"{val:.6e}"
        return f"{val:.6g}"
    if isinstance(val, dict):
        parts = [f"{k}={_fmt_value(v)}" for k, v in val.items()]
        return ", ".join(parts)
    if isinstance(val, list):
        return "[" + ", ".join(_fmt_value(v) for v in val) + "]"
    return str(val)


@dataclass
class SafetyCertificate:
    """Machine-auditable certified structural safety bound.

    Attributes:
        title: Human-readable title of the structural check.
        theorem_name: Exact Lean 4 theorem identifier(s) backing the bound.
        lean_module: Lean 4 module path (e.g., ``HystereticSeismic.Core``).
        paper_ref: Monograph paper reference (e.g., ``Paper IV``).
        inputs: Dictionary of physical and/or dimensionless design inputs.
        guaranteed_bound: Machine-checked rigorous bound(s) and key invariants.
        code_comparison: Comparison against building codes / classical approximations.
        status: Classification / safety verdict (e.g., ``CERTIFIED``,
            ``WARNING_CODE_UNCONSERVATIVE``, ``UNSTABLE``, ``SAFE``).
        axioms: Exact Lean 4 kernel axioms used (always core axioms only).
        warnings: Optional list of engineering warnings (e.g., Jacobsen unsafe,
            DIF > 2.0, pre-flutter collapse).
        notes: Optional engineering notes.
    """

    title: str
    theorem_name: str
    lean_module: str
    paper_ref: str
    inputs: Dict[str, Any]
    guaranteed_bound: Dict[str, Any]
    code_comparison: Dict[str, Any]
    status: str
    axioms: List[str] = field(default_factory=lambda: list(LEAN_CORE_AXIOMS))
    warnings: List[str] = field(default_factory=list)
    notes: List[str] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        """Serialize certificate to a JSON-compatible dictionary."""
        return _sanitize_for_json(
            {
                "schema": "certstruct-analytical-cert.v1",
                "title": self.title,
                "status": self.status,
                "provenance": {
                    "theorem_name": self.theorem_name,
                    "lean_module": self.lean_module,
                    "paper_ref": self.paper_ref,
                    "axioms": list(self.axioms),
                },
                "theorem_name": self.theorem_name,
                "lean_module": self.lean_module,
                "paper_ref": self.paper_ref,
                "axioms": list(self.axioms),
                "inputs": self.inputs,
                "guaranteed_bound": self.guaranteed_bound,
                "code_comparison": self.code_comparison,
                "warnings": self.warnings,
                "notes": self.notes,
            }
        )

    def to_json(self, indent: int = 2) -> str:
        """Emit machine-auditable JSON string."""
        return json.dumps(self.to_dict(), indent=indent)

    def format_terminal(self) -> str:
        """Emit a crisp, structured human-readable terminal report."""
        bar = "=" * 76
        sub = "-" * 76
        lines = [
            bar,
            f"CERTSTRUCT :: {self.title}",
            bar,
            f"Status       : {self.status}",
            f"Paper        : {self.paper_ref}",
            f"Lean Module  : {self.lean_module}",
            f"Lean Theorem : {self.theorem_name}",
            f"Axioms       : {', '.join(self.axioms)}",
            sub,
            "Inputs:",
        ]
        for k, v in self.inputs.items():
            lines.append(f"  {k:<32s} = {_fmt_value(v)}")
        lines.append(sub)
        lines.append("Guaranteed Machine-Checked Bound(s):")
        for k, v in self.guaranteed_bound.items():
            lines.append(f"  {k:<32s} = {_fmt_value(v)}")
        if self.code_comparison:
            lines.append(sub)
            lines.append("Code / Classical Baseline Comparison:")
            for k, v in self.code_comparison.items():
                lines.append(f"  {k:<32s} = {_fmt_value(v)}")
        if self.warnings:
            lines.append(sub)
            lines.append("Warnings:")
            for w in self.warnings:
                lines.append(f"  [!] {w}")
        if self.notes:
            lines.append(sub)
            lines.append("Notes:")
            for n in self.notes:
                lines.append(f"  - {n}")
        lines.append(bar)
        return "\n".join(lines)


@dataclass
class VerificationReport:
    """Zero-trust exact-rational Lean 4 binary verification report.

    Python never validates the mathematical certificate; it only dispatches the
    file to the compiled Lean 4 executable and captures its exit status and output.
    """

    cert_path: str
    cert_format: str
    cert_mode: Optional[str]
    cert_name: Optional[str]
    verifier_binary: str
    verifier_path: str
    theorem_name: str
    lean_module: str
    paper_ref: str
    verified: bool
    exit_code: int
    stdout: str
    stderr: str
    status: str
    axioms: List[str] = field(default_factory=lambda: list(LEAN_CORE_AXIOMS))
    parsed_summary: Dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        return _sanitize_for_json(
            {
                "schema": "certstruct-lean-verification.v1",
                "status": self.status,
                "verified": self.verified,
                "cert_path": self.cert_path,
                "cert_format": self.cert_format,
                "cert_mode": self.cert_mode,
                "cert_name": self.cert_name,
                "verifier_binary": self.verifier_binary,
                "verifier_path": self.verifier_path,
                "theorem_name": self.theorem_name,
                "lean_module": self.lean_module,
                "paper_ref": self.paper_ref,
                "axioms": list(self.axioms),
                "exit_code": self.exit_code,
                "stdout": self.stdout,
                "stderr": self.stderr,
                "parsed_summary": self.parsed_summary,
            }
        )

    def to_json(self, indent: int = 2) -> str:
        return json.dumps(self.to_dict(), indent=indent)

    def format_terminal(self) -> str:
        bar = "=" * 76
        sub = "-" * 76
        lines = [
            bar,
            "CERTSTRUCT :: ZERO-TRUST LEAN 4 EXACT-Q CERTIFICATE VERIFICATION",
            bar,
            f"Status       : {self.status}",
            f"Verified     : {'YES (exact-Q kernel check passed)' if self.verified else 'NO (REJECTED)'}",
            f"Certificate  : {self.cert_path}",
            f"Format       : {self.cert_format}" + (f" (mode={self.cert_mode})" if self.cert_mode else ""),
            f"Name         : {self.cert_name or 'N/A'}",
            f"Lean Binary  : {self.verifier_binary} ({self.verifier_path})",
            f"Paper        : {self.paper_ref}",
            f"Lean Module  : {self.lean_module}",
            f"Soundness    : {self.theorem_name}",
            f"Axioms       : {', '.join(self.axioms)}",
            sub,
            f"Exit Code    : {self.exit_code}",
        ]
        if self.stdout.strip():
            lines.append(f"Lean Output  : {self.stdout.strip()}")
        if self.stderr.strip():
            lines.append(f"Lean Stderr  : {self.stderr.strip()}")
        if self.parsed_summary:
            lines.append(sub)
            lines.append("Lean-Certified Metadata:")
            for k, v in self.parsed_summary.items():
                lines.append(f"  {k:<24s} = {_fmt_value(v)}")
        lines.append(bar)
        return "\n".join(lines)
