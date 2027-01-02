use serde::{Deserialize, Serialize};

use super::{finite_non_negative, Elastic, Mode, PointState, Update};
use crate::fem::tensor::{add, apply, deviator, mean, Voigt, ZERO_TANGENT};

/// Which Mohr-Coulomb states the cone passes through.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ConeMatch {
    #[default]
    PlaneStrain,
    Compression,
    Extension,
}

/// Perfectly plastic Drucker-Prager cone, `√J2 + η·p − ξ·c ≤ 0` with tension positive, and a
/// non-associated flow rule given by the dilation angle. Angles in degrees.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DruckerPrager {
    #[serde(flatten)]
    pub elastic: Elastic,
    pub cohesion: f64,
    pub friction_angle: f64,
    #[serde(default)]
    pub dilation_angle: f64,
    #[serde(default)]
    pub cone: ConeMatch,
}

fn slope(angle_degrees: f64, cone: ConeMatch) -> (f64, f64) {
    let phi = angle_degrees.to_radians();
    let (s, c) = phi.sin_cos();
    let root3 = 3.0_f64.sqrt();
    match cone {
        ConeMatch::Compression => (6.0 * s / (root3 * (3.0 - s)), 6.0 * c / (root3 * (3.0 - s))),
        ConeMatch::Extension => (6.0 * s / (root3 * (3.0 + s)), 6.0 * c / (root3 * (3.0 + s))),
        ConeMatch::PlaneStrain => {
            let t = phi.tan();
            let d = (9.0 + 12.0 * t * t).sqrt();
            (3.0 * t / d, 3.0 / d)
        }
    }
}

impl DruckerPrager {
    pub fn validate(&self) -> Result<(), String> {
        self.elastic.validate()?;
        finite_non_negative(self.cohesion, "The cohesion")?;
        validate_angles(self.friction_angle, self.dilation_angle)
    }

    /// (η, ξ, η̄)
    pub fn coefficients(&self) -> (f64, f64, f64) {
        let (eta, xi) = slope(self.friction_angle, self.cone);
        let (eta_bar, _) = slope(self.dilation_angle, self.cone);
        (eta, xi, eta_bar)
    }

    pub fn yield_function(&self, stress: &Voigt) -> f64 {
        let (eta, xi, _) = self.coefficients();
        crate::fem::tensor::j2(stress).sqrt() + eta * mean(stress) - xi * self.cohesion
    }

    pub fn update(&self, committed: &PointState, strain_increment: &Voigt) -> Update {
        let elastic = self.elastic.tangent();
        let (g, bulk) = (self.elastic.shear_modulus(), self.elastic.bulk_modulus());
        let (eta, xi, eta_bar) = self.coefficients();
        let trial = add(&committed.stress, &apply(&elastic, strain_increment));
        let s = deviator(&trial);
        let p = mean(&trial);
        let root_j2 = crate::fem::tensor::j2(&trial).sqrt();
        let phi = root_j2 + eta * p - xi * self.cohesion;
        if phi <= 0.0 {
            return Update { state: PointState { stress: trial, mode: Mode::Elastic, ..*committed }, tangent: elastic };
        }
        let a = 1.0 / (g + bulk * eta * eta_bar);
        let gamma = phi * a;
        let mut state = *committed;
        if root_j2 - g * gamma >= 0.0 && root_j2 > 0.0 {
            let ratio = 1.0 - g * gamma / root_j2;
            let p_new = p - bulk * eta_bar * gamma;
            for i in 0..6 {
                let shear = if i < 3 { 1.0 } else { 2.0 };
                let s_new = ratio * s[i];
                state.stress[i] = s_new + if i < 3 { p_new } else { 0.0 };
                state.plastic_strain[i] += gamma * (shear * s[i] / (2.0 * root_j2) + if i < 3 { eta_bar / 3.0 } else { 0.0 });
            }
            state.mode = Mode::Yielding;
            let norm = std::f64::consts::SQRT_2 * root_j2;
            let d: Voigt = std::array::from_fn(|i| s[i] / norm);
            let f1 = g * gamma / root_j2;
            let mut tangent = ZERO_TANGENT;
            let cross = std::f64::consts::SQRT_2 * g * a * bulk;
            for i in 0..6 {
                for j in 0..6 {
                    let unit_i = if i < 3 { 1.0 } else { 0.0 };
                    let unit_j = if j < 3 { 1.0 } else { 0.0 };
                    let mut v = 2.0 * g * (f1 - g * a) * d[i] * d[j] - cross * (eta * d[i] * unit_j + eta_bar * unit_i * d[j]) + bulk * (1.0 - bulk * eta * eta_bar * a) * unit_i * unit_j;
                    if i < 3 && j < 3 {
                        v += 2.0 * g * (1.0 - f1) * (if i == j { 1.0 } else { 0.0 } - 1.0 / 3.0);
                    } else if i == j {
                        v += g * (1.0 - f1);
                    }
                    tangent[i][j] = v;
                }
            }
            return Update { state, tangent };
        }
        let p_apex = xi * self.cohesion / eta;
        let volumetric = (p - p_apex) / bulk;
        for i in 0..6 {
            let shear = if i < 3 { 1.0 } else { 2.0 };
            state.stress[i] = if i < 3 { p_apex } else { 0.0 };
            state.plastic_strain[i] += shear * s[i] / (2.0 * g) + if i < 3 { volumetric / 3.0 } else { 0.0 };
        }
        state.mode = Mode::Apex;
        Update { state, tangent: ZERO_TANGENT }
    }
}

