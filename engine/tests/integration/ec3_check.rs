use dedaliano_engine::postprocess::ec3_check::*;

/// Helper: IPE 300, S275 steel — approximate SI properties.
fn ipe300_s275() -> Ec3MemberData {
    Ec3MemberData {
        element_id: 1,
        fy: 275e6,
        e: Some(210e9),
        a: 53.8e-4,       // 53.8 cm²
        a_net: None,
        fu: None,
        gamma_m2: None,
        a_eff: None,      // Class 4 effective properties; unused for Class 1-3
        weff_y: None,
        weff_z: None,
        e_n_y: None,
        e_n_z: None,
        wpl_y: 628e-6,    // 628 cm³
        wel_y: 557e-6,    // 557 cm³
        wpl_z: 96.9e-6,   // 96.9 cm³
        wel_z: 63.2e-6,   // 63.2 cm³
        iy: 8356e-8,      // 8356 cm⁴
        iz: 604e-8,       // 604 cm⁴
        it: 20.1e-8,      // 20.1 cm⁴
        iw: 126e-9,       // 126000 cm⁶ = 126e3 cm⁶ = 126e3 * 1e-12 = 126e-9 m⁶
        lcr_y: 5.0,
        lcr_z: 5.0,
        lb: 5.0,
        section_class: SectionClass::Class1,
        buckling_curve_y: BucklingCurve::A,
        buckling_curve_z: BucklingCurve::B,
        buckling_curve_lt: BucklingCurve::B,
        gamma_m0: Some(1.0),
        moment_limit: None,
        gamma_m1: Some(1.0),
        c1: Some(1.0),
        av: Some(25.7e-4), // ~50% of gross area for I-section
        interaction: None,
        // IPE 300: the depth the default top-flange load height is measured from.
        geometry: Some(Ec3Geometry::I { h: 0.300, b: 0.150, tw: 0.0071, tf: 0.0107, r: 0.015 }),
        ltb: None,
    }
}

/// Test 1: Pure compression — intermediate column.
#[test]
fn ec3_compression_intermediate() {
    let m = ipe300_s275();

    let input = Ec3CheckInput {
        members: vec![m],
        forces: vec![Ec3DesignForces {
            element_id: 1,
            n_ed: Some(-500_000.0), // 500 kN compression
            my_ed: None,
            mz_ed: None,
            v_ed: None,
        }],
    };

    let results = check_ec3_members(&input);
    assert_eq!(results.len(), 1);
    let r = &results[0];

    // Npl,Rd = 53.8e-4 * 275e6 = 1479.5 kN
    // Ncr,z = pi² * 210e9 * 604e-8 / 25 = 500.2 kN
    // lambda_z = sqrt(1479500/500200) = 1.72 — slender
    assert!(r.chi_z < r.chi_y, "Weak axis should govern");
    assert!(r.compression_ratio > 0.0);
    assert!(r.nb_rd > 0.0);
}

/// Test 2: Short column — high chi.
#[test]
fn ec3_compression_short() {
    let mut m = ipe300_s275();
    m.lcr_y = 1.5;
    m.lcr_z = 1.5;

    let input = Ec3CheckInput {
        members: vec![m],
        forces: vec![Ec3DesignForces {
            element_id: 1,
            n_ed: Some(-800_000.0),
            my_ed: None,
            mz_ed: None,
            v_ed: None,
        }],
    };

    let results = check_ec3_members(&input);
    let r = &results[0];

    // Short column: high chi values
    assert!(r.chi_y > 0.8, "chi_y: {:.3}", r.chi_y);
    assert!(r.chi_z > 0.5, "chi_z: {:.3}", r.chi_z);
}

/// Test 3: Pure flexure with LTB.
#[test]
fn ec3_flexure_ltb() {
    let m = ipe300_s275();

    let input = Ec3CheckInput {
        members: vec![m],
        forces: vec![Ec3DesignForces {
            element_id: 1,
            n_ed: None,
            my_ed: Some(100_000.0), // 100 kN-m
            mz_ed: None,
            v_ed: None,
        }],
    };

    let results = check_ec3_members(&input);
    let r = &results[0];

    // Mpl,y,Rd = 628e-6 * 275e6 = 172.7 kN-m
    // With LTB reduction, Mb,Rd < Mpl,y,Rd
    assert!(r.chi_lt > 0.0 && r.chi_lt <= 1.0);
    assert!(r.mb_rd > 0.0);
    assert!(r.mb_rd <= 628e-6 * 275e6 * 1.01);
    assert!(r.flexure_ratio_y > 0.0);
}

