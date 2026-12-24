pub type Voigt = [f64; 6];
pub type Tangent = [[f64; 6]; 6];

pub const ZERO: Voigt = [0.0; 6];
pub const ZERO_TANGENT: Tangent = [[0.0; 6]; 6];

const PAIRS: [(usize, usize); 6] = [(0, 0), (1, 1), (2, 2), (0, 1), (1, 2), (2, 0)];

pub fn mean(s: &Voigt) -> f64 {
    (s[0] + s[1] + s[2]) / 3.0
}

pub fn deviator(s: &Voigt) -> Voigt {
    let p = mean(s);
    [s[0] - p, s[1] - p, s[2] - p, s[3], s[4], s[5]]
}

pub fn j2(s: &Voigt) -> f64 {
    let d = deviator(s);
    0.5 * (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]) + d[3] * d[3] + d[4] * d[4] + d[5] * d[5]
}

pub fn von_mises(s: &Voigt) -> f64 {
    (3.0 * j2(s)).sqrt()
}

pub fn add(a: &Voigt, b: &Voigt) -> Voigt {
    std::array::from_fn(|i| a[i] + b[i])
}

pub fn sub(a: &Voigt, b: &Voigt) -> Voigt {
    std::array::from_fn(|i| a[i] - b[i])
}

pub fn scale(a: &Voigt, f: f64) -> Voigt {
    std::array::from_fn(|i| a[i] * f)
}

pub fn apply(d: &Tangent, e: &Voigt) -> Voigt {
    std::array::from_fn(|i| (0..6).map(|j| d[i][j] * e[j]).sum())
}

/// Work-conjugate product of a stress and a strain with engineering shears.
pub fn dot(stress: &Voigt, strain: &Voigt) -> f64 {
    (0..6).map(|i| stress[i] * strain[i]).sum()
}

pub fn isotropic_stiffness(e: f64, nu: f64) -> Tangent {
    let g = shear_modulus(e, nu);
    let lambda = e * nu / ((1.0 + nu) * (1.0 - 2.0 * nu));
    let mut d = ZERO_TANGENT;
    for i in 0..3 {
        for j in 0..3 {
            d[i][j] = lambda;
        }
        d[i][i] = lambda + 2.0 * g;
        d[i + 3][i + 3] = g;
    }
    d
}

pub fn shear_modulus(e: f64, nu: f64) -> f64 {
    e / (2.0 * (1.0 + nu))
}

pub fn bulk_modulus(e: f64, nu: f64) -> f64 {
    e / (3.0 * (1.0 - 2.0 * nu))
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Principal {
    /// Descending.
    pub values: [f64; 3],
    /// `axes[a]` is the unit direction of `values[a]`; the three form a right-handed frame.
    pub axes: [[f64; 3]; 3],
}

pub fn principal(s: &Voigt) -> Principal {
    let mut a = [[s[0], s[3], s[5]], [s[3], s[1], s[4]], [s[5], s[4], s[2]]];
    let mut v = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];
    let scale = a.iter().flatten().fold(0.0_f64, |m, x| m.max(x.abs()));
    if scale > 0.0 {
        for _ in 0..64 {
            let off = a[0][1].abs() + a[1][2].abs() + a[0][2].abs();
            if off <= 1e-17 * scale {
                break;
            }
            for (p, q) in [(0, 1), (0, 2), (1, 2)] {
                if a[p][q] == 0.0 {
                    continue;
                }
                let theta = (a[q][q] - a[p][p]) / (2.0 * a[p][q]);
                let t = theta.signum() / (theta.abs() + (theta * theta + 1.0).sqrt());
                let t = if theta == 0.0 { 1.0 } else { t };
                let c = 1.0 / (t * t + 1.0).sqrt();
                let sn = t * c;
                for k in 0..3 {
                    let (akp, akq) = (a[k][p], a[k][q]);
                    a[k][p] = c * akp - sn * akq;
                    a[k][q] = sn * akp + c * akq;
                }
                for k in 0..3 {
                    let (apk, aqk) = (a[p][k], a[q][k]);
                    a[p][k] = c * apk - sn * aqk;
                    a[q][k] = sn * apk + c * aqk;
                }
                for row in v.iter_mut() {
                    let (vp, vq) = (row[p], row[q]);
                    row[p] = c * vp - sn * vq;
                    row[q] = sn * vp + c * vq;
                }
            }
        }
    }
    let mut order = [0, 1, 2];
    order.sort_by(|&i, &j| a[j][j].total_cmp(&a[i][i]));
    let values = [a[order[0]][order[0]], a[order[1]][order[1]], a[order[2]][order[2]]];
    let column = |c: usize| [v[0][c], v[1][c], v[2][c]];
    let (n0, n1) = (column(order[0]), column(order[1]));
    let n2 = [n0[1] * n1[2] - n0[2] * n1[1], n0[2] * n1[0] - n0[0] * n1[2], n0[0] * n1[1] - n0[1] * n1[0]];
    Principal { values, axes: [n0, n1, n2] }
}

