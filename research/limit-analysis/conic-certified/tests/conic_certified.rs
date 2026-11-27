use conic_certified::benchmarks::*;
use conic_certified::conic::*;
use conic_certified::exact::*;
use std::path::PathBuf;
use std::process::Command;

#[test]
fn analytical_and_lean_certified_benchmarks() {
    // 1. Classic Horne 2D portal: exact analytical combined mechanism λ_c = 6.
    let p_bend = portal_2d_collapse(4, 6, 1, 2, 0, qi(10), None, "test-horne-bending");
    let s_bend = solve_and_certify(&p_bend).expect("horne bending");
    assert!((q_to_f64(&s_bend.obj_lo) - 6.0).abs() < 1e-6);
    assert!((q_to_f64(&s_bend.obj_up) - 6.0).abs() < 1e-6);

    // 2. Heavy column gravity: bending-only overestimates coupled parabolic N-M by >20%.
    let p_nm = portal_2d_collapse(4, 6, 1, 2, 10, qi(10), Some(qi(100)), "test-horne-nm");
    let s_nm = solve_and_certify(&p_nm).expect("horne coupled N-M");
    assert!(q_to_f64(&s_nm.obj_up) < 5.0);
    assert!(q_to_f64(&s_bend.obj_lo) / q_to_f64(&s_nm.obj_up) > 1.20);

    // 3. 3D space portal: coupled N-My-Mz strictly below bending-only biaxial ellipse.
    let p3_bend = space_portal_3d_collapse(4, 6, 5, 1, 1, 12, qi(10), qi(8), None, "test-3d-bend");
    let p3_nm = space_portal_3d_collapse(4, 6, 5, 1, 1, 12, qi(10), qi(8), Some(qi(100)), "test-3d-nm");
    let s3_bend = solve_and_certify(&p3_bend).expect("3d bending");
    let s3_nm = solve_and_certify(&p3_nm).expect("3d coupled");
    assert!(q_to_f64(&s3_nm.obj_up) < q_to_f64(&s3_bend.obj_lo));

    // 4. Melan-Koiter cyclic shakedown: exact closed-form 100/19 ≈ 5.2631578947 < 6.0.
    let p_sd = portal_2d_shakedown(4, 6, 1, 2, 0, qi(10), None, "test-shakedown");
    let s_sd = solve_and_certify(&p_sd).expect("shakedown");
    let exact_sd = 100.0 / 19.0;
    assert!((q_to_f64(&s_sd.obj_lo) - exact_sd).abs() < 1e-5);
    assert!((q_to_f64(&s_sd.obj_up) - exact_sd).abs() < 1e-5);

    // 5. 2D RC deep beam minimum rebar with uncertain concrete strength fc ∈ [19.5, 20.5] MPa.
    let (p_rc, _, _) = rc_deep_beam_min_rebar(4, 4, qi(6), qf(195, 10), qf(205, 10), "test-rc");
    let s_rc = solve_and_certify(&p_rc).expect("rc deep beam");
    assert!((-q_to_f64(&s_rc.obj_lo) - 5.25).abs() < 1e-3);
    assert!((-q_to_f64(&s_rc.obj_up) - 5.25).abs() < 1e-3);

    // 6. Masonry arch monotonicity: Heyman > Finite Crushing > Coulomb Sliding.
    let p_mh = masonry_arch_collapse(12, 5.0, qi(1), qi(10), qi(10), 2, None, qi(10), "test-mh");
    let p_mc = masonry_arch_collapse(12, 5.0, qi(1), qi(10), qi(10), 2, Some(qi(250)), qi(10), "test-mc");
    let p_ms = masonry_arch_collapse(12, 5.0, qi(1), qi(10), qi(10), 2, Some(qi(250)), qf(35, 100), "test-ms");
    let s_mh = solve_and_certify(&p_mh).expect("masonry heyman");
    let s_mc = solve_and_certify(&p_mc).expect("masonry crushing");
    let s_ms = solve_and_certify(&p_ms).expect("masonry sliding");
    assert!(q_to_f64(&s_mh.obj_lo) > q_to_f64(&s_mc.obj_up));
    assert!(q_to_f64(&s_mc.obj_lo) > q_to_f64(&s_ms.obj_up));

    // 7. Building-scale sparse Markowitz test: 6-story 240-member 3D building with coupled N-My-Mz.
    let p_bldg = building_3d_collapse(
        3,
        3,
        6,
        6,
        5,
        4,
        1,
        15,
        qi(180),
        Some(qi(2400)),
        qi(100),
        Some(qi(1500)),
        "test-bldg-240m",
    );
    let s_bldg = solve_and_certify(&p_bldg).expect("240-member 3D building");
    assert!(q_to_f64(&s_bldg.obj_lo) > 0.0);
    assert!((q_to_f64(&s_bldg.obj_up) - q_to_f64(&s_bldg.obj_lo)) / q_to_f64(&s_bldg.obj_up) < 1e-3);

    // 8. If compiled Lean certcheck binary is present, verify live bundles (RC + 240-member 3D building)
    // and reject tampered copies.
    let certcheck = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../../verify/.lake/build/bin/certcheck");
    if certcheck.exists() {
        let tmp = std::env::temp_dir();
        let valid_path = tmp.join("conic_test_valid.json");
        let valid_bldg = tmp.join("conic_test_bldg240.json");
        let bad_path = tmp.join("conic_test_tampered.json");
        std::fs::write(&valid_path, export_bundle_json(&p_rc, &s_rc).unwrap()).unwrap();
        std::fs::write(&valid_bldg, export_bundle_json(&p_bldg, &s_bldg).unwrap()).unwrap();
        let mut tampered = s_rc.clone();
        tampered.obj_lo = &s_rc.obj_lo + qf(1, 100);
        std::fs::write(&bad_path, export_bundle_json(&p_rc, &tampered).unwrap()).unwrap();

        let ok_status = Command::new(&certcheck)
            .args([&valid_path, &valid_bldg])
            .status()
            .unwrap();
        assert_eq!(ok_status.code(), Some(0), "certcheck must accept valid bundles");
        let bad_status = Command::new(&certcheck).arg(&bad_path).status().unwrap();
        assert_eq!(bad_status.code(), Some(1), "certcheck must reject tampered bundle");
    }
}