/// Test 4: Flexure — short unbraced length (no LTB reduction).
#[test]
fn ec3_flexure_no_ltb() {
    let mut m = ipe300_s275();
    m.lb = 1.0; // Very short — no LTB
    // Load at the shear centre: with the default top-flange load height even
    // Lb = 1 m gives χLT ≈ 0.90 for this section.
    m.ltb = Some(Ec3LtbData { load_position: Some(Ec3LoadPosition::ShearCentre), ..Default::default() });

    let input = Ec3CheckInput {
        members: vec![m],
        forces: vec![Ec3DesignForces {
            element_id: 1,
            n_ed: None,
            my_ed: Some(150_000.0),
            mz_ed: None,
            v_ed: None,
        }],
    };

    let results = check_ec3_members(&input);
    let r = &results[0];

    // Short Lb => lambda_LT small => chi_LT ≈ 1.0
    assert!(r.chi_lt > 0.95, "chi_LT should be ~1.0: {:.3}", r.chi_lt);
    // Mb,Rd ≈ Mpl,y,Rd = 172.7 kN-m
    assert!(r.flexure_ratio_y < 1.0);
    assert!(r.pass);
}

/// Test 5: Pure tension.
#[test]
fn ec3_pure_tension() {
    let m = Ec3MemberData { a_net: Some(53.8e-4), fu: Some(430e6), ..ipe300_s275() };

    let input = Ec3CheckInput {
        members: vec![m],
        forces: vec![Ec3DesignForces {
            element_id: 1,
            n_ed: Some(1_000_000.0), // 1000 kN tension
            my_ed: None,
            mz_ed: None,
            v_ed: None,
        }],
    };

    let results = check_ec3_members(&input);
    let r = &results[0];

    // Npl,Rd = 53.8e-4 * 275e6 = 1479.5 kN
    let npl_rd = 53.8e-4 * 275e6;
    assert!(
        (r.tension_ratio - 1_000_000.0 / npl_rd).abs() < 0.01,
        "Tension ratio: {:.3}",
        r.tension_ratio
    );
    assert!(r.compression_ratio == 0.0);
    assert!(r.pass);
}

/// Test 6: Shear check.
#[test]
fn ec3_shear() {
    let m = ipe300_s275();

    let input = Ec3CheckInput {
        members: vec![m],
        forces: vec![Ec3DesignForces {
            element_id: 1,
            n_ed: None,
            my_ed: None,
            mz_ed: None,
            v_ed: Some(200_000.0), // 200 kN
        }],
    };

    let results = check_ec3_members(&input);
    let r = &results[0];

    // Vpl,Rd = Av * (fy/sqrt(3)) / gamma_M0
    // = 25.7e-4 * 275e6/sqrt(3) / 1.0 = 25.7e-4 * 158.77e6 = 408.0 kN
    let vpl_rd = 25.7e-4 * 275e6 / 3.0_f64.sqrt();
    assert!(
        (r.shear_ratio - 200_000.0 / vpl_rd).abs() < 0.01,
        "Shear ratio: {:.3}",
        r.shear_ratio
    );
    assert!(r.pass);
}

/// Test 7: Combined compression + bending.
#[test]
fn ec3_combined_compression_bending() {
    let m = ipe300_s275();

    let input = Ec3CheckInput {
        members: vec![m],
        forces: vec![Ec3DesignForces {
            element_id: 1,
            n_ed: Some(-300_000.0), // 300 kN compression
            my_ed: Some(80_000.0),  // 80 kN-m
            mz_ed: None,
            v_ed: None,
        }],
    };

    let results = check_ec3_members(&input);
    let r = &results[0];

    assert!(r.compression_ratio > 0.0);
    assert!(r.flexure_ratio_y > 0.0);
    assert!(
        r.interaction_ratio > r.compression_ratio,
        "Interaction should exceed pure compression"
    );
    assert!(
        r.interaction_ratio > r.flexure_ratio_y,
        "Interaction should exceed pure flexure"
    );
}

