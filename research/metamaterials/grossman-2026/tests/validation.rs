//! Every claim of the README as a named check with a stated tolerance. Part A: independent checks
//! (exact lattice results, energy, symmetry, the production engine). Part B: the paper's
//! published values (reference-results/). The checks are written to target/VALIDATION.json,
//! which must equal the committed VALIDATION.json.

use std::f64::consts::PI;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use springs_grossman_2026::engine_model;
use springs_grossman_2026::experiment::{run_periodic, run_strip, NetworkSpec, PeriodicSpec, StripSpec};
use springs_grossman_2026::lattice::LatticeKind;
use springs_grossman_2026::moduli;
use springs_grossman_2026::network::{Network, SpringLaw};
use springs_grossman_2026::paper;
use springs_grossman_2026::solve;

fn dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
struct Check {
    #[serde(default)]
    id: String,
    category: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    source: Option<String>,
    name: String,
    metric: String,
    tolerance: f64,
    observed: f64,
    passed: bool,
}

#[derive(Default)]
struct Checks(Vec<Check>, Vec<serde_json::Value>);

impl Checks {
    fn at_most(&mut self, name: &str, metric: &str, observed: f64, tolerance: f64) {
        assert!(observed.is_finite() && tolerance.is_finite() && observed >= 0.0 && tolerance >= 0.0);
        self.0.push(Check { id: String::new(), category: "independent".into(), source: None, name: name.into(), metric: metric.into(), tolerance, observed, passed: observed <= tolerance });
    }

    fn paper_value(&mut self, id: &str, name: &str, source: &str, reference: f64, computed: f64, tolerance: f64) {
        assert!(reference.is_finite() && computed.is_finite());
        let observed = (computed - reference).abs();
        self.1.push(serde_json::json!({ "id": id, "name": name, "source": source, "unit": "", "reference": reference, "computed": computed, "metric": "absolute difference", "observed": observed, "tolerance": tolerance, "passed": observed <= tolerance }));
    }

    fn paper_curve(&mut self, id: &str, name: &str, source: &str, samples: Vec<Vec<f64>>, metric: &str, observed: f64, tolerance: f64) {
        let points = samples.len();
        assert!(observed.is_finite() && points >= 2 && samples.iter().flatten().all(|x| x.is_finite()));
        let mut row = serde_json::json!({ "id": id, "name": name, "source": source, "unit": "", "points": points, "samples": samples, "metric": metric, "observed": observed, "tolerance": tolerance, "passed": observed <= tolerance });
        if id == "fig7" { row["orientation_unit"] = serde_json::json!("rad"); }
        assert!(consistent_curve(&row));
        self.1.push(row);
    }
}

fn fig9_mean_at(panel: &serde_json::Value, eta: f64) -> Option<f64> {
    let start = panel["mean_line"].as_array()?.first()?;
    let coordinate = start[0].as_f64()?;
    let precision = 1e-3 * 0.5;
    ((coordinate - eta).abs() <= precision).then(|| start[1].as_f64()).flatten()
}

#[test]
fn figure_nine_never_attributes_an_ordinate_to_an_unsampled_disorder() {
    let figures: serde_json::Value = serde_json::from_str(include_str!("../reference-results/paper_figures_vector.json")).unwrap();
    let precision: f64 = 0.5e-3;
    for sign in [-1., 1.] {
        for (x, expected) in [(precision, Some(1.)), (precision.next_up(), None)] {
            let panel = serde_json::json!({"mean_line": [[sign * x, 1.]]});
            assert_eq!(fig9_mean_at(&panel, 0.), expected);
        }
    }
    for key in ["B", "G"] {
        let panel = &figures["fig9"][key];
        assert_eq!(fig9_mean_at(panel, 0.), None);
        assert_eq!(fig9_mean_at(panel, 0.01), panel["mean_line"][0][1].as_f64());
        let shifted = serde_json::json!({"mean_line": [[0.012, panel["mean_line"][0][1]]]});
        assert_eq!(fig9_mean_at(&shifted, 0.01), None);
    }
}

fn spec(lattice: LatticeKind) -> NetworkSpec {
    NetworkSpec { lattice, eta: 0.0, keep: 1.0, seed: 0, spring_law: SpringLaw::Hookean, k: 1.0, prestress: 0.0 }
}

fn tri(phi: f64, psi: f64) -> LatticeKind {
    LatticeKind::Triangular { phi, psi }
}

fn periodic(s: NetworkSpec, n: usize) -> springs_grossman_2026::experiment::PeriodicResult {
    run_periodic(&PeriodicSpec { network: s, n1: n, n2: n, strain: [0.0; 3] }).unwrap()
}

fn max_diff(a: &[[f64; 3]; 3], b: &[[f64; 3]; 3]) -> f64 {
    finite_max(a.iter().flatten().zip(b.iter().flatten()).map(|(a, b)| (a - b).abs()))
}

fn finite_max(values: impl IntoIterator<Item = f64>) -> f64 {
    values.into_iter().fold(0.0, |m, v| {
        assert!(v.is_finite(), "non-finite validation value");
        if v > m { v } else { m }
    })
}