pub(crate) fn validate_angles(friction: f64, dilation: f64) -> Result<(), String> {
    if !(friction.is_finite() && (0.0..90.0).contains(&friction)) {
        return Err(format!("The friction angle must lie in [0°, 90°), got {friction}"));
    }
    if !(dilation.is_finite() && dilation >= 0.0 && dilation <= friction) {
        return Err(format!("The dilation angle must lie between 0° and the friction angle, got {dilation}"));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::fem::material::testing::*;
    use crate::fem::material::Material;
    use crate::fem::tensor::{scale, sub};

    fn soil(friction: f64, dilation: f64, cone: ConeMatch) -> DruckerPrager {
        DruckerPrager { elastic: Elastic { e: 50e3, nu: 0.3 }, cohesion: 10.0, friction_angle: friction, dilation_angle: dilation, cone }
    }

    #[test]
    fn the_compression_cone_meets_mohr_coulomb_in_triaxial_compression() {
        let m = soil(30.0, 30.0, ConeMatch::Compression);
        let phi = 30.0_f64.to_radians();
        let k = (1.0 + phi.sin()) / (1.0 - phi.sin());
        for confining in [0.0, 50.0, 200.0] {
            let axial = k * confining + 2.0 * 10.0 * k.sqrt();
            let stress = [-confining, -confining, -axial, 0.0, 0.0, 0.0];
            assert!(m.yield_function(&stress).abs() <= 1e-9 * axial, "{confining}");
        }
    }

    #[test]
    fn the_extension_cone_meets_mohr_coulomb_in_triaxial_extension() {
        let m = soil(25.0, 0.0, ConeMatch::Extension);
        let phi = 25.0_f64.to_radians();
        let k = (1.0 + phi.sin()) / (1.0 - phi.sin());
        let axial = 40.0;
        let radial = k * axial + 2.0 * 10.0 * k.sqrt();
        let stress = [-radial, -radial, -axial, 0.0, 0.0, 0.0];
        assert!(m.yield_function(&stress).abs() <= 1e-9 * radial);
    }

    #[test]
    fn a_yielding_state_ends_on_the_cone() {
        let m = soil(30.0, 10.0, ConeMatch::PlaneStrain);
        let wrapped = Material::DruckerPrager(m);
        let start = PointState::with_stress([-100.0, -100.0, -100.0, 0.0, 0.0, 0.0]);
        for d in directions() {
            let state = wrapped.update(&start, &scale(&d, 0.01)).state;
            if state.mode == Mode::Yielding {
                assert!(m.yield_function(&state.stress).abs() <= 1e-9 * 100.0);
            }
            if state.mode == Mode::Apex {
                assert!(crate::fem::tensor::j2(&state.stress) == 0.0);
            }
        }
    }

    #[test]
    fn hydrostatic_tension_returns_to_the_apex() {
        let m = soil(30.0, 30.0, ConeMatch::Compression);
        let wrapped = Material::DruckerPrager(m);
        let update = wrapped.update(&PointState::default(), &[0.01, 0.01, 0.01, 0.0, 0.0, 0.0]);
        let (eta, xi, _) = m.coefficients();
        assert_eq!(update.state.mode, Mode::Apex);
        for i in 0..3 {
            assert!((update.state.stress[i] - xi * 10.0 / eta).abs() < 1e-9);
        }
    }

    #[test]
    fn the_dilation_angle_sets_the_plastic_volume_change() {
        for (dilation, sign) in [(0.0, 0.0), (20.0, 1.0)] {
            let m = soil(30.0, dilation, ConeMatch::PlaneStrain);
            let wrapped = Material::DruckerPrager(m);
            let start = PointState::with_stress([-100.0, -100.0, -100.0, 0.0, 0.0, 0.0]);
            let state = wrapped.update(&start, &[0.0, 0.0, 0.0, 0.02, 0.0, 0.0]).state;
            assert_eq!(state.mode, Mode::Yielding);
            let de = sub(&state.plastic_strain, &start.plastic_strain);
            let volumetric = de[0] + de[1] + de[2];
            if sign == 0.0 {
                assert!(volumetric.abs() < 1e-15);
            } else {
                assert!(volumetric > 0.0);
            }
        }
    }

    #[test]
    fn the_tangent_matches_finite_differences() {
        for (friction, dilation) in [(30.0, 30.0), (35.0, 5.0), (0.0, 0.0)] {
            let wrapped = Material::DruckerPrager(soil(friction, dilation, ConeMatch::PlaneStrain));
            let start = PointState::with_stress([-80.0, -120.0, -100.0, 10.0, -5.0, 0.0]);
            for d in directions().into_iter().take(16) {
                let increment = scale(&d, 0.01);
                if wrapped.update(&start, &increment).state.mode == Mode::Apex {
                    continue;
                }
                assert_tangent_is_consistent(&wrapped, &start, &increment, 1e-8, 5e-6);
            }
        }
    }

    #[test]
    fn the_update_is_objective() {
        let wrapped = Material::DruckerPrager(soil(32.0, 8.0, ConeMatch::Compression));
        let start = PointState::with_stress([-80.0, -120.0, -100.0, 10.0, -5.0, 3.0]);
        for d in directions().into_iter().take(8) {
            assert_objective(&wrapped, &start, &scale(&d, 0.01), 1e-9);
        }
    }

    #[test]
    fn invalid_angles_are_refused() {
        assert!(soil(30.0, 31.0, ConeMatch::PlaneStrain).validate().is_err());
        assert!(soil(90.0, 0.0, ConeMatch::PlaneStrain).validate().is_err());
        assert!(soil(30.0, 5.0, ConeMatch::PlaneStrain).validate().is_ok());
    }
}
