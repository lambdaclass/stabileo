"""Verification test suite for certstruct v0.3.0.

Cross-checks analytical evaluators for the focused 4-pillar repository
(Papers 6, 7, 9, 13), exercises all CLI subcommands (terminal + ``--json``),
and runs real zero-trust compiled Lean 4 binary verification across ALL 8 native
verifiers (``certcheck``, ``certcheck3d``, ``certcheckgeo``, ``certchecktruss``,
``certchecktensegrity``, ``certcheckfem``, ``certcheckfem_fast``, ``certcheckfem3d``)
including positive certificates and adversarial tamper rejections.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Optional

import pytest

import certstruct as cs
from certstruct.cli import main as cli_main

REPO_ROOT = Path(__file__).resolve().parents[2]


def _load_json(rel_path: str) -> dict:
    return json.loads((REPO_ROOT / rel_path).read_text(encoding="utf-8"))


def _find_lean_repo_root(binary_name: str) -> Optional[Path]:
    lean_root = REPO_ROOT.parent.parent / "lean"
    if (lean_root / ".lake" / "build" / "bin" / binary_name).is_file():
        return lean_root
    return None


def _assert_certificate_schema(cert: cs.SafetyCertificate) -> None:
    d = cert.to_dict()
    assert d["schema"] == "certstruct-analytical-cert.v1"
    assert d["theorem_name"]
    assert d["lean_module"]
    assert d["paper_ref"]
    assert d["axioms"] == ["Classical.choice", "Quot.sound", "propext"]
    assert isinstance(d["inputs"], dict)
    assert isinstance(d["guaranteed_bound"], dict)
    assert isinstance(d["code_comparison"], dict)
    assert d["status"]
    parsed = json.loads(cert.to_json())
    assert parsed["theorem_name"] == d["theorem_name"]
    term = cert.format_terminal()
    assert "CERTSTRUCT ::" in term
    assert d["lean_module"] in term


def test_version_and_registry() -> None:
    assert cs.__version__ == "0.5.0"
    assert set(cs.FORMAT_REGISTRY.keys()) == {
        "frictional-cert.v1",
        "frictional-cert-3d.v1",
        "geomechanics-cert.v1",
        "truss-cert.v1",
        "tensegrity-cert.v1",
        "continuum-fem-cert.v1",
        "continuum-fem-fast2d.v1",
        "continuum-fem-3d.v1",
        "continuum-fem-3d-p2.v1",
        "continuum-limit.v1",
    }


# =============================================================================
# PAPER II: ROCKING BLOCK OVERTURNING
# =============================================================================

def test_paper02_rocking_against_verified_json() -> None:
    data = _load_json("papers/tier-a/06-rocking-overturning/code/verified_results.json")
    assert cs.C_LIM_ROCKING == pytest.approx(data["C_lim"]["C_lim"], rel=1e-12)
    assert cs.QUARTIC_PREFACTOR_ROCKING == pytest.approx(data["C_lim"]["quartic_prefactor"], rel=1e-12)

    for row in data["certified_brackets"]:
        assert cs.rocking_linear_floor(row["r"]) == pytest.approx(row["L_lin"], rel=1e-12)

    for s in data["real_structures"]:
        cert = cs.certify_rocking(b_half=s["b_m"], h_half=s["h_m"])
        _assert_certificate_schema(cert)
        gb = cert.guaranteed_bound
        assert gb["IA_0_impact_mps"] == pytest.approx(s["IA_0_impact_m_s"], rel=1e-12)
        assert gb["IA_linear_certified_mps"] == pytest.approx(s["IA_lin_cert_m_s"], rel=1e-12)
        assert gb["IA_weak_loss_asymp_mps"] == pytest.approx(s["IA_asymp_m_s"], rel=1e-10)
        assert gb["below_r_c"] is (s["r"] <= 0.5)

    c_low = cs.certify_rocking(alpha_rad=0.25, p_rad_s=2.0, r=0.45)
    assert c_low.guaranteed_bound["below_r_c"] is True
    assert c_low.guaranteed_bound["E_certified_lower_bound"] == 2.0


# =============================================================================
# PAPER III: COULOMB FRICTION-PENDULUM BASE ISOLATOR
# =============================================================================

def test_paper03_isolator_against_verified_json() -> None:
    data = _load_json("papers/tier-a/07-friction-pendulum-arias/code/verified_results.json")
    assert cs.T_STICK_ISOLATOR == pytest.approx(data["T_stick"], rel=1e-12)
    assert cs.C1_WEAK_FRICTION == pytest.approx(data["weak_friction_C1"], rel=1e-12)
    assert cs.C2_WEAK_FRICTION == pytest.approx(data["weak_friction_C2"], rel=1e-12)
    assert cs.MU_C_ISOLATOR == pytest.approx(data["phase_transition_cascade"][0]["mu_c"], rel=1e-12)

    for row in data["rk4_optimal_chains"]:
        cert = cs.certify_isolator(mu=row["mu"])
        _assert_certificate_schema(cert)
        gb = cert.guaranteed_bound
        assert gb["K_star"] == row["K_star"]
        assert gb["E_star_global"] == pytest.approx(row["E_analytic"], rel=1e-11)
        assert gb["E_polar_filippov_lb"] == pytest.approx(4.0 * row["mu"], rel=1e-14)
        assert gb["E_star_global"] >= gb["E_polar_filippov_lb"]

    for bm in data["fps_engineering_benchmarks"]:
        cert = cs.certify_isolator(R_m=bm["R_m"], mu_f=bm["mu_f"], D_m=bm["D_m"])
        _assert_certificate_schema(cert)
        assert cert.guaranteed_bound["IA_star_mps"] == pytest.approx(bm["IA_opt_mps"], rel=1e-11)


# =============================================================================
# PAPERS XV & XVIII: UNILATERAL CABLES & WEIGHTED CHI-SQUARE FRAGILITY
# =============================================================================

def test_papers15_and_18_closed_form_identities() -> None:
    # Paper 13: Unilateral cable slackening & opposing-cable rupture
    c_cab = cs.certify_cable(Delta=4.0, delta_0=1.0, zeta=0.02)
    _assert_certificate_schema(c_cab)
    gb = c_cab.guaranteed_bound
    assert gb["slackening_activated"] is True
    assert gb["E_unilateral_slack_exact"] == pytest.approx(2.0 * 0.02 * (16.0 + 8.0 - 1.0), rel=1e-14)
    assert gb["E_opposing_rupture_exact"] == pytest.approx(2.0 * 0.02 * (16.0 + 1.0), rel=1e-14)
    assert gb["ratio_linear_over_rupture"] == pytest.approx(32.0 / 17.0, rel=1e-14)

    # Paper 9: Weighted chi-square / sub-Gaussian fragility bound
    c_r = cs.certify_risk(B_star=0.40, mu_E=0.10, N_eff=12.0, lambda_0=1.0 / 475.0, theta_xp1=0.30, target_p50=0.01)
    _assert_certificate_schema(c_r)
    gr = c_r.guaranteed_bound
    assert gr["safety_ratio_r0"] == pytest.approx(4.0, rel=1e-14)
    assert gr["safety_ratio_r_after"] == pytest.approx(4.0 * 0.49, rel=1e-14)
    assert gr["aftershock_flip_threshold_delta_crit"] == pytest.approx(0.5, rel=1e-14)
    expected_p = math.exp(-6.0 * (1.96 - 1.0 - math.log(1.96)))
    assert gr["p_collapse_ub_certified"] == pytest.approx(expected_p, rel=1e-13)


# =============================================================================
# ZERO-TRUST LEAN 4 COMPILED CERTIFICATE VERIFIER TESTS (ALL 8 BINARIES)
# =============================================================================

@pytest.mark.parametrize(
    ("cert_rel", "binary_name", "expected_format"),
    [
        ("papers/tier-a/10-frictional-limit-analysis/certificates/arch_8v_mu_0.40.json", "certcheck", "frictional-cert.v1"),
        ("papers/tier-a/10-frictional-limit-analysis/certificates_3d/block3d_slide_tilt.json", "certcheck3d", "frictional-cert-3d.v1"),
        ("papers/tier-a/11-geomechanics-limit-analysis/certificates/slope_dipping_coh_psi16.json", "certcheckgeo", "geomechanics-cert.v1"),
        ("papers/tier-a/12-certified-truss-opt/certificates/truss_3bar_cantilever.json", "certchecktruss", "truss-cert.v1"),
        ("papers/tier-a/12-certified-truss-opt/certificates/kirsch_3bar_singular_345.json", "certchecktruss", "truss-cert.v1"),
        ("papers/tier-b/13-tensegrity-cables/certificates/tensegrity_2d_snelson_x.json", "certchecktensegrity", "tensegrity-cert.v1"),
        ("papers/tier-a/08-continuum-fem-prager-synge/certificates/cantilever_end_shear.json", "certcheckfem", "continuum-fem-cert.v1"),
        ("papers/tier-a/08-continuum-fem-prager-synge/certificates_fast2d/cantilever_fast2d_256.json", "certcheckfem_fast", "continuum-fem-fast2d.v1"),
        ("papers/tier-a/08-continuum-fem-prager-synge/certificates_3d/patch3d_triaxial_exact.json", "certcheckfem3d", "continuum-fem-3d.v1"),
        ("papers/tier-a/08-continuum-fem-prager-synge/certificates_3d_p2/manufactured_quad_analytic_exact.json", "certcheckfem3d_p2", "continuum-fem-3d-p2.v1"),
        ("papers/tier-a/08-continuum-fem-prager-synge/certificates_limit/strip_footing_2d_vm_bounded_box.json", "certchecklimit", "continuum-limit.v1"),
        ("papers/tier-a/08-continuum-fem-prager-synge/certificates_limit/unit_cube_3d_vm_exact.json", "certchecklimit", "continuum-limit.v1"),
    ],
)
def test_zero_trust_lean_verify_positive(cert_rel: str, binary_name: str, expected_format: str) -> None:
    bin_root = _find_lean_repo_root(binary_name)
    if bin_root is None:
        pytest.skip(f"Lean binary '{binary_name}' not built")
    cert_file = REPO_ROOT / cert_rel
    if not cert_file.is_file():
        pytest.skip(f"Certificate '{cert_rel}' not yet generated")

    report = cs.verify_certificate(cert_file, repo_root=bin_root)
    assert report.verified is True, f"Expected VERIFIED: {report.stderr}"
    assert report.exit_code == 0
    assert report.status == "VERIFIED"
    assert report.cert_format == expected_format
    assert report.verifier_binary == binary_name
    assert report.axioms == ["Classical.choice", "Quot.sound", "propext"]
    assert "VERIFIED" in report.stdout
    assert report.parsed_summary
    assert json.loads(report.to_json())["verified"] is True


def test_zero_trust_lean_verify_tampered_rejected(tmp_path: Path) -> None:
    # 1. Existing 3D frictional tampered certificates
    bin_root_3d = _find_lean_repo_root("certcheck3d")
    if bin_root_3d is not None:
        for rel in (
            "papers/tier-a/10-frictional-limit-analysis/certificates_3d/tamper_bound_shift_3d.json",
            "papers/tier-a/10-frictional-limit-analysis/certificates_3d/tamper_neg_multc_3d.json",
        ):
            rep = cs.verify_certificate(REPO_ROOT / rel, repo_root=bin_root_3d)
            assert rep.verified is False and rep.exit_code != 0 and rep.status == "REJECTED"

    # 2. Tamper exact-Q 2D FEM certificate -> certcheckfem rejects
    bin_root_fem = _find_lean_repo_root("certcheckfem")
    if bin_root_fem is not None:
        src_f = _load_json("papers/tier-a/08-continuum-fem-prager-synge/certificates/cooks_membrane_coarse.json")
        src_f["bounds"]["L_dual"]["n"] = str(int(src_f["bounds"]["L_dual"]["n"]) + int(src_f["bounds"]["L_dual"]["d"]))
        tf = tmp_path / "tampered_fem.json"
        tf.write_text(json.dumps(src_f))
        rep_f = cs.verify_certificate(tf, repo_root=bin_root_fem)
        assert rep_f.verified is False and rep_f.exit_code != 0 and rep_f.status == "REJECTED"

    # 3. Tamper bounded-bit fast2d FEM certificate -> certcheckfem_fast rejects
    bin_fast = _find_lean_repo_root("certcheckfem_fast")
    fast_cert = REPO_ROOT / "papers/tier-a/08-continuum-fem-prager-synge/certificates_fast2d/cantilever_fast2d_256.json"
    if bin_fast is not None and fast_cert.is_file():
        src_fast = json.loads(fast_cert.read_text())
        src_fast["tris"][0]["body"][0] = int(src_fast["tris"][0]["body"][0]) + (2 ** src_fast["shift"])
        tfast = tmp_path / "tampered_fast2d.json"
        tfast.write_text(json.dumps(src_fast))
        rep_fast = cs.verify_certificate(tfast, repo_root=bin_fast)
        assert rep_fast.verified is False and rep_fast.exit_code != 0 and rep_fast.status == "REJECTED"

    # 4. Tamper 3D tetrahedral FEM certificate -> certcheckfem3d rejects
    bin_3d = _find_lean_repo_root("certcheckfem3d")
    c3d_cert = REPO_ROOT / "papers/tier-a/08-continuum-fem-prager-synge/certificates_3d/patch3d_triaxial_exact.json"
    if bin_3d is not None and c3d_cert.is_file():
        src_3d = json.loads(c3d_cert.read_text())
        src_3d["tets"][0]["body"][0] = str(int(src_3d["tets"][0]["body"][0]) + (2 ** src_3d["shift"]))
        t3d = tmp_path / "tampered_fem3d.json"
        t3d.write_text(json.dumps(src_3d))
        rep_3d = cs.verify_certificate(t3d, repo_root=bin_3d)
        assert rep_3d.verified is False and rep_3d.exit_code != 0 and rep_3d.status == "REJECTED"

    # 5. Tamper 3D P2 Alfeld certificate & mismatched --instance -> certcheckfem3d_p2 rejects
    bin_3dp2 = _find_lean_repo_root("certcheckfem3d_p2")
    c3dp2_cert = REPO_ROOT / "papers/tier-a/08-continuum-fem-prager-synge/certificates_3d_p2/manufactured_quad_analytic_exact.json"
    c3dp2_inst = REPO_ROOT / "papers/tier-a/08-continuum-fem-prager-synge/certificates_3d_p2/manufactured_quad_analytic_exact.instance.json"
    if bin_3dp2 is not None and c3dp2_cert.is_file() and c3dp2_inst.is_file():
        rep_ok = cs.verify_certificate(c3dp2_cert, instance_path=c3dp2_inst, repo_root=bin_3dp2)
        assert rep_ok.verified is True and rep_ok.theorem_name == "ContinuumFEM.checkFEM3DP2WithInstance_sound"
        bad_inst = json.loads(c3dp2_inst.read_text())
        bad_inst["tets"][0]["body"][0] = "999"
        tinst = tmp_path / "bad_inst.json"
        tinst.write_text(json.dumps(bad_inst))
        rep_bad_inst = cs.verify_certificate(c3dp2_cert, instance_path=tinst, repo_root=bin_3dp2)
        assert rep_bad_inst.verified is False and rep_bad_inst.status == "REJECTED"

    # 6. Verify 2D/3D continuum limit certificates + instance binding & tampered rejection -> certchecklimit
    bin_lim = _find_lean_repo_root("certchecklimit")
    lim2d_cert = REPO_ROOT / "papers/tier-a/08-continuum-fem-prager-synge/certificates_limit/strip_footing_2d_mc_bounded_box.json"
    lim2d_inst = REPO_ROOT / "papers/tier-a/08-continuum-fem-prager-synge/certificates_limit/strip_footing_2d_mc_bounded_box.instance.json"
    lim3d_cert = REPO_ROOT / "papers/tier-a/08-continuum-fem-prager-synge/certificates_limit/unit_cube_3d_vm_exact.json"
    lim3d_inst = REPO_ROOT / "papers/tier-a/08-continuum-fem-prager-synge/certificates_limit/unit_cube_3d_vm_exact.instance.json"
    if bin_lim is not None and lim2d_cert.is_file() and lim2d_inst.is_file() and lim3d_cert.is_file() and lim3d_inst.is_file():
        rep2 = cs.verify_certificate(lim2d_cert, instance_path=lim2d_inst, repo_root=bin_lim)
        assert rep2.verified is True and rep2.theorem_name == "ContinuumFEM.checkLimit2DWithInstance_sound"
        rep3 = cs.verify_certificate(lim3d_cert, instance_path=lim3d_inst, repo_root=bin_lim)
        assert rep3.verified is True and rep3.theorem_name == "ContinuumFEM.checkLimit3DWithInstance_sound"
        bad_lim_inst = json.loads(lim2d_inst.read_text())
        bad_lim_inst["yield_model"]["two_c_cos_phi"] = "23/13"
        tlinst = tmp_path / "bad_lim_inst.json"
        tlinst.write_text(json.dumps(bad_lim_inst))
        rep_bad_lim = cs.verify_certificate(lim2d_cert, instance_path=tlinst, repo_root=bin_lim)
        assert rep_bad_lim.verified is False and rep_bad_lim.status == "REJECTED"


def test_zero_trust_verifier_edge_cases(tmp_path: Path) -> None:
    rep_missing = cs.verify_certificate(tmp_path / "does_not_exist.json")
    assert rep_missing.verified is False and rep_missing.status == "FILE_NOT_FOUND"

    bad_json = tmp_path / "bad.json"
    bad_json.write_text("{not valid json")
    rep_bad = cs.verify_certificate(bad_json)
    assert rep_bad.verified is False and rep_bad.status == "INVALID_JSON_HEADER"

    unknown_fmt = tmp_path / "unknown.json"
    unknown_fmt.write_text(json.dumps({"format": "fake-cert.v99", "name": "test"}))
    rep_unk = cs.verify_certificate(unknown_fmt)
    assert rep_unk.verified is False and rep_unk.status == "UNSUPPORTED_FORMAT"


# =============================================================================
# CLI END-TO-END SUBCOMMAND COVERAGE (TERMINAL + JSON)
# =============================================================================

@pytest.mark.parametrize(
    "argv",
    [
        ["rocking", "--b", "1.5", "--h", "6.0", "--pga", "0.35"],
        ["isolator", "--R", "2.2", "--mu-f", "0.06", "--D", "0.35"],
        ["cable", "--Delta", "4.0", "--delta0", "1.0", "--zeta", "0.02"],
        ["risk", "--B-star", "0.40", "--mu-E", "0.10", "--N-eff", "12.0", "--theta-xp1", "0.30"],
    ],
)
def test_cli_analytical_subcommands(argv: list[str], capsys: pytest.CaptureFixture[str]) -> None:
    rc = cli_main(argv)
    out = capsys.readouterr().out
    assert rc == 0 and "CERTSTRUCT ::" in out

    rc_j = cli_main([*argv, "--json"])
    out_j = capsys.readouterr().out
    assert rc_j == 0
    payload = json.loads(out_j)
    assert payload["axioms"] == ["Classical.choice", "Quot.sound", "propext"]


def test_cli_verify_subcommands(capsys: pytest.CaptureFixture[str]) -> None:
    bin_root = _find_lean_repo_root("certcheck")
    if bin_root is None:
        pytest.skip("Lean binary 'certcheck' not built")

    for cmd, cert_rel, expected_bin in [
        ("verify", "papers/tier-a/10-frictional-limit-analysis/certificates/arch_8v_mu_0.40.json", "certcheck"),
        ("verify-fem", "papers/tier-a/08-continuum-fem-prager-synge/certificates/cantilever_end_shear.json", "certcheckfem"),
        ("verify-fem-fast", "papers/tier-a/08-continuum-fem-prager-synge/certificates_fast2d/cantilever_fast2d_256.json", "certcheckfem_fast"),
        ("verify-fem-3d", "papers/tier-a/08-continuum-fem-prager-synge/certificates_3d/patch3d_triaxial_exact.json", "certcheckfem3d"),
        ("verify-fem-3d-p2", "papers/tier-a/08-continuum-fem-prager-synge/certificates_3d_p2/manufactured_quad_analytic_exact.json", "certcheckfem3d_p2"),
        ("verify-limit", "papers/tier-a/08-continuum-fem-prager-synge/certificates_limit/unit_cube_3d_vm_exact.json", "certchecklimit"),
    ]:
        p = REPO_ROOT / cert_rel
        if not p.is_file() or _find_lean_repo_root(expected_bin) is None:
            continue
        rc = cli_main([cmd, str(p), "--repo-root", str(bin_root), "--json"])
        payload = json.loads(capsys.readouterr().out)
        assert rc == 0
        assert payload["verified"] is True
        assert payload["verifier_binary"] == expected_bin
