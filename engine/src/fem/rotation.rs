//! Finite rotations as rotation vectors: the exponential map, its logarithm and the tangent
//! operator that takes the change of a rotation vector to the spin it causes, for the left
//! (spatial) perturbation δR = [T(ψ)·δψ]× R.

pub type Mat3 = [[f64; 3]; 3];

pub fn skew(a: &[f64; 3]) -> Mat3 {
    [[0.0, -a[2], a[1]], [a[2], 0.0, -a[0]], [-a[1], a[0], 0.0]]
}

pub fn mul(a: &Mat3, b: &Mat3) -> Mat3 {
    std::array::from_fn(|i| std::array::from_fn(|j| (0..3).map(|k| a[i][k] * b[k][j]).sum()))
}

pub fn transpose(a: &Mat3) -> Mat3 {
    std::array::from_fn(|i| std::array::from_fn(|j| a[j][i]))
}

pub fn apply(a: &Mat3, v: &[f64; 3]) -> [f64; 3] {
    std::array::from_fn(|i| (0..3).map(|k| a[i][k] * v[k]).sum())
}

fn identity() -> Mat3 {
    [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]]
}

fn combine(a: f64, b: f64, w: &[f64; 3]) -> Mat3 {
    let s = skew(w);
    let s2 = mul(&s, &s);
    std::array::from_fn(|i| std::array::from_fn(|j| identity()[i][j] + a * s[i][j] + b * s2[i][j]))
}

/// The rotation of vector `w`, by Rodrigues' formula.
pub fn exp(w: &[f64; 3]) -> Mat3 {
    let t2 = w[0] * w[0] + w[1] * w[1] + w[2] * w[2];
    let t = t2.sqrt();
    let (a, b) = if t < 1e-6 { (1.0 - t2 / 6.0, 0.5 - t2 / 24.0) } else { (t.sin() / t, (1.0 - t.cos()) / t2) };
    combine(a, b, w)
}

/// The rotation vector of `r`, its angle within [0, π).
pub fn log(r: &Mat3) -> [f64; 3] {
    let cos = (0.5 * (r[0][0] + r[1][1] + r[2][2] - 1.0)).clamp(-1.0, 1.0);
    let t = cos.acos();
    let axial = [r[2][1] - r[1][2], r[0][2] - r[2][0], r[1][0] - r[0][1]];
    let k = if t < 1e-6 { 0.5 * (1.0 + t * t / 6.0) } else { 0.5 * t / t.sin() };
    [k * axial[0], k * axial[1], k * axial[2]]
}

/// T(w): δ(exp w) = [T(w)·δw]× exp(w).
pub fn tangent(w: &[f64; 3]) -> Mat3 {
    let t2 = w[0] * w[0] + w[1] * w[1] + w[2] * w[2];
    let t = t2.sqrt();
    let (a, b) = if t < 1e-4 { (0.5 - t2 / 24.0, 1.0 / 6.0 - t2 / 120.0) } else { ((1.0 - t.cos()) / t2, (t - t.sin()) / (t2 * t)) };
    combine(a, b, w)
}

/// T(w)⁻¹, for an angle below π.
pub fn tangent_inverse(w: &[f64; 3]) -> Mat3 {
    let t2 = w[0] * w[0] + w[1] * w[1] + w[2] * w[2];
    let t = t2.sqrt();
    let b = if t < 1e-4 { 1.0 / 12.0 + t2 / 720.0 } else { (1.0 - 0.5 * t / (0.5 * t).tan()) / t2 };
    combine(-0.5, b, w)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn close(a: &Mat3, b: &Mat3, tol: f64) -> bool {
        (0..3).all(|i| (0..3).all(|j| (a[i][j] - b[i][j]).abs() < tol))
    }

    #[test]
    fn the_logarithm_undoes_the_exponential_and_the_rotation_is_orthonormal() {
        for w in [[0.3, -0.2, 0.9], [1e-9, 2e-9, 0.0], [0.0, 0.0, 3.0], [-1.2, 0.4, 0.1]] {
            let r = exp(&w);
            assert!(close(&mul(&r, &transpose(&r)), &identity(), 1e-14));
            let back = log(&r);
            assert!((0..3).all(|k| (back[k] - w[k]).abs() < 1e-12), "{w:?} -> {back:?}");
        }
    }

    #[test]
    fn the_tangent_gives_the_spin_of_a_change_and_its_inverse_undoes_it() {
        let w = [0.7, -0.4, 1.1];
        let dw = [1e-7, -2e-7, 0.5e-7];
        let r = exp(&w);
        let r2 = exp(&[w[0] + dw[0], w[1] + dw[1], w[2] + dw[2]]);
        let spin = mul(&r2, &transpose(&r));
        let measured = [0.5 * (spin[2][1] - spin[1][2]), 0.5 * (spin[0][2] - spin[2][0]), 0.5 * (spin[1][0] - spin[0][1])];
        let predicted = apply(&tangent(&w), &dw);
        assert!((0..3).all(|k| (measured[k] - predicted[k]).abs() < 1e-12), "{measured:?} vs {predicted:?}");
        assert!(close(&mul(&tangent(&w), &tangent_inverse(&w)), &identity(), 1e-12));
        let small = [1e-6, 0.0, -2e-6];
        assert!(close(&mul(&tangent(&small), &tangent_inverse(&small)), &identity(), 1e-12));
    }
}
