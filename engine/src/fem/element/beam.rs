//! A straight two-node beam of doubly symmetric section, elastic in bending, shear and torsion
//! with the stiffness of `element::frame`, and with an axial force that can start from a preload
//! and yield in tension: a bolt shank or an anchor.

use super::{Context, TangentKind};
use crate::element::{frame_local_stiffness_3d, Hinge3D};
use crate::fem::dof::{Dof, DofMap};

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct BeamSection {
    pub e: f64,
    pub g: f64,
    pub area: f64,
    pub shear_area: f64,
    pub inertia: f64,
    pub torsion: f64,
}

impl BeamSection {
    /// A solid round bar of the given diameter; `area` replaces the gross area where a threaded
    /// part governs the axial stiffness.
    pub fn round(e: f64, nu: f64, diameter: f64, area: Option<f64>) -> Self {
        let gross = std::f64::consts::FRAC_PI_4 * diameter * diameter;
        let inertia = std::f64::consts::PI * diameter.powi(4) / 64.0;
        BeamSection { e, g: e / (2.0 * (1.0 + nu)), area: area.unwrap_or(gross), shear_area: 0.9 * gross, inertia, torsion: 2.0 * inertia }
    }
}

/// Tension beyond `yield_force` follows a line of `hardening` times the elastic stiffness.
/// Compression stays elastic.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct AxialLaw {
    pub yield_force: f64,
    pub hardening: f64,
    /// Tension the element holds before anything moves.
    pub preload: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Default)]
pub struct BeamState {
    pub axial_force: f64,
    pub plastic_elongation: f64,
    pub yielding: bool,
    /// (N, Vy, Vz, T, My, Mz) the element exerts on its first node and then on its second, in
    /// its own axes.
    pub end_forces: [f64; 12],
}

#[derive(Debug, Clone)]
pub struct BeamElement {
    pub nodes: [u32; 2],
    pub section: BeamSection,
    pub axial: Option<AxialLaw>,
    length: f64,
    /// Rows are the local axes; the first runs from the first node to the second.
    frame: [[f64; 3]; 3],
    local: Vec<f64>,
    committed: BeamState,
    trial: BeamState,
}

impl BeamElement {
    pub fn new(nodes: [u32; 2], coords: &[[f64; 3]; 2], section: BeamSection, axial: Option<AxialLaw>) -> Result<Self, String> {
        let d: [f64; 3] = std::array::from_fn(|a| coords[1][a] - coords[0][a]);
        let length = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt();
        if !(length > 0.0) || !length.is_finite() {
            return Err("A beam needs two distinct end points".into());
        }
        for (value, what) in [(section.e, "modulus"), (section.g, "shear modulus"), (section.area, "area"), (section.shear_area, "shear area"), (section.inertia, "second moment of area"), (section.torsion, "torsion constant")] {
            if !(value > 0.0) || !value.is_finite() {
                return Err(format!("A beam needs a positive {what}, got {value}"));
            }
        }
        if let Some(law) = &axial {
            if !(law.yield_force > 0.0) || !(0.0..1.0).contains(&law.hardening) || !law.preload.is_finite() || law.preload < 0.0 || law.preload > law.yield_force {
                return Err("A beam's axial law needs a positive yield force, a hardening ratio in [0, 1) and a preload between zero and the yield force".into());
            }
        }
        let ex = [d[0] / length, d[1] / length, d[2] / length];
        let seed = if ex[0].abs() < 0.9 { [1.0, 0.0, 0.0] } else { [0.0, 1.0, 0.0] };
        let dot: f64 = (0..3).map(|a| seed[a] * ex[a]).sum();
        let raw: [f64; 3] = std::array::from_fn(|a| seed[a] - dot * ex[a]);
        let norm = (raw[0] * raw[0] + raw[1] * raw[1] + raw[2] * raw[2]).sqrt();
        let ey = [raw[0] / norm, raw[1] / norm, raw[2] / norm];
        let ez = [ex[1] * ey[2] - ex[2] * ey[1], ex[2] * ey[0] - ex[0] * ey[2], ex[0] * ey[1] - ex[1] * ey[0]];
        let phi = 12.0 * section.e * section.inertia / (section.g * section.shear_area * length * length);
        let local = frame_local_stiffness_3d(section.e, section.area, section.inertia, section.inertia, section.torsion, length, section.g, Hinge3D::default(), phi, phi);
        let start = BeamState { axial_force: axial.map_or(0.0, |law| law.preload), ..Default::default() };
        Ok(BeamElement { nodes, section, axial, length, frame: [ex, ey, ez], local, committed: start, trial: start })
    }

