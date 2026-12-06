use serde::{Deserialize, Serialize};

use super::{Elastic, Hardening, Material, PointState, Update};
use crate::fem::tensor::Voigt;

const ROOT_TWO_THIRDS: f64 = 0.816_496_580_927_726;

pub type Plane = [f64; 3];
pub type PlaneTangent = [[f64; 3]; 3];

/// State of one point of a plate layer: in-plane components (11, 22, 12), engineering shear.
#[derive(Debug, Clone, Copy, PartialEq, Default)]
pub struct LayerState {
    pub stress: Plane,
    pub plastic_strain: Plane,
    pub back_stress: Plane,
    pub equivalent_plastic_strain: f64,
    pub yielding: bool,
}

#[derive(Debug, Clone, Copy)]
pub struct LayerUpdate {
    pub state: LayerState,
    pub tangent: PlaneTangent,
}

/// Von Mises plasticity in plane stress, integrated on the plane-stress subspace itself (Simo and
/// Taylor, 1986), so no iteration on the through-thickness strain is needed.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlaneStressJ2 {
    #[serde(flatten)]
    pub elastic: Elastic,
    #[serde(flatten)]
    pub hardening: Hardening,
}

pub fn elastic_plane_stress(e: f64, nu: f64) -> PlaneTangent {
    let f = e / (1.0 - nu * nu);
    [[f, f * nu, 0.0], [f * nu, f, 0.0], [0.0, 0.0, f * (1.0 - nu) / 2.0]]
}

fn times(d: &PlaneTangent, v: &Plane) -> Plane {
    std::array::from_fn(|i| d[i][0] * v[0] + d[i][1] * v[1] + d[i][2] * v[2])
}

fn deviatoric(xi: &Plane) -> Plane {
    [(2.0 * xi[0] - xi[1]) / 3.0, (2.0 * xi[1] - xi[0]) / 3.0, 2.0 * xi[2]]
}

pub fn von_mises_plane(s: &Plane) -> f64 {
    (s[0] * s[0] - s[0] * s[1] + s[1] * s[1] + 3.0 * s[2] * s[2]).sqrt()
}

impl PlaneStressJ2 {
    pub fn validate(&self) -> Result<(), String> {
        self.elastic.validate()?;
        self.hardening.validate()
    }

    pub fn elastic_tangent(&self) -> PlaneTangent {
        elastic_plane_stress(self.elastic.e, self.elastic.nu)
    }

    pub fn update(&self, committed: &LayerState, strain_increment: &Plane) -> LayerUpdate {
        j2_layer_update(&self.elastic, &self.hardening, committed, strain_increment)
    }
}

pub fn elastic_layer_update(elastic: &Elastic, committed: &LayerState, strain_increment: &Plane) -> LayerUpdate {
    let tangent = elastic_plane_stress(elastic.e, elastic.nu);
    let de = times(&tangent, strain_increment);
    let stress: Plane = std::array::from_fn(|i| committed.stress[i] + de[i]);
    LayerUpdate { state: LayerState { stress, yielding: false, ..*committed }, tangent }
}

