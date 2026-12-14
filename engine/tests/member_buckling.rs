//! The member buckling eigenproblem against closed forms: Timoshenko's Mcr of a doubly symmetric
//! beam, the monosymmetric uniform-moment Mcr with its Wagner term, a load above the shear centre,
//! a brace at midspan, a flange held continuously, and flexural-torsional buckling of a column.

use dedaliano_engine::postprocess::member_buckling::*;

const E: f64 = 210e9;
const G: f64 = 80.77e9;
const PI: f64 = std::f64::consts::PI;

fn ipe300() -> MemberBucklingSection {
    MemberBucklingSection {
        a: 53.8e-4, iy: 8356e-8, iz: 603.8e-8, it: 20.12e-8, iw: 125.9e-9,
        ys: 0.0, zs: 0.0, beta_y: 0.0, beta_z: 0.0,
        y_min: -0.075, y_max: 0.075, z_min: -0.15, z_max: 0.15,
    }
}

fn fork(x: f64) -> MemberBucklingRestraint {
    MemberBucklingRestraint { x, to: None, point: None, dir: None, lateral: None, twist: true }
}

fn run(section: MemberBucklingSection, l: f64, stations: Vec<MemberBucklingStation>, restraints: Vec<MemberBucklingRestraint>) -> MemberBucklingResult {
    member_buckling(&MemberBucklingInput { length: l, e: E, g: G, section, stations, restraints }).unwrap()
}

fn st(x: f64, n: f64, my: f64, mz: f64) -> MemberBucklingStation { MemberBucklingStation { x, n, my, mz } }

fn uniform(my: f64, l: f64) -> Vec<MemberBucklingStation> { vec![st(0.0, 0.0, my, 0.0), st(l, 0.0, my, 0.0)] }

fn timoshenko(s: &MemberBucklingSection, l: f64) -> f64 {
    PI / l * (E * s.iz * G * s.it * (1.0 + PI * PI * E * s.iw / (G * s.it * l * l))).sqrt()
}

#[test]
fn a_doubly_symmetric_beam_under_uniform_moment_buckles_at_timoshenkos_mcr() {
    let l = 6.0;
    let r = run(ipe300(), l, uniform(1000.0, l), vec![fork(0.0), fork(l)]);
    let mcr = r.factor.unwrap() * 1000.0;
    let exact = timoshenko(&ipe300(), l);
    assert!((mcr / exact - 1.0).abs() < 1e-4, "{mcr} vs {exact}");
    let reversed = run(ipe300(), l, uniform(-1000.0, l), vec![fork(0.0), fork(l)]);
    assert!((reversed.factor.unwrap() * 1000.0 / exact - 1.0).abs() < 1e-4);
    let mid = r.mode.iter().min_by(|a, b| (a.x - l / 2.0).abs().total_cmp(&(b.x - l / 2.0).abs())).unwrap();
    assert!(mid.v.abs() > 0.0 && mid.phi.abs() > 0.0 && mid.w.abs() < 1e-9 * mid.v.abs().max(1.0));
}

#[test]
fn a_monosymmetric_section_reads_its_wagner_term_with_the_sign_of_the_moment() {
    let l = 5.0;
    let s = MemberBucklingSection { zs: 0.04, beta_y: 0.12, ..ipe300() };
    let base = PI * PI * E * s.iz / (l * l);
    let root = ((s.beta_y / 2.0).powi(2) + s.iw / s.iz + G * s.it * l * l / (PI * PI * E * s.iz)).sqrt();
    let sagging = run(s.clone(), l, uniform(1000.0, l), vec![fork(0.0), fork(l)]).factor.unwrap() * 1000.0;
    let hogging = run(s.clone(), l, uniform(-1000.0, l), vec![fork(0.0), fork(l)]).factor.unwrap() * 1000.0;
    assert!((sagging / (base * (root - s.beta_y / 2.0)) - 1.0).abs() < 1e-4, "{sagging}");
    assert!((hogging / (base * (root + s.beta_y / 2.0)) - 1.0).abs() < 1e-4, "{hogging}");
}

#[test]
fn a_uniform_load_on_the_top_flange_lowers_mcr_as_c1_and_c2_say() {
    let l = 6.0;
    let q = 10_000.0;
    let stations: Vec<_> = (0..=60).map(|i| { let x = l * i as f64 / 60.0; st(x, 0.0, q * x * (l - x) / 2.0, 0.0) }).collect();
    let mmax = q * l * l / 8.0;
    let s = ipe300();
    let top = run(s.clone(), l, stations.clone(), vec![fork(0.0), fork(l)]).factor.unwrap() * mmax;
    let (c1, c2, zg) = (1.127, 0.454, s.z_max);
    let k = PI * PI * E * s.iz / (l * l);
    let sn003 = c1 * k * ((s.iw / s.iz + l * l * G * s.it / (PI * PI * E * s.iz) + (c2 * zg).powi(2)).sqrt() - c2 * zg);
    assert!((top / sn003 - 1.0).abs() < 0.02, "{top} vs {sn003}");
    let at_centre = c1 * timoshenko(&s, l);
    assert!(top < at_centre);
}