fn finite_min(a: f64, b: f64) -> f64 {
    assert!(a.is_finite() && b.is_finite());
    if a < b { a } else { b }
}

fn inside_error_bar(mean: f64, lo: f64, hi: f64) -> bool {
    assert!(mean.is_finite() && lo.is_finite() && hi.is_finite());
    mean >= lo - 0.003 && mean <= hi + 0.003
}

// Only computed observations receive a bounded cross-platform roundoff allowance.
// Labels, declared tolerances and pass/fail are exact: noise must never hide a failed check.
fn records_match(a: &[Check], b: &[Check]) -> bool {
    a.len() == b.len() && a.iter().zip(b).all(|(a, b)| {
        a.id == b.id && a.category == b.category && a.source == b.source && a.name == b.name && a.metric == b.metric
            && a.tolerance == b.tolerance && a.passed == b.passed
            && a.observed.is_finite() && b.observed.is_finite()
            && (a.observed - b.observed).abs() <= 1e-12 + 1e-8 * a.observed.abs().max(b.observed.abs())
    })
}

fn consistent_curve(row: &serde_json::Value) -> bool {
    let Some(samples) = row.get("samples") else {
        return !matches!(row["id"].as_str(), Some("eq9" | "fig7" | "honey-3" | "honey-6" | "fig5-periodic"));
    };
    let Some(samples) = samples.as_array() else { return false };
    if samples.len() < 2 || row["points"].as_u64() != Some(samples.len() as u64) { return false; }
    let mut worst = 0.0_f64;
    for sample in samples {
        let Some(values) = sample.as_array() else { return false };
        let Some(values) = values.iter().map(|v| v.as_f64()).collect::<Option<Vec<_>>>() else { return false };
        let distance = match (row["id"].as_str(), values.as_slice()) {
            (Some("fig5-periodic"), [_, lo, hi, y]) if lo <= hi => (lo - y).max(y - hi).max(0.0),
            (Some("fig7"), [_, reference, y]) if row["orientation_unit"] == "rad" => (reference - y).abs(),
            (Some("eq9" | "honey-3" | "honey-6"), [reference, y]) => (reference - y).abs(),
            _ => return false,
        };
        worst = worst.max(distance);
    }
    let (Some(tolerance), Some(observed)) = (row["tolerance"].as_f64(), row["observed"].as_f64()) else { return false };
    row["passed"].as_bool() == Some(worst <= tolerance)
        && observed == worst
}

fn rows_match(a: &serde_json::Value, b: &serde_json::Value) -> bool {
    use serde_json::Value;
    match (a, b) {
        (Value::Number(a), Value::Number(b)) => {
            let (a, b) = (a.as_f64().unwrap(), b.as_f64().unwrap());
            a.is_finite() && b.is_finite() && (a - b).abs() <= 1e-12 + 1e-8 * a.abs().max(b.abs())
        }
        (Value::Array(a), Value::Array(b)) => a.len() == b.len() && a.iter().zip(b).all(|(a, b)| rows_match(a, b)),
        (Value::Object(_), Value::Object(_)) if !consistent_curve(a) || !consistent_curve(b) => false,
        (Value::Object(a), Value::Object(b)) => a.len() == b.len() && a.iter().all(|(k, v)| b.get(k).is_some_and(|w| {
            match k.as_str() {
                "tolerance" | "points" | "reference" => v == w,
                "samples" => v.as_array().zip(w.as_array()).is_some_and(|(left, right)| {
                    left.len() == right.len() && left.iter().zip(right).all(|(l, r)| {
                        l.as_array().and_then(|s| s.split_last()).zip(r.as_array().and_then(|s| s.split_last()))
                            .is_some_and(|((x, p), (y, q))| p == q && rows_match(x, y))
                    })
                }),
                _ => rows_match(v, w),
            }
        })),
        _ => a == b,
    }
}

/// Affine (Cauchy-Born) stiffness of a Bravais lattice with bonds `bonds` and cell area `area`:
/// C = sum k L^2 n n n n / area, in (exx, eyy, exy) with tensor shear.
fn cauchy_born(bonds: &[([f64; 2], f64)], area: f64) -> [[f64; 3]; 3] {
    let mut c = [[0.0; 3]; 3];
    for &(r, k) in bonds {
        let l2 = r[0] * r[0] + r[1] * r[1];
        // Affine bond extension per strain component: n . (E r) = (rx^2, ry^2, 2 rx ry) / L.
        let g = [r[0] * r[0] / l2.sqrt(), r[1] * r[1] / l2.sqrt(), 2.0 * r[0] * r[1] / l2.sqrt()];
        for i in 0..3 {
            for j in 0..3 {
                c[i][j] += k * g[i] * g[j] / area;
            }
        }
    }
    c
}

fn triangular_bonds(phi: f64, psi: f64, law: SpringLaw) -> (Vec<([f64; 2], f64)>, f64) {
    let v1 = [1.0, 0.0];
    let v2 = [phi / 2.0, psi * 3f64.sqrt() / 2.0];
    let v3 = [1.0 - phi / 2.0, -psi * 3f64.sqrt() / 2.0];
    let k = |r: [f64; 2]| match law {
        SpringLaw::Hookean => 1.0,
        SpringLaw::EqualWeight => 1.0 / (r[0] * r[0] + r[1] * r[1]),
    };
    (vec![(v1, k(v1)), (v2, k(v2)), (v3, k(v3))], v2[1])
}

