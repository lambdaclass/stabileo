"""Open-problem parser and hardened zero-trust Lean 4 kernel verification gate."""

from __future__ import annotations

from dataclasses import dataclass
import os
from pathlib import Path
import re
import signal
import subprocess
import tempfile

# Checked strictly on comment-stripped Lean source.
FORBIDDEN_TOKENS: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"\bsorry\b"), "sorry_rejected"),
    (re.compile(r"\badmit\b"), "sorry_rejected"),
    (re.compile(r"\baxiom\b"), "axiom_rejected"),
    (re.compile(r"\bconstant\b"), "axiom_rejected"),
    (re.compile(r"\bopaque\b"), "axiom_rejected"),
    (re.compile(r"\bnative_decide\b"), "axiom_rejected"),
    (re.compile(r"\bunsafe\b"), "axiom_rejected"),
    (re.compile(r"\bimplemented_by\b"), "axiom_rejected"),
    (re.compile(r"\bextern\b"), "axiom_rejected"),
    (re.compile(r"debug\.skipKernelTC"), "axiom_rejected"),
    (re.compile(r"\bset_option\s+debug\."), "axiom_rejected"),
    # Block arbitrary host IO / metaprogramming / syntax-hijacking directives
    (re.compile(r"#eval\b"), "axiom_rejected"),
    (re.compile(r"#print\b"), "axiom_rejected"),
    (re.compile(r"#reduce\b"), "axiom_rejected"),
    (re.compile(r"\brun_cmd\b"), "axiom_rejected"),
    (re.compile(r"\brun_elab\b"), "axiom_rejected"),
    (re.compile(r"\brun_meta\b"), "axiom_rejected"),
    (re.compile(r"\belab\b"), "axiom_rejected"),
    (re.compile(r"\belab_rules\b"), "axiom_rejected"),
    (re.compile(r"\bmacro\b"), "axiom_rejected"),
    (re.compile(r"\bmacro_rules\b"), "axiom_rejected"),
    (re.compile(r"\bsyntax\b"), "axiom_rejected"),
    (re.compile(r"\bsyntax_cat\b"), "axiom_rejected"),
    (re.compile(r"\bnotation\b"), "axiom_rejected"),
    (re.compile(r"\binfix[lr]?\b"), "axiom_rejected"),
    (re.compile(r"\bprefix\b"), "axiom_rejected"),
    (re.compile(r"\bpostfix\b"), "axiom_rejected"),
    (re.compile(r"\binitialize\b"), "axiom_rejected"),
    (re.compile(r"\bbuiltin_initialize\b"), "axiom_rejected"),
    (re.compile(r"\bIO\."), "axiom_rejected"),
    (re.compile(r"\bSystem\."), "axiom_rejected"),
    (re.compile(r"\bdbg_trace\b"), "axiom_rejected"),
    # Block ambient context / namespace / notation tampering around the target theorem
    (re.compile(r"\bnamespace\b"), "signature_rejected"),
    (re.compile(r"\bsection\b"), "signature_rejected"),
    (re.compile(r"\bvariable\b"), "signature_rejected"),
    (re.compile(r"\blocal\b"), "signature_rejected"),
    (re.compile(r"\bscoped\b"), "signature_rejected"),
)

# Matches both tactic proofs (`:= by`) and term-mode proofs (`:= <term>`).
THEOREM_HEADER_RE = re.compile(
    r"^[ \t]*(?:(?:private|protected|noncomputable)\s+)*theorem\s+([A-Za-z0-9_']+)([\s\S]*?):=",
    re.MULTILINE,
)
PREAMBLE_DECL_NAME_RE = re.compile(
    r"^[ \t]*(?:(?:private|protected|noncomputable)\s+)*(?:def|abbrev|structure|inductive|class)\s+([A-Za-z0-9_']+)",
    re.MULTILINE,
)
LEAN_FENCE_RE = re.compile(r"```(?:lean4?|)\s*\n([\s\S]*?)```", re.IGNORECASE)
LEAN_UNCLOSED_FENCE_RE = re.compile(r"```(?:lean4?|)\s*\n([\s\S]+)$", re.IGNORECASE)