#[test]
fn a_brace_at_midspan_halves_the_length() {
    let l = 8.0;
    let braced = run(ipe300(), l, uniform(1000.0, l), vec![fork(0.0), fork(l / 2.0), fork(l)]).factor.unwrap() * 1000.0;
    assert!((braced / timoshenko(&ipe300(), l / 2.0) - 1.0).abs() < 1e-4);
}

#[test]
fn holding_the_compressed_flange_continuously_stops_lateral_buckling_and_holding_the_other_does_not() {
    let l = 6.0;
    let s = ipe300();
    let flange = |z: f64| MemberBucklingRestraint { x: 0.0, to: Some(l), point: Some([0.0, z]), dir: Some([1.0, 0.0]), lateral: None, twist: false };
    let compressed = run(s.clone(), l, uniform(1000.0, l), vec![fork(0.0), fork(l), flange(s.z_max)]);
    assert!(compressed.factor.is_none_or(|f| f * 1000.0 > 50.0 * timoshenko(&s, l)));
    let tension = run(s.clone(), l, uniform(1000.0, l), vec![fork(0.0), fork(l), flange(s.z_min)]).factor.unwrap() * 1000.0;
    assert!(tension > timoshenko(&s, l) && tension.is_finite());
}

#[test]
fn a_tee_column_buckles_in_the_least_root_of_the_flexural_torsional_cubic() {
    let l = 2.5;
    let s = MemberBucklingSection { a: 1.0e-3, iy: 1.2e-6, iz: 0.9e-6, it: 2.0e-9, iw: 1.0e-11, ys: 0.0, zs: 0.02, beta_y: -0.05, beta_z: 0.0, y_min: -0.05, y_max: 0.05, z_min: -0.07, z_max: 0.03 };
    let r = run(s.clone(), l, vec![st(0.0, -1000.0, 0.0, 0.0), st(l, -1000.0, 0.0, 0.0)], vec![fork(0.0), fork(l)]);
    let p = r.factor.unwrap() * 1000.0;
    let i0 = (s.iy + s.iz) / s.a + s.zs * s.zs;
    let (ny, nz) = (PI * PI * E * s.iy / (l * l), PI * PI * E * s.iz / (l * l));
    let nt = (G * s.it + PI * PI * E * s.iw / (l * l)) / i0;
    let beta = 1.0 - s.zs * s.zs / i0;
    let ftb = ((nz + nt) - ((nz + nt).powi(2) - 4.0 * beta * nz * nt).sqrt()) / (2.0 * beta);
    let exact = ftb.min(ny);
    assert!((p / exact - 1.0).abs() < 1e-4, "{p} vs {exact}");
}

#[test]
fn a_member_in_tension_does_not_buckle_and_an_unrestrained_one_is_refused() {
    let l = 3.0;
    let r = run(ipe300(), l, vec![st(0.0, 1000.0, 0.0, 0.0), st(l, 1000.0, 0.0, 0.0)], vec![fork(0.0), fork(l)]);
    assert!(r.factor.is_none());
    let free = member_buckling(&MemberBucklingInput { length: l, e: E, g: G, section: ipe300(), stations: uniform(1.0, l), restraints: vec![fork(0.0)] });
    assert!(free.is_err());
}

fn open(outline: OpenOutline, a: f64, iy: f64, iz: f64, it: f64, l: f64, stations: Vec<MemberBucklingStation>) -> OpenMemberResult {
    let fork = |x: f64| OpenRestraint { x, to: None, at: OpenPoint::ShearCentre, dir: OpenDirection::Both, twist: true };
    open_member_buckling(&OpenMemberInput { length: l, e: E, g: G, outline, a, iy, iz, it, stations, restraints: vec![fork(0.0), fork(l)] }).unwrap()
}