/// Energy of a periodic network whose cell and nodes are mapped by x -> (I + E) x (E symmetric
/// from (exx, eyy, exy)), relaxed nonlinearly: an independent route to e^T C e / 2.
fn relaxed_energy(net: &Network, pos: &[[f64; 2]], e: [f64; 3]) -> f64 {
    let map = |p: [f64; 2]| [p[0] + e[0] * p[0] + e[2] * p[1], p[1] + e[2] * p[0] + e[1] * p[1]];
    let mut m = net.clone();
    let c = m.cell.unwrap();
    m.cell = Some([map(c[0]), map(c[1])]);
    let start: Vec<[f64; 2]> = pos.iter().map(|&p| map(p)).collect();
    // Hold one node: removes the translation mode.
    let mut held = vec![false; pos.len()];
    held[0] = true;
    let r = solve::relax(&m, &start, &held, 1e-13, 100).unwrap();
    r.energy
}

fn part_a(c: &mut Checks) {
    // A1. Equilateral triangular lattice: B = sqrt(3)/2 k, G = sqrt(3)/4 k, nu = 1/3, isotropic.
    let r = periodic(spec(tri(1.0, 1.0)), 8);
    let (b, g) = (3f64.sqrt() / 2.0, 3f64.sqrt() / 4.0);
    c.at_most("triangular lattice: bulk modulus = sqrt(3)/2 k", "relative difference", (r.isotropic.bulk - b).abs() / b, 1e-10);
    c.at_most("triangular lattice: shear modulus = sqrt(3)/4 k", "relative difference", (r.isotropic.shear - g).abs() / g, 1e-10);
    c.at_most("triangular lattice: Poisson's ratio = 1/3", "absolute difference", (r.isotropic.poisson - 1.0 / 3.0).abs(), 1e-10);
    c.at_most("triangular lattice: isotropic", "max |C - C_iso| / (B + G)", r.anisotropy, 1e-10);
    c.at_most("triangular lattice: no nonaffine displacement", "nonaffinity", r.nonaffinity_shear, 1e-18);

    // A2. Any Bravais lattice: the relaxed stiffness equals the affine (Cauchy-Born) one, for
    // both spring laws, and the Cauchy relation C12 = C33 / 4 holds.
    let mut worst: f64 = 0.0;
    let mut worst_cauchy: f64 = 0.0;
    for (phi, psi) in [(2.0, 2.0), (3.0, 0.9), (1.5, 1.0), (1.0, 0.5), (2.0, 0.5), (3.0, 2.0), (0.7, 1.3)] {
        for law in [SpringLaw::Hookean, SpringLaw::EqualWeight] {
            let mut s = spec(tri(phi, psi));
            s.spring_law = law;
            let r = periodic(s, 6);
            let (bonds, area) = triangular_bonds(phi, psi, law);
            let cb = cauchy_born(&bonds, area);
            let scale = finite_max(r.c.iter().flatten().map(|v| v.abs()));
            worst = finite_max([worst, max_diff(&r.c, &cb) / scale]);
            worst_cauchy = finite_max([worst_cauchy, (r.c[0][1] - r.c[2][2] / 4.0).abs() / scale]);
        }
    }
    c.at_most("Bravais triangular lattices (7 shapes, 2 spring laws): periodic stiffness = Cauchy-Born", "max relative difference", worst, 1e-9);
    c.at_most("Bravais triangular lattices: Cauchy relation C12 = C66", "max relative difference", worst_cauchy, 1e-9);

    // A3. Square lattice: no shear stiffness without diagonals; C11 = 1, C12 = 0.
    let r = periodic(spec(LatticeKind::Square { diagonals: false }), 6);
    c.at_most("square lattice: zero shear modulus (floppy)", "|C33|", r.c[2][2].abs(), 1e-8);
    c.at_most("square lattice: C11 = C22 = k, C12 = 0", "max difference", finite_max([(r.c[0][0] - 1.0).abs(), (r.c[1][1] - 1.0).abs(), r.c[0][1].abs()]), 1e-9);

    // A4. Square lattice in tension (rest lengths shortened by s): shear stiffness from the
    // initial-tension term only, C33 = 2 t with t = k s / (1 - s)... for unit k and rest (1 - s): t = k s.
    let s = 0.05;
    let mut sp = spec(LatticeKind::Square { diagonals: false });
    sp.prestress = s;
    let r = periodic(sp, 6);
    c.at_most("square lattice under tension t: C33 = 2 t (stress stiffening)", "relative difference", (r.c[2][2] - 2.0 * s).abs() / (2.0 * s), 1e-9);

    // A5. Energy: e^T C e A / 2 equals the nonlinear spring energy of the relaxed network under a
    // small affine cell strain (foam, prestress-free and prestressed).
    for (label, eta, pre) in [("foam eta = 0.3", 0.3, 0.0), ("foam eta = 0.3 in tension", 0.3, 0.02)] {
        let mut sp = spec(tri(1.0, 1.0));
        sp.eta = eta;
        sp.seed = 7;
        sp.prestress = pre;
        let net = sp.periodic(6, 6).unwrap();
        let held = vec![false; net.nodes.len()];
        let base = if pre == 0.0 { net.nodes.clone() } else { solve::relax(&net, &net.nodes, &held, 1e-13, 100).unwrap().positions };
        let resp = solve::periodic_response(&net, &base).unwrap();
        let area = net.area().unwrap();
        let e0 = relaxed_energy(&net, &base, [0.0; 3]);
        let mut worst: f64 = 0.0;
        for dir in [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0], [0.6, -0.3, 0.5]] {
            let curvature = |h: f64| {
                let ep = [h * dir[0], h * dir[1], h * dir[2]];
                let em = [-ep[0], -ep[1], -ep[2]];
                (relaxed_energy(&net, &base, ep) + relaxed_energy(&net, &base, em) - 2.0 * e0) / (h * h)
            };
            let d2 = (4.0 * curvature(0.005) - curvature(0.01)) / 3.0;
            let mut q = 0.0;
            for i in 0..3 {
                for j in 0..3 {
                    q += dir[i] * resp.c[i][j] * dir[j];
                }
            }
            worst = finite_max([worst, (d2 - q * area).abs() / (q * area)]);
        }
        c.at_most(&format!("{label}: e^T C e A equals the second difference of the relaxed nonlinear energy"), "max relative difference", worst, 1e-5);
    }

    // A6. Frame invariance: rotating the network rotates C; B and G do not change.
    let mut sp = spec(tri(1.0, 1.0));
    sp.eta = 0.35;
    sp.seed = 3;
    let net = sp.periodic(6, 6).unwrap();
    let base = solve::periodic_response(&net, &net.nodes).unwrap();
    let a = 0.4f64;
    let rot = |p: [f64; 2]| [a.cos() * p[0] - a.sin() * p[1], a.sin() * p[0] + a.cos() * p[1]];
    let mut rn = net.clone();
    rn.nodes = net.nodes.iter().map(|&p| rot(p)).collect();
    let cell = net.cell.unwrap();
    rn.cell = Some([rot(cell[0]), rot(cell[1])]);
    let turned = solve::periodic_response(&rn, &rn.nodes).unwrap();
    let expect = moduli::rotate(&turned.c, a);
    let scale = finite_max(base.c.iter().flatten().map(|v| v.abs()));
    c.at_most("frame invariance: C of the rotated foam is C rotated", "max relative difference", max_diff(&expect, &base.c) / scale, 1e-9);

    // A7. Rigidity percolation (random bond dilution of the triangular lattice, z = 6 p): well
    // below the Maxwell count z = 4 every sample is floppy, well above it every sample is rigid.
    let mut floppy: f64 = 0.0;
    let mut rigid = f64::MAX;
    for seed in 0..5 {
        let mut lo = spec(tri(1.0, 1.0));
        lo.keep = 0.5;
        lo.seed = seed;
        floppy = finite_max([floppy, periodic(lo, 20).isotropic.shear.abs()]);
        let mut hi = spec(tri(1.0, 1.0));
        hi.keep = 0.9;
        hi.seed = seed;
        rigid = finite_min(rigid, periodic(hi, 20).isotropic.shear);
    }
    c.at_most("dilution z = 3 (5 samples, 20 x 20): shear modulus vanishes", "max G / k", floppy, 1e-6);
    c.at_most("dilution z = 5.4 (5 samples, 20 x 20): every shear modulus at least 0.1 k", "max(0, 0.1 - min G / k)", (0.1 - rigid).max(0.0), 0.0);

    // A8. Strip: our assembly against the production engine's 2D truss solve (same model).
    let mut fs = spec(tri(1.0, 1.0));
    fs.eta = 0.3;
    fs.seed = 11;
    let strip = run_strip(&StripSpec { network: fs, width: 13.0, height: 52.0, theta: 0.0, clamp_band: 0.5, strain: 0.01 }).unwrap();
    let (ue, fe) = engine_model::solve_with_engine(&strip).unwrap();
    assert_eq!(strip.displacement.len(), ue.len());
    assert_eq!(strip.force.len(), fe.len());
    let umax = finite_max(strip.displacement.iter().flatten().map(|v| v.abs()));
    let du = finite_max(strip.displacement.iter().flatten().zip(ue.iter().flatten()).map(|(a, b)| (a - b).abs()));
    let fmax = finite_max(strip.force.iter().map(|v| v.abs()));
    let df = finite_max(strip.force.iter().zip(&fe).map(|(a, b)| (a - b).abs()));
    c.at_most("foam strip (eta 0.3): displacements equal the production engine's solve_2d", "max |du| / max |u|", du / umax, 1e-8);
    c.at_most("foam strip (eta 0.3): bond forces equal the engine's axial forces", "max |dN| / max |N|", df / fmax, 1e-8);

    // A9. Strip protocol against the exact periodic value. The free edges bias the reading by
    // O(1 / width): the paper's 13 x 52 strip of the equilateral lattice reads nu = 0.371, and the
    // Richardson extrapolation of the 26 x 104 and 52 x 208 strips recovers 1/3.
    let nu_strip = |w: f64| {
        run_strip(&StripSpec { network: spec(tri(1.0, 1.0)), width: w, height: 4.0 * w, theta: 0.0, clamp_band: 0.5, strain: 0.01 }).unwrap().poisson
    };
    let (n13, n26, n52) = (nu_strip(13.0), nu_strip(26.0), nu_strip(52.0));
    c.at_most("equilateral strip 13 x 52 (linear increment protocol): finite-size bias of nu", "nu - 1/3", n13 - 1.0 / 3.0, 0.05);
    c.at_most("equilateral strip width 26: displayed nu = 0.354", "absolute difference", (n26 - 0.354).abs(), 0.0005);
    c.at_most("equilateral strip width 52: displayed nu = 0.345", "absolute difference", (n52 - 0.345).abs(), 0.0005);
    c.at_most("equilateral strips 26 x 104 and 52 x 208: Richardson extrapolation of nu = 1/3", "absolute difference", (2.0 * n52 - n26 - 1.0 / 3.0).abs(), 0.005);
}