/// Test 8: Multiple members — sorted.
#[test]
fn ec3_multiple_members() {
    let mut m1 = ipe300_s275();
    m1.element_id = 3;

    let mut m2 = ipe300_s275();
    m2.element_id = 1;
    m2.lcr_z = 8.0; // Longer column

    let input = Ec3CheckInput {
        members: vec![m1, m2],
        forces: vec![
            Ec3DesignForces {
                element_id: 3,
                n_ed: Some(-400_000.0),
                my_ed: None,
                mz_ed: None,
                v_ed: None,
            },
            Ec3DesignForces {
                element_id: 1,
                n_ed: Some(-400_000.0),
                my_ed: None,
                mz_ed: None,
                v_ed: None,
            },
        ],
    };

    let results = check_ec3_members(&input);
    assert_eq!(results.len(), 2);
    assert_eq!(results[0].element_id, 1);
    assert_eq!(results[1].element_id, 3);

    // Longer column should have higher compression ratio
    assert!(
        results[0].compression_ratio > results[1].compression_ratio,
        "Longer column should have higher ratio"
    );
}

/// 6.2.3(2)(b): Nu,Rd = 0.9·Anet·fu/γM2 governs at the holes, and tension without Anet is not evaluated.
#[test]
fn ec3_tension_reads_the_net_section() {
    let pull = Ec3DesignForces { element_id: 1, n_ed: Some(1_000_000.0), my_ed: None, mz_ed: None, v_ed: None };
    let run = |m: Ec3MemberData| check_ec3_members(&Ec3CheckInput { members: vec![m], forces: vec![pull.clone()] }).remove(0);
    let holed = run(Ec3MemberData { a_net: Some(0.8 * 53.8e-4), fu: Some(430e6), ..ipe300_s275() });
    let nu_rd = 0.9 * 0.8 * 53.8e-4 * 430e6 / 1.25;
    assert!(nu_rd < 53.8e-4 * 275e6);
    assert!((holed.tension_ratio - 1_000_000.0 / nu_rd).abs() < 1e-9, "{}", holed.tension_ratio);
    let uk = run(Ec3MemberData { a_net: Some(0.8 * 53.8e-4), fu: Some(430e6), gamma_m2: Some(1.1), ..ipe300_s275() });
    assert!(uk.tension_ratio < holed.tension_ratio);
    let blind = run(ipe300_s275());
    assert!(blind.unevaluated.iter().any(|u| u == dedaliano_engine::postprocess::ec3_check::TENSION_NET), "{:?}", blind.unevaluated);
    assert!(!blind.pass);
}

/// SHS 200×200×8, S355, class 1: the plastic section of 6.2.9 with its own geometry.
fn shs200_s355() -> Ec3MemberData {
    Ec3MemberData {
        a: 6.08e-3, wpl_y: 4.47e-4, wel_y: 3.80e-4, wpl_z: 4.47e-4, wel_z: 3.80e-4, iy: 3.80e-5, iz: 3.80e-5, it: 6.0e-5, iw: 0.0,
        fy: 355e6, av: Some(3.04e-3), lcr_y: 1.0, lcr_z: 1.0, lb: 1.0,
        geometry: Some(Ec3Geometry::Rhs { h: 0.2, b: 0.2, t: 0.008 }),
        ..ipe300_s275()
    }
}

/// 6.2.9.1 for a hollow section: α = β = 1,66/(1 − 1,13n²) ≤ 6. Past n ≈ 0,94 the denominator turns
/// negative; the exponent is then 6, and a section bent past its reduced moment about both axes does not pass.
#[test]
fn ec3_hollow_section_near_its_squash_load_fails_once_bent_past_its_reduced_moments() {
    let m = shs200_s355();
    let npl = m.a * m.fy;
    let mpl = m.wpl_y * m.fy;
    let mn = mpl * (1.0 - 0.97) / (1.0 - 0.5 * ((m.a - 2.0 * 0.2 * 0.008) / m.a).min(0.5));
    let input = Ec3TracedInput {
        input: Ec3CheckInput { members: vec![m], forces: vec![Ec3DesignForces { element_id: 1, n_ed: Some(-0.97 * npl), my_ed: Some(2.0 * mn), mz_ed: Some(2.0 * mn), v_ed: None }] },
        trace: true,
    };
    let r = check_ec3_members_traced(&input).remove(0);
    let section = r.checks.expect("traced").section.expect("6.2.9 asked");
    assert!(section.ratio > 1.0 && !section.pass, "2·MN,y,Rd at n = 0,97 passed with {}", section.ratio);
}

