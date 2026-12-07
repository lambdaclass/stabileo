//! A straight two-node beam in the x-y plane of a plane-strain model, per unit of length across
//! it: a wall, a slab, a lining. Elastic in bending, shear and axial force. Its forces grow with
//! the increments of displacement it sees from the moment it is placed, so a beam placed in
//! ground that has already moved starts with none.

use super::{Context, TangentKind};
use crate::fem::dof::{Dof, DofMap};

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct PlaneBeamSection {
    /// EA, EI and the shear stiffness GA, each per unit of length across the plane.
    pub axial: f64,
    pub bending: f64,
    pub shear: f64,
}

pub const PLANE_BEAM_DOFS: [Dof; 3] = [Dof::Ux, Dof::Uy, Dof::Rz];

#[derive(Debug, Clone)]
pub struct PlaneBeam {
    pub nodes: [u32; 2],
    pub section: PlaneBeamSection,
    length: f64,
    axis: [f64; 2],
    local: [f64; 36],
    committed: [f64; 6],
    trial: [f64; 6],
}

/// Axial force (tension positive), shear and bending moment at a section of a beam. Looking
/// along the beam, a positive shear is the part behind the section pushing the part ahead to
/// the left, and a positive moment stretches the right side.
#[derive(Debug, Clone, Copy, PartialEq, Default, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SectionForces {
    pub axial: f64,
    pub shear: f64,
    pub moment: f64,
}

impl PlaneBeam {
    pub fn new(nodes: [u32; 2], coords: &[[f64; 3]; 2], section: PlaneBeamSection) -> Result<Self, String> {
        let d = [coords[1][0] - coords[0][0], coords[1][1] - coords[0][1]];
        let length = (d[0] * d[0] + d[1] * d[1]).sqrt();
        if !(length > 0.0) || !length.is_finite() {
            return Err("A beam needs two distinct end points".into());
        }
        for (value, what) in [(section.axial, "axial stiffness"), (section.bending, "bending stiffness"), (section.shear, "shear stiffness")] {
            if !(value > 0.0) || !value.is_finite() {
                return Err(format!("A beam needs a positive {what}, got {value}"));
            }
        }
        let phi = 12.0 * section.bending / (section.shear * length * length);
        let ea = section.axial / length;
        let ei = section.bending / (1.0 + phi);
        let (a, b, c, d2) = (12.0 * ei / length.powi(3), 6.0 * ei / (length * length), (4.0 + phi) * ei / length, (2.0 - phi) * ei / length);
        #[rustfmt::skip]
        let local = [
            ea, 0.0, 0.0, -ea, 0.0, 0.0,
            0.0, a, b, 0.0, -a, b,
            0.0, b, c, 0.0, -b, d2,
            -ea, 0.0, 0.0, ea, 0.0, 0.0,
            0.0, -a, -b, 0.0, a, -b,
            0.0, b, d2, 0.0, -b, c,
        ];
        Ok(PlaneBeam { nodes, section, length, axis: [d[0] / length, d[1] / length], local, committed: [0.0; 6], trial: [0.0; 6] })
    }

    pub fn length(&self) -> f64 {
        self.length
    }

    /// The forces at the first node and at the second.
    pub fn forces(&self) -> [SectionForces; 2] {
        let f = &self.committed;
        [SectionForces { axial: -f[0], shear: f[1], moment: -f[2] }, SectionForces { axial: f[3], shear: -f[4], moment: f[5] }]
    }

    pub fn activate(&self, dofs: &mut DofMap) {
        for &node in &self.nodes {
            for dof in PLANE_BEAM_DOFS {
                dofs.activate(node as usize, dof);
            }
        }
    }

    pub fn dofs(&self, dofs: &DofMap) -> Vec<u32> {
        self.nodes.iter().flat_map(|&node| PLANE_BEAM_DOFS.map(|d| dofs.get(node as usize, d).expect("an active element has its degrees of freedom"))).collect()
    }

    fn to_local(&self, global: &[f64]) -> [f64; 6] {
        let [c, s] = self.axis;
        let mut local = [0.0; 6];
        for end in 0..2 {
            let (x, y) = (global[3 * end], global[3 * end + 1]);
            local[3 * end] = c * x + s * y;
            local[3 * end + 1] = -s * x + c * y;
            local[3 * end + 2] = global[3 * end + 2];
        }
        local
    }

