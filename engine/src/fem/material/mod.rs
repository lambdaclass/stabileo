pub mod drucker_prager;
pub mod elastic;
pub mod hardening;
pub mod j2;
pub mod mohr_coulomb;
pub mod plane_stress;

use serde::{Deserialize, Serialize};

use super::tensor::{Tangent, Voigt, ZERO};
pub use drucker_prager::DruckerPrager;
pub use elastic::Elastic;
pub use hardening::Hardening;
pub use j2::J2;
pub use mohr_coulomb::MohrCoulomb;

pub const INTERNALS: usize = 12;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Mode {
    #[default]
    Elastic,
    Yielding,
    TensionCutOff,
    Apex,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct PointState {
    pub stress: Voigt,
    /// Engineering shears.
    pub plastic_strain: Voigt,
    pub internal: [f64; INTERNALS],
    pub mode: Mode,
}

impl Default for PointState {
    fn default() -> Self {
        PointState { stress: ZERO, plastic_strain: ZERO, internal: [0.0; INTERNALS], mode: Mode::Elastic }
    }
}

impl PointState {
    pub fn with_stress(stress: Voigt) -> Self {
        PointState { stress, ..Default::default() }
    }

    pub fn equivalent_plastic_strain(&self) -> f64 {
        let e = &self.plastic_strain;
        let m = (e[0] + e[1] + e[2]) / 3.0;
        let d = [e[0] - m, e[1] - m, e[2] - m];
        ((2.0 / 3.0) * (d[0] * d[0] + d[1] * d[1] + d[2] * d[2] + 0.5 * (e[3] * e[3] + e[4] * e[4] + e[5] * e[5]))).sqrt()
    }
}

#[derive(Debug, Clone, Copy)]
pub struct Update {
    pub state: PointState,
    pub tangent: Tangent,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "model", rename_all = "camelCase")]
pub enum Material {
    Elastic(Elastic),
    J2(J2),
    DruckerPrager(DruckerPrager),
    MohrCoulomb(MohrCoulomb),
}

impl Material {
    pub fn validate(&self) -> Result<(), String> {
        match self {
            Material::Elastic(m) => m.validate(),
            Material::J2(m) => m.validate(),
            Material::DruckerPrager(m) => m.validate(),
            Material::MohrCoulomb(m) => m.validate(),
        }
    }

    pub fn elastic_tangent(&self) -> Tangent {
        match self {
            Material::Elastic(m) => m.tangent(),
            Material::J2(m) => m.elastic.tangent(),
            Material::DruckerPrager(m) => m.elastic.tangent(),
            Material::MohrCoulomb(m) => m.elastic.tangent(),
        }
    }

    pub fn elastic(&self) -> &Elastic {
        match self {
            Material::Elastic(m) => m,
            Material::J2(m) => &m.elastic,
            Material::DruckerPrager(m) => &m.elastic,
            Material::MohrCoulomb(m) => &m.elastic,
        }
    }

    /// Whether the law can be integrated in the plane stress of a plate layer.
    pub fn supports_layers(&self) -> bool {
        matches!(self, Material::Elastic(_) | Material::J2(_))
    }

    /// The state of a plate layer at the end of an in-plane strain increment. Only for the laws
    /// that [`Material::supports_layers`].
    pub fn layer_update(&self, committed: &plane_stress::LayerState, strain_increment: &plane_stress::Plane) -> plane_stress::LayerUpdate {
        match self {
            Material::Elastic(m) => plane_stress::elastic_layer_update(m, committed, strain_increment),
            Material::J2(m) => plane_stress::j2_layer_update(&m.elastic, &m.hardening, committed, strain_increment),
            _ => unreachable!("a plate layer of a law that does not support plane stress"),
        }
    }

    /// Whether the tangent of the update is symmetric: an associated flow rule.
    pub fn symmetric_tangent(&self) -> bool {
        match self {
            Material::Elastic(_) | Material::J2(_) => true,
            Material::DruckerPrager(m) => m.dilation_angle == m.friction_angle,
            Material::MohrCoulomb(m) => m.dilation_angle == m.friction_angle,
        }
    }

    /// The state at the end of an increment of strain (engineering shears) from `committed`.
    pub fn update(&self, committed: &PointState, strain_increment: &Voigt) -> Update {
        match self {
            Material::Elastic(m) => m.update(committed, strain_increment),
            Material::J2(m) => m.update(committed, strain_increment),
            Material::DruckerPrager(m) => m.update(committed, strain_increment),
            Material::MohrCoulomb(m) => m.update(committed, strain_increment),
        }
    }
}

pub(crate) fn finite_positive(value: f64, name: &str) -> Result<(), String> {
    if value.is_finite() && value > 0.0 {
        Ok(())
    } else {
        Err(format!("{name} must be a positive finite number, got {value}"))
    }
}

pub(crate) fn finite_non_negative(value: f64, name: &str) -> Result<(), String> {
    if value.is_finite() && value >= 0.0 {
        Ok(())
    } else {
        Err(format!("{name} must be a non-negative finite number, got {value}"))
    }
}