/// 6.2.8: ρ = (2VEd/Vpl,Rd − 1)² is at most 1, so the reduced moment never turns negative and squares back to a pass.
#[test]
fn ec3_shear_past_the_plastic_shear_never_restores_the_bending_resistance() {
    let m = ipe300_s275();
    let vpl = m.av.unwrap() * m.fy / 3f64.sqrt();
    let input = Ec3TracedInput {
        input: Ec3CheckInput { members: vec![m], forces: vec![Ec3DesignForces { element_id: 1, n_ed: Some(-100e3), my_ed: Some(150e3), mz_ed: None, v_ed: Some(2.5 * vpl) }] },
        trace: true,
    };
    let r = check_ec3_members_traced(&input).remove(0);
    let section = r.checks.expect("traced").section.expect("6.2.9 asked");
    assert!(!section.pass, "a section past Vpl,Rd passed bending with axial force at {}", section.ratio);
}

/// A ceiling on the strength (IS 800:2007 8.2.1.2) is not a smaller section: the shear of 6.2.8 comes off the
/// section's own plastic modulus, and the ceiling cuts what is left.
#[test]
fn ec3_moment_limit_cuts_the_strength_and_not_the_section() {
    let (h, b, tw, tf, fy, g0) = (1.0_f64, 0.04_f64, 0.02_f64, 0.01_f64, 275e6, 1.1);
    let hw = h - 2.0 * tf;
    let wpl = b * tf * (h - tf) + tw * hw * hw / 4.0;
    let wel = (b * h.powi(3) - (b - tw) * hw.powi(3)) / (6.0 * h);
    let limit = 1.2 * wel;
    assert!(wpl > limit);
    let deep = |moment_limit| Ec3MemberData {
        a: 2.0 * b * tf + hw * tw, wpl_y: wpl, wel_y: wel, wpl_z: 2.0 * wel, wel_z: wel, fy, av: Some(hw * tw), lb: 0.0, lcr_y: 0.1, lcr_z: 0.1,
        gamma_m0: Some(g0), gamma_m1: Some(g0), moment_limit, geometry: Some(Ec3Geometry::I { h, b, tw, tf, r: 0.0 }), ..ipe300_s275()
    };
    let vpl = hw * tw * fy / 3f64.sqrt() / g0;
    let checks = |moment_limit, n: f64, v: f64| {
        let force = Ec3DesignForces { element_id: 1, n_ed: Some(n), my_ed: Some(1e3), mz_ed: Some(1e3), v_ed: Some(v * vpl) };
        let input = Ec3TracedInput { input: Ec3CheckInput { members: vec![deep(moment_limit)], forces: vec![force] }, trace: true };
        check_ec3_members_traced(&input).remove(0).checks.expect("traced")
    };
    let capped = Some(MomentLimit { y: Some(limit), z: Some(1.2 * wel) });
    let md = |w: f64| w * fy / g0 / 1e3;
    let near = |a: f64, b: f64| assert!((a / b - 1.0).abs() < 1e-9, "{a} against {b}");
    for v in [0.0, 0.6, 0.8, 0.99] {
        let rho = if v > 0.5 { (2.0 * v - 1.0_f64).powi(2) } else { 0.0 };
        let left = wpl - rho * (hw * tw).powi(2) / (4.0 * tw);
        near(checks(None, 0.0, v).flexure_y.capacity, md(left));
        near(checks(capped, 0.0, v).flexure_y.capacity, md(left.min(limit)));
    }
    let free = checks(None, -1e3, 0.0);
    let held = checks(capped, -1e3, 0.0);
    near(held.flexure_z.expect("weak axis").capacity, md(1.2 * wel));
    near(free.flexure_z.expect("weak axis").capacity, md(2.0 * wel));
    assert!(held.section.expect("9.3.1").ratio > free.section.expect("9.3.1").ratio);
    assert!(held.interaction.expect("9.3.2").ratio > free.interaction.expect("9.3.2").ratio);
}
