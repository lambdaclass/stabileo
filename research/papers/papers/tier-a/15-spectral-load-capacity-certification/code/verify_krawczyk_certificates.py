#!/usr/bin/env python3
"""
Standalone, zero-SymPy, 55-digit outward-rounded interval Krawczyk, exact-algebra,
and archive-consistency verifier for code/verified_ne6_data.json:
  - 1 exact-integer M3 base boundary witness (Theorem 2e(4): N=6, S={1,2})
  - 6 contiguous-sensor M3 boundary Krawczyk witnesses (Theorem 3a(3): base N=7,8,9; roof N=5,7,9)
  - 1 interior calibrated M4 Krawczyk witness (Theorem 3c(3): N=6, j=3, slice k_6^A = 1)
  - 1 additional N=4 M1 isospectral Krawczyk witness (Section 6.1: benchmark polynomial extra branch)
  - Exact integer Sylvester resultant elimination for the N=4 M2 benchmark fiber (Section 6.1)
  - Read-only archive consistency audit over all 184 B&B sweep/FE records, 32+88 matched-tolerance
    outer nesting checks, and 44/45/55/72 FE premise & empirical containment counts (Section 6)

Deterministic verification contract (runnable under `python3 -O`; zero bare `assert`):
  1. Load JSON with `parse_float=Decimal` and a `parse_constant` handler that raises `RuntimeError`
     on `NaN`/`Infinity`/`-Infinity`, preventing silent binary64 truncation of JSON decimal tokens.
  2. Reject nonfinite endpoints via `mp.isfinite` BEFORE tuple inspection; reject non-integer
     truncation on exact integer inputs; require `isinstance(..., str)` for every field advertised
     as an exact decimal string; validate and normalize every unknown coordinate to a unique
     `("A"|"B", int)` pair before use.
  3. Parse exact 55-digit decimal midpoint strings, exact 10-digit fixed decimal constants
     (0-based story indexing; physical sensor sets are 1-based), and declared box radius `rho`
     via exact Python Fractions into outward-rounded 55-digit intervals (`mpmath.iv`, `dps = 55`).
  4. Form X = x0 + [-rho, rho]^d by outward interval addition (enclosing the exact rational cube),
     evaluate ascending det(lam I - K) coefficients and exact Jacobian DF(X) via forward AD in
     55-digit interval arithmetic, build candidate point preconditioner Y ~= DF(x0)^{-1} in
     65-digit LU, sum |I - Y*DF(X)| row-wise outward, and verify ||I - Y*DF(X)||_inf < 1 and
     max_i |K_i(X) - x0_i| < rho.
  5. Verify strict positivity, stiffness-vector box disjointness, strictly proved exact-1 equality
     (ONLY when an identical fixed rational spring strictly governs both chains), exact integer
     floor/ceiling directed decimal formatting, and EXACT equality against every published bound,
     center-residual string, 12-place & 16-place capacity string, and orientation in
     code/verified_ne6_data.json.
"""
from decimal import Decimal
from fractions import Fraction
import json
import math
from pathlib import Path
import mpmath as mp

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_PATH = BASE_DIR / "code" / "verified_ne6_data.json"


def _require(cond, msg):
    """Explicit runtime check (never stripped under python -O)."""
    if not cond:
        raise RuntimeError(f"VERIFICATION FAILED: {msg}")


def _reject_nonfinite_json(token):
    raise RuntimeError(f"VERIFICATION FAILED: Non-finite JSON constant rejected: {token!r}")


def load_json_exact(data_path):
    """Load JSON preserving exact decimal tokens via Decimal and rejecting NaN/Infinity."""
    with open(data_path, "r", encoding="utf-8") as f:
        return json.loads(f.read(), parse_float=Decimal, parse_constant=_reject_nonfinite_json)


def require_exact_str(v, label="decimal string"):
    """Require an actual non-empty string for fields advertised as exact decimal strings."""
    _require(isinstance(v, str) and len(v.strip()) > 0,
             f"{label} must be a non-empty exact decimal string, got {type(v).__name__} {v!r}")
    return v.strip()


def exact_int(v, label="value"):
    """Parse an exact integer without binary64 coercion or silent truncation."""
    _require(not isinstance(v, bool) and not isinstance(v, float),
             f"{label} must be an exact integer (not bool/float), got {type(v).__name__} {v!r}")
    if isinstance(v, int):
        return v
    if isinstance(v, Decimal):
        _require(v.is_finite() and v == v.to_integral_value(),
                 f"{label} is not an exact integer Decimal: {v!r}")
        return int(v)
    if isinstance(v, str):
        frac = Fraction(v.strip())
        _require(frac.denominator == 1, f"{label} string is not an exact integer: {v!r}")
        return frac.numerator
    if isinstance(v, Fraction):
        _require(v.denominator == 1, f"{label} Fraction is not an exact integer: {v!r}")
        return v.numerator
    raise RuntimeError(f"VERIFICATION FAILED: Unsupported type for {label}: {type(v).__name__}")


def mpf_exact_fraction(x):
    """Convert any finite mpmath.mpf binary endpoint into an exact Fraction."""
    _require(mp.isfinite(x), f"Non-finite mpf endpoint: {x}")
    sign, man, exp, _bc = x._mpf_
    _require(isinstance(man, int), f"Unexpected mpf mantissa type for {x}")
    if man == 0:
        return Fraction(0)
    signed_man = -man if sign else man
    if exp >= 0:
        return Fraction(signed_man << exp, 1)
    return Fraction(signed_man, 1 << (-exp))


def decimal_str_to_iv(s, label="decimal string"):
    """Parse an exact decimal/scientific string via Fraction into an outward 55-digit interval."""
    s_clean = require_exact_str(s, label)
    frac = Fraction(s_clean)
    return mp.iv.mpf(frac.numerator) / mp.iv.mpf(frac.denominator)


def _dual_add(a, b):
    return (a[0] + b[0], a[1] + b[1])


def _dual_sub(a, b):
    return (a[0] - b[0], a[1] - b[1])


def _dual_mul(a, b):
    return (a[0] * b[0], a[0] * b[1] + a[1] * b[0])


def charpoly_coeffs_exact_int(k_int):
    """Exact integer ascending coefficients [c_0, ..., c_N] of det(lam I - K(k))."""
    N = len(k_int)
    diag = [k_int[i] + (k_int[i + 1] if i + 1 < N else 0) for i in range(N)]
    p_prev = [1]
    p_cur = [-diag[0], 1]
    for i in range(1, N):
        p_next = [0] * (i + 2)
        for j, c in enumerate(p_cur):
            p_next[j + 1] += c
            p_next[j] -= diag[i] * c
        o2 = k_int[i] * k_int[i]
        for j, c in enumerate(p_prev):
            p_next[j] -= o2 * c
        p_prev, p_cur = p_cur, p_next
    return p_cur


def charpoly_coeffs_iv(k_iv, d_iv=None):
    """
    Ascending non-leading coefficients [c_0, c_1, ..., c_{N-1}] of det(lam I - K(k))
    (and optional directional derivative when d_iv is given) via tridiagonal recurrence.
    """
    N = len(k_iv)
    if d_iv is None:
        diag = [k_iv[i] + (k_iv[i + 1] if i + 1 < N else mp.iv.mpf(0)) for i in range(N)]
        p_prev = [mp.iv.mpf(1)]
        p_cur = [-diag[0], mp.iv.mpf(1)]
        for i in range(1, N):
            p_next = [mp.iv.mpf(0)] * (i + 2)
            for j, c in enumerate(p_cur):
                p_next[j + 1] = p_next[j + 1] + c
                p_next[j] = p_next[j] - diag[i] * c
            o2 = k_iv[i] * k_iv[i]
            for j, c in enumerate(p_prev):
                p_next[j] = p_next[j] - o2 * c
            p_prev, p_cur = p_cur, p_next
        return p_cur[:N]

    kv = list(zip(k_iv, d_iv))
    zero = (mp.iv.mpf(0), mp.iv.mpf(0))
    one = (mp.iv.mpf(1), mp.iv.mpf(0))
    diag = [_dual_add(kv[i], kv[i + 1] if i + 1 < N else zero) for i in range(N)]
    p_prev = [one]
    p_cur = [(-diag[0][0], -diag[0][1]), one]
    for i in range(1, N):
        p_next = [zero] * (i + 2)
        for j, c in enumerate(p_cur):
            p_next[j + 1] = _dual_add(p_next[j + 1], c)
            p_next[j] = _dual_sub(p_next[j], _dual_mul(diag[i], c))
        o2 = _dual_mul(kv[i], kv[i])
        for j, c in enumerate(p_prev):
            p_next[j] = _dual_sub(p_next[j], _dual_mul(o2, c))
        p_prev, p_cur = p_cur, p_next
    return p_cur[:N]


