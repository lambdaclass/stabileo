use serde::{Deserialize, Serialize};

use super::drucker_prager::validate_angles;
use super::{finite_non_negative, Elastic, Mode, PointState, Update};
use crate::fem::tensor::{add, apply, from_principal, isotropic_update_tangent, principal, Voigt};

/// Perfectly plastic Mohr-Coulomb with a non-associated flow rule and an optional tension
/// cut-off, integrated in principal stresses (tension positive, σ1 ≥ σ2 ≥ σ3) as a set of planes
/// of which up to three are active. Angles in degrees.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MohrCoulomb {
    #[serde(flatten)]
    pub elastic: Elastic,
    pub cohesion: f64,
    pub friction_angle: f64,
    #[serde(default)]
    pub dilation_angle: f64,
    /// Largest principal tensile stress the material takes; unlimited up to the apex when absent.
    #[serde(default)]
    pub tensile_strength: Option<f64>,
}

#[derive(Debug, Clone, Copy)]
struct Plane {
    normal: [f64; 3],
    flow: [f64; 3],
    offset: f64,
    tension: bool,
}

/// The sets of planes that can be active together under σ1 ≥ σ2 ≥ σ3, most frequent first. The
/// three shear planes together are left out: they meet at the apex, where the planes that the
/// ordering hides are active too and the sign of the multipliers says nothing. The apex is the
/// return when no set here is admissible.
const SUBSETS: [&[usize]; 12] = [&[0], &[3], &[0, 1], &[0, 2], &[0, 3], &[3, 4], &[0, 3, 4], &[0, 2, 3], &[0, 1, 3], &[0, 1, 4], &[1, 3, 4], &[3, 4, 5]];