fn read_json(rel: &str) -> serde_json::Value {
    serde_json::from_str(&std::fs::read_to_string(dir().join(rel)).unwrap()).unwrap()
}

fn figure_nine(c: &mut Checks, figures: &serde_json::Value) {
    let eta = 0.01;
    let mut bulk = 0.;
    let mut shear = 0.;
    for seed in 0..10 {
        let mut network = spec(tri(1., 1.));
        network.eta = eta;
        network.seed = seed;
        let response = periodic(network, 26).isotropic;
        bulk += response.bulk / 10.;
        shear += response.shear / 10.;
    }
    let mut errors = Vec::new();
    for (key, id, name, computed) in [("B", "fig9-bulk", "Bulk modulus B", bulk), ("G", "fig9-shear", "Shear modulus G", shear)] {
        let reference = fig9_mean_at(&figures["fig9"][key], eta).expect("Figure 9 has no mean at the requested disorder");
        errors.push((reference - computed).abs());
        c.paper_value(id, &format!("{name}, periodic mean at η = 0.01"), "Fig. 9, first plotted mean (PDF vector data); ten periodic realizations", reference, computed, 5e-3);
    }
    c.at_most("Fig. 9 at eta = 0.01: bulk and shear moduli, mean over ten periodic realizations", "max absolute difference", finite_max(errors), 5e-3);
}