pub fn j2_layer_update(elastic_law: &Elastic, hardening: &Hardening, committed: &LayerState, strain_increment: &Plane) -> LayerUpdate {
    {
        let (e, nu) = (elastic_law.e, elastic_law.nu);
        let g = elastic_law.shear_modulus();
        let elastic = elastic_plane_stress(e, nu);
        let de = times(&elastic, strain_increment);
        let trial: Plane = std::array::from_fn(|i| committed.stress[i] + de[i]);
        let xi: Plane = std::array::from_fn(|i| trial[i] - committed.back_stress[i]);
        let eta = [(xi[0] + xi[1]) / std::f64::consts::SQRT_2, (xi[1] - xi[0]) / std::f64::consts::SQRT_2, xi[2]];
        let alpha = committed.equivalent_plastic_strain;
        let h = hardening.kinematic;
        let (k0, _) = hardening.at(alpha);
        let f_bar_sq_trial = eta[0] * eta[0] / 3.0 + eta[1] * eta[1] + 2.0 * eta[2] * eta[2];
        if 0.5 * f_bar_sq_trial - k0 * k0 / 3.0 <= 0.0 {
            return LayerUpdate { state: LayerState { stress: trial, yielding: false, ..*committed }, tangent: elastic };
        }

        let a1 = e / (3.0 * (1.0 - nu)) + (2.0 / 3.0) * h;
        let a2 = 2.0 * g + (2.0 / 3.0) * h;
        let evaluate = |gamma: f64| {
            let (d1, d2) = (1.0 + gamma * a1, 1.0 + gamma * a2);
            let p1 = eta[0] * eta[0] / (3.0 * d1 * d1);
            let p2 = (eta[1] * eta[1] + 2.0 * eta[2] * eta[2]) / (d2 * d2);
            let f_bar_sq = p1 + p2;
            let f_bar = f_bar_sq.sqrt();
            let d_f_bar_sq = -2.0 * (p1 * a1 / d1 + p2 * a2 / d2);
            let (k, slope) = hardening.at(alpha + ROOT_TWO_THIRDS * gamma * f_bar);
            let d_alpha = ROOT_TWO_THIRDS * (f_bar + gamma * d_f_bar_sq / (2.0 * f_bar));
            let residual = 0.5 * f_bar_sq - k * k / 3.0;
            let derivative = 0.5 * d_f_bar_sq - (2.0 / 3.0) * k * slope * d_alpha;
            (residual, derivative, f_bar)
        };
        let scale = k0 * k0 / 3.0;
        let (mut lo, mut hi) = (0.0_f64, f64::INFINITY);
        let mut gamma = 0.0;
        for _ in 0..100 {
            let (r, dr, _) = evaluate(gamma);
            if r > 0.0 {
                lo = gamma;
            } else {
                hi = gamma;
            }
            if r.abs() <= 1e-14 * scale {
                break;
            }
            let newton = gamma - r / dr;
            gamma = if dr < 0.0 && newton > lo && newton < hi {
                newton
            } else if hi.is_finite() {
                0.5 * (lo + hi)
            } else {
                2.0 * lo + 1.0 / a2
            };
            if hi.is_finite() && hi - lo <= 1e-16 * hi {
                break;
            }
        }
        let (_, _, f_bar) = evaluate(gamma);
        let (d1, d2) = (1.0 + gamma * a1, 1.0 + gamma * a2);
        let eta_new = [eta[0] / d1, eta[1] / d2, eta[2] / d2];
        let xi_new = [
            (eta_new[0] - eta_new[1]) / std::f64::consts::SQRT_2,
            (eta_new[0] + eta_new[1]) / std::f64::consts::SQRT_2,
            eta_new[2],
        ];
        let flow = deviatoric(&xi_new);
        let mut state = *committed;
        for i in 0..3 {
            state.back_stress[i] = committed.back_stress[i] + gamma * (2.0 / 3.0) * h * xi_new[i];
            state.stress[i] = xi_new[i] + state.back_stress[i];
            state.plastic_strain[i] = committed.plastic_strain[i] + gamma * flow[i];
        }
        state.equivalent_plastic_strain = alpha + ROOT_TWO_THIRDS * gamma * f_bar;
        state.yielding = true;

        let (_, slope) = hardening.at(state.equivalent_plastic_strain);
        let theta1 = 1.0 + (2.0 / 3.0) * h * gamma;
        let theta2 = 1.0 - (2.0 / 3.0) * slope * gamma;
        let reduced = gamma / theta1;
        let x1 = 1.0 / ((1.0 - nu) / e + reduced / 3.0);
        let x2 = 1.0 / (1.0 / (2.0 * g) + reduced);
        let x3 = 1.0 / (1.0 / g + 2.0 * reduced);
        let xi_mat: PlaneTangent = [[0.5 * (x1 + x2), 0.5 * (x1 - x2), 0.0], [0.5 * (x1 - x2), 0.5 * (x1 + x2), 0.0], [0.0, 0.0, x3]];
        let n = times(&xi_mat, &flow);
        let f_bar_sq = f_bar * f_bar;
        let beta = (2.0 / 3.0) * (theta1 / theta2) * (slope * theta1 + h * theta2) * f_bar_sq;
        let denominator = flow[0] * n[0] + flow[1] * n[1] + flow[2] * n[2] + beta;
        let mut tangent = xi_mat;
        for i in 0..3 {
            for j in 0..3 {
                tangent[i][j] -= n[i] * n[j] / denominator;
            }
        }
        LayerUpdate { state, tangent }
    }
}

