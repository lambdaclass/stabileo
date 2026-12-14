"""Command-line interface for ``certstruct`` v0.5.0.

Subcommands:
  verify            Zero-trust Lean 4 JSON certificate verifier dispatcher (all 10 binaries)
  verify-fem        Paper 8 — Exact-Q 2D continuum FEM Prager-Synge verifier (certcheckfem)
  verify-fem-fast   Paper 8 — Bounded-bit interval 2D continuum FEM verifier (certcheckfem_fast)
  verify-fem-3d     Paper 8 — 3D tetrahedral P1 continuum FEM verifier (certcheckfem3d)
  verify-fem-3d-p2  Paper 8 — Unstructured 3D P2 Alfeld H(div) verifier (certcheckfem3d_p2)
  verify-limit      Paper 8 — Exact-Q 2D/3D continuum static limit verifier (certchecklimit)
  rocking           Paper 6   — Rocking block overturning Arias floor & restitution phase transition
  isolator          Paper 7  — Coulomb friction-pendulum base isolator exact Bellman Arias floor
  cable             Paper 13   — Unilateral prestressed cable slackening & rupture barrier
  risk              Paper 9— Finite-dimensional weighted-chi^2 / sub-Gaussian fragility bound
"""

from __future__ import annotations

import argparse
import sys
from typing import List, Optional

from . import __version__
from .mechanics import certify_cable, certify_risk
from .seismic import G_NOM, certify_isolator, certify_rocking
from .verifiers import verify_certificate


def _add_json_flag(parser: argparse.ArgumentParser) -> None:
    parser.add_argument(
        "--json",
        dest="as_json",
        action="store_true",
        default=argparse.SUPPRESS,
        help="Emit machine-auditable JSON certificate output.",
    )


def _add_verify_args(parser: argparse.ArgumentParser, cert_help: str, bin_help: str) -> None:
    _add_json_flag(parser)
    parser.add_argument("cert_path", help=cert_help)
    parser.add_argument("--instance", dest="instance_path", help="Optional independent problem instance JSON (for certcheckfem3d_p2 & certchecklimit)")
    parser.add_argument("--repo-root", dest="repo_root", help="Path to repo containing .lake/build/bin/")
    parser.add_argument("--binary", dest="binary_path", help=bin_help)
    parser.add_argument("--timeout", type=float, default=120.0, help="Verifier subprocess timeout [s]")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="certstruct",
        description=(
            "Zero-Trust Certified Structural Safety CLI backed by machine-checked "
            "Lean 4 theorems and 10 compiled native certificate verifiers."
        ),
    )
    parser.add_argument("--version", action="version", version=f"certstruct {__version__}")
    parser.add_argument(
        "--json",
        dest="as_json",
        action="store_true",
        default=False,
        help="Emit machine-auditable JSON certificate output.",
    )

    sub = parser.add_subparsers(dest="command", required=True)

    # --- Zero-trust Lean 4 certificate verifiers (all 10 binaries) ---
    p_ver = sub.add_parser("verify", help="Zero-trust Lean 4 JSON certificate verifier (auto-dispatches all 10 binaries)")
    _add_verify_args(p_ver, "Path to certificate JSON file", "Explicit path to compiled Lean 4 binary")

    p_vfem = sub.add_parser("verify-fem", help="Paper 8: Exact-Q 2D continuum FEM verifier (certcheckfem)")
    _add_verify_args(p_vfem, "Path to continuum-fem-cert.v1 JSON file", "Explicit path to certcheckfem binary")

    p_vfast = sub.add_parser("verify-fem-fast", help="Paper 8: Bounded-bit interval 2D FEM verifier (certcheckfem_fast)")
    _add_verify_args(p_vfast, "Path to continuum-fem-fast2d.v1 JSON file", "Explicit path to certcheckfem_fast binary")

    p_v3d = sub.add_parser("verify-fem-3d", help="Paper 8: 3D tetrahedral P1 continuum FEM verifier (certcheckfem3d)")
    _add_verify_args(p_v3d, "Path to continuum-fem-3d.v1 JSON file", "Explicit path to certcheckfem3d binary")

    p_v3dp2 = sub.add_parser("verify-fem-3d-p2", help="Paper 8: Unstructured 3D P2 Alfeld H(div) verifier (certcheckfem3d_p2)")
    _add_verify_args(p_v3dp2, "Path to continuum-fem-3d-p2.v1 JSON file", "Explicit path to certcheckfem3d_p2 binary")

    p_vlim = sub.add_parser("verify-limit", help="Paper 8: Exact-Q 2D/3D continuum static limit verifier (certchecklimit)")
    _add_verify_args(p_vlim, "Path to continuum-limit.v1 JSON file", "Explicit path to certchecklimit binary")

    # --- Paper 6: rocking ---
    p_rock = sub.add_parser("rocking", help="Paper 6: Rocking block overturning Arias floor")
    _add_json_flag(p_rock)
    p_rock.add_argument("--b", dest="b_half", type=float, help="Block half-width b [m]")
    p_rock.add_argument("--h", dest="h_half", type=float, help="Block half-height h [m]")
    p_rock.add_argument("--alpha", dest="alpha_rad", type=float, help="Slenderness angle alpha [rad]")
    p_rock.add_argument("--p", dest="p_rad_s", type=float, help="Housner frequency parameter p [rad/s]")
    p_rock.add_argument("--r", type=float, help="Coefficient of restitution r in (0, 1)")
    p_rock.add_argument("--pga", dest="pga_g", type=float, help="Peak ground acceleration [g]")
    p_rock.add_argument("--arias", dest="arias_demand_mps", type=float, help="Arias demand I_A [m/s]")
    p_rock.add_argument("--g", type=float, default=G_NOM, help="Gravity [m/s^2] (default: 9.81)")

    # --- Paper 7: isolator ---
    p_iso = sub.add_parser("isolator", help="Paper 7: Coulomb Friction-Pendulum base isolator")
    _add_json_flag(p_iso)
    p_iso.add_argument("--mu", type=float, help="Dimensionless friction mu = mu_f * R / D")
    p_iso.add_argument("--R", dest="R_m", type=float, help="Pendulum radius of curvature R [m]")
    p_iso.add_argument("--mu-f", dest="mu_f", type=float, help="Sliding friction coefficient mu_f")
    p_iso.add_argument("--D", dest="D_m", type=float, help="Design displacement capacity D [m]")
    p_iso.add_argument("--pga", dest="pga_g", type=float, help="Peak ground acceleration [g]")
    p_iso.add_argument("--arias", dest="arias_demand_mps", type=float, help="Arias demand I_A [m/s]")
    p_iso.add_argument("--g", type=float, default=G_NOM, help="Gravity [m/s^2] (default: 9.81)")

    # --- Paper 13: cable ---
    p_cab = sub.add_parser("cable", help="Paper 13: Unilateral prestressed cable slackening & rupture barrier")
    _add_json_flag(p_cab)
    p_cab.add_argument("--Delta", type=float, required=True, help="Target peak displacement Delta")
    p_cab.add_argument("--delta0", dest="delta_0", type=float, required=True, help="Prestress slackening threshold delta_0")
    p_cab.add_argument("--zeta", type=float, required=True, help="Viscous damping ratio zeta")

    # --- Paper 9: risk ---
    p_risk = sub.add_parser("risk", help="Paper 9: Weighted-chi^2 sub-Gaussian fragility & ASCE 7 50-yr barrier")
    _add_json_flag(p_risk)
    p_risk.add_argument("--B-star", dest="B_star", type=float, required=True, help="Deterministic certified Arias barrier B*")
    p_risk.add_argument("--mu-E", dest="mu_E", type=float, required=True, help="Expected excitation Arias energy mu_E")
    p_risk.add_argument("--N-eff", dest="N_eff", type=float, required=True, help="Effective spectral bandwidth N_eff >= 1")
    p_risk.add_argument("--lambda0", dest="lambda_0", type=float, default=1.0 / 475.0, help="Annual event rate lambda_0 (default: 1/475)")
    p_risk.add_argument("--theta-xp1", dest="theta_xp1", type=float, default=0.0, help="Post-mainshock residual drift contraction parameter delta")
    p_risk.add_argument("--target-p50", dest="target_p50", type=float, default=0.01, help="50-yr target collapse probability (default: 0.01)")

    return parser


