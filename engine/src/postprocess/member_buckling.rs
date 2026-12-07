//! The elastic critical load factor of one straight member under the axial force and the two
//! principal moments it carries, by a thin-walled (Vlasov) beam model: lateral, flexural,
//! torsional and flexural-torsional buckling with the section's monosymmetry, the load height and
//! the member's own restraints. EN 1993-1-1 6.3.4(2) asks for this αcr,op "e.g. from a finite
//! element analysis"; it is also the Mcr 6.3.2.2 leaves to the designer.
//!
//! Axes are the section's principal ones through the centroid. v, w are the shear centre's
//! displacements along y and z, φ the twist. The second-order energy of the stresses
//! σ = N/A − My·z/Iy − Mz·y/Iz (N tension positive, My compressing +z, Mz compressing +y) is
//!
//! ½∫[N(v'² + w'²) + 2N·zs·v'φ' − 2N·ys·w'φ' + (N·r0² − My·βy − Mz·βz)·φ'²] dx − ∫My·v''φ dx + ∫Mz·w''φ dx
//!
//! with r0² = (Iy + Iz)/A + ys² + zs², βy = ∫z(y² + z²)dA/Iy − 2zs and βz = ∫y(y² + z²)dA/Iz − 2ys
//! (Trahair, *Flexural-Torsional Buckling of Structures*, ch. 3 and 7). The moments' terms are in
//! the M·v''·φ form, in which the work of the shear stresses is already accounted for.
//!
//! The transverse loads are read from the moment diagram itself, lumped at the kinks of its slope
//! (a jump, two stations at one x, is a concentrated moment and carries no transverse load), and each acts at the fibre where it destabilises the member (the extreme fibre
//! behind it, seen from its direction), which is never above the true critical load.

use serde::{Deserialize, Serialize};

