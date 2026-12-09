use serde::{Deserialize, Serialize};

pub type P3 = [f64; 3];

#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, PartialEq)]
pub struct Film {
    pub stress_at_datum: f64,
    pub stress_gradient: f64,
    pub weight: f64,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq)]
pub struct EdgeShear {
    pub node: usize,
    pub inner: usize,
    pub prev: usize,
    pub next: usize,
    pub coefficient: f64,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct Net {
    pub fixed: Vec<bool>,
    pub springs: Vec<[usize; 2]>,
    pub tension_coefficients: Vec<f64>,
    pub cables: Vec<[usize; 2]>,
    pub cable_tensions: Vec<f64>,
    pub triangles: Vec<[usize; 3]>,
    pub film: Film,
    pub shear: Vec<EdgeShear>,
}

fn sub(a: P3, b: P3) -> P3 {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

fn norm(a: P3) -> f64 {
    (a[0] * a[0] + a[1] * a[1] + a[2] * a[2]).sqrt()
}

fn cross(a: P3, b: P3) -> P3 {
    [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ]
}

fn add_scaled(f: &mut P3, d: P3, s: f64) {
    f[0] += s * d[0];
    f[1] += s * d[1];
    f[2] += s * d[2];
}

impl Film {
    pub fn stress_at(&self, z: f64) -> f64 {
        self.stress_at_datum + self.stress_gradient * z
    }

    pub fn active(&self) -> bool {
        self.stress_at_datum != 0. || self.stress_gradient != 0. || self.weight != 0.
    }
}

impl Net {
    pub fn len(&self) -> usize {
        self.fixed.len()
    }

    pub fn is_empty(&self) -> bool {
        self.fixed.is_empty()
    }

    pub fn validate(&self, x: &[P3]) -> Result<(), String> {
        let n = self.len();
        let bad = |e: &[usize]| e.iter().any(|&i| i >= n) || (1..e.len()).any(|k| e[k] == e[k - 1]);
        if n == 0 || x.len() != n {
            return Err("node count mismatch".into());
        }
        if self.springs.len() != self.tension_coefficients.len()
            || self.cables.len() != self.cable_tensions.len()
        {
            return Err("member property count mismatch".into());
        }
        if self.springs.iter().any(|e| bad(e))
            || self.cables.iter().any(|e| bad(e))
            || self.triangles.iter().any(|t| bad(t) || t[0] == t[2])
        {
            return Err("invalid connectivity".into());
        }
        if x.iter().flatten().any(|v| !v.is_finite())
            || self
                .tension_coefficients
                .iter()
                .chain(&self.cable_tensions)
                .any(|v| !v.is_finite() || *v <= 0.)
        {
            return Err("non-finite coordinates or non-positive member properties".into());
        }
        if self.fixed.iter().all(|f| !f) {
            return Err("at least one fixed node is required".into());
        }
        Ok(())
    }

    pub fn forces(&self, x: &[P3], f: &mut [P3]) {
        for v in f.iter_mut() {
            *v = [0.; 3];
        }
        for (&[a, b], &q) in self.springs.iter().zip(&self.tension_coefficients) {
            let d = sub(x[b], x[a]);
            add_scaled(&mut f[a], d, q);
            add_scaled(&mut f[b], d, -q);
        }
        for (&[a, b], &t) in self.cables.iter().zip(&self.cable_tensions) {
            let d = sub(x[b], x[a]);
            let l = norm(d).max(1e-300);
            add_scaled(&mut f[a], d, t / l);
            add_scaled(&mut f[b], d, -t / l);
        }
        if self.film.active() {
            for &[i, j, k] in &self.triangles {
                let n = cross(sub(x[j], x[i]), sub(x[k], x[i]));
                let twice_area = norm(n);
                if twice_area <= 1e-300 {
                    continue;
                }
                let unit = [n[0] / twice_area, n[1] / twice_area, n[2] / twice_area];
                let zc = (x[i][2] + x[j][2] + x[k][2]) / 3.;
                let t = self.film.stress_at(zc);
                for (p, a, b) in [(i, j, k), (j, k, i), (k, i, j)] {
                    let g = cross(unit, sub(x[b], x[a]));
                    add_scaled(&mut f[p], g, -0.5 * t);
                    f[p][2] -= self.film.weight * twice_area / 6.;
                }
            }
        }
        for s in &self.shear {
            let tangent = sub(x[s.next], x[s.prev]);
            let lt = norm(tangent).max(1e-300);
            let l = norm(sub(x[s.inner], x[s.node])).max(1e-300);
            add_scaled(&mut f[s.node], tangent, -s.coefficient / (l * lt));
        }
    }

    pub fn stiffness(&self, x: &[P3]) -> Vec<f64> {
        let mut k = vec![0.; self.len()];
        for (&[a, b], &q) in self.springs.iter().zip(&self.tension_coefficients) {
            k[a] += q;
            k[b] += q;
        }
        for (&[a, b], &t) in self.cables.iter().zip(&self.cable_tensions) {
            let s = t / norm(sub(x[b], x[a])).max(1e-12);
            k[a] += s;
            k[b] += s;
        }
        if self.film.active() {
            for &[i, j, kk] in &self.triangles {
                let twice_area = norm(cross(sub(x[j], x[i]), sub(x[kk], x[i]))).max(1e-12);
                let zc = (x[i][2] + x[j][2] + x[kk][2]) / 3.;
                let t = self.film.stress_at(zc).abs();
                for (p, a, b) in [(i, j, kk), (j, kk, i), (kk, i, j)] {
                    let e = norm(sub(x[b], x[a]));
                    k[p] += t * e * e / (2. * twice_area);
                }
            }
        }
        for s in &self.shear {
            let l = norm(sub(x[s.inner], x[s.node])).max(1e-12);
            k[s.node] += s.coefficient.abs() / (l * l);
        }
        k
    }

    pub fn force_scale(&self, x: &[P3]) -> f64 {
        let springs: f64 = self
            .springs
            .iter()
            .zip(&self.tension_coefficients)
            .map(|(&[a, b], &q)| q * norm(sub(x[b], x[a])))
            .sum();
        if !self.springs.is_empty() && springs > 0. {
            return springs / self.springs.len() as f64;
        }
        if !self.cables.is_empty() {
            return self.cable_tensions.iter().sum::<f64>() / self.cables.len() as f64;
        }
        1.
    }

    pub fn residual(&self, x: &[P3]) -> (f64, Vec<f64>) {
        let mut f = vec![[0.; 3]; self.len()];
        self.forces(x, &mut f);
        let per_node: Vec<f64> = f
            .iter()
            .zip(&self.fixed)
            .map(|(v, &fixed)| if fixed { 0. } else { norm(*v) })
            .collect();
        let max = per_node.iter().cloned().fold(0., f64::max);
        (max / self.force_scale(x), per_node)
    }

    pub fn member_forces(&self, x: &[P3]) -> (Vec<f64>, Vec<f64>) {
        (
            self.springs
                .iter()
                .zip(&self.tension_coefficients)
                .map(|(&[a, b], &q)| q * norm(sub(x[b], x[a])))
                .collect(),
            self.cable_tensions.clone(),
        )
    }
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
pub struct RelaxOptions {
    pub max_iterations: usize,
    pub tolerance: f64,
    pub damping: f64,
    pub mass_factor: f64,
    pub mass_update: usize,
}

impl Default for RelaxOptions {
    fn default() -> Self {
        Self {
            max_iterations: 200_000,
            tolerance: 1e-10,
            damping: 0.985,
            mass_factor: 1.0,
            mass_update: 1,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct RelaxOutcome {
    pub iterations: usize,
    pub residual: f64,
    pub converged: bool,
    pub history: Vec<[f64; 2]>,
}

pub struct Relaxation<'a> {
    pub net: &'a Net,
    pub x: Vec<P3>,
    pub v: Vec<P3>,
    f: Vec<P3>,
    mass: Vec<f64>,
    pub iterations: usize,
    pub options: RelaxOptions,
    pub residual: f64,
    pub history: Vec<[f64; 2]>,
}

impl<'a> Relaxation<'a> {
    pub fn new(net: &'a Net, x: Vec<P3>, options: RelaxOptions) -> Result<Self, String> {
        net.validate(&x)?;
        let n = net.len();
        let mut r = Self {
            net,
            x,
            v: vec![[0.; 3]; n],
            f: vec![[0.; 3]; n],
            mass: vec![1.; n],
            iterations: 0,
            options,
            residual: f64::INFINITY,
            history: Vec::new(),
        };
        r.update_mass();
        Ok(r)
    }

    fn update_mass(&mut self) {
        let k = self.net.stiffness(&self.x);
        for (m, k) in self.mass.iter_mut().zip(k) {
            *m = self.options.mass_factor * k.max(1e-9);
        }
    }

    pub fn step(&mut self, count: usize) -> bool {
        let c = self.options.damping;
        for _ in 0..count {
            if self.iterations % self.options.mass_update.max(1) == 0 {
                self.update_mass();
            }
            self.net.forces(&self.x, &mut self.f);
            let mut max_force: f64 = 0.;
            for i in 0..self.x.len() {
                if self.net.fixed[i] {
                    continue;
                }
                max_force = max_force.max(norm(self.f[i]));
                for d in 0..3 {
                    self.v[i][d] = c * self.v[i][d] + self.f[i][d] / self.mass[i];
                    self.x[i][d] += self.v[i][d];
                }
            }
            self.iterations += 1;
            self.residual = max_force / self.net.force_scale(&self.x);
            if self.iterations % 50 == 0 || self.iterations == 1 {
                self.history.push([self.iterations as f64, self.residual]);
            }
            if !self.residual.is_finite() || self.x.iter().flatten().any(|v| !v.is_finite()) {
                self.residual = f64::NAN;
                return true;
            }
            if self.residual < self.options.tolerance {
                let (r, _) = self.net.residual(&self.x);
                self.residual = r;
                if r < self.options.tolerance {
                    self.history.push([self.iterations as f64, r]);
                    return true;
                }
            }
            if self.iterations >= self.options.max_iterations {
                return true;
            }
        }
        false
    }

    pub fn converged(&self) -> bool {
        self.residual.is_finite() && self.residual < self.options.tolerance
    }

    pub fn outcome(&self) -> RelaxOutcome {
        RelaxOutcome {
            iterations: self.iterations,
            residual: self.residual,
            converged: self.converged(),
            history: self.history.clone(),
        }
    }
}

pub fn relax(net: &Net, x: Vec<P3>, options: RelaxOptions) -> Result<(Vec<P3>, RelaxOutcome), String> {
    let mut r = Relaxation::new(net, x, options)?;
    while !r.step(1000) {}
    if !r.residual.is_finite() {
        return Err("relaxation diverged".into());
    }
    let outcome = r.outcome();
    Ok((r.x, outcome))
}