def main(argv: Optional[List[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    as_json = bool(getattr(args, "as_json", False))

    try:
        cmd = args.command
        if cmd in ("verify", "verify-fem", "verify-fem-fast", "verify-fem-3d", "verify-fem-3d-p2", "verify-limit"):
            report = verify_certificate(
                args.cert_path,
                instance_path=getattr(args, "instance_path", None),
                repo_root=args.repo_root,
                binary_path=args.binary_path,
                timeout_s=args.timeout,
            )
            print(report.to_json() if as_json else report.format_terminal())
            return 0 if report.verified else (report.exit_code or 1)

        if cmd == "rocking":
            cert = certify_rocking(
                b_half=args.b_half,
                h_half=args.h_half,
                alpha_rad=args.alpha_rad,
                p_rad_s=args.p_rad_s,
                r=args.r,
                pga_g=args.pga_g,
                arias_demand_mps=args.arias_demand_mps,
                g=args.g,
            )
        elif cmd == "isolator":
            cert = certify_isolator(
                mu=args.mu,
                R_m=args.R_m,
                mu_f=args.mu_f,
                D_m=args.D_m,
                pga_g=args.pga_g,
                arias_demand_mps=args.arias_demand_mps,
                g=args.g,
            )
        elif cmd == "cable":
            cert = certify_cable(
                Delta=args.Delta,
                delta_0=args.delta_0,
                zeta=args.zeta,
            )
        elif cmd == "risk":
            cert = certify_risk(
                B_star=args.B_star,
                mu_E=args.mu_E,
                N_eff=args.N_eff,
                lambda_0=args.lambda_0,
                theta_xp1=args.theta_xp1,
                target_p50=args.target_p50,
            )
        else:
            parser.error(f"Unknown command: {cmd}")
            return 2

        print(cert.to_json() if as_json else cert.format_terminal())
        return 0
    except ValueError as exc:
        print(f"certstruct error: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