def minor33_coeffs_n6_iv(k_iv, d_iv=None):
    """
    Ascending non-leading coefficients [c_0, ..., c_4] of P_L(lam)*P_U(lam) for N=6, j=3
    (deleting row/col 2 in 0-based software indexing).
    """
    if d_iv is None:
        d_iv = [mp.iv.mpf(0)] * 6
    kv = list(zip(k_iv, d_iv))
    zero = (mp.iv.mpf(0), mp.iv.mpf(0))
    one = (mp.iv.mpf(1), mp.iv.mpf(0))

    a0 = _dual_add(kv[0], kv[1])
    a1 = _dual_add(kv[1], kv[2])
    l1 = (-_dual_add(a0, a1)[0], -_dual_add(a0, a1)[1])
    l0 = _dual_sub(_dual_mul(a0, a1), _dual_mul(kv[1], kv[1]))
    PL = [l0, l1, one]

    du = [_dual_add(kv[3], kv[4]), _dual_add(kv[4], kv[5]), kv[5]]
    ou = [kv[4], kv[5]]
    p_prev = [one]
    p_cur = [(-du[0][0], -du[0][1]), one]
    for i in range(1, 3):
        p_next = [zero] * (i + 2)
        for j, c in enumerate(p_cur):
            p_next[j + 1] = _dual_add(p_next[j + 1], c)
            p_next[j] = _dual_sub(p_next[j], _dual_mul(du[i], c))
        o2 = _dual_mul(ou[i - 1], ou[i - 1])
        for j, c in enumerate(p_prev):
            p_next[j] = _dual_sub(p_next[j], _dual_mul(o2, c))
        p_prev, p_cur = p_cur, p_next
    PU = p_cur

    prod = [zero] * 6
    for i, ci in enumerate(PL):
        for j, cj in enumerate(PU):
            prod[i + j] = _dual_add(prod[i + j], _dual_mul(ci, cj))
    return prod[:5]


