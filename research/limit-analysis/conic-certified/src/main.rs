use conic_certified::benchmarks::*;
use conic_certified::conic::*;
use conic_certified::exact::*;
use std::fs;
use std::path::Path;

fn run_case(out_dir: &Path, slug: &str, prob: &ConicProblem) -> Result<CertifiedSolution, String> {
    let sol = solve_and_certify(prob)?;
    let lo = q_to_f64(&sol.obj_lo);
    let up = q_to_f64(&sol.obj_up);
    let rel_gap = if up.abs() > 1e-12 {
        (up - lo) / up.abs()
    } else {
        (up - lo).abs()
    };
    println!(
        "{:<34} | nv={:<3} eq={:<3} cones={:<3} | f64={:>10.6} | cert=[{:>10.6}, {:>10.6}] | gap={:.2e} | clar={:>5.2}ms cert={:>6.2}ms | δ=({:.0e},{:.0e})",
        slug,
        prob.nv,
        prob.rows.len(),
        prob.cones.len(),
        sol.opt_f64,
        lo,
        up,
        rel_gap,
        sol.clarabel_ms,
        sol.certify_ms,
        sol.primal_margin_used,
        sol.dual_margin_used
    );
    let json = export_bundle_json(prob, &sol)?;
    fs::write(out_dir.join(format!("{slug}.json")), &json)
        .map_err(|e| format!("write {slug}.json: {e}"))?;
    Ok(sol)
}

fn write_tampered_cases(out_dir: &Path, slug: &str, prob: &ConicProblem, sol: &CertifiedSolution) -> Result<(), String> {
    let mut bad_lo = sol.clone();
    bad_lo.obj_lo = &sol.obj_lo + qf(1, 1000);
    fs::write(
        out_dir.join(format!("{slug}.tampered-lo.json")),
        export_bundle_json(prob, &bad_lo)?,
    )
    .map_err(|e| e.to_string())?;

    let mut bad_up = sol.clone();
    bad_up.obj_up = &sol.obj_up - qf(1, 1000);
    fs::write(
        out_dir.join(format!("{slug}.tampered-up.json")),
        export_bundle_json(prob, &bad_up)?,
    )
    .map_err(|e| e.to_string())?;

    Ok(())
}

