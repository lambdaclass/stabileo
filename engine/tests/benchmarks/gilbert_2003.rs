use super::michell_1904::{ground_columns, interior_point_with, optimise_over, strain, three_point, Problem};
use serde_json::{json, Value};

pub struct Added { pub volume: f64, pub active: Vec<usize>, pub rounds: usize, pub seconds: f64 }

/// Gilbert and Tyas's member adding: start from the bars no longer than `start`, solve, add the
/// potential bars whose virtual strain (from the dual) exceeds 1 + `tol`, at most `cap` of the worst,
/// and repeat until none does; the linear programs by the interior point on the engine's sparse
/// Cholesky.
pub fn member_adding(p: &Problem, start: f64, cap: usize, tol: f64) -> Option<Added> {
    let t = std::time::Instant::now();
    let mut active: Vec<usize> = (0..p.g.bars.len()).filter(|&i| p.g.bars[i].2 <= start + 1e-9).collect();
    for round in 1..200 {
        let (x, y, _) = interior_point_with(&ground_columns(&p.g, &p.r, &active), &p.r.rhs, true)?;
        let mut on = vec![false; p.g.bars.len()];
        for &i in &active { on[i] = true; }
        let mut worst: Vec<(f64, usize)> = (0..p.g.bars.len()).filter(|&i| !on[i]).map(|i| (strain(&p.g, &p.r, &y, p.g.bars[i]), i)).filter(|&(s, _)| s > 1.0 + tol).collect();
        if worst.is_empty() { return Some(Added { volume: x.iter().sum(), active, rounds: round, seconds: t.elapsed().as_secs_f64() }); }
        worst.sort_by(|a, b| b.0.total_cmp(&a.0));
        active.extend(worst.iter().take(cap).map(|&(_, i)| i));
    }
    None
}

/// The same member adding with every linear program on the engine's own simplex.
pub fn member_adding_simplex(p: &Problem, start: f64, cap: usize, tol: f64) -> Option<(f64, usize)> {
    let mut active: Vec<usize> = (0..p.g.bars.len()).filter(|&i| p.g.bars[i].2 <= start + 1e-9).collect();
    for _ in 1..200 {
        let d = optimise_over(&p.g, &p.r, &active)?;
        let mut on = vec![false; p.g.bars.len()];
        for &i in &active { on[i] = true; }
        let mut worst: Vec<(f64, usize)> = (0..p.g.bars.len()).filter(|&i| !on[i]).map(|i| (strain(&p.g, &p.r, &d.dual, p.g.bars[i]), i)).filter(|&(s, _)| s > 1.0 + tol).collect();
        if worst.is_empty() { return Some((d.volume, active.len())); }
        worst.sort_by(|a, b| b.0.total_cmp(&a.0));
        active.extend(worst.iter().take(cap).map(|&(_, i)| i));
    }
    None
}

fn case() -> Value {
    serde_json::from_str(include_str!("gilbert_2003.json")).unwrap()
}