def directed_decimal_enclosure(iv_val, digits=16):
    """
    Return exact outward-rounded (lo_str, hi_str) at 'digits' decimal places using
    exact integer floor/ceiling on the binary-rational interval endpoints (zero float rounding).
    """
    fa = mpf_exact_fraction(mp.mpf(iv_val.a))
    fb = mpf_exact_fraction(mp.mpf(iv_val.b))
    _require(fa >= 0 and fa <= fb, f"Expected nonnegative ordered interval, got [{fa}, {fb}]")
    ten_d = 10 ** digits
    lo_int = (fa.numerator * ten_d) // fa.denominator
    hi_int = -((-fb.numerator * ten_d) // fb.denominator)
    s_lo = f"{lo_int // ten_d}.{lo_int % ten_d:0{digits}d}"
    s_hi = f"{hi_int // ten_d}.{hi_int % ten_d:0{digits}d}"
    _require(Fraction(s_lo) <= fa and fb <= Fraction(s_hi),
             f"Directed decimal check failed: [{s_lo}, {s_hi}] vs [{fa}, {fb}]")
    return s_lo, s_hi


def format_upper_sci(iv_val, sig_figs=3):
    """
    Format an outward-rounded scientific upper bound string with 'sig_figs' significant digits
    using exact rational ceiling on the upper interval endpoint (guaranteed val.b <= output).
    """
    fb = mpf_exact_fraction(mp.mpf(iv_val.b))
    _require(fb > 0, f"Expected strictly positive upper bound, got {fb}")
    est = int(mp.floor(mp.log10(mp.mpf(iv_val.b))))
    while fb < Fraction(10) ** est:
        est -= 1
    while fb >= Fraction(10) ** (est + 1):
        est += 1
    scale_exp = sig_figs - 1 - est
    if scale_exp >= 0:
        scaled = fb * (10 ** scale_exp)
    else:
        scaled = fb / (10 ** (-scale_exp))
    mant = -((-scaled.numerator) // scaled.denominator)  # exact ceiling
    if mant >= 10 ** sig_figs:
        mant = 10 ** (sig_figs - 1)
        est += 1
    mant_str = str(mant)
    sci_str = f"{mant_str[0]}.{mant_str[1:]}e{est:+03d}"
    _require(fb <= Fraction(sci_str), f"Outward sci check failed: {fb} > {sci_str}")
    return sci_str


def run_krawczyk_box(eval_f_and_jac, x0_strs, rho_str="1e-35", iv_dps=55, lu_dps=65):
    """
    Outward-rounded interval Krawczyk verifier enclosing the exact rational cube
    X = x0 + [-rho, rho]^d via X_iv = [x0_iv[i] + dx_iv]. Candidate point preconditioner
    Y ~= DF(x0)^{-1} is constructed in `lu_dps`-digit arithmetic, then all residual,
    contraction, and self-mapping checks are performed strictly in `iv_dps`-digit
    outward-rounded interval arithmetic.
    """
    d = len(x0_strs)
    mp.mp.dps = lu_dps
    mp.iv.dps = iv_dps

    rho_clean = require_exact_str(rho_str, "rho_str")
    rho_frac = Fraction(rho_clean)
    rho_iv = decimal_str_to_iv(rho_clean, "rho_str")
    dx_iv = mp.iv.mpf([-rho_iv.b, rho_iv.b])

    x0_iv = [decimal_str_to_iv(s, f"x0_strs[{i}]") for i, s in enumerate(x0_strs)]
    X_iv = [x0_iv[i] + dx_iv for i in range(d)]

    # Rigorous outward interval enclosure of F(x0)
    f0_iv = eval_f_and_jac(x0_iv, None)
    res_upper_iv = mp.iv.mpf(0)
    for v in f0_iv:
        av = abs(v)
        if mpf_exact_fraction(mp.mpf(av.b)) > mpf_exact_fraction(mp.mpf(res_upper_iv.b)):
            res_upper_iv = av

    # Candidate point preconditioner Y ~= DF(x0)^{-1} in lu_dps-digit arithmetic
    DF_pt = mp.matrix(d, d)
    for j in range(d):
        col = eval_f_and_jac(x0_iv, j)
        for i in range(d):
            DF_pt[i, j] = mp.mpf(col[i].mid)
    Y_pt = DF_pt ** -1
    Y_iv = [[mp.iv.mpf(Y_pt[i, j]) for j in range(d)] for i in range(d)]

    # Rigorous interval Jacobian DF(X_iv)
    DF_X = [[None] * d for _ in range(d)]
    for j in range(d):
        col = eval_f_and_jac(X_iv, j)
        for i in range(d):
            DF_X[i][j] = col[i]

    # Rigorous outward interval row sums of I - Y*DF(X_iv) and K(X) - x0
    M_norm_iv = mp.iv.mpf(0)
    K_dev_iv = mp.iv.mpf(0)
    for i in range(d):
        row_sum_iv = mp.iv.mpf(0)
        yf_i = mp.iv.mpf(0)
        mdx_i = mp.iv.mpf(0)
        for j in range(d):
            yf_i = yf_i + Y_iv[i][j] * f0_iv[j]
            dot = mp.iv.mpf(0)
            for k in range(d):
                dot = dot + Y_iv[i][k] * DF_X[k][j]
            m_ij = (mp.iv.mpf(1) if i == j else mp.iv.mpf(0)) - dot
            row_sum_iv = row_sum_iv + abs(m_ij)
            mdx_i = mdx_i + m_ij * dx_iv
        if mpf_exact_fraction(mp.mpf(row_sum_iv.b)) > mpf_exact_fraction(mp.mpf(M_norm_iv.b)):
            M_norm_iv = row_sum_iv
        dev_i = abs(-yf_i + mdx_i)
        if mpf_exact_fraction(mp.mpf(dev_i.b)) > mpf_exact_fraction(mp.mpf(K_dev_iv.b)):
            K_dev_iv = dev_i

    _require(mpf_exact_fraction(mp.mpf(M_norm_iv.b)) < Fraction(1),
             f"Contraction failed: ||I - Y DF||_inf upper = {format_upper_sci(M_norm_iv)}")
    _require(mpf_exact_fraction(mp.mpf(K_dev_iv.b)) < rho_frac,
             f"Self-mapping failed: max |K - x0| upper = {format_upper_sci(K_dev_iv)} >= {rho_clean}")
    return M_norm_iv, K_dev_iv, res_upper_iv, X_iv


def capacity_enclosure(kA_iv, kB_iv, V_list, fixed_A_fracs=None, fixed_B_fracs=None,
                       label_A="A", label_B="B"):
    """
    Rigorous enclosure of max(lamA/lamB, lamB/lamA) and orientation.
    NEVER treats interval overlap as 'exact_1': returns 'exact_1' ONLY when an identical
    fixed rational governing spring strictly minimizes k_i / V_i across every competitor
    in BOTH chains. Otherwise returns a rigorous conservative enclosure.
    """
    N = len(kA_iv)
    valsA = [kA_iv[i] / mp.iv.mpf(V_list[i]) for i in range(N)]
    valsB = [kB_iv[i] / mp.iv.mpf(V_list[i]) for i in range(N)]
    lamA_lo = min(valsA, key=lambda v: mpf_exact_fraction(mp.mpf(v.a)))
    lamA_hi = min(valsA, key=lambda v: mpf_exact_fraction(mp.mpf(v.b)))
    lamB_lo = min(valsB, key=lambda v: mpf_exact_fraction(mp.mpf(v.a)))
    lamB_hi = min(valsB, key=lambda v: mpf_exact_fraction(mp.mpf(v.b)))
    lamA = mp.iv.mpf([lamA_lo.a, lamA_hi.b])
    lamB = mp.iv.mpf([lamB_lo.a, lamB_hi.b])

    if mpf_exact_fraction(mp.mpf(lamA.a)) > mpf_exact_fraction(mp.mpf(lamB.b)):
        return lamA / lamB, f"{label_A}/{label_B}"
    if mpf_exact_fraction(mp.mpf(lamB.a)) > mpf_exact_fraction(mp.mpf(lamA.b)):
        return lamB / lamA, f"{label_B}/{label_A}"

    # Overlap detected: check rigorous identical fixed-governing-spring proof
    if fixed_A_fracs and fixed_B_fracs:
        for iA, fA in fixed_A_fracs.items():
            qA = fA / Fraction(V_list[iA])
            if not all(mpf_exact_fraction(mp.mpf(valsA[j].a)) > qA for j in range(N) if j != iA):
                continue
            for iB, fB in fixed_B_fracs.items():
                qB = fB / Fraction(V_list[iB])
                if qA == qB and all(mpf_exact_fraction(mp.mpf(valsB[j].a)) > qB for j in range(N) if j != iB):
                    return mp.iv.mpf([1, 1]), "exact_1"

    # Unresolved overlap without exact-equality proof: return rigorous conservative enclosure
    rAB = lamA / lamB
    rBA = lamB / lamA
    hi_end = rAB.b if mpf_exact_fraction(mp.mpf(rAB.b)) >= mpf_exact_fraction(mp.mpf(rBA.b)) else rBA.b
    return mp.iv.mpf([mp.mpf(1), hi_end]), "ambiguous"


def _verify_n4_m2_sylvester_exact(res_m2):
    """Exact pure-Python rational verification of the N=4 M2 benchmark Sylvester resultants."""
    def p_add(a, b):
        out = [Fraction(0)] * max(len(a), len(b))
        for i, v in enumerate(a):
            out[i] += v
        for i, v in enumerate(b):
            out[i] += v
        while len(out) > 1 and out[-1] == 0:
            out.pop()
        return out

    def p_sub(a, b):
        return p_add(a, [-v for v in b])

    def p_mul(a, b):
        out = [Fraction(0)] * (len(a) + len(b) - 1)
        for i, ca in enumerate(a):
            for j, cb in enumerate(b):
                out[i + j] += ca * cb
        while len(out) > 1 and out[-1] == 0:
            out.pop()
        return out

    def p_divmod(a, b):
        a = list(a)
        while len(a) > 1 and a[-1] == 0:
            a.pop()
        while len(b) > 1 and b[-1] == 0:
            b.pop()
        db = len(b) - 1
        if len(a) - 1 < db:
            return [Fraction(0)], a
        q = [Fraction(0)] * (len(a) - db)
        while len(a) - 1 >= db and not (len(a) == 1 and a[0] == 0):
            k = len(a) - 1 - db
            c = a[-1] / b[-1]
            q[k] = c
            for i in range(len(b)):
                a[k + i] -= c * b[i]
            while len(a) > 1 and a[-1] == 0:
                a.pop()
        return q, a

    def p_gcd(a, b):
        while not (len(b) == 1 and b[0] == 0):
            _, r = p_divmod(a, b)
            a, b = b, r
        lc = a[-1]
        return [c / lc for c in a]

    def det_poly(M):
        n = len(M)
        if n == 1:
            return M[0][0]
        res = [Fraction(0)]
        for j in range(n):
            if M[0][j] == [Fraction(0)]:
                continue
            sub = [[M[r][c] for c in range(n) if c != j] for r in range(1, n)]
            term = p_mul(M[0][j], det_poly(sub))
            res = p_add(res, term) if j % 2 == 0 else p_sub(res, term)
        return res

    def sylvester(f_y, g_y):
        m, n = len(f_y) - 1, len(g_y) - 1
        S = [[[Fraction(0)] for _ in range(m + n)] for _ in range(m + n)]
        f_d, g_d = list(reversed(f_y)), list(reversed(g_y))
        for r in range(n):
            for j, c in enumerate(f_d):
                S[r][r + j] = c
        for r in range(m):
            for j, c in enumerate(g_d):
                S[n + r][r + j] = c
        return det_poly(S)

    def py_mul(A, B):
        out = [[Fraction(0)] for _ in range(len(A) + len(B) - 1)]
        for i, pa in enumerate(A):
            for j, pb in enumerate(B):
                out[i + j] = p_add(out[i + j], p_mul(pa, pb))
        return out

    def py_add(A, B):
        out = [[Fraction(0)] for _ in range(max(len(A), len(B)))]
        for i, pa in enumerate(A):
            out[i] = p_add(out[i], pa)
        for i, pb in enumerate(B):
            out[i] = p_add(out[i], pb)
        return out

    def py_scale(A, s):
        return [p_mul(p, [Fraction(s)]) for p in A]

    def prim_int(p):
        ints = [exact_int(c, "resultant coeff") for c in p]
        g = 0
        for v in ints:
            g = math.gcd(g, abs(v))
        ints = [v // g for v in ints]
        if ints[0] < 0:
            ints = [-v for v in ints]
        return ints

    X = [[Fraction(0), Fraction(1)]]
    Y = [[Fraction(0)], [Fraction(1)]]
    Z = [[Fraction(21), Fraction(-3)], [Fraction(-2)]]
    W = [[Fraction(-5), Fraction(2)], [Fraction(1)]]

    eq1 = py_add(py_mul(py_mul(X, Y), py_mul(Z, W)), [[Fraction(-80)]])
    eq2 = py_add(
        py_add(py_mul(Y, py_mul(Z, W)), py_scale(py_mul(X, py_mul(Z, W)), 2)),
        py_add(py_scale(py_mul(X, py_mul(Y, W)), 2),
               py_add(py_scale(py_mul(X, py_mul(Y, Z)), 2), [[Fraction(-212)]])),
    )
    eq3 = py_add(
        py_add(py_mul(Z, W), py_scale(py_mul(Y, W), 2)),
        py_add(py_scale(py_mul(Y, Z), 2),
               py_add(py_scale(py_mul(X, W), 3),
                      py_add(py_scale(py_mul(X, Z), 4),
                             py_add(py_scale(py_mul(X, Y), 3), [[Fraction(-169)]])))),
    )

    r32 = prim_int(sylvester(eq3, eq2))
    r31 = prim_int(sylvester(eq3, eq1))
    gcd_poly = [exact_int(c, "gcd coeff") for c in p_gcd([Fraction(v) for v in r32], [Fraction(v) for v in r31])]

    _require(r32 == [exact_int(c, "arch r32") for c in res_m2["primitive_resultant_eq3_eq2_ascending_X"]],
             "M2 resultant(eq3, eq2) mismatch")
    _require(r31 == [exact_int(c, "arch r31") for c in res_m2["primitive_resultant_eq3_eq1_ascending_X"]],
             "M2 resultant(eq3, eq1) mismatch")
    _require(gcd_poly == [1, -2, 1] and
             gcd_poly == [exact_int(c, "arch gcd") for c in res_m2["monic_gcd_ascending_X"]],
             "M2 resultant gcd != (X-1)^2")

    eq3_x1 = [exact_int(sum(c for c in poly_x), "eq3(1) coeff") for poly_x in eq3]
    _require(eq3_x1 == [-160, 52, -4] and
             eq3_x1 == [exact_int(c, "arch eq3(1)") for c in res_m2["eq3_at_X1_ascending_Y"]],
             "eq3(X=1) mismatch")

    caps = []
    sols = []
    for y_val in (5, 8):
        x_val = 1
        z_val = 21 - 3 * x_val - 2 * y_val
        w_val = -5 + 2 * x_val + y_val
        _require(x_val + y_val + z_val + w_val == 16, "M2 sum check failed")
        _require(3 * x_val + 2 * y_val + z_val == 21, "M2 inv-trace check failed")
        _require(x_val * y_val * z_val * w_val == 80, "M2 det check failed")
        _require(y_val * z_val * w_val + 2 * x_val * z_val * w_val + 2 * x_val * y_val * w_val + 2 * x_val * y_val * z_val == 212,
                 "M2 eq2 check failed")
        _require(z_val * w_val + 2 * y_val * w_val + 2 * y_val * z_val + 3 * x_val * w_val + 4 * x_val * z_val + 3 * x_val * y_val == 169,
                 "M2 eq3 check failed")
        sols.append([x_val, y_val, z_val, w_val])
        k_vec = [Fraction(40, v) for v in (x_val, y_val, z_val, w_val)]
        caps.append(min(k_vec[i] / Fraction(4 - i) for i in range(4)))
    arch_sols = [[exact_int(v, "M2 sol") for v in row] for row in res_m2["exact_solutions_XYZW"]]
    _require(sols == arch_sols, "M2 exact XYZW solutions mismatch")
    _require(exact_int(res_m2["exact_M2_fiber_cardinality"], "M2 card") == len(sols) == 2,
             "M2 cardinality mismatch")
    ratio_m2 = max(caps) / min(caps)
    _require(ratio_m2 == Fraction(3, 2) and
             require_exact_str(res_m2["exact_M2_uniform_ratio"], "M2 ratio") == f"{ratio_m2.numerator}/{ratio_m2.denominator}",
             f"M2 uniform ratio mismatch: {ratio_m2}")
    return ratio_m2


def check_archive_consistency(data):
    """
    Read-only archive consistency audit recomputed directly from individual stored records
    (does not validate float64 B&B pruning completeness; verifies stored endpoint ordering,
    matched-tolerance outer nesting, and Table 5 / Section 6 summary counts).
    """
    tol = Decimal("1e-12")

    # 1. N=4 benchmark sweep: 40 records (10 configs x 4 eps) & 32 matched-tolerance outer nesting checks
    sw_res = data["module2_noisy_modulus_and_conditioning"]["noisy_modulus_sweep_N4_seed"]["results"]
    sweep_records = 0
    sweep_inversions = 0
    for cfg, rows in sw_res.items():
        for r in rows:
            sweep_records += 1
            olo, ilo, ihi, ohi = r["outer_lo"], r["inner_lo"], r["inner_hi"], r["outer_hi"]
            if not (olo <= ilo + tol and ilo <= ihi + tol and ihi <= ohi + tol):
                sweep_inversions += 1
    _require(sweep_records == 40 and sweep_inversions == 0,
             f"Sweep consistency failed: records={sweep_records}, inversions={sweep_inversions}")

    full_children = ["M2_roof_compliance", "M3_base_adj_12", "M3_roof_adj_34",
                     "M3_opp_ends_14", "M4_base_1", "M4_mid_2", "M4_roof_4"]
    sweep_nesting_checks = 0
    sweep_nesting_viol = 0
    for idx in range(4):
        m1_row = sw_res["M1_spectrum_only"][idx]
        for child in full_children:
            ch = sw_res[child][idx]
            sweep_nesting_checks += 1
            if not (ch["outer_lo"] >= m1_row["outer_lo"] - tol and ch["outer_hi"] <= m1_row["outer_hi"] + tol):
                sweep_nesting_viol += 1
        m1q2_row = sw_res["M1_q2_spectrum_only"][idx]
        m3q2_row = sw_res["M3_q2_lower_123"][idx]
        sweep_nesting_checks += 1
        if not (m3q2_row["outer_lo"] >= m1q2_row["outer_lo"] - tol and m3q2_row["outer_hi"] <= m1q2_row["outer_hi"] + tol):
            sweep_nesting_viol += 1
    _require(sweep_nesting_checks == 32 and sweep_nesting_viol == 0,
             f"Sweep outer nesting failed: checks={sweep_nesting_checks}, viol={sweep_nesting_viol}")

    # 2. FE validation: 4 families, 14 held-out scenarios, 144 records (72 raw + 72 SF=1.25), 88 nesting checks
    fams = [
        ("4story_2bay", data["module3_frame_FE_pushover_validation"]["4story_2bay"],
         ["M2_roof_full", "M3_14_full", "M4_base_full"], "M3_q2_123"),
        ("6story_1bay", data["module3_frame_FE_pushover_validation"]["6story_1bay"],
         ["M3_16_full"], "M3_q2_1234"),
        ("4tier_viaduct_pier", data["module4_bridge_FE_pushover_validation"]["4tier_viaduct_pier"],
         ["M2_cap_full", "M3_14_full", "M4_base_full"], "M3_q2_123"),
        ("6tier_viaduct_pier", data["module4_bridge_FE_pushover_validation"]["6tier_viaduct_pier"],
         ["M3_16_full"], "M3_q2_1234"),
    ]
    fe_scenarios = 0
    fe_records = 0
    fe_inversions = 0
    fe_nesting_checks = 0
    fe_nesting_viol = 0
    counts = {
        "raw_comp": 0, "raw_comp_cov": 0, "raw_joint": 0, "raw_joint_cov": 0, "raw_emp": 0,
        "sf_comp": 0, "sf_comp_cov": 0, "sf_joint": 0, "sf_joint_cov": 0, "sf_emp": 0, "per_scheme": 0,
    }
    for fname, fobj, f_children, q2_child in fams:
        for sc in fobj["heldout_scenarios"]:
            fe_scenarios += 1
            lam_fe = sc["lam_FE_pushover"]
            ivs = sc["intervals"]
            for lbl, iv in ivs.items():
                counts["per_scheme"] += 1
                for pref, c_key, j_key, e_key, cc_key, jc_key in (
                    ("raw", "raw_comp", "raw_joint", "raw_emp", "raw_comp_cov", "raw_joint_cov"),
                    ("sf125", "sf_comp", "sf_joint", "sf_emp", "sf_comp_cov", "sf_joint_cov"),
                ):
                    fe_records += 1
                    olo, ilo, ihi, ohi = iv[f"{pref}_env_lo"], iv[f"{pref}_inner_lo"], iv[f"{pref}_inner_hi"], iv[f"{pref}_env_hi"]
                    if not (olo <= ilo + tol and ilo <= ihi + tol and ihi <= ohi + tol):
                        fe_inversions += 1
                    cov = (olo <= lam_fe <= ohi)
                    _require(cov == bool(iv[f"{pref}_covered"]), f"Coverage flag mismatch in {fname}/{sc['scenario']}/{lbl}/{pref}")
                    comp_ok = bool(iv[f"{pref}_componentwise_margin_ok"])
                    joint_ok = bool(iv[f"{pref}_joint_premise_ok"])
                    if comp_ok:
                        counts[c_key] += 1
                        if cov:
                            counts[cc_key] += 1
                    if joint_ok:
                        counts[j_key] += 1
                        if cov:
                            counts[jc_key] += 1
                    if cov:
                        counts[e_key] += 1
            # Matched-tolerance outer nesting against M1_full and M1_q2 for both schemes
            for pref in ("raw", "sf125"):
                m1 = ivs["M1_full"]
                for ch_lbl in f_children:
                    ch = ivs[ch_lbl]
                    fe_nesting_checks += 1
                    if not (ch[f"{pref}_env_lo"] >= m1[f"{pref}_env_lo"] - tol and ch[f"{pref}_env_hi"] <= m1[f"{pref}_env_hi"] + tol):
                        fe_nesting_viol += 1
                m1q2 = ivs["M1_q2"]
                chq2 = ivs[q2_child]
                fe_nesting_checks += 1
                if not (chq2[f"{pref}_env_lo"] >= m1q2[f"{pref}_env_lo"] - tol and chq2[f"{pref}_env_hi"] <= m1q2[f"{pref}_env_hi"] + tol):
                    fe_nesting_viol += 1

    total_records = sweep_records + fe_records
    total_inversions = sweep_inversions + fe_inversions
    _require(fe_scenarios == 14 and fe_records == 144 and total_records == 184 and total_inversions == 0,
             f"FE/total record audit failed: scen={fe_scenarios}, fe_rec={fe_records}, inv={total_inversions}")
    _require(fe_nesting_checks == 88 and fe_nesting_viol == 0,
             f"FE outer nesting failed: checks={fe_nesting_checks}, viol={fe_nesting_viol}")
    _require(counts["per_scheme"] == 72 and
             counts["raw_comp"] == 44 and counts["raw_comp_cov"] == 44 and
             counts["raw_joint"] == 45 and counts["raw_joint_cov"] == 45 and
             counts["raw_emp"] == 72 and
             counts["sf_comp"] == 55 and counts["sf_comp_cov"] == 55 and
             counts["sf_joint"] == 55 and counts["sf_joint_cov"] == 55 and
             counts["sf_emp"] == 72,
             f"Table 5 counts mismatch: {counts}")
    return {
        "total_records": total_records, "total_inversions": total_inversions,
        "sweep_nesting": sweep_nesting_checks, "fe_nesting": fe_nesting_checks,
        "fe_counts": counts,
    }


def verify_all(data_path=DATA_PATH, check_archive_match=True):
    data = load_json_exact(data_path)

    meta = data["metadata"]
    iv_dps = exact_int(meta["verifier_interval_dps"], "verifier_interval_dps")
    lu_dps = exact_int(meta["verifier_preconditioner_lu_dps"], "verifier_preconditioner_lu_dps")
    rho_expected_str = require_exact_str(meta["verifier_box_radius_rho"], "verifier_box_radius_rho")
    _require(iv_dps == 55 and lu_dps == 65 and Fraction(rho_expected_str) == Fraction("1e-35"),
             f"Unexpected metadata precisions/radius: iv={iv_dps}, lu={lu_dps}, rho={rho_expected_str}")
    mp.mp.dps = lu_dps
    mp.iv.dps = iv_dps
    results = []

    # --- 0. Mandatory exact-integer N=6 base witness (Theorem 2e(4)) ---
    t3a_list = data["module1_symbolic_and_allN_witnesses"]["theorem_3a_M3_phase_transition"][
        "fixed_unit_mass_boundary_failure_witnesses_Krawczyk"
    ]
    exact_n6 = [c for c in t3a_list if c.get("exact_rational")]
    _require(len(exact_n6) == 1 and exact_int(exact_n6[0]["N"], "N6 exact N") == 6,
             "Expected exactly one exact-rational N=6 base record")
    c6 = exact_n6[0]
    _require("certified_krawczyk_passed" not in c6,
             "Exact-rational N=6 record must not carry certified_krawczyk_passed")
    _require(c6.get("proof_method") == "exact_integer_polynomial", "Unexpected N=6 proof_method")
    _require(c6.get("index_convention") == "0-based", "Missing 0-based index_convention on N=6 exact")
    _require(tuple(exact_int(s, "N6 sensor") for s in c6["sensor_set"]) == (1, 2), "Unexpected N=6 sensor_set")

    kA6 = [exact_int(v, f"N6 kA[{i}]") for i, v in enumerate(c6["kA"])]
    kB6 = [exact_int(v, f"N6 kB[{i}]") for i, v in enumerate(c6["kB"])]
    _require(len(kA6) == 6 and len(kB6) == 6 and all(v > 0 for v in kA6 + kB6), "Invalid N=6 positive integer vectors")
    _require(kA6 != kB6 and sorted(kA6) == sorted(kB6), "N=6 vectors must be distinct same-stock permutations")
    _require(kA6[:2] == kB6[:2], "N=6 base witness does not share prefix S={1,2}")

    cpA6 = charpoly_coeffs_exact_int(kA6)
    cpB6 = charpoly_coeffs_exact_int(kB6)
    pub_cp6 = [96, -1000, 1690, -986, 243, -26, 1]
    arch_cp6 = [exact_int(c, "N6 charpoly") for c in c6["exact_charpoly_ascending"]]
    _require(cpA6 == cpB6 == pub_cp6 == arch_cp6,
             f"N=6 exact charpoly mismatch: {cpA6} vs {pub_cp6}")

    compA6 = [sum(Fraction(1, kA6[j]) for j in range(f)) for f in (1, 2, 6)]
    compB6 = [sum(Fraction(1, kB6[j]) for j in range(f)) for f in (1, 2, 6)]
    _require(compA6 == compB6 == [Fraction(1, 4), Fraction(7, 12), Fraction(10, 3)],
             f"N=6 common compliances mismatch: {compA6}")
    _require([f"{q.numerator}/{q.denominator}" for q in compA6] ==
             [require_exact_str(s, "N6 compliance") for s in c6["common_compliances_S126"]],
             "N=6 archive compliance strings mismatch")

    capA6_u = min(Fraction(kA6[i], 6 - i) for i in range(6))
    capB6_u = min(Fraction(kB6[i], 6 - i) for i in range(6))
    u_ori6 = "A/B" if capA6_u > capB6_u else ("B/A" if capB6_u > capA6_u else "exact_1")
    u_rat6 = max(capA6_u, capB6_u) / min(capA6_u, capB6_u)
    capA6_r = min(Fraction(kA6[i], 1) for i in range(6))
    capB6_r = min(Fraction(kB6[i], 1) for i in range(6))
    r_ori6 = "A/B" if capA6_r > capB6_r else ("B/A" if capB6_r > capA6_r else "exact_1")
    r_rat6 = max(capA6_r, capB6_r) / min(capA6_r, capB6_r)
    _require(capA6_u == Fraction(1, 3) and capB6_u == Fraction(1, 4) and u_rat6 == Fraction(4, 3) and u_ori6 == "A/B",
             f"N=6 uniform capacity mismatch: {capA6_u}, {capB6_u}")
    _require(capA6_r == Fraction(1, 1) and capB6_r == Fraction(1, 1) and r_rat6 == Fraction(1, 1) and r_ori6 == "exact_1",
             f"N=6 roof capacity mismatch: {capA6_r}, {capB6_r}")
    _require([f"{capA6_u.numerator}/{capA6_u.denominator}", f"{capB6_u.numerator}/{capB6_u.denominator}"] ==
             [require_exact_str(s, "N6 unif cap") for s in c6["uniform_capacities_over_c"]] and
             [f"{capA6_r.numerator}", f"{capB6_r.numerator}"] ==
             [require_exact_str(s, "N6 roof cap") for s in c6["roof_capacities_over_c"]],
             "N=6 archive per-chain capacity strings mismatch")
    _require(c6["uniform_ratio_orientation"] == u_ori6 and c6["roof_ratio_orientation"] == r_ori6 and
             require_exact_str(c6["uniform_ratio_exact"], "N6 unif ratio") == f"{u_rat6.numerator}/{u_rat6.denominator}" and
             require_exact_str(c6["roof_ratio_exact"], "N6 roof ratio") == f"{r_rat6.numerator}",
             "N=6 archive capacity ratio fields mismatch")

    # --- 1. Six mandatory Theorem 3a contiguous-sensor M3 boundary Krawczyk witnesses ---
    expected_m3 = {
        ("contiguous_base_boundary", 7, (1, 2)),
        ("contiguous_base_boundary", 8, (1, 2, 3)),
        ("contiguous_base_boundary", 9, (1, 2, 3)),
        ("contiguous_roof_boundary", 5, (4, 5)),
        ("contiguous_roof_boundary", 7, (5, 6, 7)),
        ("contiguous_roof_boundary", 9, (6, 7, 8, 9)),
    }
    seen_m3 = set()

    for cert in t3a_list:
        if cert.get("exact_rational"):
            continue
        N = exact_int(cert["N"], "M3 N")
        kind = cert["kind"]
        sset = tuple(exact_int(s, "M3 sensor") for s in cert["sensor_set"])
        key = (kind, N, sset)
        _require(key in expected_m3 and key not in seen_m3, f"Unexpected or duplicate M3 case: {key}")
        seen_m3.add(key)
        _require(cert.get("index_convention") == "0-based", f"Missing/invalid index_convention in {key}")
        _require("contraction_margin_ratio" not in cert, f"Stale contraction_margin_ratio present in {key}")

        cert_iv_dps = exact_int(cert["interval_arithmetic_dps"], f"{key} interval_arithmetic_dps")
        cert_lu_dps = exact_int(cert["preconditioner_lu_dps"], f"{key} preconditioner_lu_dps")
        cert_rho_str = require_exact_str(cert["box_radius_rho"], f"{key} box_radius_rho")
        _require(cert_iv_dps == iv_dps and cert_lu_dps == lu_dps and Fraction(cert_rho_str) == Fraction(rho_expected_str),
                 f"Precision/radius mismatch in {key}: iv={cert_iv_dps}, lu={cert_lu_dps}, rho={cert_rho_str}")

        # Validate & normalize every unknown coordinate to a unique ("A"|"B", int) pair before use
        raw_vars = cert["square_unknown_indices"]
        _require(isinstance(raw_vars, list) and len(raw_vars) == N,
                 f"Expected {N} square unknowns in {key}, got {len(raw_vars)}")
        var_list = []
        for pos, item in enumerate(raw_vars):
            _require(isinstance(item, (list, tuple)) and len(item) == 2,
                     f"Invalid unknown pair at pos {pos} in {key}: {item!r}")
            side, raw_idx = item
            _require(side in ("A", "B"), f"Invalid side {side!r} in {key}")
            idx = exact_int(raw_idx, f"{key} unknown[{pos}]")
            _require(0 <= idx < N, f"Out-of-range unknown index {idx} in {key}")
            var_list.append((side, idx))
        _require(len(set(var_list)) == N, f"Duplicate unknown coordinate in {key}: {var_list}")

        fixA_str = {exact_int(k, f"{key} fixA key"): require_exact_str(v, f"{key} fixA[{k}]")
                    for k, v in cert["fixed_decimal_kA"].items()}
        fixB_str = {exact_int(k, f"{key} fixB key"): require_exact_str(v, f"{key} fixB[{k}]")
                    for k, v in cert["fixed_decimal_kB"].items()}
        fixA_frac = {k: Fraction(v) for k, v in fixA_str.items()}
        fixB_frac = {k: Fraction(v) for k, v in fixB_str.items()}
        fixA_iv = {k: decimal_str_to_iv(v, f"{key} fixA[{k}]") for k, v in fixA_str.items()}
        fixB_iv = {k: decimal_str_to_iv(v, f"{key} fixB[{k}]") for k, v in fixB_str.items()}

        unkA = {idx for side, idx in var_list if side == "A"}
        unkB = {idx for side, idx in var_list if side == "B"}
        _require(set(fixA_str.keys()).isdisjoint(unkA) and set(fixA_str.keys()) | unkA == set(range(N)),
                 f"Invalid fixed/unknown partition on A for {key}")
        _require(set(fixB_str.keys()).isdisjoint(unkB) and set(fixB_str.keys()) | unkB == set(range(N)),
                 f"Invalid fixed/unknown partition on B for {key}")

        kA_55 = [require_exact_str(s, f"{key} kA_55[{i}]") for i, s in enumerate(cert["kA_midpoint_55digits"])]
        kB_55 = [require_exact_str(s, f"{key} kB_55[{i}]") for i, s in enumerate(cert["kB_midpoint_55digits"])]
        _require(len(kA_55) == N and len(kB_55) == N, f"Midpoint length mismatch in {key}")
        for idx, frac_v in fixA_frac.items():
            _require(Fraction(kA_55[idx]) == frac_v, f"Fixed coordinate mismatch A[{idx}] in {key}")
        for idx, frac_v in fixB_frac.items():
            _require(Fraction(kB_55[idx]) == frac_v, f"Fixed coordinate mismatch B[{idx}] in {key}")

        if kind == "contiguous_base_boundary":
            r = len(sset)
            _require(sset == tuple(range(1, r + 1)), f"Non-contiguous base sensor_set {sset}")
            for i in range(r):
                _require(i in fixA_frac and i in fixB_frac and fixA_frac[i] == fixB_frac[i],
                         f"Base sensor spring {i} not shared identically in {key}")
        else:
            t = len(sset)
            s_start = N - t + 1
            _require(sset == tuple(range(s_start, N + 1)), f"Non-contiguous roof sensor_set {sset}")
            for i in range(s_start, N):
                _require(i in fixA_frac and i in fixB_frac and fixA_frac[i] == fixB_frac[i],
                         f"Roof sensor spring {i} not shared identically in {key}")

        x0_strs = [kA_55[idx] if side == "A" else kB_55[idx] for side, idx in var_list]

        def build_chains(x_iv, N=N, fixA_iv=fixA_iv, fixB_iv=fixB_iv, var_list=var_list):
            kA = [fixA_iv[i] if i in fixA_iv else None for i in range(N)]
            kB = [fixB_iv[i] if i in fixB_iv else None for i in range(N)]
            for pos, (side, idx) in enumerate(var_list):
                if side == "A":
                    kA[idx] = x_iv[pos]
                else:
                    kB[idx] = x_iv[pos]
            return kA, kB

        def eval_fn(x_iv, var_idx, N=N, var_list=var_list, bc=build_chains):
            kA, kB = bc(x_iv)
            if var_idx is None:
                cA = charpoly_coeffs_iv(kA)
                cB = charpoly_coeffs_iv(kB)
                return [cA[i] - cB[i] for i in range(N)]
            side, idx = var_list[var_idx]
            dA = [mp.iv.mpf(1 if (side == "A" and i == idx) else 0) for i in range(N)]
            dB = [mp.iv.mpf(1 if (side == "B" and i == idx) else 0) for i in range(N)]
            cA = charpoly_coeffs_iv(kA, dA)
            cB = charpoly_coeffs_iv(kB, dB)
            return [cA[i][1] - cB[i][1] for i in range(N)]

        M_iv, K_iv, res_iv, X_iv = run_krawczyk_box(eval_fn, x0_strs, cert_rho_str, cert_iv_dps, cert_lu_dps)
        kA_X, kB_X = build_chains(X_iv)
        _require(all(mpf_exact_fraction(mp.mpf(v.a)) > 0 for v in kA_X + kB_X), f"Positivity failed in {key}")
        _require(any(mpf_exact_fraction(mp.mpf(kA_X[i].b)) < mpf_exact_fraction(mp.mpf(kB_X[i].a)) or
                     mpf_exact_fraction(mp.mpf(kB_X[i].b)) < mpf_exact_fraction(mp.mpf(kA_X[i].a))
                     for i in range(N)), f"Stiffness-vector box disjointness failed in {key}")

        ru, u_ori = capacity_enclosure(kA_X, kB_X, [N - i for i in range(N)], fixA_frac, fixB_frac)
        rr, r_ori = capacity_enclosure(kA_X, kB_X, [1] * N, fixA_frac, fixB_frac)
        _require(u_ori in ("A/B", "B/A"), f"Unresolved uniform orientation in {key}: {u_ori}")
        _require(r_ori in ("A/B", "B/A", "exact_1"), f"Unresolved roof orientation in {key}: {r_ori}")

        u_lo12, u_hi12 = directed_decimal_enclosure(ru, 12)
        u_lo16, u_hi16 = directed_decimal_enclosure(ru, 16)
        r_lo12, r_hi12 = ("1", "1") if r_ori == "exact_1" else directed_decimal_enclosure(rr, 12)
        r_lo16, r_hi16 = ("1", "1") if r_ori == "exact_1" else directed_decimal_enclosure(rr, 16)

        m_sci = format_upper_sci(M_iv, 3)
        k_sci = format_upper_sci(K_iv, 3)
        res_sci = format_upper_sci(res_iv, 3)

        if check_archive_match:
            _require(cert["uniform_ratio_orientation"] == u_ori, f"Uniform orientation mismatch in {key}")
            _require(cert["roof_ratio_orientation"] == r_ori, f"Roof orientation mismatch in {key}")
            _require(require_exact_str(cert["uniform_ratio_certified_lo_12d"]) == u_lo12 and
                     require_exact_str(cert["uniform_ratio_certified_hi_12d"]) == u_hi12, f"Uniform 12d mismatch in {key}")
            _require(require_exact_str(cert["uniform_ratio_certified_lo"]) == u_lo16 and
                     require_exact_str(cert["uniform_ratio_certified_hi"]) == u_hi16, f"Uniform 16d mismatch in {key}")
            _require(require_exact_str(cert["roof_ratio_certified_lo_12d"]) == r_lo12 and
                     require_exact_str(cert["roof_ratio_certified_hi_12d"]) == r_hi12, f"Roof 12d mismatch in {key}")
            _require(require_exact_str(cert["roof_ratio_certified_lo"]) == r_lo16 and
                     require_exact_str(cert["roof_ratio_certified_hi"]) == r_hi16, f"Roof 16d mismatch in {key}")
            _require(require_exact_str(cert["verifier_contraction_norm_upper_3sf"]) == m_sci,
                     f"Published norm 3sf mismatch in {key}: {m_sci} vs {cert['verifier_contraction_norm_upper_3sf']}")
            _require(require_exact_str(cert["verifier_krawczyk_dev_upper_3sf"]) == k_sci,
                     f"Published dev 3sf mismatch in {key}: {k_sci} vs {cert['verifier_krawczyk_dev_upper_3sf']}")
            _require(require_exact_str(cert["verifier_center_res_upper_3sf"]) == res_sci,
                     f"Published res0 3sf mismatch in {key}: {res_sci} vs {cert['verifier_center_res_upper_3sf']}")

        results.append({
            "label": f"{kind} N={N} S={list(sset)}",
            "M_norm_upper_3sf": m_sci, "K_dev_upper_3sf": k_sci, "center_res_upper_3sf": res_sci,
            "M_norm_upper_float64_approx": float(M_iv.b), "K_dev_upper_float64_approx": float(K_iv.b),
            "center_res_upper_float64_approx": float(res_iv.b),
            "unif_12": (u_lo12, u_hi12, u_ori), "unif_16": (u_lo16, u_hi16, u_ori),
            "roof_12": (r_lo12, r_hi12, r_ori), "roof_16": (r_lo16, r_hi16, r_ori),
        })

    _require(seen_m3 == expected_m3, f"Missing mandatory M3 cases: {expected_m3 - seen_m3}")

    # --- 2. Mandatory Theorem 3c interior M4 N=6, j=3 witness (slice k_6^A = 1) ---
    t3c = data["module1_symbolic_and_allN_witnesses"]["theorem_3c_interior_M4"][
        "regime_II_N6_j3_fixed_unit_mass_Krawczyk_proof"
    ]
    _require(t3c.get("index_convention") == "0-based", "Missing 0-based index_convention on M4 N=6")
    _require("contraction_margin_ratio" not in t3c, "Stale contraction_margin_ratio present on M4 N=6")
    m4_iv_dps = exact_int(t3c["interval_arithmetic_dps"], "M4 interval_arithmetic_dps")
    m4_lu_dps = exact_int(t3c["preconditioner_lu_dps"], "M4 preconditioner_lu_dps")
    m4_rho_str = require_exact_str(t3c["box_radius_rho"], "M4 box_radius_rho")
    _require(m4_iv_dps == iv_dps and m4_lu_dps == lu_dps and Fraction(m4_rho_str) == Fraction(rho_expected_str),
             "M4 precision/radius mismatch")

    kA_55 = [require_exact_str(s, f"M4 kA_55[{i}]") for i, s in enumerate(t3c["kA_midpoint_55digits"])]
    kB_55 = [require_exact_str(s, f"M4 kB_55[{i}]") for i, s in enumerate(t3c["kB_midpoint_55digits"])]
    _require(len(kA_55) == 6 and len(kB_55) == 6, "M4 midpoint length mismatch")
    _require(Fraction(kA_55[5]) == Fraction(1), "M4 N=6 slice kA[5] != 1")
    x0_m4 = kA_55[:5] + kB_55[:6]

    def eval_m4(x_iv, var_idx):
        kA = list(x_iv[:5]) + [mp.iv.mpf(1)]
        kB = list(x_iv[5:])
        if var_idx is None:
            cA = charpoly_coeffs_iv(kA)
            cB = charpoly_coeffs_iv(kB)
            mA = minor33_coeffs_n6_iv(kA)
            mB = minor33_coeffs_n6_iv(kB)
            return [cA[i] - cB[i] for i in range(6)] + [mA[i][0] - mB[i][0] for i in range(5)]
        dA = [mp.iv.mpf(1 if (var_idx < 5 and i == var_idx) else 0) for i in range(6)]
        dB = [mp.iv.mpf(1 if (var_idx >= 5 and i == var_idx - 5) else 0) for i in range(6)]
        cA = charpoly_coeffs_iv(kA, dA)
        cB = charpoly_coeffs_iv(kB, dB)
        mA = minor33_coeffs_n6_iv(kA, dA)
        mB = minor33_coeffs_n6_iv(kB, dB)
        return [cA[i][1] - cB[i][1] for i in range(6)] + [mA[i][1] - mB[i][1] for i in range(5)]

    M_iv, K_iv, res_iv, X_m4 = run_krawczyk_box(eval_m4, x0_m4, m4_rho_str, m4_iv_dps, m4_lu_dps)
    kA_X = list(X_m4[:5]) + [mp.iv.mpf(1)]
    kB_X = list(X_m4[5:])
    _require(all(mpf_exact_fraction(mp.mpf(v.a)) > 0 for v in kA_X + kB_X), "M4 positivity failed")
    _require(mpf_exact_fraction(mp.mpf(kA_X[0].b)) < mpf_exact_fraction(mp.mpf(kB_X[0].a)),
             "M4 stiffness-vector disjointness failed")
    _require(mpf_exact_fraction(mp.mpf(kA_X[2].b)) < mpf_exact_fraction(mp.mpf(kA_X[3].a)) and
             mpf_exact_fraction(mp.mpf(kB_X[3].b)) < mpf_exact_fraction(mp.mpf(kB_X[2].a)),
             "M4 adjacent-spring swap separation failed")

    ru, u_ori = capacity_enclosure(kA_X, kB_X, [6, 5, 4, 3, 2, 1])
    rr, r_ori = capacity_enclosure(kA_X, kB_X, [1] * 6)
    _require(u_ori == "A/B" and r_ori == "A/B", f"Unexpected M4 orientations: {u_ori}, {r_ori}")
    u_lo12, u_hi12 = directed_decimal_enclosure(ru, 12)
    u_lo16, u_hi16 = directed_decimal_enclosure(ru, 16)
    r_lo12, r_hi12 = directed_decimal_enclosure(rr, 12)
    r_lo16, r_hi16 = directed_decimal_enclosure(rr, 16)
    m_sci, k_sci, res_sci = format_upper_sci(M_iv, 3), format_upper_sci(K_iv, 3), format_upper_sci(res_iv, 3)

    if check_archive_match:
        _require(t3c["uniform_ratio_orientation"] == u_ori and t3c["roof_ratio_orientation"] == r_ori,
                 "M4 orientation mismatch")
        _require(require_exact_str(t3c["uniform_capacity_ratio_certified_lo_12d"]) == u_lo12 and
                 require_exact_str(t3c["uniform_capacity_ratio_certified_hi_12d"]) == u_hi12, "M4 uniform 12d mismatch")
        _require(require_exact_str(t3c["uniform_capacity_ratio_certified_lo"]) == u_lo16 and
                 require_exact_str(t3c["uniform_capacity_ratio_certified_hi"]) == u_hi16, "M4 uniform 16d mismatch")
        _require(require_exact_str(t3c["roof_capacity_ratio_certified_lo_12d"]) == r_lo12 and
                 require_exact_str(t3c["roof_capacity_ratio_certified_hi_12d"]) == r_hi12, "M4 roof 12d mismatch")
        _require(require_exact_str(t3c["roof_capacity_ratio_certified_lo"]) == r_lo16 and
                 require_exact_str(t3c["roof_capacity_ratio_certified_hi"]) == r_hi16, "M4 roof 16d mismatch")
        _require(require_exact_str(t3c["verifier_contraction_norm_upper_3sf"]) == m_sci,
                 f"M4 published norm 3sf mismatch: {m_sci} vs {t3c['verifier_contraction_norm_upper_3sf']}")
        _require(require_exact_str(t3c["verifier_krawczyk_dev_upper_3sf"]) == k_sci,
                 f"M4 published dev 3sf mismatch: {k_sci} vs {t3c['verifier_krawczyk_dev_upper_3sf']}")
        _require(require_exact_str(t3c["verifier_center_res_upper_3sf"]) == res_sci,
                 f"M4 published res0 3sf mismatch: {res_sci} vs {t3c['verifier_center_res_upper_3sf']}")

    results.append({
        "label": "interior_M4 N=6 S=[3]",
        "M_norm_upper_3sf": m_sci, "K_dev_upper_3sf": k_sci, "center_res_upper_3sf": res_sci,
        "M_norm_upper_float64_approx": float(M_iv.b), "K_dev_upper_float64_approx": float(K_iv.b),
        "center_res_upper_float64_approx": float(res_iv.b),
        "unif_12": (u_lo12, u_hi12, u_ori), "unif_16": (u_lo16, u_hi16, u_ori),
        "roof_12": (r_lo12, r_hi12, r_ori), "roof_16": (r_lo16, r_hi16, r_ori),
    })

    # --- 3. Mandatory 8th witness: additional N=4 M1 branch in [3, 60]^4 ---
    target_n4 = [mp.iv.mpf(32000), mp.iv.mpf(-29600), mp.iv.mpf(3380), mp.iv.mpf(-106)]
    seeds = data["module1_symbolic_and_allN_witnesses"]["benchmark_seeds"]
    _require("N4_additional_M1_branch" in seeds, "Mandatory 8th witness N4_additional_M1_branch missing")
    n4c = seeds["N4_additional_M1_branch"]
    _require(n4c.get("index_convention") == "0-based", "Missing 0-based index_convention on N4 extra branch")
    _require("contraction_margin_ratio" not in n4c, "Stale contraction_margin_ratio present on N4 extra branch")
    n4_iv_dps = exact_int(n4c["interval_arithmetic_dps"], "N4 interval_arithmetic_dps")
    n4_lu_dps = exact_int(n4c["preconditioner_lu_dps"], "N4 preconditioner_lu_dps")
    n4_rho_str = require_exact_str(n4c["box_radius_rho"], "N4 box_radius_rho")
    _require(n4_iv_dps == iv_dps and n4_lu_dps == lu_dps and Fraction(n4_rho_str) == Fraction(rho_expected_str),
             "N4 precision/radius mismatch")
    x0_c = [require_exact_str(s, f"N4 kC_55[{i}]") for i, s in enumerate(n4c["kC_midpoint_55digits"])]
    _require(len(x0_c) == 4, "N4 midpoint length mismatch")

    def eval_n4(x_iv, var_idx):
        if var_idx is None:
            c = charpoly_coeffs_iv(x_iv)
            return [c[i] - target_n4[i] for i in range(4)]
        dvec = [mp.iv.mpf(1 if i == var_idx else 0) for i in range(4)]
        c = charpoly_coeffs_iv(x_iv, dvec)
        return [c[i][1] for i in range(4)]

    M_iv, K_iv, res_iv, X_c = run_krawczyk_box(eval_n4, x0_c, n4_rho_str, n4_iv_dps, n4_lu_dps)
    _require(all(mpf_exact_fraction(mp.mpf(v.a)) > 3 and mpf_exact_fraction(mp.mpf(v.b)) < 60 for v in X_c),
             "N=4 extra branch box not strictly inside (3, 60)^4")
    c4_iv = sum((mp.iv.mpf(1) / v for v in X_c), mp.iv.mpf(0))
    _require(mpf_exact_fraction(mp.mpf(c4_iv.b)) < Fraction(2, 5),
             "N=4 extra branch roof compliance not strictly separated from 2/5")

    kB_iv = [mp.iv.mpf(v) for v in (40, 5, 20, 8)]
    ru, u_ori = capacity_enclosure(X_c, kB_iv, [4, 3, 2, 1], label_A="C", label_B="B")
    _require(u_ori == "C/B", f"Unexpected N4 extra branch orientation: {u_ori}")
    u_lo12, u_hi12 = directed_decimal_enclosure(ru, 12)
    u_lo16, u_hi16 = directed_decimal_enclosure(ru, 16)
    m_sci, k_sci, res_sci = format_upper_sci(M_iv, 3), format_upper_sci(K_iv, 3), format_upper_sci(res_iv, 3)

    if check_archive_match:
        _require(n4c["uniform_ratio_vs_kB_orientation"] == u_ori, "N4 extra branch orientation mismatch")
        _require(require_exact_str(n4c["uniform_ratio_vs_kB_certified_lo_12d"]) == u_lo12 and
                 require_exact_str(n4c["uniform_ratio_vs_kB_certified_hi_12d"]) == u_hi12, "N4 extra branch 12d mismatch")
        _require(require_exact_str(n4c["uniform_ratio_vs_kB_certified_lo_16d"]) == u_lo16 and
                 require_exact_str(n4c["uniform_ratio_vs_kB_certified_hi_16d"]) == u_hi16, "N4 extra branch 16d mismatch")
        _require(require_exact_str(n4c["verifier_contraction_norm_upper_3sf"]) == m_sci,
                 f"N4 extra branch norm 3sf mismatch: {m_sci} vs {n4c['verifier_contraction_norm_upper_3sf']}")
        _require(require_exact_str(n4c["verifier_krawczyk_dev_upper_3sf"]) == k_sci,
                 f"N4 extra branch dev 3sf mismatch: {k_sci} vs {n4c['verifier_krawczyk_dev_upper_3sf']}")
        _require(require_exact_str(n4c["verifier_center_res_upper_3sf"]) == res_sci,
                 f"N4 extra branch res0 3sf mismatch: {res_sci} vs {n4c['verifier_center_res_upper_3sf']}")

    results.append({
        "label": "N=4 M1 extra branch vs (40,5,20,8)",
        "M_norm_upper_3sf": m_sci, "K_dev_upper_3sf": k_sci, "center_res_upper_3sf": res_sci,
        "M_norm_upper_float64_approx": float(M_iv.b), "K_dev_upper_float64_approx": float(K_iv.b),
        "center_res_upper_float64_approx": float(res_iv.b),
        "unif_12": (u_lo12, u_hi12, u_ori), "unif_16": (u_lo16, u_hi16, u_ori),
        "roof_12": None, "roof_16": None,
    })

    # --- 4. Exact integer Sylvester resultant verification for N=4 M2 benchmark fiber ---
    ratio_m2 = _verify_n4_m2_sylvester_exact(seeds["N4_exact_M2_resultant_fiber"])

    # --- 5. Read-only archive consistency audit over all 184 sweep/FE records & Table 5 counts ---
    audit = check_archive_consistency(data)

    _require(len(results) == 8, f"Expected 8 Krawczyk witnesses, verified {len(results)}")
    print(f"Environment: mpmath=={mp.__version__} | iv_dps={iv_dps} | lu_dps={lu_dps} | rho={rho_expected_str}")
    print(
        f"PASS exact_integer_N6 base N=6 S=[1, 2]   | charpoly={cpA6} | "
        f"comp_126={[str(q) for q in compA6]} | unif={u_rat6} ({u_ori6}) | roof={r_rat6} ({r_ori6})"
    )
    for r in results:
        print(
            f"PASS {r['label']:36s} | ||I-Y DF||<={r['M_norm_upper_3sf']} | "
            f"dev<={r['K_dev_upper_3sf']} | res0<={r['center_res_upper_3sf']} | "
            f"unif={r['unif_12']} | roof={r['roof_12']}"
        )
    print(f"PASS exact_sylvester_N4_M2_fiber          | gcd=(X-1)^2 | solutions=(1,5,8,2),(1,8,2,5) | unif={ratio_m2}")
    fc = audit["fe_counts"]
    print(
        f"PASS archive_consistency_audit            | inverted={audit['total_inversions']}/{audit['total_records']} | "
        f"nesting={audit['sweep_nesting']}+{audit['fe_nesting']} ok | "
        f"FE raw_comp={fc['raw_comp']}/72 raw_joint={fc['raw_joint']}/72 sf125={fc['sf_comp']}/72 emp={fc['raw_emp']}/72"
    )
    return results


if __name__ == "__main__":
    verify_all()
