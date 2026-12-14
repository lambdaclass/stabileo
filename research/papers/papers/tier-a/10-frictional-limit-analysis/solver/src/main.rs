mod benchmarks;
mod exact;
mod geometry;
mod lp;
mod rlt;

use std::fs;
use std::path::Path;

use crate::benchmarks::{
    buttressed_pier, ferris_tin_loi_wall_4x2, flat_arch_3block, portal_frame_5block,
    rock_slope_wedge, semicircular_arch, wall_5block,
};
use crate::exact::{export_cert_json, project_tree_to_exact_rat};
use crate::geometry::{rat, rat_to_f64, AssemblySpec};
use crate::lp::JointLoadClass;
use crate::rlt::run_full_analysis;

fn count_unloadable(classes: &[JointLoadClass]) -> (usize, usize) {
    let mut sing = 0;
    let mut non_sing = 0;
    for c in classes {
        match c {
            JointLoadClass::UnloadableSingleton(_) => sing += 1,
            JointLoadClass::UnloadableNonSingleton { .. } => non_sing += 1,
            JointLoadClass::StrictlyLoaded(_) => {}
        }
    }
    (sing, non_sing)
}

fn run_suite(export_dir: Option<&Path>) -> Result<(), String> {
    let suite: Vec<(AssemblySpec, bool)> = vec![
        // 1. Canonical 2-block buttressed pier sweep (including 1/sqrt(2) jump and mu=1.2 regression!)
        (buttressed_pier(rat(2, 5), "0.40"), true),
        (buttressed_pier(rat(3, 5), "0.60"), true),
        (buttressed_pier(rat(7, 10), "0.70"), true),
        (buttressed_pier(rat(18, 25), "0.72"), true),
        (buttressed_pier(rat(3, 4), "0.75"), true),
        (buttressed_pier(rat(4, 5), "0.80"), true),
        (buttressed_pier(rat(9, 10), "0.90"), true),
        (buttressed_pier(rat(1, 1), "1.00"), true),
        (buttressed_pier(rat(6, 5), "1.20"), true),
        // 2. Named masonry walls (Gilbert-Casapulla-Ahmed 2006 / Ferris-Tin-Loi 2001)
        (wall_5block(rat(13, 20), "0.65"), true),
        (wall_5block(rat(4, 5), "0.80"), true),
        (ferris_tin_loi_wall_4x2(rat(13, 20), "0.65"), true),
        // 3. Arches & Portal Frame
        (flat_arch_3block(rat(1, 2), "0.50"), true),
        (portal_frame_5block(rat(3, 5), "0.60"), true),
        (semicircular_arch(8, rat(1, 4), rat(7, 20), "0.35"), true),
        (semicircular_arch(8, rat(1, 5), rat(2, 5), "0.40"), true),
        (semicircular_arch(12, rat(1, 4), rat(7, 20), "0.35"), true),
        // 4. Geotechnical Rock Slope Wedge
        (rock_slope_wedge(rat(1, 2), "0.50"), true),
        (rock_slope_wedge(rat(3, 5), "0.60"), true),
    ];

    if let Some(dir) = export_dir {
        fs::create_dir_all(dir).map_err(|e| format!("mkdir failed: {}", e))?;
    }

    println!(
        "{:<28} | {:>4} | {:>4} | {:>7} | {:>7} | {:>8} | {:>8} | {:>6} | {:>8} | {:>8} | {:>7} | {:>6} | {:>7}",
        "Benchmark",
        "nb",
        "nj",
        "Radenk",
        "Casap",
        "RLT_L1",
        "Split_L",
        "Leaves",
        "Gilbert",
        "U_feas",
        "Assoc",
        "Unld",
        "ms"
    );
    println!("{}", "-".repeat(138));

    let mut exported_count = 0usize;
    let mut cert_failures = 0usize;

    for (asm, do_export) in &suite {
        let rep = run_full_analysis(asm, 16, 1e-4)?;
        let (sing, non_sing) = count_unloadable(&rep.diag.joint_classes);
        let gil_str = rep
            .gilbert_witness
            .as_ref()
            .map(|w| format!("{:.4}", w.lam))
            .unwrap_or_else(|| "   -".to_string());
        let u_str = rep
            .best_witness
            .as_ref()
            .map(|w| format!("{:.4}", w.lam))
            .unwrap_or_else(|| "   -".to_string());
        let split_l = rep.sign_split_tree.bound();
        println!(
            "{:<28} | {:>4} | {:>4} | {:>7.4} | {:>7.4} | {:>8.5} | {:>8.5} | {:>6} | {:>8} | {:>8} | {:>7.4} | {:>2}/{:<3} | {:>7.1}",
            rep.name,
            rep.nb,
            rep.nj,
            rep.diag.lam_radenkovic,
            rep.diag.lam_casapulla,
            rep.rlt_root.lower_bound,
            split_l,
            rep.sign_split_tree.leaf_count(),
            gil_str,
            u_str,
            rep.diag.lam_assoc,
            non_sing,
            sing,
            rep.total_ms,
        );

        // Verify mu=1.2 regression explicitly!
        if rep.name == "pier_mu_1.20" {
            assert!(
                rep.rlt_root.lower_bound.is_finite() && (rep.rlt_root.lower_bound - 7.0).abs() < 1e-4,
                "pier_mu_1.20 regression failed: got {}",
                rep.rlt_root.lower_bound
            );
        }

        // Export exact rational certificate for Lean 4 `certcheck`!
        // Note: if root RLT already equals `sign_split_tree.bound()` within `1e-5` (splitting only
        // refined the primal upper witness), export the single-leaf root certificate directly!
        if *do_export {
            if let Some(dir) = export_dir {
                let cert_tree_src = if (split_l - rep.rlt_root.lower_bound).abs() < 1e-5 {
                    crate::rlt::RltTree::Leaf(rep.rlt_root.clone())
                } else {
                    rep.sign_split_tree.clone()
                };
                match project_tree_to_exact_rat(asm, &cert_tree_src) {
                    Ok(exact_tree) => {
                        let b_rat = exact_tree.bound();
                        let json = export_cert_json(asm, &rep.name, &exact_tree);
                        let path = dir.join(format!("{}.json", rep.name));
                        fs::write(&path, serde_json::to_string(&json).unwrap())
                            .map_err(|e| format!("write cert failed: {}", e))?;
                        exported_count += 1;
                        eprintln!(
                            "  [CERT] {} -> exact Q bound = {:.6} ({}/{})",
                            rep.name,
                            rat_to_f64(&b_rat),
                            b_rat.numer(),
                            b_rat.denom()
                        );
                    }
                    Err(e) => {
                        cert_failures += 1;
                        eprintln!("  [CERT-WARN] {}: {}", rep.name, e);
                    }
                }
            }
        }
    }

    if export_dir.is_some() {
        eprintln!(
            "\nExported {} exact rational JSON certificates ({} warnings).",
            exported_count, cert_failures
        );
    }
    Ok(())
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let export_dir = if args.len() >= 3 && args[1] == "--export-certs" {
        Some(Path::new(&args[2]))
    } else {
        None
    };
    if let Err(e) = run_suite(export_dir) {
        eprintln!("ERROR: {}", e);
        std::process::exit(1);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_pier_mu_1_20_no_nan_regression() {
        let asm = buttressed_pier(rat(6, 5), "1.20");
        let rep = run_full_analysis(&asm, 8, 1e-4).unwrap();
        assert!(rep.rlt_root.lower_bound.is_finite());
        assert!((rep.rlt_root.lower_bound - 7.0).abs() < 1e-4);
        assert!((rep.diag.lam_assoc - 7.0).abs() < 1e-4);
        let wit = rep.best_witness.expect("must have witness");
        assert!((wit.lam - 7.0).abs() < 1e-4);
        assert!(wit.is_valid(1e-6));
    }

    #[test]
    fn test_pier_discontinuity_and_single_split_repair() {
        // Below 1/sqrt(2): mu = 0.70 -> exact 61/19 = 3.210526
        let p70 = buttressed_pier(rat(7, 10), "0.70");
        let r70 = run_full_analysis(&p70, 8, 1e-4).unwrap();
        assert!((r70.rlt_root.lower_bound - 61.0 / 19.0).abs() < 1e-4);
        assert_eq!(r70.sign_split_tree.leaf_count(), 1);

        // Above 1/sqrt(2): mu = 0.80 -> root drops to 1553/467 = 3.32548, single split closes to exact 4.0!
        let p80 = buttressed_pier(rat(4, 5), "0.80");
        let r80 = run_full_analysis(&p80, 8, 1e-4).unwrap();
        assert!((r80.rlt_root.lower_bound - 1553.0 / 467.0).abs() < 1e-4);
        assert!((r80.sign_split_tree.bound() - 4.0).abs() < 1e-4);
        assert_eq!(r80.sign_split_tree.leaf_count(), 2);

        // Exact rational cert projection succeeds!
        let cert = project_tree_to_exact_rat(&p80, &r80.sign_split_tree).unwrap();
        assert!((rat_to_f64(&cert.bound()) - 4.0).abs() < 1e-4);
    }

    #[test]
    fn test_virtual_power_all_benchmarks() {
        let all = vec![
            buttressed_pier(rat(3, 5), "0.60"),
            wall_5block(rat(1, 2), "0.50"),
            ferris_tin_loi_wall_4x2(rat(13, 20), "0.65"),
            flat_arch_3block(rat(1, 2), "0.50"),
            portal_frame_5block(rat(3, 5), "0.60"),
            semicircular_arch(8, rat(1, 5), rat(2, 5), "0.40"),
            semicircular_arch(12, rat(1, 5), rat(2, 5), "0.40"),
            rock_slope_wedge(rat(1, 2), "0.50"),
        ];
        for asm in all {
            asm.audit_virtual_power().unwrap();
        }
    }
}
