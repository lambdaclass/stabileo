use serde::{Deserialize, Serialize};

use super::{Elastic, Hardening, Mode, PointState, Update};
use crate::fem::tensor::{add, apply, deviator, mean, Voigt, ZERO_TANGENT};

const ROOT_TWO_THIRDS: f64 = 0.816_496_580_927_726;

/// Von Mises plasticity with isotropic and linear kinematic hardening, integrated by radial
/// return. `internal[0]` is the accumulated equivalent plastic strain and `internal[1..7]` the
/// back stress.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct J2 {
    #[serde(flatten)]
    pub elastic: Elastic,
    #[serde(flatten)]
    pub hardening: Hardening,
}

fn norm(s: &Voigt) -> f64 {
    (s[0] * s[0] + s[1] * s[1] + s[2] * s[2] + 2.0 * (s[3] * s[3] + s[4] * s[4] + s[5] * s[5])).sqrt()
}

impl J2 {
    pub fn validate(&self) -> Result<(), String> {
        self.elastic.validate()?;
        self.hardening.validate()
    }

    pub fn update(&self, committed: &PointState, strain_increment: &Voigt) -> Update {
        let elastic = self.elastic.tangent();
        let g = self.elastic.shear_modulus();
        let trial = add(&committed.stress, &apply(&elastic, strain_increment));
        let alpha = committed.internal[0];
        let back: Voigt = std::array::from_fn(|i| committed.internal[1 + i]);
        let s = deviator(&trial);
        let xi: Voigt = std::array::from_fn(|i| s[i] - back[i]);
        let xi_norm = norm(&xi);
        let (k0, _) = self.hardening.at(alpha);
        if xi_norm - ROOT_TWO_THIRDS * k0 <= 0.0 {
            return Update { state: PointState { stress: trial, mode: Mode::Elastic, ..*committed }, tangent: elastic };
        }
        let h = self.hardening.kinematic;
        let (gamma, slope) = self.multiplier(xi_norm, alpha, g, h);
        let n: Voigt = std::array::from_fn(|i| xi[i] / xi_norm);
        let mut state = *committed;
        for i in 0..6 {
            let shear = if i < 3 { 1.0 } else { 2.0 };
            state.stress[i] = trial[i] - 2.0 * g * gamma * n[i];
            state.plastic_strain[i] += shear * gamma * n[i];
            state.internal[1 + i] = back[i] + (2.0 / 3.0) * h * gamma * n[i];
        }
        state.internal[0] = alpha + ROOT_TWO_THIRDS * gamma;
        state.mode = Mode::Yielding;

        let theta = 1.0 - 2.0 * g * gamma / xi_norm;
        let theta_bar = 1.0 / (1.0 + (slope + h) / (3.0 * g)) - (1.0 - theta);
        let bulk = self.elastic.bulk_modulus();
        let mut tangent = ZERO_TANGENT;
        for i in 0..6 {
            for j in 0..6 {
                let mut v = -2.0 * g * theta_bar * n[i] * n[j];
                if i < 3 && j < 3 {
                    v += bulk + 2.0 * g * theta * (if i == j { 1.0 } else { 0.0 } - 1.0 / 3.0);
                } else if i == j {
                    v += g * theta;
                }
                tangent[i][j] = v;
            }
        }
        Update { state, tangent }
    }

    fn multiplier(&self, xi_norm: f64, alpha: f64, g: f64, h: f64) -> (f64, f64) {
        let stiffness = 2.0 * g + (2.0 / 3.0) * h;
        let residual = |gamma: f64| {
            let (k, slope) = self.hardening.at(alpha + ROOT_TWO_THIRDS * gamma);
            (xi_norm - stiffness * gamma - ROOT_TWO_THIRDS * k, slope)
        };
        let (mut lo, mut hi) = (0.0, xi_norm / (2.0 * g));
        let mut gamma = 0.0;
        for _ in 0..100 {
            let (r, k_slope) = residual(gamma);
            if r > 0.0 {
                lo = gamma;
            } else {
                hi = gamma;
            }
            if r.abs() <= 1e-14 * xi_norm {
                break;
            }
            let step = r / (stiffness + (2.0 / 3.0) * k_slope);
            let next = gamma + step;
            gamma = if next > lo && next < hi { next } else { 0.5 * (lo + hi) };
            if hi - lo <= 1e-16 * hi {
                break;
            }
        }
        (gamma, self.hardening.at(alpha + ROOT_TWO_THIRDS * gamma).1)
    }