fn main() -> Result<(), String> {
    let out_dir = Path::new("bundles");
    fs::create_dir_all(out_dir).map_err(|e| format!("mkdir bundles: {e}"))?;

    println!("=== Certified Conic Structural Mechanics Suite (Clarabel SOCP -> Exact Rational -> Lean 4 certcheck) ===");

    // 1. 2D Portal Frame Collapse: Bending-only vs Coupled N-M Parabolic
    let p2d_bend = portal_2d_collapse(4, 6, 1, 2, 0, qi(10), None, "portal-2d-bending-only");
    let s_p2d_bend = run_case(out_dir, "01-portal-2d-bending-only", &p2d_bend)?;
    write_tampered_cases(out_dir, "01-portal-2d-bending-only", &p2d_bend, &s_p2d_bend)?;

    let p2d_nm_light = portal_2d_collapse(4, 6, 1, 2, 0, qi(10), Some(qi(40)), "portal-2d-nm-light-axial");
    run_case(out_dir, "02-portal-2d-nm-light-axial", &p2d_nm_light)?;

    let p2d_nm_heavy = portal_2d_collapse(4, 6, 1, 2, 10, qi(10), Some(qi(100)), "portal-2d-nm-heavy-column-gravity");
    let s_p2d_heavy = run_case(out_dir, "03-portal-2d-nm-heavy-gravity", &p2d_nm_heavy)?;
    let p2d_bend_heavy = portal_2d_collapse(4, 6, 1, 2, 10, qi(10), None, "portal-2d-bending-ignores-gravity");
    let s_p2d_bend_heavy = run_case(out_dir, "03b-portal-2d-bend-ignores-axial", &p2d_bend_heavy)?;

    let overest_2d = (q_to_f64(&s_p2d_bend_heavy.obj_lo) / q_to_f64(&s_p2d_heavy.obj_up) - 1.0) * 100.0;
    println!(
        "  -> FINDING (2D Portal): Bending-only ignores column gravity (λ={:.4}) vs coupled N-M (λ={:.4}) -> {:.1}% UNCONSERVATIVE OVERESTIMATE",
        q_to_f64(&s_p2d_bend_heavy.obj_lo),
        q_to_f64(&s_p2d_heavy.obj_up),
        overest_2d
    );

    // 2. 3D Space Portal: Bending-only Biaxial Ellipse vs Coupled 3D N-My-Mz Ellipsoid
    let p3d_bend = space_portal_3d_collapse(4, 6, 5, 1, 1, 12, qi(10), qi(8), None, "space-portal-3d-bending-only");
    let s_p3d_bend = run_case(out_dir, "04-space-portal-3d-bending-only", &p3d_bend)?;

    let p3d_nm = space_portal_3d_collapse(4, 6, 5, 1, 1, 12, qi(10), qi(8), Some(qi(100)), "space-portal-3d-coupled-nmymz");
    let s_p3d_nm = run_case(out_dir, "05-space-portal-3d-coupled-nmymz", &p3d_nm)?;
    write_tampered_cases(out_dir, "05-space-portal-3d-coupled-nmymz", &p3d_nm, &s_p3d_nm)?;

    let overest_3d = (q_to_f64(&s_p3d_bend.obj_lo) / q_to_f64(&s_p3d_nm.obj_up) - 1.0) * 100.0;
    println!(
        "  -> FINDING (3D Space Portal): Bending-only (λ={:.4}) vs coupled N-My-Mz (λ={:.4}) -> {:.1}% UNCONSERVATIVE OVERESTIMATE",
        q_to_f64(&s_p3d_bend.obj_lo),
        q_to_f64(&s_p3d_nm.obj_up),
        overest_3d
    );

    // 3. Cyclic / Reversing-Load Shakedown (Melan-Koiter) vs Static Collapse
    let sd_bend = portal_2d_shakedown(4, 6, 1, 2, 0, qi(10), None, "portal-2d-shakedown-bending");
    let s_sd_bend = run_case(out_dir, "06-portal-2d-shakedown-bending", &sd_bend)?;

    let sd_nm = portal_2d_shakedown(4, 6, 1, 2, 10, qi(10), Some(qi(100)), "portal-2d-shakedown-coupled-nm");
    let s_sd_nm = run_case(out_dir, "07-portal-2d-shakedown-nm", &sd_nm)?;
    write_tampered_cases(out_dir, "07-portal-2d-shakedown-nm", &sd_nm, &s_sd_nm)?;

    let sd_drop = (1.0 - q_to_f64(&s_sd_bend.obj_up) / q_to_f64(&s_p2d_bend.obj_lo)) * 100.0;
    let sd_nm_drop = (1.0 - q_to_f64(&s_sd_nm.obj_up) / q_to_f64(&s_p2d_heavy.obj_lo)) * 100.0;
    println!(
        "  -> FINDING (Shakedown): Reversing sway reduces capacity from static λ_c={:.4} to λ_sd={:.4} (-{:.1}% bending); coupled N-M: {:.4} -> {:.4} (-{:.1}%)",
        q_to_f64(&s_p2d_bend.obj_lo),
        q_to_f64(&s_sd_bend.obj_up),
        sd_drop,
        q_to_f64(&s_p2d_heavy.obj_lo),
        q_to_f64(&s_sd_nm.obj_up),
        sd_nm_drop
    );

    // 4. 2D Reinforced Concrete Deep Beam: Continuum-Exact Stress Field & Minimum-Rebar Design
    let (rc_prob, tx_vars, ty_vars) = rc_deep_beam_min_rebar(
        4,
        4,
        qi(6),          // p = 6 MPa over [0, 0.5] => P_half = 3.0 MN/m
        qf(195, 10),    // uncertain concrete strength fc ∈ [19.5, 20.5] MPa!
        qf(205, 10),
        "rc-deep-beam-min-rebar-uncertain-fc",
    );
    let s_rc = run_case(out_dir, "08-rc-deep-beam-min-rebar", &rc_prob)?;
    write_tampered_cases(out_dir, "08-rc-deep-beam-min-rebar", &rc_prob, &s_rc)?;

    let steel_vol_upper = -q_to_f64(&s_rc.obj_lo);
    let steel_vol_lower = -q_to_f64(&s_rc.obj_up);
    let mut bot_row_tx = 0.0;
    let mut total_tx = 0.0;
    let mut total_ty = 0.0;
    let tri_area = 4.0 / 64.0;
    for (idx, (&rx, &ry)) in tx_vars.iter().zip(ty_vars.iter()).enumerate() {
        let cell = idx / 4;
        let iy = cell / 4;
        let vx = q_to_f64(&s_rc.z[rx]) * tri_area;
        let vy = q_to_f64(&s_rc.z[ry]) * tri_area;
        total_tx += vx;
        total_ty += vy;
        if iy == 0 {
            bot_row_tx += vx;
        }
    }
    println!(
        "  -> FINDING (2D RC Deep Beam, fc ∈ [19.5, 20.5] MPa): Certified min steel force-volume ∈ [{:.4}, {:.4}] MN·m/m (horizontal {:.4}, vertical {:.4}, bottom-row share {:.1}%)",
        steel_vol_lower,
        steel_vol_upper,
        total_tx,
        total_ty,
        100.0 * bot_row_tx / (total_tx + total_ty)
    );

    // 4b. Slenderer RC beam (6x3 half-span = 3.0m x 1.5m, L/H = 4) comparing moderate load (p=4 MPa)
    // vs high load (p=7.5 MPa) where concrete crushing (fc ∈ [19.5, 20.5] MPa) deepens the compression
    // block and triggers vertical stirrups + nonlinear steel growth!
    let (rc_slender_lo, _, _) = rc_deep_beam_min_rebar(
        6,
        3,
        qi(4),
        qf(195, 10),
        qf(205, 10),
        "rc-beam-6x3-p4",
    );
    let s_rc_sl_lo = run_case(out_dir, "08b-rc-beam-6x3-p4", &rc_slender_lo)?;

    let (rc_hi_prob, tx_hi, ty_hi) = rc_deep_beam_min_rebar(
        6,
        3,
        qf(19, 2), // p = 9.5 MPa (2.375x): top chord hits fc ∈ [19.5, 20.5] MPa!
        qf(195, 10),
        qf(205, 10),
        "rc-beam-6x3-p9.5-crushing-active",
    );
    let s_rc_hi = run_case(out_dir, "08c-rc-beam-6x3-crushing-active", &rc_hi_prob)?;
    let tri_area_sq = 1.0 / 16.0;
    let mut hi_tx = 0.0;
    let mut hi_ty = 0.0;
    for (&rx, &ry) in tx_hi.iter().zip(ty_hi.iter()) {
        hi_tx += q_to_f64(&s_rc_hi.z[rx]) * tri_area_sq;
        hi_ty += q_to_f64(&s_rc_hi.z[ry]) * tri_area_sq;
    }
    let linear_pred = (9.5 / 4.0) * (-q_to_f64(&s_rc_sl_lo.obj_lo));
    println!(
        "  -> FINDING (RC Beam 6x3, p=9.5 MPa, fc ∈ [19.5, 20.5] MPa): Certified min steel ∈ [{:.4}, {:.4}] MN·m/m (horiz {:.4}, vert {:.4} ({:.1}% stirrups); linear scaling = {:.4}, +{:.1}% extra steel from concrete crushing & lever-arm loss!)",
        -q_to_f64(&s_rc_hi.obj_up),
        -q_to_f64(&s_rc_hi.obj_lo),
        hi_tx,
        hi_ty,
        100.0 * hi_ty / (hi_tx + hi_ty),
        linear_pred,
        ((-q_to_f64(&s_rc_hi.obj_lo)) / linear_pred - 1.0) * 100.0,
    );

    // 5. Semicircular Masonry Arch: Heyman vs Finite Crushing vs Coulomb Friction
    let arch_heyman = masonry_arch_collapse(12, 5.0, qi(1), qi(10), qi(10), 2, None, qi(10), "masonry-arch-heyman");
    let s_arch_h = run_case(out_dir, "09-masonry-arch-heyman", &arch_heyman)?;

    let arch_crush = masonry_arch_collapse(12, 5.0, qi(1), qi(10), qi(10), 2, Some(qi(250)), qi(10), "masonry-arch-finite-crushing");
    let s_arch_c = run_case(out_dir, "10-masonry-arch-crushing", &arch_crush)?;

    let arch_slide = masonry_arch_collapse(12, 5.0, qi(1), qi(10), qi(10), 2, Some(qi(250)), qf(35, 100), "masonry-arch-coulomb-sliding");
    let s_arch_s = run_case(out_dir, "11-masonry-arch-sliding", &arch_slide)?;
    write_tampered_cases(out_dir, "11-masonry-arch-sliding", &arch_slide, &s_arch_s)?;

    println!(
        "  -> FINDING (Masonry Arch): Heyman λ={:.4} -> Finite crushing (Nu=250) λ={:.4} -> Coulomb friction (μ=0.35) λ={:.4}",
        q_to_f64(&s_arch_h.obj_lo),
        q_to_f64(&s_arch_c.obj_lo),
        q_to_f64(&s_arch_s.obj_lo),
    );

    // 6. Building-Scale 3D Multi-Story Frame Scaling (84 -> 240 -> 520 members) & Fine 2D RC Mesh (128 -> 200 triangles)
    println!("\n=== Building-Scale & Fine-Mesh Scaling (Sparse Markowitz Rational Certification) ===");

    let bldg_4 = building_3d_collapse(2, 2, 4, 6, 5, 4, 1, 5, qi(120), Some(qi(1800)), qi(80), Some(qi(1200)), "bldg-3d-2x2x4-84m-nmymz");
    run_case(out_dir, "12-bldg-3d-2x2x4-84m-nmymz", &bldg_4)?;

    let bldg_6_bend = building_3d_collapse(3, 3, 6, 6, 5, 4, 1, 5, qi(180), None, qi(100), None, "bldg-3d-3x3x6-240m-bending");
    let s_b6_bend = run_case(out_dir, "13-bldg-3d-3x3x6-240m-bend", &bldg_6_bend)?;
    let bldg_6_nm = building_3d_collapse(3, 3, 6, 6, 5, 4, 1, 5, qi(180), Some(qi(2400)), qi(100), Some(qi(1500)), "bldg-3d-3x3x6-240m-nmymz");
    let s_b6_nm = run_case(out_dir, "14-bldg-3d-3x3x6-240m-nmymz", &bldg_6_nm)?;
    println!(
        "  -> FINDING (6-story 240-member 3D Building): Bending-only λ={:.4} vs coupled N-My-Mz λ={:.4} -> {:.1}% UNCONSERVATIVE OVERESTIMATE",
        q_to_f64(&s_b6_bend.obj_lo),
        q_to_f64(&s_b6_nm.obj_up),
        (q_to_f64(&s_b6_bend.obj_lo) / q_to_f64(&s_b6_nm.obj_up) - 1.0) * 100.0
    );

    let bldg_8_bend = building_3d_collapse(4, 4, 8, 6, 5, 4, 1, 15, qi(260), None, qi(120), None, "bldg-3d-4x4x8-520m-bending");
    let s_b8_bend = run_case(out_dir, "15-bldg-3d-4x4x8-520m-bend", &bldg_8_bend)?;
    let bldg_8_nm = building_3d_collapse(4, 4, 8, 6, 5, 4, 1, 15, qi(260), Some(qi(3200)), qi(120), Some(qi(1800)), "bldg-3d-4x4x8-520m-nmymz");
    let s_b8_nm = run_case(out_dir, "16-bldg-3d-4x4x8-520m-nmymz", &bldg_8_nm)?;
    write_tampered_cases(out_dir, "16-bldg-3d-4x4x8-520m-nmymz", &bldg_8_nm, &s_b8_nm)?;
    println!(
        "  -> FINDING (8-story 520-member 3D Building, realistic gravity): Bending-only λ={:.4} vs coupled N-My-Mz λ={:.4} -> {:.1}% UNCONSERVATIVE OVERESTIMATE",
        q_to_f64(&s_b8_bend.obj_lo),
        q_to_f64(&s_b8_nm.obj_up),
        (q_to_f64(&s_b8_bend.obj_lo) / q_to_f64(&s_b8_nm.obj_up) - 1.0) * 100.0
    );

    let bldg_10_nm = building_3d_collapse(5, 5, 10, 6, 5, 4, 1, 12, qi(320), Some(qi(4500)), qi(140), Some(qi(2200)), "bldg-3d-5x5x10-960m-nmymz");
    run_case(out_dir, "18-bldg-3d-5x5x10-960m-nmymz", &bldg_10_nm)?;

    let (rc_8x4, _, _) = rc_deep_beam_min_rebar(8, 4, qi(6), qf(195, 10), qf(205, 10), "rc-deep-beam-8x4-128tri");
    run_case(out_dir, "17-rc-deep-beam-8x4-128tri", &rc_8x4)?;

    Ok(())
}
