"""Open-problem parser and zero-trust Lean 4 kernel verification gate."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
import re
import subprocess
import tempfile

FORBIDDEN_TOKENS = (
    re.compile(r"\bsorry\b"),
    re.compile(r"\badmit\b"),
    re.compile(r"\bnative_decide\b"),
    re.compile(r"^\s*axiom\b", re.MULTILINE),
    re.compile(r"\bunsafe\b"),
    re.compile(r"@\[implemented_by\b"),
    re.compile(r"@\[extern\b"),
    re.compile(r"debug\.skipKernelTC"),
)

THEOREM_HEADER_RE = re.compile(r"^[ \t]*theorem\s+([A-Za-z0-9_']+)([\s\S]*?):=\s*by", re.MULTILINE)
LEAN_FENCE_RE = re.compile(r"```(?:lean4?|)\s*\n([\s\S]*?)```", re.IGNORECASE)


@dataclass(frozen=True)
class OpenProblem:
    problem_id: str
    title: str
    difficulty: str
    lean_block: str
    theorem_name: str
    theorem_signature: str


@dataclass(frozen=True)
class VerifyResult:
    ok: bool
    status: str  # "proved" | "signature_rejected" | "sorry_rejected" | "axiom_rejected" | "lean_error"
    diagnostics: str


def _normalize_ws(text: str) -> str:
    # Strip line comments and collapse whitespace so formatting differences do not trigger false rejections.
    no_comments = re.sub(r"--[^\n]*", "", text)
    return re.sub(r"\s+", " ", no_comments).strip()


def parse_open_problems(path: Path) -> list[OpenProblem]:
    text = path.read_text(encoding="utf-8")
    sections = re.split(r"(?m)^## (OP-\d+):\s*", text)
    problems: list[OpenProblem] = []
    for idx in range(1, len(sections), 2):
        pid = sections[idx].strip()
        body = sections[idx + 1]
        lines = body.splitlines()
        title = lines[0].strip() if lines else pid
        diff_match = re.search(r"\*\*Difficulty:\*\*\s*`([^`]+)`", body)
        difficulty = diff_match.group(1) if diff_match else "Open"
        fence = LEAN_FENCE_RE.search(body)
        if not fence:
            continue
        lean_block = fence.group(1).strip()
        thm = THEOREM_HEADER_RE.search(lean_block)
        if not thm:
            continue
        problems.append(
            OpenProblem(
                problem_id=pid,
                title=title,
                difficulty=difficulty,
                lean_block=lean_block,
                theorem_name=thm.group(1),
                theorem_signature=_normalize_ws(f"theorem {thm.group(1)}{thm.group(2)}"),
            )
        )
    return problems


def extract_lean_candidate(response: str) -> str:
    matches = LEAN_FENCE_RE.findall(response)
    if matches:
        # Prefer the last Lean fenced block (models often sketch first, then emit the final proof).
        return matches[-1].strip()
    return response.strip()


def check_candidate_hygiene(problem: OpenProblem, candidate: str) -> tuple[bool, str, str]:
    for pat in FORBIDDEN_TOKENS:
        m = pat.search(candidate)
        if m:
            tok = m.group(0).strip()
            status = "sorry_rejected" if tok in ("sorry", "admit") else "axiom_rejected"
            return False, status, f"forbidden token in proof candidate: {tok!r}"

    # Verify the target theorem signature was preserved verbatim (ignoring comments/whitespace).
    found_sigs = [
        _normalize_ws(f"theorem {m.group(1)}{m.group(2)}")
        for m in THEOREM_HEADER_RE.finditer(candidate)
    ]
    if problem.theorem_signature not in found_sigs:
        return (
            False,
            "signature_rejected",
            f"candidate did not preserve target signature for {problem.theorem_name}",
        )
    return True, "ok", ""


def verify_lean_candidate(
    lean_root: Path,
    problem: OpenProblem,
    candidate: str,
    *,
    timeout_s: int = 120,
) -> VerifyResult:
    hygiene_ok, status, reason = check_candidate_hygiene(problem, candidate)
    if not hygiene_ok:
        return VerifyResult(ok=False, status=status, diagnostics=reason)

    header = "" if re.search(r"^\s*import\s+Mathlib\b", candidate, re.MULTILINE) else "import Mathlib\n\n"
    axiom_check = f"\n#print axioms {problem.theorem_name}\n"
    source = header + candidate + axiom_check

    with tempfile.NamedTemporaryFile(
        mode="w",
        suffix=".lean",
        prefix=f"autoresearch_{problem.problem_id.lower().replace('-', '_')}_",
        dir=lean_root,
        delete=False,
        encoding="utf-8",
    ) as tmp:
        tmp.write(source)
        tmp_path = Path(tmp.name)

    try:
        proc = subprocess.run(
            ["lake", "env", "lean", str(tmp_path)],
            cwd=lean_root,
            capture_output=True,
            text=True,
            timeout=timeout_s,
            check=False,
        )
    except subprocess.TimeoutExpired:
        return VerifyResult(ok=False, status="lean_error", diagnostics=f"Lean timed out after {timeout_s}s")
    except FileNotFoundError:
        return VerifyResult(ok=False, status="lean_error", diagnostics="`lake` executable not found in PATH")
    finally:
        tmp_path.unlink(missing_ok=True)

    output = (proc.stdout + "\n" + proc.stderr).strip()
    if proc.returncode != 0:
        return VerifyResult(ok=False, status="lean_error", diagnostics=output[-2000:])

    # Parse `#print axioms <theorem>` to ensure strictly standard axioms only.
    allowed = {"propext", "Classical.choice", "Quot.sound"}
    ax_match = re.search(r"depends on axioms:\s*\[([^\]]*)\]", output)
    if ax_match:
        used = {tok.strip() for tok in ax_match.group(1).split(",") if tok.strip()}
        disallowed = used - allowed
        if disallowed:
            return VerifyResult(
                ok=False,
                status="axiom_rejected",
                diagnostics=f"non-standard axioms used: {sorted(disallowed)}",
            )
    elif "does not depend on any axioms" not in output:
        return VerifyResult(
            ok=False,
            status="axiom_rejected",
            diagnostics=f"could not confirm axiom footprint from `#print axioms`: {output[-500:]}",
        )

    return VerifyResult(ok=True, status="proved", diagnostics=output[-1000:])