    pub fn back_stress(state: &PointState) -> Voigt {
        std::array::from_fn(|i| state.internal[1 + i])
    }

    pub fn yield_function(&self, state: &PointState) -> f64 {
        let s = deviator(&state.stress);
        let back = Self::back_stress(state);
        let xi: Voigt = std::array::from_fn(|i| s[i] - back[i]);
        norm(&xi) - ROOT_TWO_THIRDS * self.hardening.at(state.internal[0]).0
    }

    pub fn pressure(state: &PointState) -> f64 {
        mean(&state.stress)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::fem::material::testing::*;
    use crate::fem::material::Material;
    use crate::fem::tensor::{scale, von_mises};

    fn steel(hardening: Hardening) -> J2 {
        J2 { elastic: Elastic { e: 210e6, nu: 0.3 }, hardening }
    }

    fn uniaxial(material: &J2, total_strain: f64, steps: usize) -> PointState {
        let wrapped = Material::J2(material.clone());
        let mut state = PointState::default();
        let de = total_strain / steps as f64;
        for _ in 0..steps {
            let mut lateral = -material.elastic.nu * de;
            for _ in 0..60 {
                let inc = [de, lateral, lateral, 0.0, 0.0, 0.0];
                let u = wrapped.update(&state, &inc);
                let r = u.state.stress[1];
                if r.abs() < 1e-9 {
                    break;
                }
                lateral -= r / (u.tangent[1][1] + u.tangent[1][2]);
            }
            state = wrapped.update(&state, &[de, lateral, lateral, 0.0, 0.0, 0.0]).state;
        }
        state
    }

    #[test]
    fn below_yield_the_response_is_elastic() {
        let m = steel(Hardening::perfect(250e3));
        let state = uniaxial(&m, 0.001, 1);
        assert!((state.stress[0] - 210e3).abs() < 1e-6);
        assert_eq!(state.mode, Mode::Elastic);
        assert_eq!(state.internal[0], 0.0);
    }

    #[test]
    fn uniaxial_tension_follows_the_bilinear_curve() {
        let (fy, e, h) = (250e3, 210e6, 2.1e6);
        let m = steel(Hardening::linear(fy, h));
        for total in [0.002, 0.01, 0.05] {
            let state = uniaxial(&m, total, 20);
            let expected = fy + (e * h / (e + h)) * (total - fy / e);
            assert!((state.stress[0] - expected).abs() <= 1e-9 * expected, "{total}: {} against {expected}", state.stress[0]);
            let plastic = (expected - fy) / h;
            assert!((state.internal[0] - plastic).abs() <= 1e-9, "{}", state.internal[0]);
            assert!((state.equivalent_plastic_strain() - plastic).abs() <= 1e-9);
            assert!(state.stress[1].abs() < 1e-6);
        }
    }

    #[test]
    fn uniaxial_tension_follows_a_multilinear_curve_across_its_kinks() {
        let m = steel(Hardening { yield_stress: 250e3, curve: vec![[0.0, 250e3], [0.01, 300e3], [0.04, 360e3]], ..Default::default() });
        let state = uniaxial(&m, 0.03, 3);
        let alpha = state.internal[0];
        let (k, _) = m.hardening.at(alpha);
        assert!((state.stress[0] - k).abs() <= 1e-8 * k);
        assert!((alpha - (0.03 - k / 210e6)).abs() < 1e-10);
        let far = uniaxial(&m, 0.2, 5);
        assert!((far.stress[0] - 360e3).abs() <= 1e-8 * 360e3);
    }

    #[test]
    fn pure_shear_yields_at_the_yield_stress_over_root_three() {
        let m = steel(Hardening::perfect(250e3));
        let wrapped = Material::J2(m.clone());
        let state = wrapped.update(&PointState::default(), &[0.0, 0.0, 0.0, 0.01, 0.0, 0.0]).state;
        assert!((state.stress[3] - 250e3 / 3.0_f64.sqrt()).abs() < 1e-6);
        assert!((von_mises(&state.stress) - 250e3).abs() < 1e-6);
    }

    #[test]
    fn the_stress_returns_to_the_yield_surface_for_any_direction() {
        let m = steel(Hardening::linear(355e3, 1e6));
        let wrapped = Material::J2(m.clone());
        for d in directions() {
            let state = wrapped.update(&PointState::default(), &scale(&d, 0.01)).state;
            if state.mode == Mode::Yielding {
                assert!(m.yield_function(&state).abs() <= 1e-9 * 355e3);
            }
        }
    }

    #[test]
    fn kinematic_hardening_shifts_the_reverse_yield_point() {
        let (fy, e, h) = (250e3, 210e6, 4.2e6);
        let m = steel(Hardening { yield_stress: fy, kinematic: h, ..Default::default() });
        let forward = uniaxial(&m, 0.01, 10);
        let peak = forward.stress[0];
        assert!((peak - (fy + (e * h / (e + h)) * (0.01 - fy / e))).abs() <= 1e-8 * peak);
        let wrapped = Material::J2(m.clone());
        let mut state = forward;
        let de = -1e-5;
        let mut reverse_yield = None;
        for _ in 0..2000 {
            let mut lateral = -m.elastic.nu * de;
            for _ in 0..60 {
                let u = wrapped.update(&state, &[de, lateral, lateral, 0.0, 0.0, 0.0]);
                if u.state.stress[1].abs() < 1e-9 {
                    break;
                }
                lateral -= u.state.stress[1] / (u.tangent[1][1] + u.tangent[1][2]);
            }
            let next = wrapped.update(&state, &[de, lateral, lateral, 0.0, 0.0, 0.0]).state;
            if next.mode == Mode::Yielding {
                reverse_yield = Some(state.stress[0]);
                break;
            }
            state = next;
        }
        let reverse = reverse_yield.expect("reverse yielding");
        assert!((peak - reverse - 2.0 * fy).abs() <= 0.02 * fy, "peak {peak}, reverse yield {reverse}");
    }

    #[test]
    fn the_tangent_matches_finite_differences() {
        for hardening in [
            Hardening::perfect(250e3),
            Hardening::linear(250e3, 3e6),
            Hardening { yield_stress: 250e3, isotropic: 1e6, kinematic: 2e6, curve: Vec::new() },
            Hardening { yield_stress: 250e3, curve: vec![[0.0, 250e3], [0.01, 300e3], [0.04, 360e3]], ..Default::default() },
        ] {
            let wrapped = Material::J2(steel(hardening));
            let mut committed = PointState::default();
            for d in directions().into_iter().take(12) {
                let increment = scale(&d, 0.004);
                assert_tangent_is_consistent(&wrapped, &committed, &increment, 1e-8, 2e-6);
                committed = wrapped.update(&committed, &increment).state;
            }
        }
    }

    #[test]
    fn the_update_is_objective() {
        let wrapped = Material::J2(steel(Hardening { yield_stress: 250e3, isotropic: 1e6, kinematic: 0.0, curve: Vec::new() }));
        let mut committed = PointState::default();
        for d in directions().into_iter().take(6) {
            let increment = scale(&d, 0.003);
            assert_objective(&wrapped, &committed, &increment, 1e-9);
            committed = wrapped.update(&committed, &increment).state;
        }
    }

    #[test]
    fn plastic_work_is_never_negative() {
        let wrapped = Material::J2(steel(Hardening::linear(250e3, 1e6)));
        let mut committed = PointState::default();
        for d in directions() {
            let increment = scale(&d, 0.002);
            assert!(plastic_work(&wrapped, &committed, &increment) >= -1e-9);
            committed = wrapped.update(&committed, &increment).state;
        }
    }

    #[test]
    fn plastic_flow_keeps_the_volume() {
        let m = steel(Hardening::perfect(250e3));
        let wrapped = Material::J2(m.clone());
        let increment = [0.01, -0.002, 0.004, 0.006, -0.003, 0.001];
        let state = wrapped.update(&PointState::default(), &increment).state;
        assert!((state.plastic_strain[0] + state.plastic_strain[1] + state.plastic_strain[2]).abs() < 1e-15);
        let volumetric = increment[0] + increment[1] + increment[2];
        assert!((J2::pressure(&state) - m.elastic.bulk_modulus() * volumetric).abs() <= 1e-9 * 210e6 * volumetric.abs());
    }
}