const DOF: usize = 6;
const GAUSS: [(f64, f64); 4] = [
    (0.069_431_844_202_973_71, 0.173_927_422_568_726_93),
    (0.330_009_478_207_571_9, 0.326_072_577_431_273_07),
    (0.669_990_521_792_428_1, 0.326_072_577_431_273_07),
    (0.930_568_155_797_026_3, 0.173_927_422_568_726_93),
];
const MIN_ELEMENTS: usize = 48;
const FACTOR_CAP: f64 = 1e7;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MemberBucklingSection {
    pub a: f64,
    pub iy: f64,
    pub iz: f64,
    pub it: f64,
    pub iw: f64,
    /// Shear centre from the centroid, principal axes (m).
    pub ys: f64,
    pub zs: f64,
    pub beta_y: f64,
    pub beta_z: f64,
    /// The section's extreme fibres from the centroid, principal axes (m): where a load acts.
    pub y_min: f64,
    pub y_max: f64,
    pub z_min: f64,
    pub z_max: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MemberBucklingStation {
    pub x: f64,
    #[serde(default)]
    pub n: f64,
    #[serde(default)]
    pub my: f64,
    #[serde(default)]
    pub mz: f64,
}

/// A point of the section held at `x` (or from `x` to `to`, continuously): against moving along
/// `dir` (both directions when absent), and against twisting when `twist`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MemberBucklingRestraint {
    pub x: f64,
    #[serde(default)]
    pub to: Option<f64>,
    /// The point held, from the centroid, principal axes (m). Absent: the shear centre.
    #[serde(default)]
    pub point: Option<[f64; 2]>,
    #[serde(default)]
    pub dir: Option<[f64; 2]>,
    #[serde(default)]
    pub lateral: Option<bool>,
    #[serde(default)]
    pub twist: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MemberBucklingInput {
    pub length: f64,
    pub e: f64,
    pub g: f64,
    pub section: MemberBucklingSection,
    pub stations: Vec<MemberBucklingStation>,
    pub restraints: Vec<MemberBucklingRestraint>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MemberBucklingModePoint {
    pub x: f64,
    pub v: f64,
    pub w: f64,
    pub phi: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MemberBucklingResult {
    /// The least positive factor on the given forces at which the member buckles; None when it
    /// does not below 10⁷ (a member in tension, or unloaded).
    pub factor: Option<f64>,
    pub elements: usize,
    pub mode: Vec<MemberBucklingModePoint>,
}

/// The critical factor, or why the member cannot be analysed.
pub fn member_buckling(input: &MemberBucklingInput) -> Result<MemberBucklingResult, String> {
    let l = input.length;
    let s = &input.section;
    let finite = [l, input.e, input.g, s.a, s.iy, s.iz, s.it, s.iw, s.ys, s.zs, s.beta_y, s.beta_z];
    if finite.iter().any(|v| !v.is_finite()) || !(l > 0.0 && input.e > 0.0 && input.g > 0.0 && s.a > 0.0 && s.iy > 0.0 && s.iz > 0.0 && s.it >= 0.0 && s.iw >= 0.0) {
        return Err("member buckling: the member's length, moduli and section must be positive".into());
    }
    let mut stations = input.stations.clone();
    stations.retain(|p| p.x.is_finite() && p.n.is_finite() && p.my.is_finite() && p.mz.is_finite());
    stations.sort_by(|a, b| a.x.total_cmp(&b.x));
    if stations.is_empty() {
        return Err("member buckling: no forces along the member".into());
    }
    let xs = mesh(l, &stations, &input.restraints);
    let ends: Vec<([f64; 3], [f64; 3])> = xs.windows(2).map(|w| (interpolate(&stations, w[0], true), interpolate(&stations, w[1], false))).collect();
    let basis = node_bases(&xs, s, &input.restraints);
    let offsets: Vec<usize> = basis.iter().scan(0, |acc, b| { let o = *acc; *acc += b.len(); Some(o) }).collect();
    let n = basis.iter().map(Vec::len).sum::<usize>();
    if n == 0 {
        return Ok(MemberBucklingResult { factor: None, elements: xs.len() - 1, mode: Vec::new() });
    }
    let band = (0..xs.len() - 1).map(|el| offsets[el + 1] + basis[el + 1].len()).zip(&offsets).map(|(end, &start)| end.saturating_sub(start + 1)).fold(0, usize::max);
    let (k, g) = assemble(input, s, &xs, &ends, &basis, &offsets, n, band);
    let mut work = vec![0.0; k.len()];
    let positive = |lambda: f64, work: &mut Vec<f64>| { shift_into(&k, &g, lambda, work); cholesky_band(work, n, band) };
    if !positive(0.0, &mut work) {
        return Err("member buckling: the restraints leave the member free to move".into());
    }
    let mut hi = 1.0;
    while positive(hi, &mut work) {
        hi *= 2.0;
        if hi > FACTOR_CAP {
            return Ok(MemberBucklingResult { factor: None, elements: xs.len() - 1, mode: Vec::new() });
        }
    }
    let mut lo = 0.0;
    while hi - lo > 1e-7 * hi {
        let mid = 0.5 * (lo + hi);
        if positive(mid, &mut work) { lo = mid } else { hi = mid }
    }
    let factor = 0.5 * (lo + hi);
    let mode = if positive(lo, &mut work) { mode_shape(&work, n, band, &xs, &basis, &offsets) } else { Vec::new() };
    Ok(MemberBucklingResult { factor: Some(factor), elements: xs.len() - 1, mode })
}

fn mesh(l: f64, stations: &[MemberBucklingStation], restraints: &[MemberBucklingRestraint]) -> Vec<f64> {
    let mut xs: Vec<f64> = vec![0.0, l];
    xs.extend(stations.iter().map(|p| p.x));
    for r in restraints {
        xs.push(r.x);
        if let Some(t) = r.to { xs.push(t); }
    }
    xs.retain(|x| x.is_finite() && *x >= -1e-9 * l && *x <= l * (1.0 + 1e-9));
    for x in &mut xs { *x = x.clamp(0.0, l); }
    xs.sort_by(f64::total_cmp);
    xs.dedup_by(|a, b| (*a - *b).abs() <= 1e-9 * l);
    let h = l / MIN_ELEMENTS as f64;
    let mut out = vec![xs[0]];
    for w in xs.windows(2) {
        let parts = ((w[1] - w[0]) / h).ceil().max(1.0) as usize;
        for i in 1..=parts { out.push(w[0] + (w[1] - w[0]) * i as f64 / parts as f64); }
    }
    out
}

/// The forces at `x` just right of it (`right`) or just left of it: a jump in the diagram, two
/// stations at one x, stays a jump and is not read as a load.
fn interpolate(st: &[MemberBucklingStation], x: f64, right: bool) -> [f64; 3] {
    let f = |p: &MemberBucklingStation| [p.n, p.my, p.mz];
    let tol = 1e-9 * st[st.len() - 1].x.abs().max(1.0);
    let at: Vec<&MemberBucklingStation> = st.iter().filter(|p| (p.x - x).abs() <= tol).collect();
    if let (Some(first), Some(last)) = (at.first(), at.last()) { return f(if right { last } else { first }); }
    if x < st[0].x { return f(&st[0]); }
    let last = &st[st.len() - 1];
    if x > last.x { return f(last); }
    let j = st.partition_point(|p| p.x <= x);
    let (a, b) = (&st[j - 1], &st[j]);
    let t = (x - a.x) / (b.x - a.x);
    let (fa, fb) = (f(a), f(b));
    [0, 1, 2].map(|i| fa[i] + t * (fb[i] - fa[i]))
}

/// The constraint rows a restraint puts on a node's [v, v', w, w', φ, φ'].
fn restraint_rows(s: &MemberBucklingSection, r: &MemberBucklingRestraint, slope: bool) -> Vec<[f64; DOF]> {
    let mut rows = Vec::new();
    let (py, pz) = r.point.map_or((s.ys, s.zs), |p| (p[0], p[1]));
    if r.lateral.unwrap_or(true) {
        let dirs: Vec<[f64; 2]> = match r.dir { Some(d) => vec![d], None => vec![[1.0, 0.0], [0.0, 1.0]] };
        for [dy, dz] in dirs {
            let c = -dy * (pz - s.zs) + dz * (py - s.ys);
            rows.push([dy, 0.0, dz, 0.0, c, 0.0]);
            if slope { rows.push([0.0, dy, 0.0, dz, 0.0, c]); }
        }
    }
    if r.twist {
        rows.push([0.0, 0.0, 0.0, 0.0, 1.0, 0.0]);
        if slope { rows.push([0.0, 0.0, 0.0, 0.0, 0.0, 1.0]); }
    }
    rows
}

/// Each node's free directions: an orthonormal basis of the null space of its constraint rows.
fn node_bases(xs: &[f64], s: &MemberBucklingSection, restraints: &[MemberBucklingRestraint]) -> Vec<Vec<[f64; DOF]>> {
    let l = xs[xs.len() - 1];
    let tol = 1e-9 * l;
    xs.iter()
        .map(|&x| {
            let mut rows: Vec<[f64; DOF]> = Vec::new();
            for r in restraints {
                match r.to {
                    Some(t) if x >= r.x.min(t) - tol && x <= r.x.max(t) + tol => rows.extend(restraint_rows(s, r, true)),
                    None if (x - r.x).abs() <= tol => rows.extend(restraint_rows(s, r, false)),
                    _ => {}
                }
            }
            let mut q: Vec<[f64; DOF]> = Vec::new();
            for r in rows { if let Some(u) = orthonormal(&q, r) { q.push(u); } }
            let mut free = Vec::new();
            for i in 0..DOF {
                let mut e = [0.0; DOF];
                e[i] = 1.0;
                let all: Vec<[f64; DOF]> = q.iter().chain(free.iter()).copied().collect();
                if let Some(u) = orthonormal(&all, e) { free.push(u); }
            }
            free
        })
        .collect()
}

fn orthonormal(q: &[[f64; DOF]], mut r: [f64; DOF]) -> Option<[f64; DOF]> {
    let scale = r.iter().map(|v| v * v).sum::<f64>().sqrt();
    for _ in 0..2 {
        for u in q {
            let d: f64 = (0..DOF).map(|i| r[i] * u[i]).sum();
            for i in 0..DOF { r[i] -= d * u[i]; }
        }
    }
    let norm = r.iter().map(|v| v * v).sum::<f64>().sqrt();
    if norm.is_nan() || norm <= 1e-8 * scale.max(1e-300) { return None; }
    Some(r.map(|v| v / norm))
}

#[allow(clippy::too_many_arguments)]
fn assemble(input: &MemberBucklingInput, s: &MemberBucklingSection, xs: &[f64], ends: &[([f64; 3], [f64; 3])], basis: &[Vec<[f64; DOF]>], offsets: &[usize], n: usize, band: usize) -> (Vec<f64>, Vec<f64>) {
    let (e, g) = (input.e, input.g);
    let r0 = (s.iy + s.iz) / s.a + s.ys * s.ys + s.zs * s.zs;
    let iw = s.iw.max(1e-9 * g * s.it.max(1e-12 * s.iz) * xs[xs.len() - 1].powi(2) / e);
    let w = band + 1;
    let mut k = vec![0.0; n * w];
    let mut gm = vec![0.0; n * w];
    for el in 0..xs.len() - 1 {
        let h = xs[el + 1] - xs[el];
        let (fa, fb) = ends[el];
        let mut ke = [[0.0; 12]; 12];
        let mut ge = [[0.0; 12]; 12];
        for &(xi, wt) in &GAUSS {
            let (nn, d1, d2) = hermite(xi, h);
            let lin = |i: usize| fa[i] + xi * (fb[i] - fa[i]);
            let (axial, my, mz) = (lin(0), lin(1), lin(2));
            let wh = wt * h;
            for a in 0..4 {
                for b in 0..4 {
                    let (v, w, p) = (at(0, a), at(1, a), at(2, a));
                    let (vb, wb, pb) = (at(0, b), at(1, b), at(2, b));
                    ke[v][vb] += wh * e * s.iz * d2[a] * d2[b];
                    ke[w][wb] += wh * e * s.iy * d2[a] * d2[b];
                    ke[p][pb] += wh * (g * s.it * d1[a] * d1[b] + e * iw * d2[a] * d2[b]);
                    ge[v][vb] += wh * axial * d1[a] * d1[b];
                    ge[w][wb] += wh * axial * d1[a] * d1[b];
                    ge[p][pb] += wh * (axial * r0 - my * s.beta_y - mz * s.beta_z) * d1[a] * d1[b];
                    let vp = wh * (axial * s.zs * d1[a] * d1[b] - my * d2[a] * nn[b]);
                    let wp = wh * (-axial * s.ys * d1[a] * d1[b] + mz * d2[a] * nn[b]);
                    ge[v][pb] += vp;
                    ge[pb][v] += vp;
                    ge[w][pb] += wp;
                    ge[pb][w] += wp;
                }
            }
        }
        let nodes = [el, el + 1];
        let cols: Vec<(usize, usize, [f64; DOF])> = nodes
            .iter()
            .enumerate()
            .flat_map(|(side, &nd)| basis[nd].iter().enumerate().map(move |(j, b)| (side, offsets[nd] + j, *b)))
            .collect();
        let project = |m: &[[f64; 12]; 12], ca: &(usize, usize, [f64; DOF]), cb: &(usize, usize, [f64; DOF])| {
            let mut sum = 0.0;
            for i in 0..DOF {
                if ca.2[i] == 0.0 { continue; }
                for j in 0..DOF {
                    if cb.2[j] == 0.0 { continue; }
                    sum += ca.2[i] * m[ca.0 * DOF + i][cb.0 * DOF + j] * cb.2[j];
                }
            }
            sum
        };
        for ca in &cols {
            for cb in cols.iter().filter(|cb| cb.1 <= ca.1) {
                k[ca.1 * w + ca.1 - cb.1] += project(&ke, ca, cb);
                gm[ca.1 * w + ca.1 - cb.1] += project(&ge, ca, cb);
            }
        }
    }
    for i in 1..xs.len() - 1 {
        let slope = |c: usize, el: usize| (ends[el].1[c] - ends[el].0[c]) / (xs[el + 1] - xs[el]);
        let pz = -(slope(1, i) - slope(1, i - 1));
        let py = -(slope(2, i) - slope(2, i - 1));
        let hz = if pz > 0.0 { s.z_max - s.zs } else { s.z_min - s.zs };
        let hy = if py > 0.0 { s.y_max - s.ys } else { s.y_min - s.ys };
        let c = -(pz * hz + py * hy);
        if c == 0.0 { continue; }
        for (a, ba) in basis[i].iter().enumerate() {
            for (b, bb) in basis[i].iter().enumerate().take(a + 1) {
                gm[(offsets[i] + a) * w + a - b] += c * ba[4] * bb[4];
            }
        }
    }
    (k, gm)
}

/// The element index, node-major [v, v', w, w', φ, φ'] at each end, of `field` (0 v, 1 w, 2 φ)
/// and Hermite function `a` of (q1, q1', q2, q2').
fn at(field: usize, a: usize) -> usize { (a / 2) * DOF + field * 2 + a % 2 }

/// Cubic Hermite N, N', N'' at ξ on an element of length h, on (q1, q1', q2, q2').
fn hermite(xi: f64, h: f64) -> ([f64; 4], [f64; 4], [f64; 4]) {
    let (x2, x3) = (xi * xi, xi * xi * xi);
    let nn = [1.0 - 3.0 * x2 + 2.0 * x3, h * (xi - 2.0 * x2 + x3), 3.0 * x2 - 2.0 * x3, h * (-x2 + x3)];
    let d1 = [(-6.0 * xi + 6.0 * x2) / h, 1.0 - 4.0 * xi + 3.0 * x2, (6.0 * xi - 6.0 * x2) / h, -2.0 * xi + 3.0 * x2];
    let d2 = [(-6.0 + 12.0 * xi) / (h * h), (-4.0 + 6.0 * xi) / h, (6.0 - 12.0 * xi) / (h * h), (-2.0 + 6.0 * xi) / h];
    (nn, d1, d2)
}

/// K + λ·G into `out`, both in the lower band layout `[i·(band+1) + i − j]`.
fn shift_into(k: &[f64], g: &[f64], lambda: f64, out: &mut [f64]) {
    for ((o, a), b) in out.iter_mut().zip(k).zip(g) { *o = a + lambda * b; }
}

/// In-place Cholesky of a symmetric band matrix in the lower band layout; false when it is not
/// positive definite.
fn cholesky_band(a: &mut [f64], n: usize, band: usize) -> bool {
    let w = band + 1;
    for j in 0..n {
        let lo = j.saturating_sub(band);
        let mut d = a[j * w];
        for k in lo..j { let l = a[j * w + j - k]; d -= l * l; }
        if !d.is_finite() || d <= 0.0 { return false; }
        let d = d.sqrt();
        a[j * w] = d;
        for i in j + 1..(j + w).min(n) {
            let mut sum = a[i * w + i - j];
            for k in i.saturating_sub(band).max(lo)..j { sum -= a[i * w + i - k] * a[j * w + j - k]; }
            a[i * w + i - j] = sum / d;
        }
    }
    true
}

fn solve_band(l: &[f64], n: usize, band: usize, b: &[f64]) -> Vec<f64> {
    let w = band + 1;
    let mut y = b.to_vec();
    for i in 0..n {
        for k in i.saturating_sub(band)..i { y[i] -= l[i * w + i - k] * y[k]; }
        y[i] /= l[i * w];
    }
    for i in (0..n).rev() {
        for k in i + 1..(i + w).min(n) { y[i] -= l[k * w + k - i] * y[k]; }
        y[i] /= l[i * w];
    }
    y
}

/// The buckled shape by inverse iteration on the factor of K + λ·G just below the critical λ.
fn mode_shape(l: &[f64], n: usize, band: usize, xs: &[f64], basis: &[Vec<[f64; DOF]>], offsets: &[usize]) -> Vec<MemberBucklingModePoint> {
    let mut y: Vec<f64> = (0..n).map(|i| 1.0 + 0.1 * (i % 7) as f64).collect();
    for _ in 0..4 {
        y = solve_band(l, n, band, &y);
        let norm = y.iter().fold(0.0f64, |m, v| m.max(v.abs()));
        if norm > 0.0 { y.iter_mut().for_each(|v| *v /= norm); }
    }
    let full: Vec<[f64; DOF]> = basis
        .iter()
        .zip(offsets)
        .map(|(b, &o)| {
            let mut u = [0.0; DOF];
            for (j, dir) in b.iter().enumerate() { for i in 0..DOF { u[i] += y[o + j] * dir[i]; } }
            u
        })
        .collect();
    xs.iter().zip(full).map(|(&x, u)| MemberBucklingModePoint { x, v: u[0], w: u[2], phi: u[4] }).collect()
}

/// A tee or an angle as the model draws it, in its local axes (y across, z up, from the outline's
/// own origin): a tee's flange on top of its stem, an angle's long leg up and its short leg along
/// y from the heel. `h`, `b`: the outline's extent along z and y.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind")]
pub enum OpenOutline {
    T { h: f64, b: f64, tw: f64, tf: f64 },
    L { h: f64, b: f64, t: f64 },
}

/// Where a restraint holds the section, in the model's terms.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum OpenPoint {
    /// The outline's highest edge (+z), the face `top` bracing names.
    Top,
    Bottom,
    ShearCentre,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum OpenDirection { Y, Z, Both, None }

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenRestraint {
    pub x: f64,
    #[serde(default)]
    pub to: Option<f64>,
    pub at: OpenPoint,
    pub dir: OpenDirection,
    #[serde(default)]
    pub twist: bool,
}

/// One straight tee or angle member in the model's local axes: forces with my compressing +z and
/// mz compressing +y, n tension positive. The section's area, torsion constant and inertias are
/// the model's; the outline gives the principal frame, the shear centre, βy, βz and Iw, its
/// inertias scaled to the model's as the catalogue's fillets require.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenMemberInput {
    pub length: f64,
    pub e: f64,
    pub g: f64,
    pub outline: OpenOutline,
    pub a: f64,
    pub iy: f64,
    pub iz: f64,
    pub it: f64,
    pub stations: Vec<MemberBucklingStation>,
    pub restraints: Vec<OpenRestraint>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct OpenModePoint {
    pub x: f64,
    /// The shear centre's displacement along the model's local y and z, and the twist.
    pub uy: f64,
    pub uz: f64,
    pub phi: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct OpenMemberResult {
    pub factor: Option<f64>,
    /// The orientation that governs: whether the outline is mirrored across z (y → −y) and across y.
    pub mirror_y: bool,
    pub mirror_z: bool,
    /// The major principal axis's angle from local y, rad.
    pub theta: f64,
    pub beta_y: f64,
    pub beta_z: f64,
    pub elements: usize,
    pub mode: Vec<OpenModePoint>,
}

type Plates = (Vec<[f64; 4]>, [f64; 2], f64);

/// The rectangles of the outline (y0, y1, z0, z1), its shear centre and Iw, thin-walled.
fn outline_plates(o: &OpenOutline) -> Result<Plates, String> {
    match *o {
        OpenOutline::T { h, b, tw, tf } => {
            if !(h > 0.0 && b > 0.0 && tw > 0.0 && tf > 0.0 && tf < h && tw < b) {
                return Err("member buckling: the tee's dimensions are not a tee".into());
            }
            let rects = vec![[-b / 2.0, b / 2.0, h - tf, h], [-tw / 2.0, tw / 2.0, 0.0, h - tf]];
            let iw = tf.powi(3) * b.powi(3) / 144.0 + tw.powi(3) * (h - tf / 2.0).powi(3) / 36.0;
            Ok((rects, [0.0, h - tf / 2.0], iw))
        }
        OpenOutline::L { h, b, t } => {
            if !(h > 0.0 && b > 0.0 && t > 0.0 && 2.0 * t < h.min(b)) {
                return Err("member buckling: the angle's dimensions are not an angle".into());
            }
            let rects = vec![[0.0, t, 0.0, h], [t, b, 0.0, t]];
            let iw = t.powi(3) * ((h - t / 2.0).powi(3) + (b - t / 2.0).powi(3)) / 36.0;
            Ok((rects, [t / 2.0, t / 2.0], iw))
        }
    }
}

/// Integral over rectangles of a polynomial up to cubic in (y, z), measured from `c`: exact with
/// two Gauss points a side.
fn integrate(rects: &[[f64; 4]], c: [f64; 2], f: &dyn Fn(f64, f64) -> f64) -> f64 {
    let g = 1.0 / 3f64.sqrt();
    let mut sum = 0.0;
    for &[y0, y1, z0, z1] in rects {
        let (ym, zm, hy, hz) = ((y0 + y1) / 2.0, (z0 + z1) / 2.0, (y1 - y0) / 2.0, (z1 - z0) / 2.0);
        for a in [-g, g] {
            for b in [-g, g] { sum += f(ym + a * hy - c[0], zm + b * hz - c[1]) * (y1 - y0) * (z1 - z0) / 4.0; }
        }
    }
    sum
}

/// The critical factor of a tee or an angle in the orientation that gives the least one.
pub fn open_member_buckling(input: &OpenMemberInput) -> Result<OpenMemberResult, String> {
    let (base, sc0, iw) = outline_plates(&input.outline)?;
    let mirrors: &[(bool, bool)] = match input.outline {
        OpenOutline::T { .. } => &[(false, false), (false, true)],
        OpenOutline::L { .. } => &[(false, false), (true, false), (false, true), (true, true)],
    };
    let mut best: Option<OpenMemberResult> = None;
    for &(my_, mz_) in mirrors {
        let flip = |y: f64, z: f64| [if my_ { -y } else { y }, if mz_ { -z } else { z }];
        let rects: Vec<[f64; 4]> = base
            .iter()
            .map(|r| { let a = flip(r[0], r[2]); let b = flip(r[1], r[3]); [a[0].min(b[0]), a[0].max(b[0]), a[1].min(b[1]), a[1].max(b[1])] })
            .collect();
        let sc = flip(sc0[0], sc0[1]);
        let r = oriented(input, &rects, sc, iw)?;
        let worse = match (&best, r.factor) {
            (None, _) => true,
            (Some(b), Some(f)) => b.factor.is_none_or(|bf| f < bf),
            (Some(_), None) => false,
        };
        if worse { best = Some(OpenMemberResult { mirror_y: my_, mirror_z: mz_, ..r }); }
    }
    best.ok_or_else(|| "member buckling: no orientation".into())
}

fn oriented(input: &OpenMemberInput, rects: &[[f64; 4]], sc: [f64; 2], iw: f64) -> Result<OpenMemberResult, String> {
    let area: f64 = rects.iter().map(|r| (r[1] - r[0]) * (r[3] - r[2])).sum();
    let cy = rects.iter().map(|r| (r[1] - r[0]) * (r[3] - r[2]) * (r[0] + r[1]) / 2.0).sum::<f64>() / area;
    let cz = rects.iter().map(|r| (r[1] - r[0]) * (r[3] - r[2]) * (r[2] + r[3]) / 2.0).sum::<f64>() / area;
    let c0 = [cy, cz];
    let (iyy, izz, iyz) = (integrate(rects, c0, &|_, z| z * z), integrate(rects, c0, &|y, _| y * y), integrate(rects, c0, &|y, z| y * z));
    let theta = 0.5 * (-2.0 * iyz).atan2(iyy - izz);
    let (c, s) = (theta.cos(), theta.sin());
    let to_p = move |y: f64, z: f64| [c * y + s * z, -s * y + c * z];
    let ip_y = integrate(rects, c0, &|y, z| to_p(y, z)[1].powi(2));
    let ip_z = integrate(rects, c0, &|y, z| to_p(y, z)[0].powi(2));
    let scale = (input.iy + input.iz) / (ip_y + ip_z);
    let s_p = to_p(sc[0] - cy, sc[1] - cz);
    let beta_y = integrate(rects, c0, &|y, z| { let p = to_p(y, z); p[1] * (p[0] * p[0] + p[1] * p[1]) }) / ip_y - 2.0 * s_p[1];
    let beta_z = integrate(rects, c0, &|y, z| { let p = to_p(y, z); p[0] * (p[0] * p[0] + p[1] * p[1]) }) / ip_z - 2.0 * s_p[0];
    let corners: Vec<[f64; 2]> = rects.iter().flat_map(|r| [[r[0], r[2]], [r[1], r[2]], [r[0], r[3]], [r[1], r[3]]]).map(|[y, z]| to_p(y - cy, z - cz)).collect();
    let ext = |i: usize, hi: bool| corners.iter().map(|p| p[i]).fold(if hi { f64::MIN } else { f64::MAX }, |a, b| if hi { a.max(b) } else { a.min(b) });
    let section = MemberBucklingSection {
        a: input.a, iy: ip_y * scale, iz: ip_z * scale, it: input.it, iw,
        ys: s_p[0], zs: s_p[1], beta_y, beta_z,
        y_min: ext(0, false), y_max: ext(0, true), z_min: ext(1, false), z_max: ext(1, true),
    };
    let z_top = rects.iter().map(|r| r[3]).fold(f64::MIN, f64::max);
    let z_bot = rects.iter().map(|r| r[2]).fold(f64::MAX, f64::min);
    let face = |z: f64| {
        let on: Vec<&[f64; 4]> = rects.iter().filter(|r| (r[3] - z).abs() < 1e-12 || (r[2] - z).abs() < 1e-12).collect();
        let (lo, hi) = on.iter().fold((f64::MAX, f64::MIN), |(a, b), r| (a.min(r[0]), b.max(r[1])));
        to_p((lo + hi) / 2.0 - cy, z - cz)
    };
    let (top, bottom) = (face(z_top), face(z_bot));
    let dir_y = [c, -s];
    let dir_z = [s, c];
    let restraints: Vec<MemberBucklingRestraint> = input
        .restraints
        .iter()
        .flat_map(|r| {
            let point = match r.at { OpenPoint::Top => Some(top), OpenPoint::Bottom => Some(bottom), OpenPoint::ShearCentre => None };
            let dirs: Vec<Option<[f64; 2]>> = match r.dir { OpenDirection::Y => vec![Some(dir_y)], OpenDirection::Z => vec![Some(dir_z)], OpenDirection::Both => vec![None], OpenDirection::None => vec![] };
            let mut out: Vec<MemberBucklingRestraint> = dirs.into_iter().map(|dir| MemberBucklingRestraint { x: r.x, to: r.to, point, dir, lateral: None, twist: false }).collect();
            if r.twist { out.push(MemberBucklingRestraint { x: r.x, to: r.to, point: None, dir: None, lateral: Some(false), twist: true }); }
            out
        })
        .collect();
    let stations: Vec<MemberBucklingStation> = input
        .stations
        .iter()
        .map(|p| MemberBucklingStation { x: p.x, n: p.n, mz: c * p.mz + s * p.my, my: -s * p.mz + c * p.my })
        .collect();
    let r = member_buckling(&MemberBucklingInput { length: input.length, e: input.e, g: input.g, section, stations, restraints })?;
    let mode = r.mode.iter().map(|m| OpenModePoint { x: m.x, uy: c * m.v - s * m.w, uz: s * m.v + c * m.w, phi: m.phi }).collect();
    Ok(OpenMemberResult { factor: r.factor, mirror_y: false, mirror_z: false, theta, beta_y, beta_z, elements: r.elements, mode })
}