#[test]
fn figure_nine_published_means_match_the_disordered_model() {
    let mut c = Checks::default();
    figure_nine(&mut c, &read_json("reference-results/paper_figures_vector.json"));
    assert!(c.0[0].passed);
    println!("Figure 9 evidence {}", serde_json::json!([c.0[0], c.1]));
    let published = read_json("reference-results/published_comparison.json");
    for row in c.1 {
        let committed = published["checks"].as_array().unwrap().iter().find(|r| r["id"] == row["id"]).unwrap();
        assert!(rows_match(committed, &row), "stale Figure 9 row {}", row["id"]);
    }
}

fn part_b(c: &mut Checks) {
    let mut samples = Vec::new();
    // B1. Supplemental Eq. (9) is the affine result with equal-weight bonds (k_e = k / l_e^2).
    let mut worst: f64 = 0.0;
    for (phi, psi) in [(2.0, 2.0), (3.0, 0.9), (1.0, 1.0), (1.5, 1.0), (1.0, 0.5), (2.0, 0.5), (0.6, 1.4)] {
        let mut s = spec(tri(phi, psi));
        s.spring_law = SpringLaw::EqualWeight;
        let r = periodic(s, 4);
        for i in 0..=36 {
            let t = PI * i as f64 / 36.0;
            let ours = moduli::uniaxial(&r.c, PI / 2.0 - t).unwrap().1;
            let reference = paper::ordered_poisson(phi, psi, t);
            samples.push(vec![reference, ours]);
            worst = finite_max([worst, (ours - reference).abs()]);
        }
    }
    c.at_most("Supplemental Eq. (9) = periodic network with equal-weight springs (7 lattices x 37 angles)", "max |nu difference|", worst, 1e-9);
    assert_eq!(samples.len(), 7 * 37);
    c.paper_curve("eq9", "Poisson's ratio ν of ordered lattices, equal-weight springs (7 lattices × 37 orientations)", "Supplemental Material, App. C, Eq. (9)", samples, "absolute difference in ν, largest", worst, 1e-9);

    // B2. For equal Hookean springs (Eq. 3) the exact value differs: lattice (1, 0.5), theta = 0
    // gives nu = 1/6, Eq. (9) gives 8/27.
    let r = periodic(spec(tri(1.0, 0.5)), 4);
    let hook = moduli::uniaxial(&r.c, PI / 2.0).unwrap().1;
    c.at_most("lattice (1, 0.5), theta = 0, equal Hookean springs: exact nu = 1/6", "absolute difference", (hook - 1.0 / 6.0).abs(), 1e-12);
    c.at_most("lattice (1, 0.5), theta = 0: Supplemental Eq. (9) evaluates to 8/27", "absolute difference", (paper::ordered_poisson(1.0, 0.5, 0.0) - 8.0 / 27.0).abs(), 1e-12);

    // B3. Fig. 7 (vector data): the calculation line is the equal-weight Young's modulus times
    // the area of one triangle. Tolerance: line width plus axis calibration, about 0.5 % of the axis.
    let v = read_json("reference-results/paper_figures_vector.json");
    let mut s = spec(tri(3.0, 2.0));
    s.spring_law = SpringLaw::EqualWeight;
    let r = periodic(s, 4);
    let tri_area = 3f64.sqrt() / 2.0;
    let mut worst: f64 = 0.0;
    let points = v["fig7"]["calculation_line"].as_array().unwrap();
    assert_eq!(points.len(), 741);
    for (i, expected) in [(0, [0.00004, 0.14411]), (370, [1.4535, 0.56404]), (740, [3.14225, 0.14411])] {
        assert_eq!(points[i], serde_json::json!(expected));
    }
    let mut samples = Vec::new();
    for p in points {
        let (t, y) = (p[0].as_f64().unwrap(), p[1].as_f64().unwrap());
        let ours = moduli::uniaxial(&r.c, PI / 2.0 - t).unwrap().0 * tri_area;
        samples.push(vec![t, y, ours]);
        worst = finite_max([worst, (ours - y).abs()]);
    }
    c.at_most("Fig. 7 calculation line (741 points) = equal-weight Young's modulus x triangle area", "max |Y difference|", worst, 0.01);
    c.paper_curve("fig7", "Young's modulus of the (3, 2) lattice against orientation, times the triangle area", "Fig. 7, calculation line (PDF vector data)", samples, "absolute difference in Y, largest", worst, 0.01);

    // B4. Eq. (23): honeycomb with soft centre springs. The error is O(k_radial).
    for (kr, tol) in [(1e-3, 5e-3), (1e-6, 1e-5)] {
        let mut worst: f64 = 0.0;
        let mut samples = Vec::new();
        for i in 1..20 {
            let l = 0.05 * i as f64;
            let r = periodic(spec(LatticeKind::Honeycomb { l, k_radial: kr }), 4);
            let reference = paper::honeycomb_poisson(l);
            let computed = r.uniaxial_x.unwrap().1;
            samples.push(vec![reference, computed]);
            worst = finite_max([worst, (computed - reference).abs()]);
        }
        c.at_most(&format!("Eq. (23) honeycomb, k_radial = {kr:e} (l = 0.05 ... 0.95)"), "max |nu difference|", worst, tol);
        let id = if kr == 1e-3 { "honey-3" } else { "honey-6" };
        c.paper_curve(id, &format!("Honeycomb Poisson's ratio, k_radial = {kr:e} (l = 0.05 ... 0.95)"), "Eq. (23), p. 7", samples, "absolute difference in ν, largest", worst, tol);
    }

    figure_nine(c, &v);

    // B6. Foam: exact periodic moduli, 10 samples of 26 x 26 cells per eta, against the paper's
    // simulations (Fig. 5, digitised markers and error bars) and statements (p. 6).
    let text = std::fs::read_to_string(dir().join("reference-results/fig5_simulation_digitized.csv")).unwrap();
    let mut outside = 0;
    let mut beyond: f64 = 0.0;
    let mut samples = Vec::new();
    let mut means = Vec::new();
    for line in text.lines().skip(1) {
        let f: Vec<&str> = line.split(',').collect();
        let eta: f64 = f[0].parse().unwrap();
        let mut nus = Vec::new();
        for seed in 0..10 {
            let mut s = spec(tri(1.0, 1.0));
            s.eta = eta;
            s.seed = seed;
            nus.push(periodic(s, 26).uniaxial_y.unwrap().1);
        }
        let m = nus.iter().sum::<f64>() / nus.len() as f64;
        assert!(m.is_finite());
        means.push((eta, m));
        if f[4] == "up" {
            let (lo, hi): (f64, f64) = (f[2].parse().unwrap(), f[3].parse().unwrap());
            samples.push(vec![eta, lo, hi, m]);
            if !inside_error_bar(m, lo, hi) {
                outside += 1;
            }
            beyond = finite_max([beyond, lo - m, m - hi]);
        }
    }
    c.at_most("foam: cross-protocol comparison, periodic nu vs Fig. 5 clamped-strip error bars (eta 0 ... 0.45, 10 markers); not strip validation", "markers outside", outside as f64, 0.0);
    let etas: Vec<_> = samples.iter().map(|sample| sample[0]).collect();
    assert_eq!(etas, (0..10).map(|i| i as f64 / 20.0).collect::<Vec<_>>());
    c.paper_curve("fig5-periodic", "Foam Poisson's ratio ν, periodic mean (10 samples) against the Fig. 5 strip error bars (η = 0 … 0.45); cross-protocol", "Fig. 5, p. 6, simulation markers and error bars (digitized)", samples, "absolute distance outside the error bar, largest", beyond, 0.003);
    let cross = means.windows(2).find(|w| w[0].1 > 0.0 && w[1].1 <= 0.0).map(|w| w[0].0 + (w[1].0 - w[0].0) * w[0].1 / (w[0].1 - w[1].1)).unwrap_or(f64::NAN);
    c.at_most("foam: periodic zero crossing vs strip text eta = 0.46 (cross-protocol)", "|eta_0 - 0.46|", (cross - 0.46).abs(), 0.02);
    c.paper_value("zero-crossing", "Disorder η at which the foam's Poisson's ratio crosses zero (periodic; cross-protocol)", "Sec. II C 2, p. 6: ν = 0 at η ≈ 0.46", 0.46, cross, 0.02);
    let mut nus = Vec::new();
    for seed in 0..10 {
        let mut s = spec(tri(1.0, 1.0));
        s.eta = 0.5;
        s.seed = seed;
        nus.push(periodic(s, 26).uniaxial_y.unwrap().1);
    }
    let m5 = nus.iter().sum::<f64>() / nus.len() as f64;
    assert!(m5.is_finite());
    c.at_most("foam: periodic ensemble regression at eta = 0.5 (10 seeds, recorded mean -0.147608233, sd 0.017861567)", "|mean nu - recorded mean|", (m5 + 0.14760823298376496).abs(), 0.017);
}