#[test]
fn gilbert_member_adding() {
    let case = case();
    let mut checks = vec![];
    let mut check = |id: &str, metric: &str, observed: f64, tolerance: f64| {
        assert!(observed.is_finite() && observed <= tolerance, "{id}: {observed:e} > {tolerance:e}");
        checks.push(json!({"id": id, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": true}));
    };
    let tol = case["strainTolerance"].as_f64().unwrap();
    let reference: Value = serde_json::from_str(include_str!("../../../research/benchmarks/gilbert-2003/reference-results/ground_structures.json")).unwrap();
    let mut wrong_size = 0.0;
    let exact = 1.0 + std::f64::consts::FRAC_PI_2;
    let mut runs = vec![];
    let (mut gap_full, mut worst_strain) = (0.0f64, 0.0f64);
    let mut volumes = vec![];
    let compare: Vec<f64> = case["compareWithFull"].as_array().unwrap().iter().map(|v| v.as_f64().unwrap()).collect();
    for div in case["divisions"].as_array().unwrap().iter().map(|v| v.as_f64().unwrap()) {
        let p = three_point(1.0 / div);
        if reference["potentialBars"][format!("{}", div as usize)].as_u64() != Some(p.g.bars.len() as u64) { wrong_size += 1.0; }
        let a = member_adding(&p, std::f64::consts::SQRT_2 / div + 1e-9, p.g.nodes.len(), tol).expect("member adding");
        let (x, y, _) = interior_point_with(&ground_columns(&p.g, &p.r, &a.active), &p.r.rhs, true).unwrap();
        let s = p.g.bars.iter().map(|&b| strain(&p.g, &p.r, &y, b)).fold(0.0f64, f64::max);
        worst_strain = worst_strain.max(s - 1.0);
        let _ = x;
        let mut full = Value::Null;
        if compare.contains(&div) {
            let all: Vec<usize> = (0..p.g.bars.len()).collect();
            let (xf, _, _) = interior_point_with(&ground_columns(&p.g, &p.r, &all), &p.r.rhs, false).unwrap();
            let vf: f64 = xf.iter().sum();
            gap_full = gap_full.max((a.volume - vf).abs() / vf);
            full = json!({"volume": vf});
        }
        println!("1/{div}: potential {} active {} rounds {} volume {:.6} in {:.1} s", p.g.bars.len(), a.active.len(), a.rounds, a.volume, a.seconds);
        volumes.push(a.volume);
        runs.push(json!({"divisionsPerUnit": div, "potentialBars": p.g.bars.len(), "activeBars": a.active.len(), "rounds": a.rounds, "volume": a.volume, "full": full}));
    }
    check("ground-structures", "grids whose number of potential bars differs from reference.py's count by primitive offsets", wrong_size, 0.0);
    check("same-optimum", "grids of 1/8 and 1/12: relative difference between member adding and the full ground structure", gap_full, 1e-7);
    check("certificate", "every grid: largest virtual strain over 1 on any potential bar at the end (the dual certifies the full ground structure's optimum)", worst_strain.max(0.0), tol);
    let last = runs.last().unwrap();
    let fraction = last["activeBars"].as_f64().unwrap() / last["potentialBars"].as_f64().unwrap();
    check("fraction", "grid of 1/32 (5.4 million potential bars): share of them the final linear program holds", fraction, 0.02);
    let rising = volumes.windows(2).filter(|w| w[1] > w[0] * (1.0 + 1e-9)).count() as f64;
    check("monotone", "grids from 1/8 to 1/32: refinements whose least volume rises", rising, 0.0);
    check("michell", "grid of 1/32: relative excess over Michell's (1 + pi/2) P a / sigma", volumes.last().unwrap() / exact - 1.0, 5e-3);

    let p = three_point(1.0 / 3.0);
    let (vs, n_active) = member_adding_simplex(&p, std::f64::consts::SQRT_2 / 3.0 + 1e-9, 50, 1e-6).expect("member adding on the engine simplex");
    let all: Vec<usize> = (0..p.g.bars.len()).collect();
    let full3 = optimise_over(&p.g, &p.r, &all).unwrap().volume;
    check("engine-simplex", "grid of 1/3: member adding on the engine's own simplex against its full ground structure (relative)", (vs - full3).abs() / full3, 1e-9);
    let p4 = three_point(0.25);
    let simplex4 = member_adding_simplex(&p4, std::f64::consts::SQRT_2 / 4.0 + 1e-9, 50, 1e-6).is_some();
    println!("engine simplex, member adding at 1/4: {}", if simplex4 { "solved" } else { "no answer" });

    if let Ok(path) = std::env::var("GILBERT_2003_VALIDATION_OUT") {
        let mut evidence: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        evidence["checks"] = Value::Array(checks);
        evidence["observations"] = json!({"exact": exact, "runs": runs, "engineSimplex": {"divisions3": {"volume": vs, "activeBars": n_active, "potentialBars": p.g.bars.len()}, "divisions4Solved": simplex4}});
        std::fs::write(path, serde_json::to_string_pretty(&evidence).unwrap() + "\n").unwrap();
    }
}
