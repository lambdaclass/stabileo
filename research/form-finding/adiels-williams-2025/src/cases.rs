use crate::net::{EdgeShear, Film, Net, RelaxOptions, P3};
use crate::rng::SplitMix64;
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum Kind {
    Principal,
    Asymptotic,
    Rhombi,
    CableNet,
    HangingShell,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Params {
    pub kind: Kind,
    pub a: f64,
    pub b: f64,
    pub top_height: f64,
    pub side_height: f64,
    pub edge_tension: f64,
    pub step_size: usize,
    pub seed: u64,
    pub random_start: bool,
    pub rhombus_cos: f64,
    pub masts: usize,
    pub mast_height: f64,
    pub ring_radius: f64,
    pub weight: f64,
    pub compression: f64,
    pub openings: usize,
}

impl Default for Params {
    fn default() -> Self {
        Self::paper(Kind::Principal)
    }
}

impl Params {
    pub fn paper(kind: Kind) -> Self {
        let base = Self {
            kind,
            a: 500.,
            b: 200.,
            top_height: 150.,
            side_height: -150.,
            edge_tension: 5.,
            step_size: 3,
            seed: 1,
            random_start: true,
            rhombus_cos: 0.,
            masts: 3,
            mast_height: 400.,
            ring_radius: 0.06,
            weight: 0.6,
            compression: 0.3,
            openings: 4,
        };
        match kind {
            Kind::Principal | Kind::Asymptotic => base,
            Kind::Rhombi => Self { rhombus_cos: 0.4, ..base },
            Kind::CableNet => Self { edge_tension: 0.25, ..base },
            Kind::HangingShell => Self { b: 400., random_start: false, ..base },
        }
    }

    pub fn check(&self) -> Result<(), String> {
        let finite = [
            self.a,
            self.b,
            self.top_height,
            self.side_height,
            self.edge_tension,
            self.rhombus_cos,
            self.mast_height,
            self.ring_radius,
            self.weight,
            self.compression,
        ]
        .iter()
        .all(|v| v.is_finite());
        if !finite {
            return Err("parameters must be finite".into());
        }
        if !(50. ..=2000.).contains(&self.a) || !(50. ..=2000.).contains(&self.b) {
            return Err("a and b must lie in [50, 2000]".into());
        }
        if self.top_height.abs() > 2000. || self.side_height.abs() > 2000. {
            return Err("support heights must lie in [-2000, 2000]".into());
        }
        if !(0.02..=50.).contains(&self.edge_tension) {
            return Err("edge tension must lie in [0.02, 50] times a".into());
        }
        if !(1..=4).contains(&self.step_size) {
            return Err("grid density (stepSize) must be 1 to 4".into());
        }
        if !(-0.8..=0.8).contains(&self.rhombus_cos) {
            return Err("rhombus cosine must lie in [-0.8, 0.8]".into());
        }
        if !(1..=3).contains(&self.masts) || !(0.03..=0.2).contains(&self.ring_radius) || !(0. ..=2000.).contains(&self.mast_height) {
            return Err("cable net: 1 to 3 masts, ring radius in [0.03, 0.2], mast height in [0, 2000]".into());
        }
        if !(0. ..=2.).contains(&self.weight) || !(0. ..=0.9).contains(&self.compression) || !(self.openings == 2 || self.openings == 4) {
            return Err("hanging shell: weight in [0, 2], compression in [0, 0.9], 2 or 4 openings".into());
        }
        Ok(())
    }

    pub fn sketch_n(&self) -> usize {
        let step = 1 + 2 * self.step_size;
        let half_minus_one = 10 * step - 1;
        2 * half_minus_one + 1
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Grid {
    pub ni: usize,
    pub nj: usize,
    pub node: Vec<Option<usize>>,
    pub ij: Vec<Option<[usize; 2]>>,
    pub edge: Vec<bool>,
    pub line_every: usize,
    pub line_offset: usize,
}

impl Grid {
    pub fn at(&self, i: i64, j: i64) -> Option<usize> {
        if i < 0 || j < 0 || i as usize >= self.ni || j as usize >= self.nj {
            return None;
        }
        self.node[i as usize * self.nj + j as usize]
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Model {
    pub params: Params,
    pub net: Net,
    pub start: Vec<P3>,
    pub reference_shape: Vec<P3>,
    pub grid: Grid,
    pub supports: Vec<usize>,
    pub inverted: bool,
}

impl Model {
    pub fn relax_options(&self) -> RelaxOptions {
        let damping = match self.params.kind {
            Kind::HangingShell => 0.97,
            _ => 0.985,
        };
        RelaxOptions { damping, ..RelaxOptions::default() }
    }

    pub fn initial(&self) -> Vec<P3> {
        self.start.clone()
    }
}

struct Builder {
    x: Vec<P3>,
    fixed: Vec<bool>,
    ij: Vec<Option<[usize; 2]>>,
    edge: Vec<bool>,
}

impl Builder {
    fn node(&mut self, p: P3, fixed: bool, ij: Option<[usize; 2]>, edge: bool) -> usize {
        self.x.push(p);
        self.fixed.push(fixed);
        self.ij.push(ij);
        self.edge.push(edge);
        self.x.len() - 1
    }
}

fn randomised(shape: &[P3], fixed: &[bool], p: &Params) -> Vec<P3> {
    if !p.random_start {
        return shape.to_vec();
    }
    let mut rng = SplitMix64::new(p.seed);
    shape
        .iter()
        .zip(fixed)
        .map(|(x, &f)| {
            let r = [rng.uniform(-p.a / 2., p.a / 2.), rng.uniform(-p.a / 2., p.a / 2.), rng.uniform(-p.a / 2., p.a / 2.)];
            if f {
                *x
            } else {
                r
            }
        })
        .collect()
}

pub fn build(p: &Params) -> Result<Model, String> {
    p.check()?;
    match p.kind {
        Kind::Principal => Ok(principal(p)),
        Kind::Asymptotic | Kind::Rhombi => Ok(asymptotic(p)),
        Kind::CableNet => Ok(cable_net(p)),
        Kind::HangingShell => Ok(hanging_shell(p)),
    }
}

fn sketch_supports(p: &Params) -> [P3; 4] {
    let n = p.sketch_n() as f64;
    let s = (n + 1.) / n;
    [
        [-p.a * s, 0., p.side_height * s],
        [0., -p.b * s, p.top_height * s],
        [p.a * s, 0., p.side_height * s],
        [0., p.b * s, p.top_height * s],
    ]
}

fn hypar(p: &Params, x: f64, y: f64) -> f64 {
    p.side_height * x * x / (p.a * p.a) + p.top_height * y * y / (p.b * p.b)
}

fn principal(p: &Params) -> Model {
    let n = p.sketch_n();
    let h = (n - 1) / 2;
    let size = n + 1;
    let mut b = Builder { x: vec![], fixed: vec![], ij: vec![], edge: vec![] };
    let mut node = vec![None; size * size];
    for i in 0..size {
        for j in 0..size {
            let (s, d) = (i + j, i as i64 - j as i64);
            if s < h || s > n + h + 1 || d.unsigned_abs() as usize > h + 1 {
                continue;
            }
            let edge = s == h || s == n + h + 1 || d.unsigned_abs() as usize == h + 1;
            let x = p.a * (2. * i as f64 - n as f64) / n as f64;
            let y = p.b * (2. * j as f64 - n as f64) / n as f64;
            node[i * size + j] = Some(b.node([x, y, hypar(p, x, y)], false, Some([i, j]), edge));
        }
    }
    let [left, bottom, right, top] = sketch_supports(p).map(|s| b.node(s, true, None, true));
    let at = |i: usize, j: usize| node[i * size + j].unwrap();
    let mut springs = Vec::new();
    for i in 0..size {
        for j in 0..size {
            if let Some(a) = node[i * size + j] {
                if i + 1 < size {
                    if let Some(c) = node[(i + 1) * size + j] {
                        springs.push([a, c]);
                    }
                }
                if j + 1 < size {
                    if let Some(c) = node[i * size + j + 1] {
                        springs.push([a, c]);
                    }
                }
            }
        }
    }
    let mut chains: Vec<Vec<usize>> = Vec::new();
    let mut chain = vec![bottom];
    chain.extend((0..=h).map(|j| at(j + h + 1, j)));
    chain.push(right);
    chains.push(chain);
    let mut chain = vec![top];
    chain.extend((0..=h).map(|k| at(h + 1 + k, n - k)));
    chain.push(right);
    chains.push(chain);
    let mut chain = vec![left];
    chain.extend((0..=h).map(|i| at(i, h + 1 + i)));
    chain.push(top);
    chains.push(chain);
    let mut chain = vec![left];
    chain.extend((0..=h).map(|i| at(i, h - i)));
    chain.push(bottom);
    chains.push(chain);
    let cables: Vec<[usize; 2]> = chains.iter().flat_map(|c| c.windows(2).map(|w| [w[0], w[1]])).collect();
    let tension = p.edge_tension * p.a;
    let net = Net {
        fixed: b.fixed.clone(),
        tension_coefficients: vec![1.; springs.len()],
        springs,
        cable_tensions: vec![tension; cables.len()],
        cables,
        ..Net::default()
    };
    let step = 1 + 2 * p.step_size;
    let start = randomised(&b.x, &b.fixed, p);
    Model {
        params: p.clone(),
        net,
        start,
        reference_shape: b.x,
        grid: Grid { ni: size, nj: size, node, ij: b.ij, edge: b.edge, line_every: step, line_offset: p.step_size },
        supports: vec![left, bottom, right, top],
        inverted: false,
    }
}

fn square_grid(b: &mut Builder, ni: usize, nj: usize, mut place: impl FnMut(usize, usize) -> Option<(P3, bool, bool)>) -> Vec<Option<usize>> {
    let mut node = vec![None; ni * nj];
    for i in 0..ni {
        for j in 0..nj {
            if let Some((p, fixed, edge)) = place(i, j) {
                node[i * nj + j] = Some(b.node(p, fixed, Some([i, j]), edge));
            }
        }
    }
    node
}

fn asymptotic(p: &Params) -> Model {
    let m = ((p.sketch_n() as f64) / std::f64::consts::SQRT_2).round() as usize;
    let size = m + 1;
    let [left, bottom, right, top] = sketch_supports(p);
    let mut b = Builder { x: vec![], fixed: vec![], ij: vec![], edge: vec![] };
    let node = square_grid(&mut b, size, size, |i, j| {
        let (u, v) = (i as f64 / m as f64, j as f64 / m as f64);
        let mut x = [0.; 3];
        for d in 0..3 {
            x[d] = (1. - u) * (1. - v) * left[d] + u * (1. - v) * bottom[d] + u * v * right[d] + (1. - u) * v * top[d];
        }
        let corner = (i == 0 || i == m) && (j == 0 || j == m);
        let edge = i == 0 || i == m || j == 0 || j == m;
        Some((x, corner, edge))
    });
    let at = |i: usize, j: usize| node[i * size + j].unwrap();
    let mut springs = Vec::new();
    let mut cables = Vec::new();
    for i in 0..size {
        for j in 0..size {
            if i < m {
                let e = [at(i, j), at(i + 1, j)];
                if j == 0 || j == m { cables.push(e) } else { springs.push(e) }
            }
            if j < m {
                let e = [at(i, j), at(i, j + 1)];
                if i == 0 || i == m { cables.push(e) } else { springs.push(e) }
            }
        }
    }
    let mut shear = Vec::new();
    let f0 = p.rhombus_cos * rhombus_length(p).powi(2);
    if p.kind == Kind::Rhombi && p.rhombus_cos != 0. {
        for k in 1..m {
            shear.push(EdgeShear { node: at(k, 0), inner: at(k, 1), prev: at(k - 1, 0), next: at(k + 1, 0), coefficient: f0 });
            shear.push(EdgeShear { node: at(k, m), inner: at(k, m - 1), prev: at(k - 1, m), next: at(k + 1, m), coefficient: -f0 });
            shear.push(EdgeShear { node: at(0, k), inner: at(1, k), prev: at(0, k - 1), next: at(0, k + 1), coefficient: f0 });
            shear.push(EdgeShear { node: at(m, k), inner: at(m - 1, k), prev: at(m, k - 1), next: at(m, k + 1), coefficient: -f0 });
        }
    }
    let tension = p.edge_tension * p.a;
    let net = Net {
        fixed: b.fixed.clone(),
        tension_coefficients: vec![1.; springs.len()],
        springs,
        cable_tensions: vec![tension; cables.len()],
        cables,
        shear,
        ..Net::default()
    };
    let step = 1 + 2 * p.step_size;
    let start = randomised(&b.x, &b.fixed, p);
    let supports = vec![at(0, 0), at(m, 0), at(m, m), at(0, m)];
    Model {
        params: p.clone(),
        net,
        start,
        reference_shape: b.x,
        grid: Grid { ni: size, nj: size, node, ij: b.ij, edge: b.edge, line_every: step, line_offset: (m % step) / 2 },
        supports,
        inverted: false,
    }
}

pub fn rhombus_length(p: &Params) -> f64 {
    let m = ((p.sketch_n() as f64) / std::f64::consts::SQRT_2).round();
    let n = p.sketch_n() as f64;
    p.a.hypot(p.b) * (n + 1.) / n / m
}

fn mast_centres(p: &Params) -> Vec<[f64; 2]> {
    let r = 0.42 * p.a;
    match p.masts {
        1 => vec![[0., 0.]],
        2 => vec![[-r, 0.], [r, 0.]],
        _ => (0..3)
            .map(|k| {
                let t = std::f64::consts::FRAC_PI_2 + k as f64 * 2. * std::f64::consts::PI / 3.;
                [r * t.cos(), r * t.sin()]
            })
            .collect(),
    }
}

fn cable_net(p: &Params) -> Model {
    let m = (p.sketch_n() / 2) & !1;
    let size = m + 1;
    let half = p.a;
    let centres = mast_centres(p);
    let radius = p.ring_radius * 2. * half;
    let pos = |i: usize, j: usize| [half * (2. * i as f64 / m as f64 - 1.), half * (2. * j as f64 / m as f64 - 1.)];
    let inside = |i: usize, j: usize| {
        let [x, y] = pos(i, j);
        centres.iter().any(|c| (x - c[0]).hypot(y - c[1]) < radius)
    };
    let anchor_every = m / 2;
    let mut b = Builder { x: vec![], fixed: vec![], ij: vec![], edge: vec![] };
    let node = square_grid(&mut b, size, size, |i, j| {
        if inside(i, j) {
            return None;
        }
        let [x, y] = pos(i, j);
        let boundary = i == 0 || i == m || j == 0 || j == m;
        let anchor = boundary && i % anchor_every == 0 && j % anchor_every == 0;
        let ring = [(1i64, 0i64), (-1, 0), (0, 1), (0, -1)].iter().any(|(di, dj)| {
            let (a, c) = (i as i64 + di, j as i64 + dj);
            a >= 0 && c >= 0 && (a as usize) < size && (c as usize) < size && inside(a as usize, c as usize)
        });
        let z = if ring { p.mast_height } else { 0. };
        Some(([x, y, z], anchor || ring, boundary || ring))
    });
    let get = |i: usize, j: usize| node[i * size + j];
    let mut springs = Vec::new();
    let mut cables = Vec::new();
    for i in 0..size {
        for j in 0..size {
            let Some(a) = get(i, j) else { continue };
            if i < m {
                if let Some(c) = get(i + 1, j) {
                    if j == 0 || j == m { cables.push([a, c]) } else { springs.push([a, c]) }
                }
            }
            if j < m {
                if let Some(c) = get(i, j + 1) {
                    if i == 0 || i == m { cables.push([a, c]) } else { springs.push([a, c]) }
                }
            }
        }
    }
    let supports: Vec<usize> = (0..b.x.len()).filter(|&k| b.fixed[k]).collect();
    let tension = p.edge_tension * p.a;
    let net = Net {
        fixed: b.fixed.clone(),
        tension_coefficients: vec![1.; springs.len()],
        springs,
        cable_tensions: vec![tension; cables.len()],
        cables,
        ..Net::default()
    };
    let step = 1 + 2 * p.step_size;
    let start = randomised(&b.x, &b.fixed, p);
    Model {
        params: p.clone(),
        net,
        start,
        reference_shape: b.x,
        grid: Grid { ni: size, nj: size, node, ij: b.ij, edge: b.edge, line_every: step, line_offset: (m / 2) % step },
        supports,
        inverted: false,
    }
}

fn hanging_shell(p: &Params) -> Model {
    let m = (p.sketch_n() / 2) & !1;
    let mj = (((m as f64) * p.b / p.a).round() as usize).max(4) & !1;
    let (ni, nj) = (m + 1, mj + 1);
    let foot = (m / 6).max(2);
    let mut b = Builder { x: vec![], fixed: vec![], ij: vec![], edge: vec![] };
    let node = square_grid(&mut b, ni, nj, |i, j| {
        let x = p.a * (2. * i as f64 / m as f64 - 1.);
        let y = p.b * (2. * j as f64 / mj as f64 - 1.);
        let boundary = i == 0 || i == m || j == 0 || j == mj;
        let fixed = if p.openings == 2 {
            j == 0 || j == mj
        } else {
            let near = |k: usize, n: usize| k <= foot || k + foot >= n;
            boundary && near(i, m) && near(j, mj)
        };
        Some(([x, y, 0.], fixed, boundary))
    });
    let at = |i: usize, j: usize| node[i * nj + j].unwrap();
    let mut springs = Vec::new();
    let mut triangles = Vec::new();
    for i in 0..ni {
        for j in 0..nj {
            if i < m {
                springs.push([at(i, j), at(i + 1, j)]);
            }
            if j < mj {
                springs.push([at(i, j), at(i, j + 1)]);
            }
            if i < m && j < mj {
                let (a, bb, c, d) = (at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
                if (i + j) % 2 == 0 {
                    triangles.push([a, bb, c]);
                    triangles.push([a, c, d]);
                } else {
                    triangles.push([a, bb, d]);
                    triangles.push([bb, c, d]);
                }
            }
        }
    }
    let weight = p.weight / p.a;
    let net = Net {
        fixed: b.fixed.clone(),
        tension_coefficients: vec![1.; springs.len()],
        springs,
        triangles,
        film: Film { stress_at_datum: -p.compression, stress_gradient: weight, weight },
        ..Net::default()
    };
    let supports: Vec<usize> = (0..b.x.len()).filter(|&k| b.fixed[k]).collect();
    let step = 1 + 2 * p.step_size;
    let start = randomised(&b.x, &b.fixed, p);
    Model {
        params: p.clone(),
        net,
        start,
        reference_shape: b.x,
        grid: Grid { ni, nj, node, ij: b.ij, edge: b.edge, line_every: step, line_offset: (m / 2) % step },
        supports,
        inverted: true,
    }
}