fn main_checks() -> Checks {
    let mut c = Checks::default();
    part_a(&mut c);
    let independent = c.0.len();
    part_b(&mut c);
    for ch in &mut c.0[independent..] {
        if !ch.name.starts_with("lattice (1, 0.5), theta = 0") && !ch.name.starts_with("foam: periodic ensemble regression") {
            ch.category = "paper".into();
            ch.source = Some(format!("https://doi.org/10.1103/17sg-gzhl — {}", ch.name));
        }
    }
    let ids = ["triangular-bulk", "triangular-shear", "triangular-poisson", "triangular-isotropy", "triangular-affinity", "bravais-stiffness", "bravais-cauchy", "square-shear", "square-stiffness", "square-tension", "energy", "energy-prestress", "rotation", "dilution-floppy", "dilution-rigid", "engine-displacement", "engine-force", "strip-bias", "strip-26", "strip-52", "strip-extrapolation", "eq9", "hookean-convention", "eq9-convention", "fig7", "honey-3", "honey-6", "fig9", "fig5-periodic", "zero-crossing", "ensemble-regression"];
    assert_eq!(ids.len(), c.0.len());
    for (check, id) in c.0.iter_mut().zip(ids) { check.id = id.into(); }
    c
}

#[test]
fn validation() {
    let c = main_checks();
    let published = serde_json::json!({ "checks": c.1 });
    for (file, json) in [("VALIDATION.json", serde_json::json!({ "checks": c.0 })), ("reference-results/published_comparison.json", published.clone())] {
        let out = dir().join("target").join(file);
        std::fs::create_dir_all(out.parent().unwrap()).unwrap();
        std::fs::write(&out, serde_json::to_string_pretty(&json).unwrap() + "\n").unwrap();
    }
    for ch in &c.0 {
        println!("{} {} [{}: {:.3e} <= {:.1e}]", if ch.passed { "ok  " } else { "FAIL" }, ch.name, ch.metric, ch.observed, ch.tolerance);
    }
    assert!(c.0.iter().all(|ch| ch.passed), "a validation check failed");
    assert!(c.1.iter().all(|row| row["passed"] == true), "a published comparison failed");
    let committed: Vec<Check> = serde_json::from_value(read_json("VALIDATION.json")["checks"].clone()).unwrap();
    assert!(records_match(&committed, &c.0), "VALIDATION.json is stale: copy target/VALIDATION.json over it");
    assert!(rows_match(&read_json("reference-results/published_comparison.json"), &published), "reference-results/published_comparison.json is stale: copy it from target/");
}