    pub fn length(&self) -> f64 {
        self.length
    }

    pub fn frame(&self) -> &[[f64; 3]; 3] {
        &self.frame
    }

    pub fn state(&self) -> &BeamState {
        &self.committed
    }

    pub fn trial_state(&self) -> &BeamState {
        &self.trial
    }

    pub fn activate(&self, dofs: &mut DofMap) {
        for &node in &self.nodes {
            for dof in Dof::SHELL {
                dofs.activate(node as usize, dof);
            }
        }
    }

    pub fn dofs(&self, dofs: &DofMap) -> Vec<u32> {
        self.nodes.iter().flat_map(|&node| Dof::SHELL.map(|d| dofs.get(node as usize, d).expect("an active element has its degrees of freedom"))).collect()
    }

    fn to_local(&self, global: &[f64]) -> [f64; 12] {
        let mut local = [0.0; 12];
        for block in 0..4 {
            for r in 0..3 {
                local[3 * block + r] = (0..3).map(|c| self.frame[r][c] * global[3 * block + c]).sum();
            }
        }
        local
    }

    pub fn evaluate(&mut self, _ctx: &Context, u: &[f64], du: &[f64], force: &mut [f64], tangent: Option<(TangentKind, &mut [f64])>) -> Result<(), String> {
        let (v, dv) = (self.to_local(u), self.to_local(du));
        let elastic = self.section.e * self.section.area / self.length;
        let mut state = self.committed;
        let mut axial_tangent = elastic;
        let trial = self.committed.axial_force + elastic * (dv[6] - dv[0]);
        state.axial_force = trial;
        state.yielding = false;
        if let Some(law) = &self.axial {
            let modulus = elastic * law.hardening / (1.0 - law.hardening);
            let limit = law.yield_force + modulus * self.committed.plastic_elongation;
            if trial > limit {
                let slip = (trial - limit) / (elastic + modulus);
                state.axial_force = trial - elastic * slip;
                state.plastic_elongation = self.committed.plastic_elongation + slip;
                state.yielding = true;
                axial_tangent = elastic * law.hardening;
            }
        }
        if matches!(tangent, Some((TangentKind::Elastic, _))) {
            axial_tangent = elastic;
        }
        let mut local_force = [0.0; 12];
        for r in 0..12 {
            if r == 0 || r == 6 {
                continue;
            }
            local_force[r] = (0..12).filter(|&c| c != 0 && c != 6).map(|c| self.local[r * 12 + c] * v[c]).sum();
        }
        local_force[0] = -state.axial_force;
        local_force[6] = state.axial_force;
        state.end_forces = local_force;
        self.trial = state;
        for block in 0..4 {
            for c in 0..3 {
                force[3 * block + c] = (0..3).map(|r| self.frame[r][c] * local_force[3 * block + r]).sum();
            }
        }
        if let Some((_, k)) = tangent {
            let mut local = self.local.clone();
            for (r, c, sign) in [(0, 0, 1.0), (0, 6, -1.0), (6, 0, -1.0), (6, 6, 1.0)] {
                local[r * 12 + c] = sign * axial_tangent;
            }
            for bi in 0..4 {
                for bj in 0..4 {
                    let mut half = [[0.0; 3]; 3];
                    for r in 0..3 {
                        for c in 0..3 {
                            half[r][c] = (0..3).map(|q| local[(3 * bi + r) * 12 + 3 * bj + q] * self.frame[q][c]).sum();
                        }
                    }
                    for r in 0..3 {
                        for c in 0..3 {
                            k[(3 * bi + r) * 12 + 3 * bj + c] = (0..3).map(|q| self.frame[q][r] * half[q][c]).sum();
                        }
                    }
                }
            }
        }
        Ok(())
    }