# Only non-secret toolchain/OS variables are forwarded to `lake env lean`.
_LEAN_ENV_ALLOWLIST = frozenset(
    {
        "PATH",
        "HOME",
        "USER",
        "LOGNAME",
        "LANG",
        "LC_ALL",
        "LC_CTYPE",
        "TMPDIR",
        "TEMP",
        "TMP",
        "ELAN_HOME",
        "LAKE_HOME",
        "LEAN_PATH",
        "LEAN_SRC_PATH",
        "NIX_SSL_CERT_FILE",
        "SSL_CERT_FILE",
        "XDG_CACHE_HOME",
        "XDG_CONFIG_HOME",
    }
)


@dataclass(frozen=True)
class OpenProblem:
    problem_id: str
    title: str
    difficulty: str
    lean_block: str
    theorem_name: str
    theorem_signature: str
    spec_preamble: str = ""
    preamble_decl_names: tuple[str, ...] = ()


@dataclass(frozen=True)
class VerifyResult:
    ok: bool
    status: str  # "proved" | "signature_rejected" | "sorry_rejected" | "axiom_rejected" | "lean_error"
    diagnostics: str
    axioms: tuple[str, ...] | None = None


def strip_lean_comments(text: str) -> str:
    """Strip nested Lean block comments (`/- ... -/`) and line comments (`-- ...`) outside strings."""
    out: list[str] = []
    i = 0
    n = len(text)
    block_depth = 0
    in_string = False

    while i < n:
        ch = text[i]
        nxt = text[i + 1] if i + 1 < n else ""

        if block_depth > 0:
            if ch == "/" and nxt == "-":
                block_depth += 1
                i += 2
            elif ch == "-" and nxt == "/":
                block_depth -= 1
                out.append(" ")
                i += 2
            elif ch == "\n":
                out.append("\n")
                i += 1
            else:
                i += 1
            continue

        if in_string:
            out.append(ch)
            if ch == "\\" and i + 1 < n:
                out.append(nxt)
                i += 2
                continue
            if ch == '"':
                in_string = False
            i += 1
            continue

        if ch == '"':
            in_string = True
            out.append(ch)
            i += 1
        elif ch == "/" and nxt == "-":
            block_depth = 1
            i += 2
        elif ch == "-" and nxt == "-":
            while i < n and text[i] != "\n":
                i += 1
        else:
            out.append(ch)
            i += 1
    return "".join(out)


def _normalize_ws(text: str) -> str:
    return re.sub(r"\s+", " ", strip_lean_comments(text)).strip()


def _sanitized_lean_env() -> dict[str, str]:
    """Strip all API keys/tokens (OPENROUTER_API_KEY, VAST_API_KEY, HF_TOKEN, etc.) from Lean subprocesses."""
    env = {k: v for k, v in os.environ.items() if k in _LEAN_ENV_ALLOWLIST}
    elan_bin = Path.home() / ".elan" / "bin"
    if elan_bin.is_dir():
        cur_path = env.get("PATH") or os.defpath
        if str(elan_bin) not in cur_path.split(os.pathsep):
            env["PATH"] = f"{elan_bin}{os.pathsep}{cur_path}" if cur_path else str(elan_bin)
    return env


def resolve_problems_path(lean_root: Path, problems_file: Path | str | None = None) -> Path:
    """Resolve a target Markdown file path relative to `lean_root` (defaulting to OPEN_PROBLEMS.md)."""
    if problems_file is None or str(problems_file).strip() == "":
        return lean_root / "structlean" / "OPEN_PROBLEMS.md"
    raw = Path(problems_file)
    if raw.is_absolute():
        return raw
    under_lean = lean_root / raw
    if under_lean.is_file():
        return under_lean
    if raw.is_file():
        return raw.resolve()
    return under_lean


