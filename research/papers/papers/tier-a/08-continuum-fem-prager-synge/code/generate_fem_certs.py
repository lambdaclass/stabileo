#!/usr/bin/env python3
"""
Generate 8 exact-Q 2D Continuum FEM Prager-Synge certificates (format: continuum-fem-cert.v1)
and convergence sweeps for Paper 8, verified independently by compiled Lean 4 `certcheckfem`.

Pipeline per benchmark (zero floating-point trust in the certificate):
1. Construct an exact-Q criss-cross (Fraeijs de Veubeke 4-triangle-per-quad) P2 mesh
   with exact rational coordinates, exact 3x3 compliance S = L diag(d) L^T, stiffness C = S^{-1},
   element body forces, and componentwise Neumann/Dirichlet boundary conditions.
2. Solve the conforming P2 finite-element stiffness system K u_h = f in float64, then
   round free nodal displacements u_h to clean rationals while enforcing EXACT u_h = uBar on
   every fixed Dirichlet DOF.
3. Solve the global constitutive-relation-error minimization QP for piecewise-affine
   H(div)-equilibrated element stresses sigHat in P1_disc(T_h; Sym_2):
       min  1/2 ||sigHat - sig_h||_{S}^2   subject to   A_eq * sigHat = r_eq,
   where A_eq enforces exact elementwise div(sigHat_T) + b_T = 0, exact interior-edge
   normal-traction continuity at both endpoints, and exact Neumann boundary tractions at
   both endpoints.
4. Project sigHat EXACTLY onto the rational affine subspace {s in Q^{9m} : A_eq s = r_eq}
   via sparse minimum-degree exact-Q Gaussian elimination (rounding only free nullspace DOFs
   to compact rationals and solving pivot DOFs EXACTLY over Q -> literally 0/1 residual!).
5. Compute exact rational U_primal, L_dual, errSq = ||sig_h - sigHat||^2_S, verify the exact
   rational identity U_primal - L_dual = 1/2 * errSq, export JSON, and benchmark compiled
   Lean 4 `certcheckfem` on every exported certificate!
"""

from __future__ import annotations

import json
import math
import subprocess
import time
from fractions import Fraction
from pathlib import Path
from typing import Any

import numpy as np
import scipy.sparse as sp
import scipy.sparse.linalg as spla

ROOT = Path(__file__).resolve().parent.parent
REPO_ROOT = ROOT.parent.parent.parent
LEAN_ROOT = REPO_ROOT.parent.parent / "lean"
CERT_DIR = ROOT / "certificates"
CERT_DIR.mkdir(parents=True, exist_ok=True)
OUT_DATA = Path(__file__).resolve().parent / "verified_results.json"
CERTCHECK_BIN = LEAN_ROOT / ".lake" / "build" / "bin" / "certcheckfem"


def F(x: Any, d: int | None = None) -> Fraction:
    if d is not None:
        return Fraction(x, d)
    if isinstance(x, Fraction):
        return x
    if isinstance(x, int):
        return Fraction(x, 1)
    if isinstance(x, str):
        return Fraction(x)
    return Fraction(x).limit_denominator(10**6)


def rat_json(q: Fraction) -> dict[str, str]:
    q = F(q)
    return {"n": str(q.numerator), "d": str(q.denominator)}


def next3(k: int) -> int:
    return (k + 1) % 3


def prev3(k: int) -> int:
    return (k + 2) % 3


# =============================================================================
# 1. Exact-Q 3x3 Compliance & LDL^T Material Builders
# =============================================================================

def plane_stress_material(E: Fraction, nu: Fraction) -> dict[str, Any]:
    """Exact-Q isotropic plane stress compliance S = L D L^T and stiffness C = S^{-1}."""
    S = [
        [F(1) / E, -nu / E, F(0)],
        [-nu / E, F(1) / E, F(0)],
        [F(0), F(0), F(2) * (F(1) + nu) / E],
    ]
    fac = E / (F(1) - nu * nu)
    C = [
        [fac, fac * nu, F(0)],
        [fac * nu, fac, F(0)],
        [F(0), F(0), fac * (F(1) - nu) / F(2)],
    ]
    return _factor_compliance_3x3(S, C, label=f"Plane stress (E={E}, nu={nu})")


def plane_strain_material(E: Fraction, nu: Fraction) -> dict[str, Any]:
    """Exact-Q isotropic plane strain compliance S = L D L^T and stiffness C = S^{-1}."""
    c_s = (F(1) + nu) / E
    S = [
        [c_s * (F(1) - nu), -c_s * nu, F(0)],
        [-c_s * nu, c_s * (F(1) - nu), F(0)],
        [F(0), F(0), F(2) * c_s],
    ]
    fac = E / ((F(1) + nu) * (F(1) - F(2) * nu))
    C = [
        [fac * (F(1) - nu), fac * nu, F(0)],
        [fac * nu, fac * (F(1) - nu), F(0)],
        [F(0), F(0), fac * (F(1) - F(2) * nu) / F(2)],
    ]
    return _factor_compliance_3x3(S, C, label=f"Plane strain (E={E}, nu={nu})")


def _factor_compliance_3x3(S: list[list[Fraction]], C: list[list[Fraction]], label: str) -> dict[str, Any]:
    """Exact rational LDL^T factorization of a symmetric positive-definite 3x3 matrix S."""
    L = [[F(1 if i == j else 0) for j in range(3)] for i in range(3)]
    d = [F(0)] * 3
    for j in range(3):
        dj = S[j][j] - sum(d[k] * L[j][k] * L[j][k] for k in range(j))
        assert dj > 0, f"Compliance pivot d[{j}] = {dj} <= 0!"
        d[j] = dj
        for i in range(j + 1, 3):
            L[i][j] = (S[i][j] - sum(d[k] * L[i][k] * L[j][k] for k in range(j))) / dj
    # Sanity check S = L D L^T and C S = I_3
    for i in range(3):
        for j in range(3):
            s_rec = sum(d[k] * L[i][k] * L[j][k] for k in range(3))
            assert s_rec == S[i][j], f"LDL^T mismatch at ({i},{j})"
            cs_ij = sum(C[i][k] * S[k][j] for k in range(3))
            assert cs_ij == (F(1) if i == j else F(0)), f"CS != I at ({i},{j})"
    return {"S": S, "C": C, "L": L, "d": d, "label": label}


# =============================================================================
# 2. Exact-Q Criss-Cross P2 Mesh Builder
# =============================================================================

