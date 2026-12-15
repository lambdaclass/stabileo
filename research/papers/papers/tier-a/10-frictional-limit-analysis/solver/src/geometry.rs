use num_bigint::BigInt;
use num_rational::BigRational;
use num_traits::{One, Signed, ToPrimitive, Zero};
use serde::{Deserialize, Serialize};

pub type Rat = BigRational;

pub fn rat(n: i64, d: i64) -> Rat {
    Rat::new(BigInt::from(n), BigInt::from(d))
}

pub fn rat_int(n: i64) -> Rat {
    Rat::from_integer(BigInt::from(n))
}

pub fn rat_to_f64(r: &Rat) -> f64 {
    // Accurate conversion even for large BigInt numerators/denominators
    if r.is_zero() {
        return 0.0;
    }
    let n = r.numer();
    let d = r.denom();
    if let (Some(nf), Some(df)) = (n.to_f64(), d.to_f64()) {
        if nf.is_finite() && df.is_finite() && df != 0.0 {
            return nf / df;
        }
    }
    let nb = n.bits();
    let db = d.bits();
    let shift = nb.max(db).saturating_sub(53);
    let ns = (n >> shift).to_f64().unwrap_or(0.0);
    let ds = (d >> shift).to_f64().unwrap_or(1.0);
    ns / ds
}

/// JSON-serializable exact rational `{"n": "...", "d": "..."}` matching `CertCheck.lean`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RatJson {
    pub n: String,
    pub d: String,
}

impl From<&Rat> for RatJson {
    fn from(r: &Rat) -> Self {
        RatJson {
            n: r.numer().to_string(),
            d: r.denom().to_string(),
        }
    }
}

#[derive(Debug, Clone)]
pub struct BlockSpec {
    pub cx: Rat,
    pub cy: Rat,
    pub f0x: Rat,
    pub f0y: Rat,
    pub m0: Rat,
    pub f1x: Rat,
    pub f1y: Rat,
    pub m1: Rat,
}

#[derive(Debug, Clone)]
pub struct JointSpec {
    pub blk_a: Option<usize>,
    pub blk_b: usize,
    pub jx: Rat,
    pub jy: Rat,
    pub nx: Rat,
    pub ny: Rat,
    pub half_len: Rat,
    pub mu: Rat,
}

impl JointSpec {
    pub fn tx(&self) -> Rat {
        -&self.ny
    }
    pub fn ty(&self) -> Rat {
        self.nx.clone()
    }
    pub fn px_plus(&self) -> Rat {
        &self.jx + &self.half_len * self.tx()
    }
    pub fn py_plus(&self) -> Rat {
        &self.jy + &self.half_len * self.ty()
    }
    pub fn px_minus(&self) -> Rat {
        &self.jx - &self.half_len * self.tx()
    }
    pub fn py_minus(&self) -> Rat {
        &self.jy - &self.half_len * self.ty()
    }
}

#[derive(Debug, Clone)]
pub struct AssemblySpec {
    pub name: String,
    pub blocks: Vec<BlockSpec>,
    pub joints: Vec<JointSpec>,
}

pub type LinFormRat = Vec<(usize, Rat)>;

pub fn moment_rat(cx: &Rat, cy: &Rat, px: &Rat, py: &Rat, fx: &Rat, fy: &Rat) -> Rat {
    (px - cx) * fy - (py - cy) * fx
}

impl AssemblySpec {
    pub fn nb(&self) -> usize {
        self.blocks.len()
    }
    pub fn nj(&self) -> usize {
        self.joints.len()
    }
    /// Static basis size `ns = 2 + 3*nj`: `[1, lam, r0+, r0-, V0, ...]`.
    pub fn ns(&self) -> usize {
        2 + 3 * self.nj()
    }
    /// Kinematic basis size `nk = 1 + 3*nb + 2*nj`: `[1, vx0, vy0, w0, ..., s0+, s0-, ...]`.
    pub fn nk(&self) -> usize {
        1 + 3 * self.nb() + 2 * self.nj()
    }

    pub fn point_vel_dot_lin(
        k: usize,
        b: &BlockSpec,
        px: &Rat,
        py: &Rat,
        dx: &Rat,
        dy: &Rat,
        sgn: &Rat,
    ) -> LinFormRat {
        let base = 1 + 3 * k;
        vec![
            (base, sgn * dx),
            (base + 1, sgn * dy),
            (base + 2, sgn * (dy * (px - &b.cx) - dx * (py - &b.cy))),
        ]
    }