    fn to_global(&self, local: &[f64; 6], out: &mut [f64]) {
        let [c, s] = self.axis;
        for end in 0..2 {
            let (x, y) = (local[3 * end], local[3 * end + 1]);
            out[3 * end] = c * x - s * y;
            out[3 * end + 1] = s * x + c * y;
            out[3 * end + 2] = local[3 * end + 2];
        }
    }

    pub fn evaluate(&mut self, _ctx: &Context, _u: &[f64], du: &[f64], force: &mut [f64], tangent: Option<(TangentKind, &mut [f64])>) -> Result<(), String> {
        let dv = self.to_local(du);
        for r in 0..6 {
            self.trial[r] = self.committed[r] + (0..6).map(|c| self.local[r * 6 + c] * dv[c]).sum::<f64>();
        }
        let trial = self.trial;
        self.to_global(&trial, force);
        if let Some((_, k)) = tangent {
            let mut column = [0.0; 6];
            for c in 0..6 {
                let mut unit = [0.0; 6];
                unit[c] = 1.0;
                let local_unit = self.to_local(&unit);
                let mut reaction = [0.0; 6];
                for r in 0..6 {
                    reaction[r] = (0..6).map(|q| self.local[r * 6 + q] * local_unit[q]).sum();
                }
                self.to_global(&reaction, &mut column);
                for r in 0..6 {
                    k[r * 6 + c] = column[r];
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

    fn evaluate(beam: &mut PlaneBeam, du: &[f64]) -> (Vec<f64>, Vec<f64>) {
        let (mut f, mut k) = (vec![0.0; 6], vec![0.0; 36]);
        beam.evaluate(&Context { nodes: &[], materials: &[] }, du, du, &mut f, Some((TangentKind::Consistent, &mut k))).unwrap();
        (f, k)
    }

    fn beam(to: [f64; 2], shear: f64) -> PlaneBeam {
        PlaneBeam::new([0, 1], &[[0.0, 0.0, 0.0], [to[0], to[1], 0.0]], PlaneBeamSection { axial: 6e6, bending: 4.5e4, shear }).unwrap()
    }

    #[test]
    fn a_cantilever_bends_and_shears_as_timoshenkos() {
        let (length, load) = (2.0, 10.0);
        for shear in [1e12, 2.5e5] {
            let mut b = beam([length, 0.0], shear);
            let (_, k) = evaluate(&mut b, &[0.0; 6]);
            let (k11, k12, k22) = (k[4 * 6 + 4], k[4 * 6 + 5], k[5 * 6 + 5]);
            let deflection = load * k22 / (k11 * k22 - k12 * k12);
            let expected = load * length.powi(3) / (3.0 * 4.5e4) + load * length / shear;
            assert!((deflection - expected).abs() < 1e-9 * expected, "{deflection} against {expected}");
        }
    }

    #[test]
    fn rigid_motions_load_nothing_whatever_the_direction_and_the_tangent_is_symmetric() {
        for to in [[2.0, 0.0], [0.0, -3.0], [1.2, 1.6]] {
            let mut b = beam(to, 2.5e5);
            let spin = 1e-3;
            let du = [0.3, -0.2, spin, 0.3 - spin * to[1], -0.2 + spin * to[0], spin];
            let (f, k) = evaluate(&mut b, &du);
            assert!(f.iter().all(|v| v.abs() < 1e-6), "{f:?}");
            for r in 0..6 {
                for c in 0..6 {
                    assert!((k[r * 6 + c] - k[c * 6 + r]).abs() < 1e-6);
                }
            }
        }
    }

    #[test]
    fn its_forces_add_up_over_increments_and_start_from_nothing_when_placed() {
        let mut b = beam([0.0, 3.0], 2.5e5);
        let first = [0.0, 0.0, 0.0, 1e-3, 2e-4, 0.0];
        evaluate(&mut b, &first);
        b.commit();
        let (f, _) = evaluate(&mut b, &[0.0; 6]);
        let stretch = 6e6 / 3.0 * 2e-4;
        assert!((f[4] - stretch).abs() < 1e-9 && (f[1] + stretch).abs() < 1e-9);
        let [start, end] = b.forces();
        assert!((start.axial - stretch).abs() < 1e-9 && (end.axial - stretch).abs() < 1e-9);
        assert!((start.shear - end.shear).abs() < 1e-9, "no load along it: one shear");
        assert!((end.moment - start.moment - start.shear * 3.0).abs() < 1e-9, "the moment grows with the shear");
        let fresh = beam([0.0, 3.0], 2.5e5);
        assert_eq!(fresh.forces(), [SectionForces::default(); 2]);
    }
}