/// Defect, planes, multipliers and principal stress of a trial return.
type Candidate = (f64, &'static [usize], [f64; 3], [f64; 3]);

fn dot3(a: &[f64; 3], b: &[f64; 3]) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

fn solve_small(n: usize, m: &[[f64; 3]; 3], rhs: &[f64; 3]) -> Option<[f64; 3]> {
    let mut a = *m;
    let mut b = *rhs;
    let size = (0..n).flat_map(|i| (0..n).map(move |j| (i, j))).fold(0.0_f64, |s, (i, j)| s.max(a[i][j].abs()));
    for col in 0..n {
        let pivot = (col..n).max_by(|&i, &j| a[i][col].abs().total_cmp(&a[j][col].abs()))?;
        if !(a[pivot][col].abs() > 1e-10 * size) {
            return None;
        }
        a.swap(col, pivot);
        b.swap(col, pivot);
        for row in col + 1..n {
            let f = a[row][col] / a[col][col];
            for k in col..n {
                a[row][k] -= f * a[col][k];
            }
            b[row] -= f * b[col];
        }
    }
    let mut x = [0.0; 3];
    for row in (0..n).rev() {
        let mut v = b[row];
        for k in row + 1..n {
            v -= a[row][k] * x[k];
        }
        x[row] = v / a[row][row];
    }
    Some(x)
}

impl MohrCoulomb {
    pub fn validate(&self) -> Result<(), String> {
        self.elastic.validate()?;
        finite_non_negative(self.cohesion, "The cohesion")?;
        validate_angles(self.friction_angle, self.dilation_angle)?;
        if let Some(t) = self.tensile_strength {
            finite_non_negative(t, "The tensile strength")?;
        }
        if self.friction_angle == 0.0 && self.cohesion == 0.0 {
            return Err("A Mohr-Coulomb material needs cohesion or friction".into());
        }
        Ok(())
    }

    pub fn apex(&self) -> Option<f64> {
        let phi = self.friction_angle.to_radians();
        (phi.sin() > 0.0).then(|| self.cohesion * phi.cos() / phi.sin())
    }

    fn cut_off(&self) -> Option<f64> {
        match (self.tensile_strength, self.apex()) {
            (Some(t), Some(apex)) if t < apex => Some(t),
            (Some(t), None) => Some(t),
            _ => None,
        }
    }

    fn planes(&self) -> ([Plane; 6], usize) {
        let (s, c) = self.friction_angle.to_radians().sin_cos();
        let sd = self.dilation_angle.to_radians().sin();
        let offset = 2.0 * self.cohesion * c;
        let shear = |hi: usize, lo: usize| {
            let mut normal = [0.0; 3];
            let mut flow = [0.0; 3];
            normal[hi] = 1.0 + s;
            normal[lo] = -(1.0 - s);
            flow[hi] = 1.0 + sd;
            flow[lo] = -(1.0 - sd);
            Plane { normal, flow, offset, tension: false }
        };
        let tension = |axis: usize, limit: f64| {
            let mut normal = [0.0; 3];
            normal[axis] = 1.0;
            Plane { normal, flow: normal, offset: limit, tension: true }
        };
        match self.cut_off() {
            Some(limit) => ([shear(0, 2), shear(1, 2), shear(0, 1), tension(0, limit), tension(1, limit), tension(2, limit)], 6),
            None => ([shear(0, 2), shear(1, 2), shear(0, 1), shear(0, 2), shear(0, 2), shear(0, 2)], 3),
        }
    }

    /// Largest of the yield functions at a stress, positive outside the elastic domain.
    pub fn yield_function(&self, stress: &Voigt) -> f64 {
        let p = principal(stress).values;
        let (planes, count) = self.planes();
        planes[..count].iter().map(|plane| dot3(&plane.normal, &p) - plane.offset).fold(f64::NEG_INFINITY, f64::max)
    }

    pub fn update(&self, committed: &PointState, strain_increment: &Voigt) -> Update {
        let elastic = self.elastic.tangent();
        let trial = add(&committed.stress, &apply(&elastic, strain_increment));
        let p = principal(&trial);
        let (planes, count) = self.planes();
        let value = |plane: &Plane, s: &[f64; 3]| dot3(&plane.normal, s) - plane.offset;
        let size = p.values.iter().fold(planes[0].offset.abs(), |m, x| m.max(x.abs())).max(1e-9 * self.elastic.e);
        let tol = 1e-11 * size;
        if planes[..count].iter().all(|plane| value(plane, &p.values) <= tol) {
            return Update { state: PointState { stress: trial, mode: Mode::Elastic, ..*committed }, tangent: elastic };
        }

        let (lambda, g2) = (self.elastic.lame(), 2.0 * self.elastic.shear_modulus());
        let stiff = |v: &[f64; 3]| {
            let trace = lambda * (v[0] + v[1] + v[2]);
            [trace + g2 * v[0], trace + g2 * v[1], trace + g2 * v[2]]
        };
        let corrected: [[f64; 3]; 6] = std::array::from_fn(|i| stiff(&planes[i].flow));
        let violation: [f64; 6] = std::array::from_fn(|i| value(&planes[i], &p.values));

        let mut best: Option<Candidate> = None;
        for subset in SUBSETS {
            if subset.iter().any(|&i| i >= count) {
                continue;
            }
            let n = subset.len();
            let mut m = [[0.0; 3]; 3];
            let mut rhs = [0.0; 3];
            for (r, &i) in subset.iter().enumerate() {
                rhs[r] = violation[i];
                for (c, &j) in subset.iter().enumerate() {
                    m[r][c] = dot3(&planes[i].normal, &corrected[j]);
                }
            }
            let Some(multipliers) = solve_small(n, &m, &rhs) else { continue };
            let mut stress = p.values;
            for (r, &i) in subset.iter().enumerate() {
                for a in 0..3 {
                    stress[a] -= multipliers[r] * corrected[i][a];
                }
            }
            let negative = multipliers[..n].iter().fold(0.0_f64, |w, &l| w.max(-l * g2));
            let outside = planes[..count].iter().map(|plane| value(plane, &stress)).fold(0.0_f64, f64::max);
            let disorder = (stress[1] - stress[0]).max(stress[2] - stress[1]).max(0.0);
            let defect = negative.max(outside).max(disorder);
            if best.as_ref().is_none_or(|b| defect < b.0) {
                best = Some((defect, subset, multipliers, stress));
            }
            if defect <= 1e-9 * size {
                break;
            }
        }
        let (defect, subset, multipliers, stress) = best.expect("the single-plane returns always solve");
        let mut state = *committed;
        if defect > 1e-9 * size {
            if let (Some(apex), 3) = (self.apex(), count) {
                let (e, nu) = (self.elastic.e, self.elastic.nu);
                let excess = [p.values[0] - apex, p.values[1] - apex, p.values[2] - apex];
                let flow: [f64; 3] = std::array::from_fn(|a| (excess[a] - nu * (excess[(a + 1) % 3] + excess[(a + 2) % 3])) / e);
                let tensor = from_principal(&flow, &p.axes);
                state.stress = [apex, apex, apex, 0.0, 0.0, 0.0];
                for i in 0..6 {
                    state.plastic_strain[i] += if i < 3 { tensor[i] } else { 2.0 * tensor[i] };
                }
                state.mode = Mode::Apex;
                return Update { state, tangent: crate::fem::tensor::ZERO_TANGENT };
            }
        }
        let n = subset.len();

        let mut flow = [0.0; 3];
        for (r, &i) in subset.iter().enumerate() {
            for a in 0..3 {
                flow[a] += multipliers[r] * planes[i].flow[a];
            }
        }
        let tensor = from_principal(&flow, &p.axes);
        state.stress = from_principal(&stress, &p.axes);
        for i in 0..6 {
            state.plastic_strain[i] += if i < 3 { tensor[i] } else { 2.0 * tensor[i] };
        }
        state.mode = if subset.iter().all(|&i| planes[i].tension) {
            Mode::TensionCutOff
        } else if n == 3 {
            Mode::Apex
        } else {
            Mode::Yielding
        };

        let unit = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];
        let mut normal: [[f64; 3]; 3] = std::array::from_fn(|a| stiff(&unit[a]));
        let mut m = [[0.0; 3]; 3];
        for (r, &i) in subset.iter().enumerate() {
            for (c, &j) in subset.iter().enumerate() {
                m[r][c] = dot3(&planes[i].normal, &corrected[j]);
            }
        }
        let stiff_normals: [[f64; 3]; 3] = std::array::from_fn(|r| if r < n { stiff(&planes[subset[r]].normal) } else { [0.0; 3] });
        for b in 0..3 {
            let rhs: [f64; 3] = std::array::from_fn(|r| stiff_normals[r][b]);
            if let Some(x) = solve_small(n, &m, &rhs) {
                for a in 0..3 {
                    for (r, &i) in subset.iter().enumerate() {
                        normal[a][b] -= corrected[i][a] * x[r];
                    }
                }
            }
        }
        let tangent = isotropic_update_tangent(&normal, &stress, &p.values, self.elastic.shear_modulus(), &p.axes);
        Update { state, tangent }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::fem::material::testing::*;
    use crate::fem::material::Material;
    use crate::fem::tensor::{scale, sub};

    fn soil(cohesion: f64, friction: f64, dilation: f64, tensile_strength: Option<f64>) -> MohrCoulomb {
        MohrCoulomb { elastic: Elastic { e: 40e3, nu: 0.3 }, cohesion, friction_angle: friction, dilation_angle: dilation, tensile_strength }
    }

    fn k(friction: f64) -> f64 {
        let s = friction.to_radians().sin();
        (1.0 + s) / (1.0 - s)
    }

    #[test]
    fn triaxial_compression_fails_at_the_mohr_coulomb_strength() {
        for (c, friction) in [(10.0, 30.0), (0.0, 35.0), (25.0, 0.0), (5.0, 20.0)] {
            let m = soil(c, friction, 0.0, None);
            let wrapped = Material::MohrCoulomb(m);
            for confining in [20.0, 100.0] {
                let mut state = PointState::with_stress([-confining, -confining, -confining, 0.0, 0.0, 0.0]);
                for _ in 0..40 {
                    let de = -5e-4;
                    let mut lateral = 0.3 * 5e-4;
                    for _ in 0..80 {
                        let u = wrapped.update(&state, &[lateral, lateral, de, 0.0, 0.0, 0.0]);
                        let r = u.state.stress[0] + confining;
                        if r.abs() < 1e-9 {
                            break;
                        }
                        let slope = u.tangent[0][0] + u.tangent[0][1];
                        lateral -= r / if slope.abs() > 1.0 { slope } else { 40e3 };
                    }
                    state = wrapped.update(&state, &[lateral, lateral, de, 0.0, 0.0, 0.0]).state;
                }
                let expected = k(friction) * confining + 2.0 * c * k(friction).sqrt();
                assert!((-state.stress[2] - expected).abs() <= 1e-6 * expected, "c={c} φ={friction} σ3={confining}: {} against {expected}", -state.stress[2]);
                assert!((state.stress[0] + confining).abs() < 1e-6);
            }
        }
    }

    #[test]
    fn a_yielding_state_ends_on_the_yield_surface_and_inside_every_plane() {
        for m in [soil(10.0, 30.0, 0.0, None), soil(10.0, 30.0, 30.0, None), soil(10.0, 30.0, 10.0, Some(0.0)), soil(20.0, 0.0, 0.0, Some(5.0)), soil(0.0, 33.0, 3.0, Some(0.0))] {
            let wrapped = Material::MohrCoulomb(m);
            for start in [[-100.0, -60.0, -80.0, 10.0, 5.0, -8.0], [0.0; 6], [-5.0, -5.0, -5.0, 0.0, 0.0, 0.0]] {
                if m.yield_function(&start) > 0.0 {
                    continue;
                }
                let start = PointState::with_stress(start);
                for d in directions() {
                    for size in [0.002, 0.03] {
                        let state = wrapped.update(&start, &scale(&d, size)).state;
                        let f = m.yield_function(&state.stress);
                        if state.mode == Mode::Elastic {
                            assert!(f <= 1e-8);
                        } else {
                            assert!(f.abs() <= 1e-7 * (1.0 + start.stress[0].abs()), "{m:?} {d:?} {size}: f = {f}, {:?}", state.mode);
                        }
                    }
                }
            }
        }
    }

    #[test]
    fn hydrostatic_tension_returns_to_the_apex_or_to_the_cut_off() {
        let free = soil(10.0, 30.0, 30.0, None);
        let state = Material::MohrCoulomb(free).update(&PointState::default(), &[0.01, 0.01, 0.01, 0.0, 0.0, 0.0]).state;
        assert_eq!(state.mode, Mode::Apex);
        for i in 0..3 {
            assert!((state.stress[i] - free.apex().unwrap()).abs() < 1e-8);
        }
        let cut = soil(10.0, 30.0, 30.0, Some(2.0));
        let state = Material::MohrCoulomb(cut).update(&PointState::default(), &[0.01, 0.01, 0.01, 0.0, 0.0, 0.0]).state;
        for i in 0..3 {
            assert!((state.stress[i] - 2.0).abs() < 1e-8);
        }
    }

    #[test]
    fn uniaxial_tension_stops_at_the_tensile_strength() {
        let m = soil(10.0, 30.0, 0.0, Some(3.0));
        let state = Material::MohrCoulomb(m).update(&PointState::default(), &[0.001, -0.0003, -0.0003, 0.0, 0.0, 0.0]).state;
        assert_eq!(state.mode, Mode::TensionCutOff);
        assert!((state.stress[0] - 3.0).abs() < 1e-9);
    }

    #[test]
    fn the_dilation_angle_sets_the_ratio_of_plastic_volume_to_plastic_shear() {
        for dilation in [0.0, 10.0, 30.0] {
            let m = soil(10.0, 30.0, dilation, None);
            let start = PointState::with_stress([-100.0, -80.0, -60.0, 0.0, 0.0, 0.0]);
            let state = Material::MohrCoulomb(m).update(&start, &[0.0, 0.0, 0.0, 0.0, 0.0, 0.01]).state;
            assert_eq!(state.mode, Mode::Yielding);
            let de = sub(&state.plastic_strain, &start.plastic_strain);
            let p = principal(&[de[0], de[1], de[2], 0.5 * de[3], 0.5 * de[4], 0.5 * de[5]]).values;
            let volumetric = p[0] + p[1] + p[2];
            let shear = p[0] - p[2];
            assert!((volumetric / shear - dilation.to_radians().sin()).abs() < 1e-9, "{dilation}");
        }
    }

    #[test]
    fn the_tangent_matches_finite_differences_on_planes_edges_and_cut_off() {
        for m in [soil(10.0, 30.0, 30.0, None), soil(10.0, 30.0, 5.0, None), soil(15.0, 0.0, 0.0, None), soil(10.0, 28.0, 8.0, Some(1.0))] {
            let wrapped = Material::MohrCoulomb(m);
            for start in [[-100.0, -60.0, -80.0, 10.0, 5.0, -8.0], [-50.0, -50.0, -90.0, 0.0, 0.0, 0.0], [-2.0, -1.0, -3.0, 0.5, 0.0, 0.2]] {
                if m.yield_function(&start) > 0.0 {
                    continue;
                }
                let start = PointState::with_stress(start);
                for d in directions().into_iter().take(20) {
                    let increment = scale(&d, 0.01);
                    let near = [1e-7, -1e-7].iter().any(|shift| {
                        let moved: Voigt = std::array::from_fn(|i| increment[i] * (1.0 + shift));
                        wrapped.update(&start, &moved).state.mode != wrapped.update(&start, &increment).state.mode
                    });
                    if near {
                        continue;
                    }
                    let exact = wrapped.update(&start, &increment);
                    let numeric = finite_difference_tangent(&wrapped, &start, &increment, 1e-9);
                    let symmetric_gap = (0..6).flat_map(|i| (0..6).map(move |j| (i, j))).all(|(i, j)| (exact.tangent[i][j] - numeric[i][j]).abs() <= 2e-4 * 40e3);
                    assert!(symmetric_gap, "{m:?} mode {:?} increment {increment:?}\nexact {:?}\nnumeric {numeric:?}", exact.state.mode, exact.tangent);
                }
            }
        }
    }

    #[test]
    fn an_edge_return_is_reached_in_triaxial_states() {
        let m = soil(10.0, 30.0, 10.0, None);
        let start = PointState::with_stress([-50.0, -50.0, -50.0, 0.0, 0.0, 0.0]);
        let state = Material::MohrCoulomb(m).update(&start, &[0.003, 0.003, -0.012, 0.0, 0.0, 0.0]).state;
        assert_eq!(state.mode, Mode::Yielding);
        assert!((state.stress[0] - state.stress[1]).abs() < 1e-9);
        assert!(m.yield_function(&state.stress).abs() < 1e-8);
    }

    #[test]
    fn the_update_is_objective() {
        let wrapped = Material::MohrCoulomb(soil(10.0, 30.0, 10.0, Some(0.0)));
        let start = PointState::with_stress([-100.0, -60.0, -80.0, 10.0, 5.0, -8.0]);
        for d in directions().into_iter().take(10) {
            assert_objective(&wrapped, &start, &scale(&d, 0.01), 1e-8);
        }
    }

    #[test]
    fn associated_plastic_work_is_never_negative() {
        let wrapped = Material::MohrCoulomb(soil(10.0, 30.0, 30.0, Some(0.0)));
        let start = PointState::with_stress([-100.0, -60.0, -80.0, 10.0, 5.0, -8.0]);
        for d in directions() {
            assert!(plastic_work(&wrapped, &start, &scale(&d, 0.01)) >= -1e-9);
        }
    }

    #[test]
    fn invalid_parameters_are_refused() {
        assert!(soil(0.0, 0.0, 0.0, None).validate().is_err());
        assert!(soil(10.0, 30.0, 35.0, None).validate().is_err());
        assert!(soil(10.0, 30.0, 0.0, Some(-1.0)).validate().is_err());
        assert!(soil(10.0, 30.0, 0.0, Some(0.0)).validate().is_ok());
    }
}