    pub fn rel_vel_dot_lin(
        &self,
        jt: &JointSpec,
        px: &Rat,
        py: &Rat,
        dx: &Rat,
        dy: &Rat,
    ) -> LinFormRat {
        let mut res =
            Self::point_vel_dot_lin(jt.blk_b, &self.blocks[jt.blk_b], px, py, dx, dy, &Rat::one());
        if let Some(a) = jt.blk_a {
            let neg_one = -Rat::one();
            res.extend(Self::point_vel_dot_lin(
                a,
                &self.blocks[a],
                px,
                py,
                dx,
                dy,
                &neg_one,
            ));
        }
        res
    }

    /// Matches `FrictionalDuality.staticGenLin` identically!
    pub fn static_gen_lin(&self, p: usize) -> LinFormRat {
        let nj = self.nj();
        if p < 4 * nj {
            let j = p / 4;
            let jt = &self.joints[j];
            let base = 2 + 3 * j;
            match p % 4 {
                0 => vec![
                    (base, jt.mu.clone()),
                    (base + 1, jt.mu.clone()),
                    (base + 2, Rat::one()),
                ],
                1 => vec![
                    (base, jt.mu.clone()),
                    (base + 1, jt.mu.clone()),
                    (base + 2, -Rat::one()),
                ],
                2 => vec![(base, Rat::one())],
                _ => vec![(base + 1, Rat::one())],
            }
        } else if p == 4 * nj {
            vec![(0, Rat::one())]
        } else {
            vec![]
        }
    }

    /// Matches `FrictionalDuality.kinGenLin` identically!
    pub fn kin_gen_lin(&self, q: usize) -> LinFormRat {
        let nb = self.nb();
        let nj = self.nj();
        if q < 4 * nj {
            let j = q / 4;
            let jt = &self.joints[j];
            let s_base = 1 + 3 * nb + 2 * j;
            match q % 4 {
                0 => vec![(s_base, Rat::one())],
                1 => vec![(s_base + 1, Rat::one())],
                2 => self.rel_vel_dot_lin(jt, &jt.px_plus(), &jt.py_plus(), &jt.nx, &jt.ny),
                _ => self.rel_vel_dot_lin(jt, &jt.px_minus(), &jt.py_minus(), &jt.nx, &jt.ny),
            }
        } else if q == 4 * nj {
            vec![(0, Rat::one())]
        } else {
            vec![]
        }
    }

    /// Matches `FrictionalDuality.eqResLin` identically!
    pub fn eq_res_lin(&self, e: usize) -> LinFormRat {
        let k = e / 3;
        let comp = e % 3;
        let b = &self.blocks[k];
        let mut res = match comp {
            0 => vec![(0, b.f0x.clone()), (1, b.f1x.clone())],
            1 => vec![(0, b.f0y.clone()), (1, b.f1y.clone())],
            _ => vec![(0, b.m0.clone()), (1, b.m1.clone())],
        };
        for (j, jt) in self.joints.iter().enumerate() {
            let sgn_b = if jt.blk_b == k { Rat::one() } else { Rat::zero() };
            let sgn_a = if jt.blk_a == Some(k) { Rat::one() } else { Rat::zero() };
            let sgn = sgn_b - sgn_a;
            if sgn.is_zero() {
                continue;
            }
            let base = 2 + 3 * j;
            match comp {
                0 => {
                    res.push((base, &sgn * &jt.nx));
                    res.push((base + 1, &sgn * &jt.nx));
                    res.push((base + 2, &sgn * jt.tx()));
                }
                1 => {
                    res.push((base, &sgn * &jt.ny));
                    res.push((base + 1, &sgn * &jt.ny));
                    res.push((base + 2, &sgn * jt.ty()));
                }
                _ => {
                    let mp = moment_rat(&b.cx, &b.cy, &jt.px_plus(), &jt.py_plus(), &jt.nx, &jt.ny);
                    let mm = moment_rat(&b.cx, &b.cy, &jt.px_minus(), &jt.py_minus(), &jt.nx, &jt.ny);
                    let mv = moment_rat(&b.cx, &b.cy, &jt.jx, &jt.jy, &jt.tx(), &jt.ty());
                    res.push((base, &sgn * mp));
                    res.push((base + 1, &sgn * mm));
                    res.push((base + 2, &sgn * mv));
                }
            }
        }
        compress_lin(&res)
    }