pub fn from_principal(values: &[f64; 3], axes: &[[f64; 3]; 3]) -> Voigt {
    std::array::from_fn(|k| {
        let (i, j) = PAIRS[k];
        (0..3).map(|a| values[a] * axes[a][i] * axes[a][j]).sum()
    })
}

/// Rows take a strain with engineering shears from the global axes to `axes`.
pub fn strain_rotation(axes: &[[f64; 3]; 3]) -> Tangent {
    let mut t = ZERO_TANGENT;
    for (row, &(a, b)) in PAIRS.iter().enumerate() {
        for (col, &(i, j)) in PAIRS.iter().enumerate() {
            let normal_row = a == b;
            let normal_col = i == j;
            t[row][col] = match (normal_row, normal_col) {
                (true, true) => axes[a][i] * axes[a][i],
                (true, false) => axes[a][i] * axes[a][j],
                (false, true) => 2.0 * axes[a][i] * axes[b][i],
                (false, false) => axes[a][i] * axes[b][j] + axes[a][j] * axes[b][i],
            };
        }
    }
    t
}

/// `tᵀ·d·t`: a tangent given in the frame `t` rotates to, expressed in the global axes.
pub fn rotate_tangent(d: &Tangent, t: &Tangent) -> Tangent {
    let mut dt = ZERO_TANGENT;
    for i in 0..6 {
        for j in 0..6 {
            dt[i][j] = (0..6).map(|k| d[i][k] * t[k][j]).sum();
        }
    }
    let mut out = ZERO_TANGENT;
    for i in 0..6 {
        for j in 0..6 {
            out[i][j] = (0..6).map(|k| t[k][i] * dt[k][j]).sum();
        }
    }
    out
}