class P2Mesh:
    """Exact-Q 2D P2 triangular mesh with exact half-edge topology and BCs."""

    def __init__(self, material: dict[str, Any]):
        self.material = material
        self.coords: list[tuple[Fraction, Fraction]] = []
        self.coord_map: dict[tuple[Fraction, Fraction], int] = {}
        self.tris_v: list[tuple[int, int, int]] = []
        self.tris_m: list[tuple[int, int, int]] = []
        self.tris_body: list[tuple[Fraction, Fraction]] = []
        self.fix: list[list[bool]] = []
        self.uBar: list[list[Fraction]] = []
        self.roles: list[list[dict[str, Any]]] = []

    def add_node(self, x: Fraction, y: Fraction) -> int:
        key = (F(x), F(y))
        if key in self.coord_map:
            return self.coord_map[key]
        idx = len(self.coords)
        self.coords.append(key)
        self.coord_map[key] = idx
        self.fix.append([False, False])
        self.uBar.append([F(0), F(0)])
        return idx

    def add_triangle(self, p0: tuple[Fraction, Fraction], p1: tuple[Fraction, Fraction],
                     p2: tuple[Fraction, Fraction], body: tuple[Fraction, Fraction] = (F(0), F(0))):
        # Ensure positive counterclockwise orientation
        J = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p2[0] - p0[0]) * (p1[1] - p0[1])
        if J < 0:
            p1, p2 = p2, p1
            J = -J
        assert J > 0, f"Degenerate triangle: {p0}, {p1}, {p2}"
        v0 = self.add_node(*p0)
        v1 = self.add_node(*p1)
        v2 = self.add_node(*p2)
        # Midpoints opposite vertices 0, 1, 2:
        m0 = self.add_node((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2)
        m1 = self.add_node((p2[0] + p0[0]) / 2, (p2[1] + p0[1]) / 2)
        m2 = self.add_node((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)
        self.tris_v.append((v0, v1, v2))
        self.tris_m.append((m0, m1, m2))
        self.tris_body.append((F(body[0]), F(body[1])))

    def add_crisscross_quad(self, p00, p10, p11, p01, body=(F(0), F(0))):
        """Split a counterclockwise quad into 4 triangles meeting at its exact rational centroid."""
        cx = (F(p00[0]) + F(p10[0]) + F(p11[0]) + F(p01[0])) / 4
        cy = (F(p00[1]) + F(p10[1]) + F(p11[1]) + F(p01[1])) / 4
        pc = (cx, cy)
        self.add_triangle(p00, p10, pc, body)
        self.add_triangle(p10, p11, pc, body)
        self.add_triangle(p11, p01, pc, body)
        self.add_triangle(p01, p00, pc, body)

    def finalize_topology(self, bc_classifier):
        """
        Match all interior half-edges automatically and classify every boundary half-edge
        via `bc_classifier(pP, pQ, nu) -> (bcX, bcY)` where each bc is either:
          - ("dirichlet", uP, uM, uQ)
          - ("neumann", wP, wQ)  [length-weighted traction w = l * t_bar!]
        """
        m = len(self.tris_v)
        edge_owner: dict[tuple[int, int], tuple[int, int]] = {}
        self.roles = [[None, None, None] for _ in range(m)]
        for t in range(m):
            v = self.tris_v[t]
            for k in range(3):
                p_idx = v[next3(k)]
                q_idx = v[prev3(k)]
                rev = (q_idx, p_idx)
                if rev in edge_owner:
                    t2, k2 = edge_owner.pop(rev)
                    assert self.tris_m[t][k] == self.tris_m[t2][k2], "Midpoint mismatch on interior edge"
                    self.roles[t][k] = {"kind": "interior", "mateT": t2, "mateK": k2}
                    self.roles[t2][k2] = {"kind": "interior", "mateT": t, "mateK": k}
                else:
                    edge_owner[(p_idx, q_idx)] = (t, k)

        # Remaining unpaired half-edges are boundary edges
        for (p_idx, q_idx), (t, k) in edge_owner.items():
            pP = self.coords[p_idx]
            pQ = self.coords[q_idx]
            m_idx = self.tris_m[t][k]
            nu = (pQ[1] - pP[1], -(pQ[0] - pP[0]))
            bcX, bcY = bc_classifier(pP, pQ, nu)

            def apply_comp(comp: int, bc):
                if bc[0] == "dirichlet":
                    _, uP, uM, uQ = bc
                    for nd, val in ((p_idx, F(uP)), (m_idx, F(uM)), (q_idx, F(uQ))):
                        if self.fix[nd][comp]:
                            assert self.uBar[nd][comp] == val, "Conflicting Dirichlet BC at node"
                        self.fix[nd][comp] = True
                        self.uBar[nd][comp] = val
                    return {"kind": "dirichlet"}
                elif bc[0] == "neumann":
                    _, wP, wQ = bc
                    return {"kind": "neumann", "wP": F(wP), "wQ": F(wQ)}
                else:
                    raise ValueError(f"Unknown BC: {bc}")

            rX = apply_comp(0, bcX)
            rY = apply_comp(1, bcY)
            self.roles[t][k] = {"kind": "boundary", "bcX": rX, "bcY": rY}

    def pin_node(self, x: Fraction, y: Fraction, fixX: bool = False, uX: Fraction = F(0),
                 fixY: bool = False, uY: Fraction = F(0)):
        idx = self.coord_map[(F(x), F(y))]
        if fixX:
            self.fix[idx][0] = True
            self.uBar[idx][0] = F(uX)
        if fixY:
            self.fix[idx][1] = True
            self.uBar[idx][1] = F(uY)

    def tri_geom(self, t: int):
        v = self.tris_v[t]
        pts = [self.coords[i] for i in v]
        J = (pts[1][0] - pts[0][0]) * (pts[2][1] - pts[0][1]) - (pts[2][0] - pts[0][0]) * (pts[1][1] - pts[0][1])
        nu = []
        for k in range(3):
            P = pts[next3(k)]
            Q = pts[prev3(k)]
            nu.append((Q[1] - P[1], -(Q[0] - P[0])))
        return pts, J, nu


# =============================================================================
# 3. Conforming P2 Primal FEM Solver (Float64 -> Exact-Q Rounded Admissible u_h)
# =============================================================================

def solve_p2_primal_fem(mesh: P2Mesh, exact_uh_fn=None, round_denom: int = 10000):
    """
    Assemble and solve the exact 6-node quadratic (P2) elasticity stiffness matrix K u = f.
    If `exact_uh_fn(x, y) -> (ux, uy)` is provided (for exact patch/bending tests), use it
    directly to get exact zero error! Otherwise round free DOFs to compact rationals while
    preserving exact Dirichlet BCs on all fixed DOFs.
    """
    n = len(mesh.coords)
    m = len(mesh.tris_v)

    if exact_uh_fn is not None:
        uh_rat = [exact_uh_fn(x, y) for (x, y) in mesh.coords]
        for i in range(n):
            for c in range(2):
                if mesh.fix[i][c]:
                    assert uh_rat[i][c] == mesh.uBar[i][c], f"Exact u_h violates Dirichlet BC at node {i}, comp {c}"
        return uh_rat

    C_flt = np.array([[float(mesh.material["C"][i][j]) for j in range(3)] for i in range(3)])
    rows, cols, vals = [], [], []
    rhs = np.zeros(2 * n, dtype=np.float64)

    for t in range(m):
        _, J_q, nu_q = mesh.tri_geom(t)
        J = float(J_q)
        A = 0.5 * J
        nu = [(float(nx), float(ny)) for (nx, ny) in nu_q]
        # 6 element nodes: [v0, v1, v2, m0, m1, m2], 12 local DOFs: [u0x,u0y, u1x,u1y, ..., m2x,m2y]
        enodes = list(mesh.tris_v[t]) + list(mesh.tris_m[t])
        edofs = []
        for nd in enodes:
            edofs.extend([2 * nd, 2 * nd + 1])

        # Build B_k (3 x 12) strain matrix at vertex k = 0, 1, 2
        B = [np.zeros((3, 12), dtype=np.float64) for _ in range(3)]
        for k in range(3):
            kp1 = next3(k)
            kp2 = prev3(k)
            # gv(c, a) = -(3*u[k][c]*nu[k][a] + (4*m[kp2][c]-u[kp1][c])*nu[kp1][a] + (4*m[kp1][c]-u[kp2][c])*nu[kp2][a]) / J
            terms = [
                (k, 3.0, nu[k]),
                (kp1, -1.0, nu[kp1]),
                (3 + kp2, 4.0, nu[kp1]),
                (kp2, -1.0, nu[kp2]),
                (3 + kp1, 4.0, nu[kp2]),
            ]
            for loc_nd, coeff, (nx, ny) in terms:
                gx = -coeff * nx / J
                gy = -coeff * ny / J
                # exx = gv(0, 0)
                B[k][0, 2 * loc_nd] += gx
                # eyy = gv(1, 1)
                B[k][1, 2 * loc_nd + 1] += gy
                # gxy = gv(0, 1) + gv(1, 0)
                B[k][2, 2 * loc_nd] += gy
                B[k][2, 2 * loc_nd + 1] += gx

        Bsum = B[0] + B[1] + B[2]
        # Exact element stiffness Ke = (A/12) * (sum_k B_k^T C B_k + Bsum^T C Bsum)
        Ke = (A / 12.0) * (sum(Bk.T @ C_flt @ Bk for Bk in B) + Bsum.T @ C_flt @ Bsum)
        for a in range(12):
            for b in range(12):
                if Ke[a, b] != 0.0:
                    rows.append(edofs[a])
                    cols.append(edofs[b])
                    vals.append(Ke[a, b])

        # Body force RHS: (A/3) * b_c on each midpoint m0, m1, m2
        bx, by = float(mesh.tris_body[t][0]), float(mesh.tris_body[t][1])
        for k in range(3):
            mk = mesh.tris_m[t][k]
            rhs[2 * mk] += (A / 3.0) * bx
            rhs[2 * mk + 1] += (A / 3.0) * by

        # Neumann boundary RHS: (1/6) wP on P, (1/3)(wP+wQ) on M, (1/6) wQ on Q
        for k in range(3):
            role = mesh.roles[t][k]
            if role["kind"] == "boundary":
                p_idx = mesh.tris_v[t][next3(k)]
                m_idx = mesh.tris_m[t][k]
                q_idx = mesh.tris_v[t][prev3(k)]
                for comp, key in ((0, "bcX"), (1, "bcY")):
                    bc = role[key]
                    if bc["kind"] == "neumann":
                        wP = float(bc["wP"])
                        wQ = float(bc["wQ"])
                        rhs[2 * p_idx + comp] += wP / 6.0
                        rhs[2 * m_idx + comp] += (wP + wQ) / 3.0
                        rhs[2 * q_idx + comp] += wQ / 6.0

    K = sp.csc_matrix((vals, (rows, cols)), shape=(2 * n, 2 * n))
    free_dofs = []
    u_vec = np.zeros(2 * n, dtype=np.float64)
    for i in range(n):
        for c in range(2):
            dof = 2 * i + c
            if mesh.fix[i][c]:
                u_vec[dof] = float(mesh.uBar[i][c])
            else:
                free_dofs.append(dof)

    rhs_eff = rhs - K @ u_vec
    K_ff = K[free_dofs, :][:, free_dofs]
    u_free = spla.spsolve(K_ff, rhs_eff[free_dofs])
    u_vec[free_dofs] = u_free

    # Round free DOFs to a shared fixed decimal denominator (keeps LCM tiny & Lean fast!)
    uh_rat: list[tuple[Fraction, Fraction]] = []
    for i in range(n):
        ux = mesh.uBar[i][0] if mesh.fix[i][0] else Fraction(round(float(u_vec[2 * i]) * round_denom), round_denom)
        uy = mesh.uBar[i][1] if mesh.fix[i][1] else Fraction(round(float(u_vec[2 * i + 1]) * round_denom), round_denom)
        uh_rat.append((ux, uy))
    return uh_rat


# =============================================================================
# 4. Exact-Q Primal Stress Evaluation & Exact-Q Optimal Equilibrated Stress Solver
# =============================================================================

def eval_primal_stress_rat(mesh: P2Mesh, uh: list[tuple[Fraction, Fraction]]) -> list[list[tuple[Fraction, Fraction, Fraction]]]:
    """Compute exact rational piecewise-affine primal stress sig_h = C eps(u_h) on every triangle."""
    C = mesh.material["C"]
    m = len(mesh.tris_v)
    sig_h = []
    for t in range(m):
        _, J, nu = mesh.tri_geom(t)
        v = mesh.tris_v[t]
        mid = mesh.tris_m[t]
        tri_s = []
        for k in range(3):
            kp1 = next3(k)
            kp2 = prev3(k)
            def gv(c, a):
                return -(F(3) * uh[v[k]][c] * nu[k][a] +
                         (F(4) * uh[mid[kp2]][c] - uh[v[kp1]][c]) * nu[kp1][a] +
                         (F(4) * uh[mid[kp1]][c] - uh[v[kp2]][c]) * nu[kp2][a]) / J
            eps = (gv(0, 0), gv(1, 1), gv(0, 1) + gv(1, 0))
            sig = tuple(sum(C[i][j] * eps[j] for j in range(3)) for i in range(3))
            tri_s.append(sig)
        sig_h.append(tri_s)
    return sig_h


def build_equilibrium_constraints(mesh: P2Mesh):
    """
    Build the exact rational linear equilibrium system A_eq * s = r_eq for
    s in Q^{9m}, where variable index = 9*t + 3*k + c  (t in 0..m-1, k in 0..2, c in {0:xx, 1:yy, 2:xy}).
    Returns a list of (row_dict: dict[int, Fraction], rhs: Fraction).
    """
    m = len(mesh.tris_v)
    eqs: list[tuple[dict[int, Fraction], Fraction]] = []

    def var_idx(t: int, k: int, c: int) -> int:
        return 9 * t + 3 * k + c

    # 1. Elementwise divergence equilibrium: sum_k sig_T^{(k)} nu_k = J_T b_T
    for t in range(m):
        _, J, nu = mesh.tri_geom(t)
        bx, by = mesh.tris_body[t]
        row_x: dict[int, Fraction] = {}
        row_y: dict[int, Fraction] = {}
        for k in range(3):
            nx, ny = nu[k]
            if nx != 0:
                row_x[var_idx(t, k, 0)] = nx
                row_y[var_idx(t, k, 2)] = nx
            if ny != 0:
                row_x[var_idx(t, k, 2)] = ny
                row_y[var_idx(t, k, 1)] = ny
        eqs.append((row_x, J * bx))
        eqs.append((row_y, J * by))

    # 2. Interior edge normal-traction continuity (each undirected interior edge once!)
    seen_interior: set[tuple[tuple[int, int], tuple[int, int]]] = set()
    for t in range(m):
        _, _, nu = mesh.tri_geom(t)
        for k in range(3):
            role = mesh.roles[t][k]
            if role["kind"] == "interior":
                t2, k2 = role["mateT"], role["mateK"]
                pair_key = tuple(sorted([(t, k), (t2, k2)]))
                if pair_key in seen_interior:
                    continue
                seen_interior.add(pair_key)
                _, _, nu2 = mesh.tri_geom(t2)
                nx, ny = nu[k]
                nx2, ny2 = nu2[k2]
                # Endpoint P = next3(k) on t matches prev3(k2) on t2
                # Endpoint Q = prev3(k) on t matches next3(k2) on t2
                for (vk1, vk2) in ((next3(k), prev3(k2)), (prev3(k), next3(k2))):
                    rx: dict[int, Fraction] = {}
                    ry: dict[int, Fraction] = {}
                    for idx, val in (
                        (var_idx(t, vk1, 0), nx),
                        (var_idx(t, vk1, 2), ny),
                        (var_idx(t2, vk2, 0), nx2),
                        (var_idx(t2, vk2, 2), ny2),
                    ):
                        if val != 0:
                            rx[idx] = rx.get(idx, F(0)) + val
                    for idx, val in (
                        (var_idx(t, vk1, 2), nx),
                        (var_idx(t, vk1, 1), ny),
                        (var_idx(t2, vk2, 2), nx2),
                        (var_idx(t2, vk2, 1), ny2),
                    ):
                        if val != 0:
                            ry[idx] = ry.get(idx, F(0)) + val
                    rx = {i: v for i, v in rx.items() if v != 0}
                    ry = {i: v for i, v in ry.items() if v != 0}
                    if rx:
                        eqs.append((rx, F(0)))
                    if ry:
                        eqs.append((ry, F(0)))
            else:
                # 3. Boundary Neumann traction equality at both endpoints P and Q
                nx, ny = nu[k]
                for comp, key in ((0, "bcX"), (1, "bcY")):
                    bc = role[key]
                    if bc["kind"] == "neumann":
                        for vk, w_val in ((next3(k), bc["wP"]), (prev3(k), bc["wQ"])):
                            row: dict[int, Fraction] = {}
                            if comp == 0:
                                if nx != 0:
                                    row[var_idx(t, vk, 0)] = nx
                                if ny != 0:
                                    row[var_idx(t, vk, 2)] = ny
                            else:
                                if nx != 0:
                                    row[var_idx(t, vk, 2)] = nx
                                if ny != 0:
                                    row[var_idx(t, vk, 1)] = ny
                            eqs.append((row, F(w_val)))
    return eqs


def solve_optimal_equilibrated_stress_rat(
    mesh: P2Mesh,
    sig_h_rat: list[list[tuple[Fraction, Fraction, Fraction]]],
    exact_sighat_fn=None,
    free_denom: int = 2000,
) -> list[list[tuple[Fraction, Fraction, Fraction]]]:
    """
    1. If `exact_sighat_fn(x, y) -> (sxx, syy, sxy)` is provided (exact patch/bending tests),
       evaluate directly in Q.
    2. Otherwise:
       (a) Solve the exact minimum-error KKT system in float64 to obtain the globally optimal
           equilibrated stress s_opt in R^{9m} minimizing ||s - sig_h||^2_S s.t. A_eq s = r_eq.
       (b) Run sparse minimum-degree exact-Q Gaussian elimination on A_eq s = r_eq to separate
           pivot columns from free nullspace columns.
       (c) Round ONLY free variables to compact rationals (`limit_denominator(free_denom)`) and
           back-substitute pivot variables EXACTLY over Q -> literally ZERO equilibrium residual!
    """
    m = len(mesh.tris_v)
    nvars = 9 * m

    if exact_sighat_fn is not None:
        out = []
        for t in range(m):
            pts, _, _ = mesh.tri_geom(t)
            out.append([exact_sighat_fn(x, y) for (x, y) in pts])
        return out

    eqs = build_equilibrium_constraints(mesh)

    # --- Step (a): Sparse exact-Q Gaussian elimination (minimum-degree pivot order) ---
    # Represent active rows as dicts {col: Fraction} + rhs: Fraction
    active_rows: list[tuple[dict[int, Fraction], Fraction]] = [
        (dict(r), rhs) for (r, rhs) in eqs
    ]
    # Column -> set of active row indices containing that column
    col_to_rows: dict[int, set[int]] = {}
    for ri, (r, _) in enumerate(active_rows):
        for c in r:
            col_to_rows.setdefault(c, set()).add(ri)

    pivot_order: list[tuple[int, dict[int, Fraction], Fraction]] = []
    pivot_cols: set[int] = set()
    alive_rows: set[int] = set(range(len(active_rows)))

    while alive_rows:
        # Remove empty rows (checking consistency 0 == rhs)
        to_remove = []
        for ri in list(alive_rows):
            r, rhs = active_rows[ri]
            if not r:
                assert rhs == 0, f"Inconsistent equilibrium system! 0 = {rhs}"
                to_remove.append(ri)
        for ri in to_remove:
            alive_rows.remove(ri)
        if not alive_rows:
            break

        # Choose pivot row with fewest nonzeros (Markowitz heuristic)
        best_ri = min(alive_rows, key=lambda ri: len(active_rows[ri][0]))
        row_dict, rhs = active_rows[best_ri]
        max_abs = max(abs(float(v)) for v in row_dict.values())
        stable_cols = [c for c, v in row_dict.items() if abs(float(v)) >= 0.25 * max_abs]
        # Choose numerically well-conditioned column appearing in fewest other active rows
        best_col = min(
            stable_cols,
            key=lambda c: (len(col_to_rows.get(c, ())), abs(row_dict[c].numerator) + row_dict[c].denominator),
        )
        piv_val = row_dict[best_col]

        # Normalize pivot row
        norm_row = {c: v / piv_val for c, v in row_dict.items()}
        norm_rhs = rhs / piv_val

        # Remove pivot row from active tracking
        alive_rows.remove(best_ri)
        for c in row_dict:
            col_to_rows[c].discard(best_ri)

        # Eliminate best_col from all other remaining active rows
        others = list(col_to_rows.get(best_col, ()))
        for ori in others:
            if ori not in alive_rows:
                continue
            orow, orhs = active_rows[ori]
            factor = orow.pop(best_col)
            col_to_rows[best_col].discard(ori)
            orhs = orhs - factor * norm_rhs
            for c, nv in norm_row.items():
                if c == best_col:
                    continue
                new_val = orow.get(c, F(0)) - factor * nv
                if new_val == 0:
                    if c in orow:
                        del orow[c]
                        col_to_rows[c].discard(ori)
                else:
                    if c not in orow:
                        col_to_rows.setdefault(c, set()).add(ori)
                    orow[c] = new_val
            active_rows[ori] = (orow, orhs)

        pivot_order.append((best_col, norm_row, norm_rhs))
        pivot_cols.add(best_col)

    rank = len(pivot_order)
    free_cols = [c for c in range(nvars) if c not in pivot_cols]

    # --- Step (b): Build independent rows matrix A_ind (rank x nvars) in float64 and solve KKT QP ---
    # We minimize 1/2 (s - s_h)^T M_S (s - s_h) s.t. A_ind s = r_ind
    # Using independent rows (from the original equations corresponding to our independent pivots,
    # OR directly from the exact reduced rows in pivot_order, which have full row rank!).
    ar, ac, av = [], [], []
    r_ind = np.zeros(rank, dtype=np.float64)
    for row_i, (_, nrow, nrhs) in enumerate(pivot_order):
        r_ind[row_i] = float(nrhs)
        for c, v in nrow.items():
            ar.append(row_i)
            ac.append(c)
            av.append(float(v))
    A_ind = sp.csc_matrix((av, (ar, ac)), shape=(rank, nvars))

    # Build compliance mass matrix M_S (9m x 9m, block-diagonal with 9x9 blocks per triangle!)
    S_flt = np.array([[float(mesh.material["S"][i][j]) for j in range(3)] for i in range(3)])
    mr, mc, mv = [], [], []
    s_h_vec = np.zeros(nvars, dtype=np.float64)
    for t in range(m):
        _, J_q, _ = mesh.tri_geom(t)
        A = 0.5 * float(J_q)
        # int_T sig^T S tau = (A/12) * (sum_k s_k^T S t_k + (sum s_k)^T S (sum t_k))
        # Block (k, l) is (A/6)*S if k == l else (A/12)*S
        base = 9 * t
        for k in range(3):
            for c in range(3):
                s_h_vec[base + 3 * k + c] = float(sig_h_rat[t][k][c])
            for l in range(3):
                w = (A / 6.0) if k == l else (A / 12.0)
                for i in range(3):
                    for j in range(3):
                        val = w * S_flt[i, j]
                        if val != 0.0:
                            mr.append(base + 3 * k + i)
                            mc.append(base + 3 * l + j)
                            mv.append(val)
    M_S = sp.csc_matrix((mv, (mr, mc)), shape=(nvars, nvars))

    # KKT system: [M_S  A^T; A  0] [s; lam] = [M_S s_h; r_ind]
    Z = sp.csc_matrix((rank, rank))
    KKT = sp.bmat([[M_S, A_ind.T], [A_ind, Z]], format="csc")
    kkt_rhs = np.concatenate([M_S @ s_h_vec, r_ind])
    sol = spla.spsolve(KKT, kkt_rhs)
    s_opt = sol[:nvars]
    flt_res = np.max(np.abs(A_ind @ s_opt - r_ind))
    assert flt_res < 1e-8, f"KKT residual too large: {flt_res}"

    # --- Step (c): Exact-Q projection via rounding ONLY free DOFs on shared grid + exact back-sub ---
    s_rat: list[Fraction | None] = [None] * nvars
    for c in free_cols:
        s_rat[c] = Fraction(round(float(s_opt[c]) * free_denom), free_denom)

    for piv_col, nrow, nrhs in reversed(pivot_order):
        val = nrhs
        for c, coeff in nrow.items():
            if c == piv_col:
                continue
            sc = s_rat[c]
            assert sc is not None, f"Unassigned col {c} during back-sub"
            val -= coeff * sc
        s_rat[piv_col] = val

    # Verify EVERY original equilibrium constraint holds with 0/1 residual over Q!
    for idx_eq, (row_dict, rhs) in enumerate(eqs):
        lhs = sum(coeff * s_rat[c] for c, coeff in row_dict.items())
        assert lhs == rhs, f"Exact equilibrium failed on eq {idx_eq}: {lhs} != {rhs}"

    out: list[list[tuple[Fraction, Fraction, Fraction]]] = []
    for t in range(m):
        base = 9 * t
        out.append([
            (s_rat[base + 3 * k], s_rat[base + 3 * k + 1], s_rat[base + 3 * k + 2])
            for k in range(3)
        ])
    return out


# =============================================================================
# 5. Exact-Q Energy Computation, JSON Export & Lean Verification
# =============================================================================

def bilin3_rat(M, a, b) -> Fraction:
    return sum(a[i] * M[i][j] * b[j] for i in range(3) for j in range(3))


def tri_comp_inner_rat(mesh: P2Mesh, t: int, sig, tau) -> Fraction:
    S = mesh.material["S"]
    _, J, _ = mesh.tri_geom(t)
    area = J / 2
    s_sum = tuple(sig[0][c] + sig[1][c] + sig[2][c] for c in range(3))
    t_sum = tuple(tau[0][c] + tau[1][c] + tau[2][c] for c in range(3))
    return (area / 12) * (sum(bilin3_rat(S, sig[k], tau[k]) for k in range(3)) + bilin3_rat(S, s_sum, t_sum))


def compute_exact_energies(mesh: P2Mesh, uh, sig_h, sig_hat):
    m = len(mesh.tris_v)
    primal_norm_sq = sum(tri_comp_inner_rat(mesh, t, sig_h[t], sig_h[t]) for t in range(m))
    dual_norm_sq = sum(tri_comp_inner_rat(mesh, t, sig_hat[t], sig_hat[t]) for t in range(m))
    err_sq = F(0)
    for t in range(m):
        diff = [tuple(sig_h[t][k][c] - sig_hat[t][k][c] for c in range(3)) for k in range(3)]
        err_sq += tri_comp_inner_rat(mesh, t, diff, diff)

    # External work L_ext(u_h)
    L_ext = F(0)
    for t in range(m):
        _, J, _ = mesh.tri_geom(t)
        area = J / 2
        bx, by = mesh.tris_body[t]
        mid = mesh.tris_m[t]
        L_ext += (area / 3) * (
            bx * (uh[mid[0]][0] + uh[mid[1]][0] + uh[mid[2]][0]) +
            by * (uh[mid[0]][1] + uh[mid[1]][1] + uh[mid[2]][1])
        )
        for k in range(3):
            role = mesh.roles[t][k]
            if role["kind"] == "boundary":
                p_idx = mesh.tris_v[t][next3(k)]
                m_idx = mesh.tris_m[t][k]
                q_idx = mesh.tris_v[t][prev3(k)]
                for comp, key in ((0, "bcX"), (1, "bcY")):
                    bc = role[key]
                    if bc["kind"] == "neumann":
                        wP, wQ = bc["wP"], bc["wQ"]
                        L_ext += (wP * uh[p_idx][comp]) / 6 + ((wP + wQ) * uh[m_idx][comp]) / 3 + (wQ * uh[q_idx][comp]) / 6

    # Dirichlet work D(sig_hat, uBar)
    D_hat = F(0)
    for t in range(m):
        _, _, nu = mesh.tri_geom(t)
        for k in range(3):
            role = mesh.roles[t][k]
            if role["kind"] == "boundary":
                p_idx = mesh.tris_v[t][next3(k)]
                m_idx = mesh.tris_m[t][k]
                q_idx = mesh.tris_v[t][prev3(k)]
                nx, ny = nu[k]
                sP = sig_hat[t][next3(k)]
                sQ = sig_hat[t][prev3(k)]
                tP = (sP[0] * nx + sP[2] * ny, sP[2] * nx + sP[1] * ny)
                tQ = (sQ[0] * nx + sQ[2] * ny, sQ[2] * nx + sQ[1] * ny)
                for comp, key in ((0, "bcX"), (1, "bcY")):
                    bc = role[key]
                    if bc["kind"] == "dirichlet":
                        D_hat += (tP[comp] * mesh.uBar[p_idx][comp]) / 6 + \
                                 ((tP[comp] + tQ[comp]) * mesh.uBar[m_idx][comp]) / 3 + \
                                 (tQ[comp] * mesh.uBar[q_idx][comp]) / 6

    U_primal = primal_norm_sq / 2 - L_ext
    L_dual = D_hat - dual_norm_sq / 2
    assert U_primal - L_dual == err_sq / 2, f"Prager-Synge gap identity mismatch: {U_primal - L_dual} != {err_sq / 2}"
    return {
        "primal_norm_sq": primal_norm_sq,
        "dual_norm_sq": dual_norm_sq,
        "err_sq": err_sq,
        "L_ext": L_ext,
        "D_hat": D_hat,
        "U_primal": U_primal,
        "L_dual": L_dual,
        "E_low": -U_primal,
        "E_high": -L_dual,
    }


def export_cert_json(name: str, mesh: P2Mesh, uh, sig_hat, energies) -> dict[str, Any]:
    mat = mesh.material
    nodes_json = []
    for i, (x, y) in enumerate(mesh.coords):
        nodes_json.append({
            "x": rat_json(x),
            "y": rat_json(y),
            "fixX": mesh.fix[i][0],
            "fixY": mesh.fix[i][1],
            "uBarX": rat_json(mesh.uBar[i][0]),
            "uBarY": rat_json(mesh.uBar[i][1]),
            "uhX": rat_json(uh[i][0]),
            "uhY": rat_json(uh[i][1]),
        })

    def bc_json(bc):
        if bc["kind"] == "dirichlet":
            return {"kind": "dirichlet"}
        return {"kind": "neumann", "wP": rat_json(bc["wP"]), "wQ": rat_json(bc["wQ"])}

    def role_json(r):
        if r["kind"] == "interior":
            return {"kind": "interior", "mateT": r["mateT"], "mateK": r["mateK"]}
        return {"kind": "boundary", "bcX": bc_json(r["bcX"]), "bcY": bc_json(r["bcY"])}

    tris_json = []
    for t in range(len(mesh.tris_v)):
        tris_json.append({
            "v": list(mesh.tris_v[t]),
            "m": list(mesh.tris_m[t]),
            "body": [rat_json(mesh.tris_body[t][0]), rat_json(mesh.tris_body[t][1])],
            "roles": [role_json(mesh.roles[t][k]) for k in range(3)],
            "sigHat": [[rat_json(sig_hat[t][k][c]) for c in range(3)] for k in range(3)],
        })

    return {
        "format": "continuum-fem-cert.v1",
        "name": name,
        "compliance": {
            "S": [[rat_json(mat["S"][i][j]) for j in range(3)] for i in range(3)],
            "C": [[rat_json(mat["C"][i][j]) for j in range(3)] for i in range(3)],
            "L": [[rat_json(mat["L"][i][j]) for j in range(3)] for i in range(3)],
            "d": [rat_json(mat["d"][k]) for k in range(3)],
        },
        "nodes": nodes_json,
        "tris": tris_json,
        "bounds": {
            "U_primal": rat_json(energies["U_primal"]),
            "L_dual": rat_json(energies["L_dual"]),
            "error_sq": rat_json(energies["err_sq"]),
        },
    }


def run_certcheckfem(cert_path: Path) -> tuple[bool, float, str]:
    t0 = time.perf_counter()
    proc = subprocess.run([str(CERTCHECK_BIN), str(cert_path)], capture_output=True, text=True)
    dt_ms = (time.perf_counter() - t0) * 1000.0
    out = (proc.stdout + proc.stderr).strip()
    return (proc.returncode == 0 and out.startswith("VERIFIED")), dt_ms, out


# =============================================================================
# 6. Eight Classic 2D Continuum FEM Benchmarks
# =============================================================================

def build_patch_tension_exact() -> tuple[P2Mesh, Any, Any]:
    """Benchmark 1: Irons distorted uniaxial patch test on [0,4]x[0,2], E=1000, nu=1/4, tx=10."""
    E, nu = F(1000), F("1/4")
    mat = plane_stress_material(E, nu)
    mesh = P2Mesh(mat)
    # Distorted 2x1 quad partition: dividing edge goes from (7/4, 0) to (9/4, 2)
    p00, p10, p20 = (F(0), F(0)), (F("7/4"), F(0)), (F(4), F(0))
    p01, p11, p21 = (F(0), F(2)), (F("9/4"), F(2)), (F(4), F(2))
    mesh.add_crisscross_quad(p00, p10, p11, p01)
    mesh.add_crisscross_quad(p10, p20, p21, p11)

    def bc(pP, pQ, nu_vec):
        if pP[0] == 0 and pQ[0] == 0:
            return ("dirichlet", F(0), F(0), F(0)), ("neumann", F(0), F(0))
        if pP[1] == 0 and pQ[1] == 0:
            return ("neumann", F(0), F(0)), ("dirichlet", F(0), F(0), F(0))
        if pP[0] == 4 and pQ[0] == 4:
            # Vertical right edge: nu = (yQ - yP, 0), length = yQ - yP = nu_vec[0]
            ell = nu_vec[0]
            return ("neumann", F(10) * ell, F(10) * ell), ("neumann", F(0), F(0))
        return ("neumann", F(0), F(0)), ("neumann", F(0), F(0))

    mesh.finalize_topology(bc)
    exact_u = lambda x, y: (F(10) * x / E, -F(10) * nu * y / E)
    exact_s = lambda x, y: (F(10), F(0), F(0))
    return mesh, exact_u, exact_s


def build_pure_bending_beam() -> tuple[P2Mesh, Any, Any]:
    """Benchmark 2: Pure bending continuum beam [0,8]x[-1,1], sigma_xx = 12*y, exact P2 solution."""
    E, nu = F(1000), F("1/4")
    mat = plane_stress_material(E, nu)
    mesh = P2Mesh(mat)
    xs = [F(0), F(4), F(8)]
    ys = [F(-1), F(0), F(1)]
    for ix in range(2):
        for iy in range(2):
            mesh.add_crisscross_quad(
                (xs[ix], ys[iy]), (xs[ix + 1], ys[iy]),
                (xs[ix + 1], ys[iy + 1]), (xs[ix], ys[iy + 1]),
            )

    def bc(pP, pQ, nu_vec):
        if pP[0] == 0 and pQ[0] == 0:
            return ("dirichlet", F(0), F(0), F(0)), ("neumann", F(0), F(0))
        if pP[0] == 8 and pQ[0] == 8:
            ell = nu_vec[0]
            return ("neumann", F(12) * pP[1] * ell, F(12) * pQ[1] * ell), ("neumann", F(0), F(0))
        return ("neumann", F(0), F(0)), ("neumann", F(0), F(0))

    mesh.finalize_topology(bc)
    mesh.pin_node(F(0), F(0), fixY=True, uY=F(0))
    exact_u = lambda x, y: (F(12) * x * y / E, -F(6) * (x * x + nu * y * y) / E)
    exact_s = lambda x, y: (F(12) * y, F(0), F(0))
    return mesh, exact_u, exact_s


def build_cantilever_end_shear(nx: int = 4, ny: int = 2) -> P2Mesh:
    """Benchmark 3: Timoshenko cantilever shear beam [0,8]x[-1,1], clamped x=0, shear ty=-1 at x=8."""
    E, nu = F(1000), F("1/4")
    mat = plane_stress_material(E, nu)
    mesh = P2Mesh(mat)
    xs = [F(8 * i, nx) for i in range(nx + 1)]
    ys = [F(-1) + F(2 * j, ny) for j in range(ny + 1)]
    for ix in range(nx):
        for iy in range(ny):
            mesh.add_crisscross_quad(
                (xs[ix], ys[iy]), (xs[ix + 1], ys[iy]),
                (xs[ix + 1], ys[iy + 1]), (xs[ix], ys[iy + 1]),
            )

    def bc(pP, pQ, nu_vec):
        if pP[0] == 0 and pQ[0] == 0:
            return ("dirichlet", F(0), F(0), F(0)), ("dirichlet", F(0), F(0), F(0))
        if pP[0] == 8 and pQ[0] == 8:
            ell = nu_vec[0]
            return ("neumann", F(0), F(0)), ("neumann", F(-1) * ell, F(-1) * ell)
        return ("neumann", F(0), F(0)), ("neumann", F(0), F(0))

    mesh.finalize_topology(bc)
    return mesh


def build_cooks_membrane(n_div: int) -> P2Mesh:
    """Benchmarks 4 & 5: Cook's skewed tapered membrane, E=1, nu=1/3, total tip shear F=1."""
    E, nu = F(1), F("1/3")
    mat = plane_stress_material(E, nu)
    mesh = P2Mesh(mat)

    def map_pt(xi: Fraction, eta: Fraction) -> tuple[Fraction, Fraction]:
        x = F(48) * xi
        y_bot = F(44) * xi
        y_top = F(44) + F(16) * xi
        y = (F(1) - eta) * y_bot + eta * y_top
        return (x, y)

    for ix in range(n_div):
        for iy in range(n_div):
            xi0, xi1 = F(ix, n_div), F(ix + 1, n_div)
            et0, et1 = F(iy, n_div), F(iy + 1, n_div)
            mesh.add_crisscross_quad(
                map_pt(xi0, et0), map_pt(xi1, et0),
                map_pt(xi1, et1), map_pt(xi0, et1),
            )

    def bc(pP, pQ, nu_vec):
        if pP[0] == 0 and pQ[0] == 0:
            return ("dirichlet", F(0), F(0), F(0)), ("dirichlet", F(0), F(0), F(0))
        if pP[0] == 48 and pQ[0] == 48:
            # Right edge total height 16, shear traction t_y = 1/16 -> w_y = ell * (1/16)
            ell = nu_vec[0]
            return ("neumann", F(0), F(0)), ("neumann", ell / F(16), ell / F(16))
        return ("neumann", F(0), F(0)), ("neumann", F(0), F(0))

    mesh.finalize_topology(bc)
    return mesh


def build_l_shaped_bracket(sub: int = 2) -> P2Mesh:
    r"""Benchmark 6: Re-entrant corner L-shaped bracket ([0,2]^2 \ [1,2]^2), E=1000, nu=3/10."""
    E, nu = F(1000), F("3/10")
    mat = plane_stress_material(E, nu)
    mesh = P2Mesh(mat)
    # Three unit squares: (0,0), (1,0), (0,1), each split sub x sub
    blocks = [(0, 0), (1, 0), (0, 1)]
    for bx, by in blocks:
        for ix in range(sub):
            for iy in range(sub):
                x0, x1 = F(bx) + F(ix, sub), F(bx) + F(ix + 1, sub)
                y0, y1 = F(by) + F(iy, sub), F(by) + F(iy + 1, sub)
                mesh.add_crisscross_quad((x0, y0), (x1, y0), (x1, y1), (x0, y1))

    def bc(pP, pQ, nu_vec):
        if pP[1] == 2 and pQ[1] == 2:
            return ("dirichlet", F(0), F(0), F(0)), ("dirichlet", F(0), F(0), F(0))
        if pP[0] == 2 and pQ[0] == 2:
            ell = nu_vec[0]
            return ("neumann", F(0), F(0)), ("neumann", F(-10) * ell, F(-10) * ell)
        return ("neumann", F(0), F(0)), ("neumann", F(0), F(0))

    mesh.finalize_topology(bc)
    return mesh


def build_notched_tension_plate() -> P2Mesh:
    r"""Benchmark 7: Quarter-symmetry rectangular-notched tension plate ([0,3]^2 \ [2,3]x[0,1])."""
    E, nu = F(1000), F("3/10")
    mat = plane_stress_material(E, nu)
    mesh = P2Mesh(mat)
    # Non-uniform rational grid refined near notch corner (2, 1):
    xs = [F(0), F(1), F("3/2"), F(2), F(3)]
    ys = [F(0), F(1), F("3/2"), F(2), F(3)]
    for ix in range(len(xs) - 1):
        for iy in range(len(ys) - 1):
            # Exclude notch region x >= 2 and y <= 1
            if xs[ix] >= F(2) and ys[iy + 1] <= F(1):
                continue
            mesh.add_crisscross_quad(
                (xs[ix], ys[iy]), (xs[ix + 1], ys[iy]),
                (xs[ix + 1], ys[iy + 1]), (xs[ix], ys[iy + 1]),
            )

    def bc(pP, pQ, nu_vec):
        # Left symmetry edge x=0: u_x = 0, t_y = 0
        if pP[0] == 0 and pQ[0] == 0:
            return ("dirichlet", F(0), F(0), F(0)), ("neumann", F(0), F(0))
        # Bottom symmetry edge y=0 (ligament x in [0, 2]): t_x = 0, u_y = 0
        if pP[1] == 0 and pQ[1] == 0:
            return ("neumann", F(0), F(0)), ("dirichlet", F(0), F(0), F(0))
        # Top loaded edge y=3: uniform axial tension t_y = 10 -> w_y = 10 * ell
        if pP[1] == 3 and pQ[1] == 3:
            # Top edge runs right-to-left (xQ < xP), outward normal nu = (0, xP - xQ) = (0, ell)
            ell = nu_vec[1]
            return ("neumann", F(0), F(0)), ("neumann", F(10) * ell, F(10) * ell)
        return ("neumann", F(0), F(0)), ("neumann", F(0), F(0))

    mesh.finalize_topology(bc)
    return mesh


def build_strip_footing_continuum() -> P2Mesh:
    """Benchmark 8: Half-symmetry plane-strain soil strip footing on [0,6]x[0,4], load q=-10 on [0,2]."""
    E, nu = F(1000), F("3/10")
    mat = plane_strain_material(E, nu)
    mesh = P2Mesh(mat)
    xs = [F(0), F(1), F(2), F(4), F(6)]
    ys = [F(0), F(2), F(3), F(4)]
    for ix in range(len(xs) - 1):
        for iy in range(len(ys) - 1):
            mesh.add_crisscross_quad(
                (xs[ix], ys[iy]), (xs[ix + 1], ys[iy]),
                (xs[ix + 1], ys[iy + 1]), (xs[ix], ys[iy + 1]),
            )

    def bc(pP, pQ, nu_vec):
        # Left symmetry edge x=0 & right far-field roller x=6: u_x = 0, t_y = 0
        if (pP[0] == 0 and pQ[0] == 0) or (pP[0] == 6 and pQ[0] == 6):
            return ("dirichlet", F(0), F(0), F(0)), ("neumann", F(0), F(0))
        # Bedrock base y=0: fully fixed u_x = u_y = 0
        if pP[1] == 0 and pQ[1] == 0:
            return ("dirichlet", F(0), F(0), F(0)), ("dirichlet", F(0), F(0), F(0))
        # Top footing bearing surface y=4, x in [0, 2]: uniform bearing pressure t_y = -10
        if pP[1] == 4 and pQ[1] == 4 and max(pP[0], pQ[0]) <= F(2):
            ell = nu_vec[1]
            return ("neumann", F(0), F(0)), ("neumann", F(-10) * ell, F(-10) * ell)
        return ("neumann", F(0), F(0)), ("neumann", F(0), F(0))

    mesh.finalize_topology(bc)
    return mesh


def von_mises_stress(s: tuple[float, float, float]) -> float:
    sxx, syy, sxy = s
    return math.sqrt(max(0.0, sxx * sxx - sxx * syy + syy * syy + 3.0 * sxy * sxy))


def extract_mesh_viz_data(mesh: P2Mesh, sig_h, sig_hat) -> dict[str, Any]:
    """Export compact float geometry + element Von Mises stresses for SVG figure plotting."""
    tris_viz = []
    for t in range(len(mesh.tris_v)):
        pts, _, _ = mesh.tri_geom(t)
        coords_flt = [[float(x), float(y)] for (x, y) in pts]
        # Midpoint stress sig_m = 1/2 (sig_h + sig_hat), centroid average
        s_avg = [0.0, 0.0, 0.0]
        for k in range(3):
            for c in range(3):
                s_avg[c] += 0.5 * (float(sig_h[t][k][c]) + float(sig_hat[t][k][c])) / 3.0
        vm = von_mises_stress((s_avg[0], s_avg[1], s_avg[2]))
        err_t = float(tri_comp_inner_rat(
            mesh, t,
            [tuple(sig_h[t][k][c] - sig_hat[t][k][c] for c in range(3)) for k in range(3)],
            [tuple(sig_h[t][k][c] - sig_hat[t][k][c] for c in range(3)) for k in range(3)],
        ))
        tris_viz.append({"pts": coords_flt, "vm": vm, "err_sq": err_t})
    return {"tris": tris_viz}


def run_benchmark(name: str, label: str, mesh: P2Mesh, exact_u=None, exact_s=None,
                  export_file: bool = True, free_denom: int = 10**9) -> dict[str, Any]:
    t0 = time.perf_counter()
    uh = solve_p2_primal_fem(mesh, exact_uh_fn=exact_u, round_denom=10**6)
    sig_h = eval_primal_stress_rat(mesh, uh)
    sig_hat = solve_optimal_equilibrated_stress_rat(mesh, sig_h, exact_sighat_fn=exact_s, free_denom=free_denom)
    energies = compute_exact_energies(mesh, uh, sig_h, sig_hat)
    py_ms = (time.perf_counter() - t0) * 1000.0

    e_low = float(energies["E_low"])
    e_high = float(energies["E_high"])
    err_sq = float(energies["err_sq"])
    eta = math.sqrt(max(0.0, err_sq))
    rel_err_pct = (100.0 * eta / math.sqrt(2.0 * e_low)) if e_low > 0 else 0.0
    mid_err_pct = 0.5 * rel_err_pct
    energy_gap_pct = (100.0 * (e_high - e_low) / e_low) if e_low > 0 else 0.0

    max_den = 1
    for t in range(len(mesh.tris_v)):
        for k in range(3):
            for c in range(3):
                max_den = max(max_den, sig_hat[t][k][c].denominator)

    lean_ok, lean_ms, lean_out = None, None, ""
    if export_file:
        cert_obj = export_cert_json(name, mesh, uh, sig_hat, energies)
        cert_path = CERT_DIR / f"{name}.json"
        cert_path.write_text(json.dumps(cert_obj, separators=(",", ":")))
        # Warm run + timed median of 3 runs
        times = []
        for _ in range(3):
            ok, ms, out = run_certcheckfem(cert_path)
            assert ok, f"Lean certcheckfem REJECTED {name}: {out}"
            times.append(ms)
            lean_out = out
        lean_ok = True
        lean_ms = sorted(times)[1]
        print(
            f"[PASS] {name:26s} | nodes={len(mesh.coords):3d}, tris={len(mesh.tris_v):2d} | "
            f"E=[{e_low:.6f}, {e_high:.6f}] | rel_eta={rel_err_pct:5.2f}% (mid {mid_err_pct:4.2f}%) | "
            f"Lean={lean_ms:5.1f} ms | max_den_digits={len(str(max_den))}"
        )
    else:
        print(
            f"[CONV] {name:26s} | nodes={len(mesh.coords):3d}, tris={len(mesh.tris_v):2d} | "
            f"E=[{e_low:.6f}, {e_high:.6f}] | rel_eta={rel_err_pct:5.2f}% | py={py_ms:5.0f} ms"
        )

    return {
        "name": name,
        "label": label,
        "material": mesh.material["label"],
        "n_nodes": len(mesh.coords),
        "n_tris": len(mesh.tris_v),
        "n_dofs": 2 * len(mesh.coords),
        "E_low": e_low,
        "E_high": e_high,
        "E_mid": 0.5 * (e_low + e_high),
        "err_sq": err_sq,
        "eta": eta,
        "rel_err_pct": rel_err_pct,
        "mid_err_pct": mid_err_pct,
        "energy_gap_pct": energy_gap_pct,
        "U_primal_rat": f"{energies['U_primal'].numerator}/{energies['U_primal'].denominator}",
        "L_dual_rat": f"{energies['L_dual'].numerator}/{energies['L_dual'].denominator}",
        "max_den_digits": len(str(max_den)),
        "py_ms": py_ms,
        "lean_ms": lean_ms,
        "lean_ok": lean_ok,
        "lean_out": lean_out,
        "viz": extract_mesh_viz_data(mesh, sig_h, sig_hat) if export_file else None,
    }


def main():
    assert CERTCHECK_BIN.exists(), f"Missing {CERTCHECK_BIN}; run `lake build ContinuumFEM certcheckfem` first."

    print("=== Generating and Lean-Verifying 8 Canonical 2D Continuum FEM Benchmarks ===")
    results = []

    m1, u1, s1 = build_patch_tension_exact()
    results.append(run_benchmark("patch_tension_exact", "Irons Uniaxial Patch Test", m1, exact_u=u1, exact_s=s1))

    m2, u2, s2 = build_pure_bending_beam()
    results.append(run_benchmark("pure_bending_beam", "Pure Bending Continuum Beam", m2, exact_u=u2, exact_s=s2))

    m3 = build_cantilever_end_shear(nx=4, ny=2)
    results.append(run_benchmark("cantilever_end_shear", "Timoshenko Cantilever Beam", m3, free_denom=10**9))

    m4 = build_cooks_membrane(n_div=2)
    results.append(run_benchmark("cooks_membrane_coarse", "Cook's Membrane (Coarse 2x2)", m4, free_denom=10**9))

    m5 = build_cooks_membrane(n_div=4)
    results.append(run_benchmark("cooks_membrane_refined", "Cook's Membrane (Refined 4x4)", m5, free_denom=10**9))

    m6 = build_l_shaped_bracket(sub=2)
    results.append(run_benchmark("l_shaped_bracket", "L-Shaped Re-Entrant Bracket", m6, free_denom=10**9))

    m7 = build_notched_tension_plate()
    results.append(run_benchmark("notched_tension_plate", "Notched Tension Plate (Sym.)", m7, free_denom=10**9))

    m8 = build_strip_footing_continuum()
    results.append(run_benchmark("strip_footing_continuum", "Strip Footing (Plane Strain)", m8, free_denom=10**9))

    print("\n=== Running Monotonic Mesh-Convergence Sweeps (Cook's Membrane & Cantilever) ===")
    cook_conv = []
    for nd in (2, 3, 4, 5, 6):
        res_c = run_benchmark(f"cook_n{nd}", f"Cook {nd}x{nd}", build_cooks_membrane(nd), export_file=False, free_denom=10**9)
        cook_conv.append({
            "n_div": nd,
            "n_tris": res_c["n_tris"],
            "n_dofs": res_c["n_dofs"],
            "E_low": res_c["E_low"],
            "E_high": res_c["E_high"],
            "rel_err_pct": res_c["rel_err_pct"],
            "mid_err_pct": res_c["mid_err_pct"],
        })

    cant_conv = []
    for (nx, ny) in ((2, 1), (3, 2), (4, 2), (6, 3), (8, 4)):
        res_b = run_benchmark(f"cant_{nx}x{ny}", f"Cantilever {nx}x{ny}", build_cantilever_end_shear(nx, ny),
                              export_file=False, free_denom=10**9)
        cant_conv.append({
            "nx": nx, "ny": ny,
            "n_tris": res_b["n_tris"],
            "n_dofs": res_b["n_dofs"],
            "E_low": res_b["E_low"],
            "E_high": res_b["E_high"],
            "rel_err_pct": res_b["rel_err_pct"],
            "mid_err_pct": res_b["mid_err_pct"],
        })

    # Compute high-resolution float64 reference energies for plotting dotted true-energy reference lines
    def fine_p2_energy_float(mesh_fine: P2Mesh) -> float:
        uh_f = solve_p2_primal_fem(mesh_fine, round_denom=10**8)
        # Fast float external work = 2 * E_h for exact Galerkin solution
        n = len(mesh_fine.coords)
        m = len(mesh_fine.tris_v)
        L_ext = 0.0
        for t in range(m):
            for k in range(3):
                role = mesh_fine.roles[t][k]
                if role["kind"] == "boundary":
                    p_idx = mesh_fine.tris_v[t][next3(k)]
                    m_idx = mesh_fine.tris_m[t][k]
                    q_idx = mesh_fine.tris_v[t][prev3(k)]
                    for comp, key in ((0, "bcX"), (1, "bcY")):
                        bc = role[key]
                        if bc["kind"] == "neumann":
                            wP, wQ = float(bc["wP"]), float(bc["wQ"])
                            L_ext += (wP * float(uh_f[p_idx][comp])) / 6.0 + \
                                     ((wP + wQ) * float(uh_f[m_idx][comp])) / 3.0 + \
                                     (wQ * float(uh_f[q_idx][comp])) / 6.0
        return 0.5 * L_ext

    cook_ref_E = fine_p2_energy_float(build_cooks_membrane(14))
    cant_ref_E = fine_p2_energy_float(build_cantilever_end_shear(16, 8))
    print(f"\nHigh-res float64 P2 reference energies: Cook E_ref = {cook_ref_E:.6f}, Cantilever E_ref = {cant_ref_E:.6f}")

    # Sanity check: reference energies sit strictly inside our certified brackets!
    assert cook_conv[-1]["E_low"] <= cook_ref_E <= cook_conv[-1]["E_high"], "Cook ref outside bracket!"
    assert cant_conv[-1]["E_low"] <= cant_ref_E <= cant_conv[-1]["E_high"], "Cantilever ref outside bracket!"

    payload = {
        "benchmarks": results,
        "convergence": {
            "cook": cook_conv,
            "cook_ref_E": cook_ref_E,
            "cantilever": cant_conv,
            "cantilever_ref_E": cant_ref_E,
        },
    }
    OUT_DATA.write_text(json.dumps(payload, indent=2))
    print(f"\nWrote verified summary data to {OUT_DATA}")


if __name__ == "__main__":
    main()