#[cfg(test)]
pub(crate) mod testing {
    use super::*;
    use crate::fem::tensor::{add, apply, sub};

    pub fn finite_difference_tangent(material: &Material, committed: &PointState, increment: &Voigt, step: f64) -> Tangent {
        let mut d = [[0.0; 6]; 6];
        for j in 0..6 {
            let mut plus = *increment;
            let mut minus = *increment;
            plus[j] += step;
            minus[j] -= step;
            let sp = material.update(committed, &plus).state.stress;
            let sm = material.update(committed, &minus).state.stress;
            for i in 0..6 {
                d[i][j] = (sp[i] - sm[i]) / (2.0 * step);
            }
        }
        d
    }

    pub fn assert_tangent_is_consistent(material: &Material, committed: &PointState, increment: &Voigt, step: f64, tol: f64) {
        let exact = material.update(committed, increment).tangent;
        let numeric = finite_difference_tangent(material, committed, increment, step);
        let size = material.elastic_tangent()[0][0];
        for i in 0..6 {
            for j in 0..6 {
                assert!(
                    (exact[i][j] - numeric[i][j]).abs() <= tol * size,
                    "tangent[{i}][{j}]: {} against {} by differences, increment {increment:?}",
                    exact[i][j],
                    numeric[i][j]
                );
            }
        }
    }

    /// Deterministic strain directions spread over the six components.
    pub fn directions() -> Vec<Voigt> {
        let mut out = Vec::new();
        let mut seed = 0x9e3779b97f4a7c15_u64;
        let mut next = || {
            seed ^= seed << 13;
            seed ^= seed >> 7;
            seed ^= seed << 17;
            (seed >> 11) as f64 / (1u64 << 53) as f64 * 2.0 - 1.0
        };
        for _ in 0..40 {
            out.push(std::array::from_fn(|_| next()));
        }
        out
    }

    pub fn rotation_about(axis: [f64; 3], angle: f64) -> [[f64; 3]; 3] {
        let n = (axis[0] * axis[0] + axis[1] * axis[1] + axis[2] * axis[2]).sqrt();
        let (x, y, z) = (axis[0] / n, axis[1] / n, axis[2] / n);
        let (s, c) = angle.sin_cos();
        let t = 1.0 - c;
        [
            [t * x * x + c, t * x * y - s * z, t * x * z + s * y],
            [t * x * y + s * z, t * y * y + c, t * y * z - s * x],
            [t * x * z - s * y, t * y * z + s * x, t * z * z + c],
        ]
    }

    pub fn rotate_stress(s: &Voigt, r: &[[f64; 3]; 3]) -> Voigt {
        let m = [[s[0], s[3], s[5]], [s[3], s[1], s[4]], [s[5], s[4], s[2]]];
        let mut out = [[0.0; 3]; 3];
        for i in 0..3 {
            for j in 0..3 {
                for k in 0..3 {
                    for l in 0..3 {
                        out[i][j] += r[i][k] * m[k][l] * r[j][l];
                    }
                }
            }
        }
        [out[0][0], out[1][1], out[2][2], out[0][1], out[1][2], out[2][0]]
    }

    pub fn rotate_strain(e: &Voigt, r: &[[f64; 3]; 3]) -> Voigt {
        let tensor = [e[0], e[1], e[2], 0.5 * e[3], 0.5 * e[4], 0.5 * e[5]];
        let out = rotate_stress(&tensor, r);
        [out[0], out[1], out[2], 2.0 * out[3], 2.0 * out[4], 2.0 * out[5]]
    }

    pub fn assert_objective(material: &Material, committed: &PointState, increment: &Voigt, tol: f64) {
        let r = rotation_about([0.3, -0.5, 0.8], 0.7);
        let base = material.update(committed, increment).state;
        let turned_start = PointState {
            stress: rotate_stress(&committed.stress, &r),
            plastic_strain: rotate_strain(&committed.plastic_strain, &r),
            ..*committed
        };
        let turned = material.update(&turned_start, &rotate_strain(increment, &r)).state;
        let expected = rotate_stress(&base.stress, &r);
        let size = expected.iter().fold(1e-12_f64, |m, x| m.max(x.abs()));
        for k in 0..6 {
            assert!((turned.stress[k] - expected[k]).abs() <= tol * size, "{k}: {} against {}", turned.stress[k], expected[k]);
        }
    }

    pub fn elastic_predictor(material: &Material, committed: &PointState, increment: &Voigt) -> Voigt {
        add(&committed.stress, &apply(&material.elastic_tangent(), increment))
    }

    /// Stress at the end of the increment times the plastic strain it added: non-negative for an
    /// associated law whose elastic domain holds the origin.
    pub fn plastic_work(material: &Material, committed: &PointState, increment: &Voigt) -> f64 {
        let state = material.update(committed, increment).state;
        let de_p = sub(&state.plastic_strain, &committed.plastic_strain);
        crate::fem::tensor::dot(&state.stress, &de_p)
    }
}
