use crate::cases::{Grid, Kind, Model};
use crate::net::P3;
use serde::{Deserialize, Serialize};

fn sub(a: P3, b: P3) -> P3 {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
fn add(a: P3, b: P3) -> P3 {
    [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}
fn scale(a: P3, s: f64) -> P3 {
    [a[0] * s, a[1] * s, a[2] * s]
}
fn dot(a: P3, b: P3) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
fn cross(a: P3, b: P3) -> P3 {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
fn unit(a: P3) -> P3 {
    let n = dot(a, a).sqrt().max(1e-300);
    scale(a, 1. / n)
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct Stat {
    pub count: usize,
    pub max_abs: f64,
    pub rms: f64,
    pub mean: f64,
    pub std: f64,
    pub min: f64,
    pub max: f64,
}

impl Stat {
    pub fn of(values: impl IntoIterator<Item = f64>) -> Self {
        let v: Vec<f64> = values.into_iter().filter(|x| x.is_finite()).collect();
        if v.is_empty() {
            return Self::default();
        }
        let n = v.len() as f64;
        let mean = v.iter().sum::<f64>() / n;
        Self {
            count: v.len(),
            max_abs: v.iter().map(|x| x.abs()).fold(0., f64::max),
            rms: (v.iter().map(|x| x * x).sum::<f64>() / n).sqrt(),
            mean,
            std: (v.iter().map(|x| (x - mean) * (x - mean)).sum::<f64>() / n).sqrt(),
            min: v.iter().cloned().fold(f64::INFINITY, f64::min),
            max: v.iter().cloned().fold(f64::NEG_INFINITY, f64::max),
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Fields {
    pub cells: Vec<[usize; 4]>,
    pub cell_ij: Vec<[usize; 2]>,
    pub e_minus_g: Vec<f64>,
    pub f_ratio: Vec<f64>,
    pub interior_cell: Vec<bool>,
    pub min_stress: Vec<f64>,
    pub mean_curvature: Vec<f64>,
    pub twist: Vec<f64>,
    pub interior_node: Vec<bool>,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct Summary {
    pub e_minus_g: Stat,
    pub f_ratio: Stat,
    pub mean_curvature: Stat,
    pub twist: Stat,
    pub edge_cosine: Stat,
    pub cable_normal_curvature: Stat,
    pub rhombus_f: Stat,
    pub min_stress: Stat,
}

fn rel(grid: &Grid, i: usize, j: usize, di: i64, dj: i64) -> Option<usize> {
    grid.at(i as i64 + di, j as i64 + dj)
}

fn block_ok(grid: &Grid, i: usize, j: usize, lo: i64, hi: i64, no_edge: bool) -> bool {
    for di in lo..=hi {
        for dj in lo..=hi {
            match rel(grid, i, j, di, dj) {
                Some(k) if !(no_edge && grid.edge[k]) => {}
                _ => return false,
            }
        }
    }
    true
}

fn solve6(mut a: [[f64; 7]; 6]) -> Option<[f64; 6]> {
    for c in 0..6 {
        let p = (c..6).max_by(|&r, &s| a[r][c].abs().partial_cmp(&a[s][c].abs()).unwrap())?;
        if a[p][c].abs() < 1e-14 {
            return None;
        }
        a.swap(c, p);
        for r in 0..6 {
            if r != c {
                let f = a[r][c] / a[c][c];
                for k in c..7 {
                    a[r][k] -= f * a[c][k];
                }
            }
        }
    }
    let mut x = [0.; 6];
    for r in 0..6 {
        x[r] = a[r][6] / a[r][r];
    }
    Some(x)
}

fn mean_curvature_index(grid: &Grid, x: &[P3], i: usize, j: usize) -> Option<f64> {
    let c = rel(grid, i, j, 0, 0)?;
    let p0 = x[c];
    let du = sub(x[rel(grid, i, j, 1, 0)?], x[rel(grid, i, j, -1, 0)?]);
    let dv = sub(x[rel(grid, i, j, 0, 1)?], x[rel(grid, i, j, 0, -1)?]);
    let n = unit(cross(du, dv));
    let e1 = unit(sub(du, scale(n, dot(du, n))));
    let e2 = cross(n, e1);
    let h = 0.25 * (dot(du, du).sqrt() + dot(dv, dv).sqrt());
    let mut m = [[0.; 7]; 6];
    for di in -2..=2 {
        for dj in -2..=2 {
            let k = rel(grid, i, j, di, dj)?;
            let d = sub(x[k], p0);
            let (s, t, z) = (dot(d, e1) / h, dot(d, e2) / h, dot(d, n) / h);
            let row = [1., s, t, 0.5 * s * s, s * t, 0.5 * t * t];
            for r in 0..6 {
                for q in 0..6 {
                    m[r][q] += row[r] * row[q];
                }
                m[r][6] += row[r] * z;
            }
        }
    }
    let [_, d, e, a, b, cc] = solve6(m)?;
    let w = 1. + d * d + e * e;
    let (eg, fg, gg) = (1. + d * d, d * e, 1. + e * e);
    let (l, mm, nn) = (a / w.sqrt(), b / w.sqrt(), cc / w.sqrt());
    let det = eg * gg - fg * fg;
    let hm = (l * gg - 2. * mm * fg + nn * eg) / (2. * det);
    let k = (l * nn - mm * mm) / det;
    let spread = (hm * hm - k).max(0.).sqrt().max(hm.abs());
    if spread < 1e-14 {
        return None;
    }
    Some(hm / spread)
}

fn twist_ratio(grid: &Grid, x: &[P3], i: usize, j: usize) -> Option<f64> {
    let g = |di, dj| rel(grid, i, j, di, dj).map(|k| x[k]);
    let c = g(0, 0)?;
    let (ip, im, jp, jm) = (g(1, 0)?, g(-1, 0)?, g(0, 1)?, g(0, -1)?);
    let (pp, pm, mp, mm) = (g(1, 1)?, g(1, -1)?, g(-1, 1)?, g(-1, -1)?);
    let n = unit(cross(sub(ip, im), sub(jp, jm)));
    let xuu = sub(add(ip, im), scale(c, 2.));
    let xvv = sub(add(jp, jm), scale(c, 2.));
    let xuv = scale(sub(add(pp, mm), add(pm, mp)), 0.25);
    let (e, f, gg) = (dot(xuu, n), dot(xuv, n), dot(xvv, n));
    let d = f.abs() + 0.5 * (e.abs() + gg.abs());
    if d < 1e-14 {
        return None;
    }
    Some(f.abs() / d)
}

pub fn fields(model: &Model, x: &[P3]) -> Fields {
    let grid = &model.grid;
    let mut out = Fields {
        cells: vec![],
        cell_ij: vec![],
        e_minus_g: vec![],
        f_ratio: vec![],
        interior_cell: vec![],
        min_stress: vec![],
        mean_curvature: vec![f64::NAN; x.len()],
        twist: vec![f64::NAN; x.len()],
        interior_node: vec![false; x.len()],
    };
    for i in 0..grid.ni {
        for j in 0..grid.nj {
            let corners = [rel(grid, i, j, 0, 0), rel(grid, i, j, 1, 0), rel(grid, i, j, 1, 1), rel(grid, i, j, 0, 1)];
            if let [Some(a), Some(b), Some(c), Some(d)] = corners {
                let xu = scale(add(sub(x[b], x[a]), sub(x[c], x[d])), 0.5);
                let xv = scale(add(sub(x[d], x[a]), sub(x[c], x[b])), 0.5);
                let (e, f, g) = (dot(xu, xu), dot(xu, xv), dot(xv, xv));
                out.cells.push([a, b, c, d]);
                out.cell_ij.push([i, j]);
                out.e_minus_g.push((e - g) / (e + g));
                out.f_ratio.push(f / (e + g));
                out.interior_cell.push(block_ok(grid, i, j, -2, 3, true));
                let e1 = unit(xu);
                let n = unit(cross(xu, xv));
                let e2 = cross(n, e1);
                let area = dot(cross(xu, xv), n).abs().max(1e-300);
                let q = 1.;
                let s11 = q * (dot(xu, e1).powi(2) + dot(xv, e1).powi(2)) / area;
                let s22 = q * (dot(xu, e2).powi(2) + dot(xv, e2).powi(2)) / area;
                let s12 = q * (dot(xu, e1) * dot(xu, e2) + dot(xv, e1) * dot(xv, e2)) / area;
                let zc = (x[a][2] + x[b][2] + x[c][2] + x[d][2]) / 4.;
                let iso = if model.net.film.active() { model.net.film.stress_at(zc) } else { 0. };
                let mean = 0.5 * (s11 + s22);
                let radius = (0.25 * (s11 - s22).powi(2) + s12 * s12).sqrt();
                out.min_stress.push(mean - radius + iso);
            }
            if let Some(k) = rel(grid, i, j, 0, 0) {
                if model.net.fixed[k] {
                    continue;
                }
                out.interior_node[k] = block_ok(grid, i, j, -3, 3, true);
                if let Some(h) = mean_curvature_index(grid, x, i, j) {
                    out.mean_curvature[k] = h;
                }
                if let Some(t) = twist_ratio(grid, x, i, j) {
                    out.twist[k] = t;
                }
            }
        }
    }
    out
}

pub fn edge_checks(model: &Model, x: &[P3]) -> (Stat, Stat) {
    let grid = &model.grid;
    let mut cosines = Vec::new();
    let mut normal = Vec::new();
    if !matches!(model.params.kind, Kind::Asymptotic | Kind::Rhombi) {
        return (Stat::default(), Stat::default());
    }
    let m = grid.ni - 1;
    if model.params.kind == Kind::Rhombi {
        return (Stat::default(), Stat::default());
    }
    let target = 0.;
    for k in 2..m - 1 {
        for (node, inner, prev, next, sign) in [
            ([k, 0], [k, 1], [k - 1, 0], [k + 1, 0], 1.),
            ([k, m], [k, m - 1], [k - 1, m], [k + 1, m], -1.),
            ([0, k], [1, k], [0, k - 1], [0, k + 1], 1.),
            ([m, k], [m - 1, k], [m, k - 1], [m, k + 1], -1.),
        ] {
            let g = |p: [usize; 2]| grid.at(p[0] as i64, p[1] as i64).map(|i| x[i]).unwrap();
            let (c, d, a, b) = (g(node), g(inner), g(prev), g(next));
            let t = unit(sub(b, a));
            let s = unit(sub(d, c));
            cosines.push(sign * dot(s, t) - target);
            let nrm = unit(cross(t, s));
            let kappa = sub(add(a, b), scale(c, 2.));
            let kn = dot(kappa, kappa).sqrt();
            if kn > 1e-12 {
                normal.push(dot(kappa, nrm) / kn);
            }
        }
    }
    (Stat::of(cosines), Stat::of(normal))
}

pub fn summary(model: &Model, x: &[P3], f: &Fields) -> Summary {
    let pick = |v: &[f64], m: &[bool]| v.iter().zip(m).filter(|(_, &k)| k).map(|(v, _)| *v).collect::<Vec<_>>();
    let (edge_cosine, cable_normal_curvature) = edge_checks(model, x);
    Summary {
        e_minus_g: Stat::of(pick(&f.e_minus_g, &f.interior_cell)),
        f_ratio: Stat::of(pick(&f.f_ratio, &f.interior_cell)),
        mean_curvature: Stat::of(pick(&f.mean_curvature, &f.interior_node)),
        twist: Stat::of(pick(&f.twist, &f.interior_node)),
        edge_cosine,
        cable_normal_curvature,
        min_stress: Stat::of(f.min_stress.iter().copied()),
        rhombus_f: if model.params.kind == Kind::Rhombi {
            let l2 = crate::cases::rhombus_length(&model.params).powi(2);
            Stat::of(f.cells.iter().zip(&f.interior_cell).filter(|(_, &k)| k).map(|(c, _)| {
                let [a, b, cc, d] = *c;
                let xu = scale(add(sub(x[b], x[a]), sub(x[cc], x[d])), 0.5);
                let xv = scale(add(sub(x[d], x[a]), sub(x[cc], x[b])), 0.5);
                dot(xu, xv) / l2
            }))
        } else {
            Stat::default()
        },
    }
}