/// Tangent of an isotropic stress update done in principal axes. `normal[a][b]` is ∂σ_a/∂ε_b,
/// `stress` and `trial` are the updated and the elastic-trial principal stresses in the same
/// order, and `g` is the elastic shear modulus that relates the trial stress to the strain.
pub fn isotropic_update_tangent(normal: &[[f64; 3]; 3], stress: &[f64; 3], trial: &[f64; 3], g: f64, axes: &[[f64; 3]; 3]) -> Tangent {
    let mut d = ZERO_TANGENT;
    for a in 0..3 {
        for b in 0..3 {
            d[a][b] = normal[a][b];
        }
    }
    let size = trial.iter().fold(0.0_f64, |m, x| m.max(x.abs())).max(g * 1e-12);
    for (k, &(a, b)) in PAIRS.iter().enumerate().skip(3) {
        let gap = trial[a] - trial[b];
        d[k][k] = if gap.abs() > 1e-9 * size {
            g * (stress[a] - stress[b]) / gap
        } else {
            0.25 * (normal[a][a] - normal[a][b] + normal[b][b] - normal[b][a])
        };
    }
    rotate_tangent(&d, &strain_rotation(axes))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn close(a: f64, b: f64, tol: f64) -> bool {
        (a - b).abs() <= tol * (1.0 + a.abs().max(b.abs()))
    }

    #[test]
    fn invariants_of_a_uniaxial_stress() {
        let s = [300.0, 0.0, 0.0, 0.0, 0.0, 0.0];
        assert!(close(mean(&s), 100.0, 1e-15));
        assert!(close(von_mises(&s), 300.0, 1e-15));
        assert!(close(j2(&s), 300.0 * 300.0 / 3.0, 1e-15));
    }

    #[test]
    fn pure_shear_has_a_von_mises_stress_of_root_three_tau() {
        let s = [0.0, 0.0, 0.0, 70.0, 0.0, 0.0];
        assert!(close(von_mises(&s), 70.0 * 3.0_f64.sqrt(), 1e-15));
    }

    #[test]
    fn isotropic_stiffness_reproduces_uniaxial_and_shear_moduli() {
        let (e, nu) = (210e6, 0.3);
        let d = isotropic_stiffness(e, nu);
        let strain = [1e-3, -nu * 1e-3, -nu * 1e-3, 2e-3, 0.0, 0.0];
        let s = apply(&d, &strain);
        assert!(close(s[0], e * 1e-3, 1e-12));
        assert!(s[1].abs() < 1e-6 && s[2].abs() < 1e-6);
        assert!(close(s[3], shear_modulus(e, nu) * 2e-3, 1e-12));
    }

    #[test]
    fn principal_values_and_axes_rebuild_the_tensor() {
        let cases = [
            [120.0, -40.0, 15.0, 33.0, -7.0, 21.0],
            [5.0, 5.0, 5.0, 0.0, 0.0, 0.0],
            [10.0, 10.0, -3.0, 0.0, 0.0, 0.0],
            [0.0, 0.0, 0.0, 1.0, 1.0, 1.0],
            [1e-9, 2e-9, -4e-9, 3e-9, 0.0, 1e-9],
            [0.0; 6],
        ];
        for s in cases {
            let p = principal(&s);
            assert!(p.values[0] >= p.values[1] && p.values[1] >= p.values[2]);
            let back = from_principal(&p.values, &p.axes);
            let size = s.iter().fold(0.0_f64, |m, x| m.max(x.abs()));
            for k in 0..6 {
                assert!((back[k] - s[k]).abs() <= 1e-13 * size.max(1e-300), "{s:?} {back:?}");
            }
            for a in 0..3 {
                for b in 0..3 {
                    let d: f64 = (0..3).map(|i| p.axes[a][i] * p.axes[b][i]).sum();
                    assert!((d - if a == b { 1.0 } else { 0.0 }).abs() < 1e-13);
                }
            }
        }
    }

    #[test]
    fn principal_values_match_the_closed_form_in_plane() {
        let s = [80.0, -20.0, 0.0, 30.0, 0.0, 0.0];
        let p = principal(&s);
        let r = (50.0_f64 * 50.0 + 30.0 * 30.0).sqrt();
        assert!(close(p.values[0], 30.0 + r, 1e-14));
        assert!(close(p.values[1], 0.0, 1e-12));
        assert!(close(p.values[2], 30.0 - r, 1e-14));
    }

    #[test]
    fn rotating_the_elastic_tangent_leaves_it_unchanged() {
        let d = isotropic_stiffness(30e6, 0.2);
        let p = principal(&[3.0, -1.0, 0.5, 0.7, -0.2, 1.1]);
        let back = rotate_tangent(&d, &strain_rotation(&p.axes));
        for i in 0..6 {
            for j in 0..6 {
                assert!((back[i][j] - d[i][j]).abs() <= 1e-8 * 30e6, "{i} {j}");
            }
        }
    }

    #[test]
    fn the_tangent_of_an_elastic_update_in_principal_axes_is_the_elastic_tangent() {
        let (e, nu) = (30e6, 0.25);
        let d = isotropic_stiffness(e, nu);
        let g = shear_modulus(e, nu);
        let normal = [[d[0][0], d[0][1], d[0][2]], [d[1][0], d[1][1], d[1][2]], [d[2][0], d[2][1], d[2][2]]];
        for s in [[50.0, -10.0, 4.0, 12.0, 3.0, -8.0], [7.0, 7.0, 7.0, 0.0, 0.0, 0.0], [9.0, 9.0, 1.0, 0.0, 0.0, 0.0]] {
            let p = principal(&s);
            let t = isotropic_update_tangent(&normal, &p.values, &p.values, g, &p.axes);
            for i in 0..6 {
                for j in 0..6 {
                    assert!((t[i][j] - d[i][j]).abs() <= 1e-8 * e, "{s:?} {i} {j}");
                }
            }
        }
    }
}