    pub fn commit(&mut self) {
        self.committed = self.trial;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn bolt(axial: Option<AxialLaw>) -> BeamElement {
        BeamElement::new([0, 1], &[[0.0, 0.0, 0.0], [0.0, 0.0, 0.05]], BeamSection::round(210e6, 0.3, 0.02, Some(245e-6)), axial).unwrap()
    }

    fn evaluate(beam: &mut BeamElement, u: &[f64; 12], du: &[f64; 12]) -> ([f64; 12], Vec<f64>) {
        let mut f = [0.0; 12];
        let mut k = vec![0.0; 144];
        beam.evaluate(&Context { nodes: &[], materials: &[] }, u, du, &mut f, Some((TangentKind::Consistent, &mut k))).unwrap();
        (f, k)
    }

    #[test]
    fn a_fixed_ended_shank_deflects_under_a_transverse_load_with_shear() {
        let mut beam = bolt(None);
        let (_, k) = evaluate(&mut beam, &[0.0; 12], &[0.0; 12]);
        let s = beam.section;
        let l: f64 = 0.05;
        let sway = 1.0 / (l.powi(3) / (12.0 * s.e * s.inertia) + l / (s.g * s.shear_area));
        assert!((k[6 * 12 + 6] - sway).abs() < 1e-9 * sway, "sway stiffness with the end rotations held: {} against {sway}", k[6 * 12 + 6]);
        assert!((k[8 * 12 + 8] - s.e * s.area / l).abs() < 1e-9 * s.e * s.area / l);
        for i in 0..12 {
            for j in 0..12 {
                assert!((k[i * 12 + j] - k[j * 12 + i]).abs() < 1e-6 * sway);
            }
        }
    }

    #[test]
    fn rigid_motions_leave_it_unloaded() {
        let mut beam = bolt(None);
        let turn = [2e-4, -1e-4, 3e-4];
        let mut u = [0.0; 12];
        for (n, x) in [[0.0, 0.0, 0.0], [0.0, 0.0, 0.05]].iter().enumerate() {
            let spin = [turn[1] * x[2] - turn[2] * x[1], turn[2] * x[0] - turn[0] * x[2], turn[0] * x[1] - turn[1] * x[0]];
            for c in 0..3 {
                u[6 * n + c] = 1e-3 + spin[c];
                u[6 * n + 3 + c] = turn[c];
            }
        }
        let (f, k) = evaluate(&mut beam, &u, &u);
        let size = k.iter().fold(0.0_f64, |m, v| m.max(v.abs()));
        assert!(f.iter().all(|v| v.abs() < 1e-9 * size * 1e-3), "{f:?}");
    }

    #[test]
    fn the_axial_force_starts_at_the_preload_and_yields_in_tension_only() {
        let law = AxialLaw { yield_force: 150.0, hardening: 0.01, preload: 100.0 };
        let mut beam = bolt(Some(law));
        let (f, _) = evaluate(&mut beam, &[0.0; 12], &[0.0; 12]);
        assert_eq!(f[8], 100.0);
        assert_eq!(f[2], -100.0);
        let stiffness = 210e6 * 245e-6 / 0.05;
        let mut u = [0.0; 12];
        u[8] = 100.0 / stiffness;
        let (f, k) = evaluate(&mut beam, &u, &u);
        let expected = 150.0 + 0.01 * (200.0 - 150.0);
        assert!((f[8] - expected).abs() < 1e-9, "{} against {expected}", f[8]);
        assert!((k[8 * 12 + 8] - 0.01 * stiffness).abs() < 1e-6 * stiffness);
        assert!(beam.trial_state().yielding);
        u[8] = -300.0 / stiffness;
        let (f, k) = evaluate(&mut beam, &u, &u);
        assert!((f[8] + 200.0).abs() < 1e-9, "compression stays elastic: {}", f[8]);
        assert!((k[8 * 12 + 8] - stiffness).abs() < 1e-6 * stiffness);
    }

    #[test]
    fn unloading_after_yield_keeps_the_plastic_elongation() {
        let law = AxialLaw { yield_force: 150.0, hardening: 0.0, preload: 0.0 };
        let mut beam = bolt(Some(law));
        let stiffness = 210e6 * 245e-6 / 0.05;
        let mut u = [0.0; 12];
        u[8] = 300.0 / stiffness;
        evaluate(&mut beam, &u, &u);
        beam.commit();
        assert!((beam.state().plastic_elongation - 150.0 / stiffness).abs() < 1e-15);
        let mut back = [0.0; 12];
        back[8] = -100.0 / stiffness;
        let mut now = u;
        now[8] += back[8];
        let (f, _) = evaluate(&mut beam, &now, &back);
        assert!((f[8] - 50.0).abs() < 1e-9);
    }

    #[test]
    fn invalid_beams_are_refused() {
        let section = BeamSection::round(210e6, 0.3, 0.02, None);
        assert!(BeamElement::new([0, 1], &[[0.0; 3], [0.0; 3]], section, None).is_err());
        assert!(BeamElement::new([0, 1], &[[0.0; 3], [0.0, 0.0, 1.0]], BeamSection { area: 0.0, ..section }, None).is_err());
        assert!(BeamElement::new([0, 1], &[[0.0; 3], [0.0, 0.0, 1.0]], section, Some(AxialLaw { yield_force: 10.0, hardening: 0.0, preload: 20.0 })).is_err());
    }
}