#[test]
fn a_tee_with_its_stem_compressed_buckles_far_below_one_with_its_flange_compressed() {
    let (h, b, tw, tf): (f64, f64, f64, f64) = (0.15, 0.15, 0.0071, 0.0107);
    let a = b * tf + (h - tf) * tw;
    let ybar = (b * tf * (h - tf / 2.0) + (h - tf) * tw * (h - tf) / 2.0) / a;
    let iy = b * tf.powi(3) / 12.0 + b * tf * (h - tf / 2.0 - ybar).powi(2) + tw * (h - tf).powi(3) / 12.0 + (h - tf) * tw * ((h - tf) / 2.0 - ybar).powi(2);
    let iz = tf * b.powi(3) / 12.0 + (h - tf) * tw.powi(3) / 12.0;
    let it = (b * tf.powi(3) + (h - tf / 2.0) * tw.powi(3)) / 3.0;
    let l = 4.0;
    let r = open(OpenOutline::T { h, b, tw, tf }, a, iy, iz, it, l, uniform(1000.0, l));
    let mcr = r.factor.unwrap() * 1000.0;
    let n = 400;
    let (mut sum3, mut cnt) = (0.0, 0.0);
    for [y0, y1, z0, z1] in [[-b / 2.0, b / 2.0, h - tf, h], [-tw / 2.0, tw / 2.0, 0.0, h - tf]] {
        let (dy, dz) = ((y1 - y0) / n as f64, (z1 - z0) / n as f64);
        for i in 0..n {
            for j in 0..n {
                let (y, zc) = (y0 + dy * (i as f64 + 0.5), z0 + dz * (j as f64 + 0.5) - ybar);
                sum3 += zc * (y * y + zc * zc) * dy * dz;
                cnt += dy * dz;
            }
        }
    }
    assert!((cnt / a - 1.0).abs() < 1e-9);
    let beta = -(sum3 / iy - 2.0 * (h - tf / 2.0 - ybar));
    assert!((r.beta_y.abs() / beta.abs() - 1.0).abs() < 0.01, "βy {} vs {}", r.beta_y, beta);
    let iw = tf.powi(3) * b.powi(3) / 144.0 + tw.powi(3) * (h - tf / 2.0).powi(3) / 36.0;
    let k = PI * PI * E * iz / (l * l);
    let exact = k * ((beta / 2.0).powi(2) + iw / iz + G * it * l * l / (PI * PI * E * iz)).sqrt() - k * beta.abs() / 2.0;
    assert!((mcr / exact - 1.0).abs() < 1e-3, "{mcr} vs {exact}");
    let aisc = |sign: f64| { let bb = sign * 2.3 * (h / l) * (iz / it).sqrt(); PI * (E * iz * G * it).sqrt() / l * (bb + (1.0 + bb * bb).sqrt()) };
    assert!((mcr / aisc(-1.0) - 1.0).abs() < 0.2, "{mcr} vs F9 {}", aisc(-1.0));
}

#[test]
fn an_equal_angle_bent_about_a_geometric_axis_buckles_as_aisc_f10_5a_says() {
    let (b, t): (f64, f64) = (0.1, 0.01);
    let a = 2.0 * b * t - t * t;
    let c = (b * t * b / 2.0 + (b - t) * t * t / 2.0) / a;
    let ig = t * b.powi(3) / 3.0 + (b - t) * t.powi(3) / 3.0 - a * c * c;
    let it = 2.0 * (b - t / 2.0) * t.powi(3) / 3.0;
    for l in [2.0, 3.0, 5.0] {
        let r = open(OpenOutline::L { h: b, b, t }, a, ig, ig, it, l, uniform(1000.0, l));
        let mcr = r.factor.unwrap() * 1000.0;
        let f10 = 0.58 * E * b.powi(4) * t / (l * l) * ((1.0 + 0.88 * (l * t / (b * b)).powi(2)).sqrt() - 1.0);
        assert!((mcr / f10 - 1.0).abs() < 0.12, "L = {l}: {mcr} vs F10-5a {f10}");
        assert!(r.beta_y.abs() < 1e-9 * b || r.beta_z.abs() < 1e-9 * b, "an equal angle is symmetric about one principal axis");
    }
}

#[test]
fn a_jump_in_the_moment_is_a_concentrated_moment_whatever_the_stations() {
    let l = 3.0;
    let half = |n: usize, m: f64, from: f64| (0..=n).map(move |i| st(from + l / 2.0 * i as f64 / n as f64, 0.0, m, 0.0));
    let factor = |n: usize| {
        let stations: Vec<_> = half(n, 1000.0, 0.0).chain(half(n, 2000.0, l / 2.0)).collect();
        run(ipe300(), l, stations, vec![fork(0.0), fork(l)]).factor.unwrap()
    };
    let (coarse, fine) = (factor(2), factor(200));
    assert!((coarse / fine - 1.0).abs() < 1e-3, "{coarse} vs {fine}");
    let (at2, at1) = (timoshenko(&ipe300(), l) / 2000.0, timoshenko(&ipe300(), l) / 1000.0);
    assert!(fine > at2 && fine < at1, "{fine} not within ({at2}, {at1})");
}