#[test]
#[should_panic(expected = "non-finite")]
fn nan_matrix_is_rejected() {
    let mut matrix = [[0.0; 3]; 3];
    matrix[1][2] = f64::NAN;
    max_diff(&matrix, &[[0.0; 3]; 3]);
}

#[test]
#[should_panic]
fn nan_mean_is_rejected() {
    inside_error_bar(f64::NAN, -0.1, 0.1);
}

#[test]
fn changed_records_are_rejected() {
    let mut checks = Checks::default();
    checks.at_most("example", "difference", 0.001, 0.01);
    let original = checks.0.clone();
    checks.0[0].observed = 0.002;
    assert!(!records_match(&original, &checks.0));
    checks.0 = original.clone();
    checks.0[0].metric = "another metric".into();
    assert!(!records_match(&original, &checks.0));
    checks.0 = original.clone();
    checks.0[0].observed += 1e-13;
    assert!(records_match(&original, &checks.0));
}

#[test]
fn record_comparison_covers_every_field_and_near_zero_noise() {
    let mut checks = Checks::default();
    checks.at_most("example", "difference", 0.0, 1e-9);
    let original = checks.0;
    let mut noisy = original.clone();
    noisy[0].observed = 5e-13;
    assert!(records_match(&original, &noisy));
    assert!(records_match(&noisy, &original));
    for field in ["category", "source", "name", "metric", "tolerance", "observed", "passed"] {
        let mut changed = serde_json::to_value(&original).unwrap();
        changed[0][field] = match field {
            "tolerance" => serde_json::json!(2e-9),
            "observed" => serde_json::json!(2e-12),
            "passed" => serde_json::json!(false),
            _ => serde_json::json!("changed"),
        };
        let changed: Vec<Check> = serde_json::from_value(changed).unwrap();
        assert!(!records_match(&original, &changed), "{field}");
    }
    for invalid in [f64::NAN, f64::INFINITY, f64::NEG_INFINITY] {
        noisy[0].observed = invalid;
        assert!(!records_match(&original, &noisy));
    }
    assert!(!records_match(&original, &[]));
}