def parse_open_problems(path: Path) -> list[OpenProblem]:
    text = path.read_text(encoding="utf-8")
    sections = re.split(r"(?m)^## ([A-Z][A-Z0-9]*-\d+):\s*", text)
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
        stripped_block = strip_lean_comments(lean_block)
        thm = THEOREM_HEADER_RE.search(stripped_block)
        if not thm:
            continue
        raw_preamble = stripped_block[: thm.start()].strip()
        norm_preamble = _normalize_ws(raw_preamble)
        preamble_names = tuple(PREAMBLE_DECL_NAME_RE.findall(raw_preamble))
        problems.append(
            OpenProblem(
                problem_id=pid,
                title=title,
                difficulty=difficulty,
                lean_block=lean_block,
                theorem_name=thm.group(1),
                theorem_signature=_normalize_ws(f"theorem {thm.group(1)}{thm.group(2)}"),
                spec_preamble=norm_preamble,
                preamble_decl_names=preamble_names,
            )
        )
    return problems


def extract_lean_candidate(response: str) -> str:
    matches = LEAN_FENCE_RE.findall(response)
    if matches:
        # Prefer the last Lean fenced block (models often sketch first, then emit the final proof).
        return matches[-1].strip()
    unclosed = LEAN_UNCLOSED_FENCE_RE.search(response)
    if unclosed:
        return unclosed.group(1).strip()
    return response.strip()


def check_candidate_hygiene(problem: OpenProblem, candidate: str) -> tuple[bool, str, str]:
    stripped = strip_lean_comments(candidate)

    for pat, status in FORBIDDEN_TOKENS:
        m = pat.search(stripped)
        if m:
            tok = m.group(0).strip()
            return False, status, f"forbidden token in proof candidate: {tok!r}"

    # Verify all helper definitions/structures from the problem statement are preserved verbatim.
    norm_stripped = _normalize_ws(stripped)
    if problem.spec_preamble:
        if problem.spec_preamble not in norm_stripped:
            return (
                False,
                "signature_rejected",
                f"candidate altered or omitted specification preamble for {problem.problem_id}",
            )
        declared_helpers = PREAMBLE_DECL_NAME_RE.findall(stripped)
        for hname in problem.preamble_decl_names:
            if declared_helpers.count(hname) != 1:
                return (
                    False,
                    "signature_rejected",
                    f"helper declaration {hname!r} must appear exactly once",
                )

    # Verify the target theorem appears exactly once with its exact signature (term or tactic mode).
    target_matches = [
        _normalize_ws(f"theorem {m.group(1)}{m.group(2)}")
        for m in THEOREM_HEADER_RE.finditer(stripped)
        if m.group(1) == problem.theorem_name
    ]
    if len(target_matches) != 1 or target_matches[0] != problem.theorem_signature:
        return (
            False,
            "signature_rejected",
            f"candidate did not preserve exact target signature for {problem.theorem_name}",
        )
    return True, "ok", ""


def extract_verified_axioms(theorem_name: str, output: str) -> tuple[str, ...] | None:
    """Return the parsed axiom tuple from `#print axioms <theorem_name>`, or None if unparseable."""
    escaped = re.escape(theorem_name)
    pat = re.compile(
        rf"^'{escaped}'\s+(?:depends on axioms:\s*\[([^\]]*)\]|does not depend on any axioms)\s*$",
        re.MULTILINE,
    )
    matches = list(pat.finditer(output))
    if not matches:
        return None
    last = matches[-1]
    if last.group(1) is None:
        return ()
    return tuple(sorted({tok.strip() for tok in last.group(1).split(",") if tok.strip()}))


def verify_axiom_output(theorem_name: str, output: str) -> tuple[bool, str]:
    """Verify the `#print axioms <theorem_name>` line anchored strictly to `theorem_name`."""
    allowed = {"propext", "Classical.choice", "Quot.sound"}
    escaped = re.escape(theorem_name)
    pat = re.compile(
        rf"^'{escaped}'\s+(?:depends on axioms:\s*\[([^\]]*)\]|does not depend on any axioms)\s*$",
        re.MULTILINE,
    )
    matches = list(pat.finditer(output))
    if not matches:
        return False, f"could not confirm axiom footprint for '{theorem_name}': {output[-500:]}"
    last = matches[-1]
    if last.group(1) is None:
        return True, "ok"
    used = {tok.strip() for tok in last.group(1).split(",") if tok.strip()}
    disallowed = used - allowed
    if disallowed:
        return False, f"non-standard axioms used: {sorted(disallowed)}"
    return True, "ok"