#[derive(Debug, Clone, Copy)]
pub struct PlaneStressUpdate {
    pub state: PointState,
    pub tangent: PlaneTangent,
    pub thickness_strain_increment: f64,
}

/// Plane stress for any three-dimensional law: the through-thickness strain is found so the
/// through-thickness stress vanishes. `None` when that iteration does not converge.
pub fn plane_stress_update(material: &Material, committed: &PointState, strain_increment: &Plane) -> Option<PlaneStressUpdate> {
    let elastic = material.elastic_tangent();
    let guess = -(elastic[2][0] * strain_increment[0] + elastic[2][1] * strain_increment[1] + committed.stress[2]) / elastic[2][2];
    let size = elastic[0][0];
    let full = |e33: f64| -> Voigt { [strain_increment[0], strain_increment[1], e33, strain_increment[2], 0.0, 0.0] };
    let mut e33 = guess;
    let mut update: Update = material.update(committed, &full(e33));
    let strain_size = strain_increment.iter().fold(0.0_f64, |m, x| m.max(x.abs())).max(1e-12);
    for _ in 0..60 {
        let s33 = update.state.stress[2];
        if s33.abs() <= 1e-12 * size * strain_size.max(1e-9) {
            let t = &update.tangent;
            let rows = [0, 1, 3];
            let tangent: PlaneTangent = std::array::from_fn(|i| std::array::from_fn(|j| t[rows[i]][rows[j]] - t[rows[i]][2] * t[2][rows[j]] / t[2][2]));
            return Some(PlaneStressUpdate { state: update.state, tangent, thickness_strain_increment: e33 });
        }
        let d33 = update.tangent[2][2];
        if !(d33 > 0.0) {
            return None;
        }
        e33 -= s33 / d33;
        update = material.update(committed, &full(e33));
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::fem::material::J2;

    fn steel(hardening: Hardening) -> PlaneStressJ2 {
        PlaneStressJ2 { elastic: Elastic { e: 210e6, nu: 0.3 }, hardening }
    }

    fn paths() -> Vec<Vec<Plane>> {
        vec![
            vec![[0.004, 0.0, 0.0], [0.004, 0.003, 0.0], [-0.006, 0.001, 0.004]],
            vec![[0.0, 0.0, 0.01], [0.002, -0.002, -0.015]],
            vec![[0.003, 0.003, 0.0], [0.003, 0.003, 0.0], [-0.01, -0.01, 0.002]],
            vec![[0.0015, -0.0004, 0.0007], [0.0015, -0.0004, 0.0007], [0.0015, -0.0004, 0.0007]],
        ]
    }

    fn hardenings() -> Vec<Hardening> {
        vec![
            Hardening::perfect(250e3),
            Hardening::linear(250e3, 2.1e6),
            Hardening { yield_stress: 250e3, isotropic: 1e6, kinematic: 3e6, curve: Vec::new() },
            Hardening { yield_stress: 250e3, curve: vec![[0.0, 250e3], [0.0113, 300e3], [0.043, 360e3]], ..Default::default() },
        ]
    }

    #[test]
    fn uniaxial_stress_follows_the_bilinear_curve_without_lateral_iteration() {
        let (fy, e, h) = (250e3, 210e6, 2.1e6);
        let m = steel(Hardening::linear(fy, h));
        let mut state = LayerState::default();
        let de = 0.001;
        for step in 1..=20 {
            let mut lateral = -0.3 * de;
            for _ in 0..60 {
                let u = m.update(&state, &[de, lateral, 0.0]);
                if u.state.stress[1].abs() < 1e-9 {
                    break;
                }
                lateral -= u.state.stress[1] / u.tangent[1][1];
            }
            state = m.update(&state, &[de, lateral, 0.0]).state;
            let total = de * step as f64;
            let expected = if total <= fy / e { e * total } else { fy + (e * h / (e + h)) * (total - fy / e) };
            assert!((state.stress[0] - expected).abs() <= 1e-9 * expected, "{total}: {} against {expected}", state.stress[0]);
        }
        assert!((state.equivalent_plastic_strain - (state.stress[0] - fy) / h).abs() < 1e-10);
    }

    #[test]
    fn it_agrees_with_the_three_dimensional_law_under_the_plane_stress_constraint() {
        for hardening in hardenings() {
            let plane = steel(hardening.clone());
            let solid = Material::J2(J2 { elastic: plane.elastic, hardening });
            for path in paths() {
                let mut layer = LayerState::default();
                let mut point = PointState::default();
                for increment in path {
                    let a = plane.update(&layer, &increment);
                    let b = plane_stress_update(&solid, &point, &increment).expect("plane stress iteration");
                    let expected = [b.state.stress[0], b.state.stress[1], b.state.stress[3]];
                    for i in 0..3 {
                        assert!((a.state.stress[i] - expected[i]).abs() <= 1e-7 * 250e3, "{i}: {} against {}", a.state.stress[i], expected[i]);
                        for j in 0..3 {
                            assert!((a.tangent[i][j] - b.tangent[i][j]).abs() <= 1e-6 * 210e6, "{:?} {increment:?} tangent {i} {j}: {} against {}", plane.hardening, a.tangent[i][j], b.tangent[i][j]);
                        }
                    }
                    assert!((a.state.equivalent_plastic_strain - b.state.internal[0]).abs() <= 1e-10);
                    layer = a.state;
                    point = b.state;
                }
            }
        }
    }

    #[test]
    fn the_tangent_matches_finite_differences() {
        for hardening in hardenings() {
            let m = steel(hardening);
            for path in paths() {
                let mut state = LayerState::default();
                for increment in path {
                    let exact = m.update(&state, &increment).tangent;
                    let step = 1e-8;
                    for j in 0..3 {
                        let mut plus = increment;
                        let mut minus = increment;
                        plus[j] += step;
                        minus[j] -= step;
                        let sp = m.update(&state, &plus).state.stress;
                        let sm = m.update(&state, &minus).state.stress;
                        for i in 0..3 {
                            let numeric = (sp[i] - sm[i]) / (2.0 * step);
                            assert!((exact[i][j] - numeric).abs() <= 2e-6 * 210e6, "{:?} {increment:?} {i} {j}: {} against {numeric}", m.hardening, exact[i][j]);
                        }
                    }
                    state = m.update(&state, &increment).state;
                }
            }
        }
    }

    #[test]
    fn the_stress_ends_on_the_yield_surface() {
        let m = steel(Hardening::linear(355e3, 1e6));
        let mut state = LayerState::default();
        for increment in [[0.005, -0.001, 0.002], [0.002, 0.004, -0.006], [-0.01, 0.0, 0.0]] {
            state = m.update(&state, &increment).state;
            assert!(state.yielding);
            let k = m.hardening.at(state.equivalent_plastic_strain).0;
            assert!((von_mises_plane(&state.stress) - k).abs() <= 1e-9 * k);
        }
    }

    #[test]
    fn biaxial_tension_yields_at_the_uniaxial_yield_stress() {
        let m = steel(Hardening::perfect(250e3));
        let state = m.update(&LayerState::default(), &[0.01, 0.01, 0.0]).state;
        assert!((state.stress[0] - 250e3).abs() < 1e-6 && (state.stress[1] - 250e3).abs() < 1e-6);
    }

    #[test]
    fn the_generic_constraint_handles_an_elastic_material() {
        let elastic = Material::Elastic(Elastic { e: 30e6, nu: 0.2 });
        let increment = [1e-3, -2e-4, 5e-4];
        let u = plane_stress_update(&elastic, &PointState::default(), &increment).unwrap();
        let d = elastic_plane_stress(30e6, 0.2);
        let expected = times(&d, &increment);
        assert!((u.state.stress[0] - expected[0]).abs() < 1e-6);
        assert!((u.state.stress[1] - expected[1]).abs() < 1e-6);
        assert!((u.state.stress[3] - expected[2]).abs() < 1e-6);
        assert!(u.state.stress[2].abs() < 1e-6);
        assert!((u.thickness_strain_increment + 0.2 / 0.8 * (increment[0] + increment[1])).abs() < 1e-12);
    }
}