    /// Matches `FrictionalDuality.kinEqLin` identically!
    pub fn kin_eq_lin(&self, t: usize) -> LinFormRat {
        let nb = self.nb();
        if t == 0 {
            let mut res = vec![(0, -Rat::one())];
            for (k, b) in self.blocks.iter().enumerate() {
                let base = 1 + 3 * k;
                res.push((base, b.f1x.clone()));
                res.push((base + 1, b.f1y.clone()));
                res.push((base + 2, b.m1.clone()));
            }
            compress_lin(&res)
        } else {
            let j = t - 1;
            let jt = &self.joints[j];
            let s_base = 1 + 3 * nb + 2 * j;
            let mut res = self.rel_vel_dot_lin(jt, &jt.jx, &jt.jy, &jt.tx(), &jt.ty());
            res.push((s_base, -Rat::one()));
            res.push((s_base + 1, Rat::one()));
            compress_lin(&res)
        }
    }

    /// Exact virtual-power audit directly on the assembled rational linear forms!
    /// Verifies `∑_k eqRes_k · u_k - (dead + lam*live + ∑_j (r+ w+ + r- w- + V*vt)) == 0`
    /// identically on ALL `ns × nk` bilinear monomials!
    pub fn audit_virtual_power(&self) -> Result<(), String> {
        let ns = self.ns();
        let nk = self.nk();
        let mut mat = vec![Rat::zero(); ns * nk];
        // + ∑_k (eqResX_k * vx_k + eqResY_k * vy_k + eqResM_k * w_k)
        for k in 0..self.nb() {
            for comp in 0..3 {
                let eq = self.eq_res_lin(3 * k + comp);
                let w_idx = 1 + 3 * k + comp;
                for (a, ca) in &eq {
                    mat[a * nk + w_idx] += ca;
                }
            }
        }
        // - deadPower (z_0 * f0 · u) - lam * livePower (z_1 * f1 · u)
        for (k, b) in self.blocks.iter().enumerate() {
            let base = 1 + 3 * k;
            mat[0 * nk + base] -= &b.f0x;
            mat[0 * nk + base + 1] -= &b.f0y;
            mat[0 * nk + base + 2] -= &b.m0;
            mat[1 * nk + base] -= &b.f1x;
            mat[1 * nk + base + 1] -= &b.f1y;
            mat[1 * nk + base + 2] -= &b.m1;
        }
        // - ∑_j (r+_j * g+_j + r-_j * g-_j + V_j * vt_j)
        for j in 0..self.nj() {
            let jt = &self.joints[j];
            let z_base = 2 + 3 * j;
            let gp = self.kin_gen_lin(4 * j + 2);
            let gm = self.kin_gen_lin(4 * j + 3);
            let vt = self.rel_vel_dot_lin(jt, &jt.jx, &jt.jy, &jt.tx(), &jt.ty());
            for (b, cb) in &gp {
                mat[z_base * nk + b] -= cb;
            }
            for (b, cb) in &gm {
                mat[(z_base + 1) * nk + b] -= cb;
            }
            for (b, cb) in &vt {
                mat[(z_base + 2) * nk + b] -= cb;
            }
        }
        for a in 0..ns {
            for b in 0..nk {
                if !mat[a * nk + b].is_zero() {
                    return Err(format!(
                        "Virtual power residual nonzero at ({}, {}): {}",
                        a, b, mat[a * nk + b]
                    ));
                }
            }
        }
        Ok(())
    }

    pub fn to_geometry_json(&self) -> serde_json::Value {
        let blocks: Vec<serde_json::Value> = self
            .blocks
            .iter()
            .map(|b| {
                serde_json::json!({
                    "cx": RatJson::from(&b.cx),
                    "cy": RatJson::from(&b.cy),
                    "f0x": RatJson::from(&b.f0x),
                    "f0y": RatJson::from(&b.f0y),
                    "m0": RatJson::from(&b.m0),
                    "f1x": RatJson::from(&b.f1x),
                    "f1y": RatJson::from(&b.f1y),
                    "m1": RatJson::from(&b.m1),
                })
            })
            .collect();
        let joints: Vec<serde_json::Value> = self
            .joints
            .iter()
            .map(|jt| {
                serde_json::json!({
                    "blkA": jt.blk_a,
                    "blkB": jt.blk_b,
                    "jx": RatJson::from(&jt.jx),
                    "jy": RatJson::from(&jt.jy),
                    "nx": RatJson::from(&jt.nx),
                    "ny": RatJson::from(&jt.ny),
                    "halfLen": RatJson::from(&jt.half_len),
                    "mu": RatJson::from(&jt.mu),
                })
            })
            .collect();
        serde_json::json!({
            "blocks": blocks,
            "joints": joints,
        })
    }
}

pub fn compress_lin(terms: &[(usize, Rat)]) -> LinFormRat {
    let mut map: std::collections::BTreeMap<usize, Rat> = std::collections::BTreeMap::new();
    for (i, c) in terms {
        *map.entry(*i).or_insert_with(Rat::zero) += c;
    }
    map.into_iter().filter(|(_, c)| !c.is_zero()).collect()
}