#[test]
fn published_curve_metadata_is_exact() {
    let row = serde_json::json!({"points": 259, "tolerance": 1e-9, "observed": 0.0});
    for (field, value) in [("tolerance", 1.0005e-9), ("points", 259.00000001)] {
        let mut changed = row.clone();
        changed[field] = serde_json::json!(value);
        assert!(!rows_match(&row, &changed));
    }
    assert!(rows_match(&row, &row));
}

#[test]
fn committed_samples_must_still_meet_the_paper_tolerance() {
    let row = read_json("reference-results/published_comparison.json")["checks"][0].clone();
    let mut stale = row.clone();
    let sample = stale["samples"].as_array_mut().unwrap().iter_mut().find(|s| s[0] == 1.0).unwrap();
    sample[1] = serde_json::json!(1.000000005);
    assert!(!rows_match(&stale, &row));
}

#[test]
fn error_bar_coordinates_are_exact_while_measured_samples_allow_roundoff() {
    let row = serde_json::json!({"id": "fig5-periodic", "samples": [[0., 0.1, 0.3, 0.2], [0.1, 0.2, 0.4, 0.3]],
                                 "points": 2, "tolerance": 0., "observed": 0., "passed": true});
    for field in 0..4 {
        let mut changed = row.clone();
        changed["samples"][0][field] = serde_json::json!(row["samples"][0][field].as_f64().unwrap() + 1e-13);
        assert_eq!(rows_match(&changed, &row), field == 3);
    }
}

#[test]
fn fig7_preserves_the_published_orientations_in_radians() {
    let published = read_json("reference-results/published_comparison.json");
    let row = published["checks"].as_array().unwrap().iter().find(|r| r["id"] == "fig7").unwrap();
    let source = read_json("reference-results/paper_figures_vector.json");
    let points = source["fig7"]["calculation_line"].as_array().unwrap();
    assert_eq!(row["orientation_unit"], "rad");
    let samples = row["samples"].as_array().unwrap();
    assert_eq!(samples.len(), points.len());
    for (s, p) in samples.iter().zip(points) {
        assert_eq!(&s.as_array().unwrap()[..2], p.as_array().unwrap());
        assert_eq!(s.as_array().unwrap().len(), 3);
    }
}

#[test]
fn curve_maximum_is_a_nonnegative_measurement_of_its_own_samples() {
    let checks = read_json("reference-results/published_comparison.json");
    let row = checks["checks"].as_array().unwrap().iter().find(|r| r["id"] == "eq9").unwrap();
    assert!(consistent_curve(row));
    let mut missing = row.clone();
    missing.as_object_mut().unwrap().remove("samples");
    assert!(!consistent_curve(&missing));
    for value in [-9e-13, 0., 9e-13] {
        let mut stale = row.clone();
        stale["observed"] = serde_json::json!(value);
        assert!(!consistent_curve(&stale));
        assert!(!rows_match(&stale, row));
    }
}

#[test]
fn disordered_moduli_diverge_from_the_ordered_lattice_in_figure_nine() {
    let figures = read_json("reference-results/paper_figures_vector.json");
    let eta = 0.09785;
    let mut mean = [0.; 2];
    for seed in 0..10 {
        let mut lattice = spec(tri(1., 1.));
        lattice.eta = eta;
        lattice.seed = seed;
        let r = periodic(lattice, 26).isotropic;
        mean[0] += r.bulk / 10.;
        mean[1] += r.shear / 10.;
    }
    let ordered = periodic(spec(tri(1., 1.)), 26).isotropic;
    let mut comparison = Checks::default();
    for (i, (key, zero)) in [("B", ordered.bulk), ("G", ordered.shear)].into_iter().enumerate() {
        let points = figures["fig9"][key]["mean_line"].as_array().unwrap();
        let reference = points.iter().find(|p| p[0].as_f64() == Some(eta)).unwrap()[1].as_f64().unwrap();
        assert!((zero - reference).abs() > 5e-3);
        comparison.paper_value(key, key, "Figure 9 mean line at η = 0.09785, ten periodic realizations", reference, mean[i], 5e-3);
        assert!((mean[i] - reference).abs() < (zero - reference).abs());
    }
    let stored = read_json("reference-results/fig9_disorder.json");
    assert_eq!(stored.as_array().unwrap().len(), comparison.1.len());
    for (i, measured) in comparison.1.iter().enumerate() {
        assert!(rows_match(&stored[i], measured), "stale high-disorder comparison: {measured}");
    }
}