def verify_problem_stub(
    lean_root: Path,
    problem: OpenProblem,
    *,
    timeout_s: int = 120,
) -> VerifyResult:
    """Verify a target stub has clean hygiene (modulo `sorry`) and typechecks in Lean 4 + Mathlib."""
    stripped = strip_lean_comments(problem.lean_block)
    for pat, status in FORBIDDEN_TOKENS:
        if status == "sorry_rejected":
            continue
        m = pat.search(stripped)
        if m:
            tok = m.group(0).strip()
            return VerifyResult(ok=False, status=status, diagnostics=f"forbidden token in target stub: {tok!r}")

    header = "" if re.search(r"^\s*import\s+Mathlib\b", stripped, re.MULTILINE) else "import Mathlib\n\n"
    source = header + problem.lean_block + "\n"

    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            suffix=".lean",
            prefix=f"autoresearch_stub_{problem.problem_id.lower().replace('-', '_')}_",
            dir=lean_root,
            delete=False,
            encoding="utf-8",
        ) as tmp:
            tmp.write(source)
            tmp_path = Path(tmp.name)
    except OSError as exc:
        return VerifyResult(ok=False, status="lean_error", diagnostics=f"failed to create temp Lean file: {exc}")

    proc: subprocess.Popen[str] | None = None
    try:
        proc = subprocess.Popen(
            ["lake", "env", "lean", str(tmp_path)],
            cwd=lean_root,
            env=_sanitized_lean_env(),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            start_new_session=True,
        )
        stdout, stderr = proc.communicate(timeout=timeout_s)
    except subprocess.TimeoutExpired:
        if proc is not None:
            try:
                os.killpg(proc.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            proc.communicate()
        return VerifyResult(ok=False, status="lean_error", diagnostics=f"Lean timed out after {timeout_s}s")
    except FileNotFoundError:
        return VerifyResult(ok=False, status="lean_error", diagnostics="`lake` executable not found in PATH")
    finally:
        tmp_path.unlink(missing_ok=True)

    output = (stdout + "\n" + stderr).strip()
    if proc.returncode != 0:
        return VerifyResult(ok=False, status="lean_error", diagnostics=output[-2000:])
    return VerifyResult(ok=True, status="stub_ok", diagnostics=output[-1000:])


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

    stripped = strip_lean_comments(candidate)
    header = "" if re.search(r"^\s*import\s+Mathlib\b", stripped, re.MULTILINE) else "import Mathlib\n\n"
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

    proc: subprocess.Popen[str] | None = None
    try:
        proc = subprocess.Popen(
            ["lake", "env", "lean", str(tmp_path)],
            cwd=lean_root,
            env=_sanitized_lean_env(),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            start_new_session=True,
        )
        stdout, stderr = proc.communicate(timeout=timeout_s)
    except subprocess.TimeoutExpired:
        if proc is not None:
            try:
                os.killpg(proc.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            proc.communicate()
        return VerifyResult(ok=False, status="lean_error", diagnostics=f"Lean timed out after {timeout_s}s")
    except FileNotFoundError:
        return VerifyResult(ok=False, status="lean_error", diagnostics="`lake` executable not found in PATH")
    finally:
        tmp_path.unlink(missing_ok=True)

    output = (stdout + "\n" + stderr).strip()
    if proc.returncode != 0:
        return VerifyResult(ok=False, status="lean_error", diagnostics=output[-2000:])

    ax_ok, ax_reason = verify_axiom_output(problem.theorem_name, output)
    if not ax_ok:
        return VerifyResult(ok=False, status="axiom_rejected", diagnostics=ax_reason)

    return VerifyResult(
        ok=True,
        status="proved",
        diagnostics=output[-1000:],
        axioms=extract_verified_axioms(problem.theorem_name, output),
    )