pub fn lin_to_f64(terms: &[(usize, Rat)]) -> Vec<(usize, f64)> {
    terms
        .iter()
        .map(|(i, c)| (*i, rat_to_f64(c)))
        .filter(|(_, v)| v.abs() > 0.0)
        .collect()
}

/// Auditable physical collapse witness `(lam, r, u, s+, s-)` with explicit residuals.
#[allow(dead_code)]
#[derive(Debug, Clone)]
pub struct CollapseWitness {
    pub lam: f64,
    /// Static vector `z` of length `ns` (`z[0] = 1, z[1] = lam, ...`).
    pub z: Vec<f64>,
    /// Kinematic vector `w` of length `nk` (`w[0] = 1, ...`).
    pub w: Vec<f64>,
    pub max_eq_res: f64,
    pub max_cone_viol: f64,
    pub max_kin_viol: f64,
    pub max_comp_res: f64,
    pub diss_res: f64,
}

impl CollapseWitness {
    pub fn evaluate(asm: &AssemblySpec, z: Vec<f64>, w: Vec<f64>) -> Self {
        let eval = |lin: &[(usize, Rat)], v: &[f64]| -> f64 {
            lin.iter().map(|(i, c)| rat_to_f64(c) * v[*i]).sum()
        };
        let mut max_eq_res = 0.0f64;
        for e in 0..(3 * asm.nb()) {
            max_eq_res = max_eq_res.max(eval(&asm.eq_res_lin(e), &z).abs());
        }
        let mut max_cone_viol = 0.0f64;
        let mut s_vals = vec![0.0; 4 * asm.nj()];
        for p in 0..(4 * asm.nj()) {
            let v = eval(&asm.static_gen_lin(p), &z);
            s_vals[p] = v;
            max_cone_viol = max_cone_viol.max((-v).max(0.0));
        }
        let mut max_kin_viol = 0.0f64;
        for t in 0..(1 + asm.nj()) {
            max_kin_viol = max_kin_viol.max(eval(&asm.kin_eq_lin(t), &w).abs());
        }
        let mut k_vals = vec![0.0; 4 * asm.nj()];
        for q in 0..(4 * asm.nj()) {
            let v = eval(&asm.kin_gen_lin(q), &w);
            k_vals[q] = v;
            max_kin_viol = max_kin_viol.max((-v).max(0.0));
        }
        let mut max_comp_res = 0.0f64;
        for i in 0..(4 * asm.nj()) {
            max_comp_res = max_comp_res.max((s_vals[i] * k_vals[i]).abs());
        }
        // Frictional dissipation check: lam + deadPower - sum_j mu_j * N_j * (s+_j + s-_j)
        let mut dead = 0.0;
        for (k, b) in asm.blocks.iter().enumerate() {
            let base = 1 + 3 * k;
            dead += rat_to_f64(&b.f0x) * w[base]
                + rat_to_f64(&b.f0y) * w[base + 1]
                + rat_to_f64(&b.m0) * w[base + 2];
        }
        let mut diss = 0.0;
        for j in 0..asm.nj() {
            let n_j = z[2 + 3 * j] + z[2 + 3 * j + 1];
            let s_sum = k_vals[4 * j] + k_vals[4 * j + 1];
            diss += rat_to_f64(&asm.joints[j].mu) * n_j * s_sum;
        }
        let diss_res = (z[1] + dead - diss).abs();
        CollapseWitness {
            lam: z[1],
            z,
            w,
            max_eq_res,
            max_cone_viol,
            max_kin_viol,
            max_comp_res,
            diss_res,
        }
    }

    pub fn is_valid(&self, tol: f64) -> bool {
        self.max_eq_res <= tol
            && self.max_cone_viol <= tol
            && self.max_kin_viol <= tol
            && self.max_comp_res <= tol
            && self.diss_res <= tol
    }
}

/// Helper: exact rational unit vector `(cos θ, sin θ)` via rational half-angle tangent `t = tan(θ/2)`,
/// guaranteeing `nx^2 + ny^2 = 1` EXACTLY in `ℚ`!
pub fn rational_unit_normal(theta_rad: f64, denom: i64) -> (Rat, Rat) {
    let t_f = (theta_rad / 2.0).tan();
    let num = (t_f * denom as f64).round() as i64;
    let t = rat(num, denom);
    let t2 = &t * &t;
    let one = Rat::one();
    let d = &one + &t2;
    let nx = (&one - &t2) / &d;
    let ny = (rat_int(2) * &t) / &d;
    debug_assert_eq!(&nx * &nx + &ny * &ny, Rat::one());
    (nx, ny)
}
