//! The bearing of a bolt's shank on the edge of its hole in one plate: springs along the radii of
//! the hole that only push, each up to a capacity.
//!
//! The push at a point of the edge comes from how much closer it is to the shank than the edge is
//! on average. A hole that the plate's own strain has widened therefore still holds its bolt;
//! measured from the shank alone, every spring of such a hole opens at once and the shank is left
//! loose in a hole a few microns too large, which an analysis reads as a mechanism. The forces are
//! the ones that energy gives, so the tangent is symmetric: besides pushing where it bears, the
//! shank carries the mean of those pushes evenly round the edge. A point that reached its capacity
//! keeps the slip it took, as a hole keeps its elongation: eased back, the shank is loose there.

use super::{Context, TangentKind};
use crate::fem::dof::{Dof, DofMap};

#[derive(Debug, Clone, Copy, PartialEq, Default)]
pub struct Spring {
    /// Negative when it pushes.
    pub force: f64,
    /// Permanent closing after the capacity was reached, negative.
    pub slip: f64,
    pub pushing: bool,
}

#[derive(Debug, Clone)]
pub struct HoleBearing {
    pub shank: u32,
    pub edge: Vec<u32>,
    /// Unit vector from the shank to each node of the edge.
    pub radial: Vec<[f64; 3]>,
    pub stiffness: Vec<f64>,
    pub capacity: Vec<f64>,
    /// Share of the edge each node stands for, adding up to one.
    weight: Vec<f64>,
    committed: Vec<Spring>,
    trial: Vec<Spring>,
}

impl HoleBearing {
    /// `share` is the part of the edge each node stands for, in any unit.
    pub fn new(shank: u32, edge: Vec<u32>, radial: Vec<[f64; 3]>, stiffness: Vec<f64>, capacity: Vec<f64>, share: &[f64]) -> Result<Self, String> {
        let n = edge.len();
        if n < 3 || radial.len() != n || stiffness.len() != n || capacity.len() != n || share.len() != n {
            return Err("The bearing of a hole needs at least three points of its edge, each with its radius, stiffness, capacity and share".into());
        }
        let total: f64 = share.iter().sum();
        if !(total > 0.0) || share.iter().chain(&stiffness).chain(&capacity).any(|v| !(*v > 0.0) || !v.is_finite()) {
            return Err("The stiffness, capacity and share of each point of a hole's edge must be positive".into());
        }
        if radial.iter().any(|r| ((r[0] * r[0] + r[1] * r[1] + r[2] * r[2]).sqrt() - 1.0).abs() > 1e-9) {
            return Err("The radii of a hole's bearing must be unit vectors".into());
        }
        Ok(HoleBearing { shank, edge, radial, stiffness, capacity, weight: share.iter().map(|s| s / total).collect(), committed: vec![Spring::default(); n], trial: vec![Spring::default(); n] })
    }

    pub fn activate(&self, dofs: &mut DofMap) {
        for node in std::iter::once(self.shank).chain(self.edge.iter().copied()) {
            for dof in Dof::TRANSLATIONS {
                dofs.activate(node as usize, dof);
            }
        }
    }

    pub fn dofs(&self, dofs: &DofMap) -> Vec<u32> {
        std::iter::once(self.shank).chain(self.edge.iter().copied()).flat_map(|node| Dof::TRANSLATIONS.map(|d| dofs.get(node as usize, d).expect("an active element has its degrees of freedom"))).collect()
    }

    pub fn springs(&self) -> &[Spring] {
        &self.committed
    }

    /// What the edge of the hole puts on the shank.
    pub fn resultant(&self) -> [f64; 3] {
        let mut out = [0.0; 3];
        for (spring, radial) in self.committed.iter().zip(&self.radial) {
            for a in 0..3 {
                out[a] += spring.force * radial[a];
            }
        }
        out
    }

    pub fn evaluate(&mut self, _ctx: &Context, u: &[f64], _du: &[f64], force: &mut [f64], tangent: Option<(TangentKind, &mut [f64])>) -> Result<(), String> {
        let n = self.edge.len();
        let size = 3 + 3 * n;
        let apart = |i: usize| -> f64 { (0..3).map(|a| self.radial[i][a] * (u[3 + 3 * i + a] - u[a])).sum() };
        let moved: Vec<f64> = (0..n).map(apart).collect();
        let mean: f64 = (0..n).map(|i| self.weight[i] * moved[i]).sum();
        let mut centre = [0.0; 3];
        for i in 0..n {
            for a in 0..3 {
                centre[a] += self.weight[i] * self.radial[i][a];
            }
        }
        let elastic = matches!(tangent, Some((TangentKind::Elastic, _)));
        let mut stiff = vec![0.0; n];
        for i in 0..n {
            let opening = moved[i] - mean - self.committed[i].slip;
            let mut spring = Spring { force: 0.0, slip: self.committed[i].slip, pushing: opening <= 0.0 };
            if spring.pushing {
                let push = self.stiffness[i] * opening;
                if push < -self.capacity[i] {
                    spring.force = -self.capacity[i];
                    spring.slip += (push + self.capacity[i]) / self.stiffness[i];
                } else {
                    spring.force = push;
                    stiff[i] = self.stiffness[i];
                }
            }
            if elastic {
                stiff[i] = self.stiffness[i];
            }
            self.trial[i] = spring;
        }
        let gradient = |i: usize, out: &mut [f64]| {
            for a in 0..3 {
                out[a] = centre[a] - self.radial[i][a];
            }
            for j in 0..n {
                let share = if i == j { 1.0 - self.weight[j] } else { -self.weight[j] };
                for a in 0..3 {
                    out[3 + 3 * j + a] = share * self.radial[j][a];
                }
            }
        };
        force[..size].fill(0.0);
        let mut g = vec![0.0; size];
        for i in 0..n {
            if self.trial[i].force != 0.0 {
                gradient(i, &mut g);
                for c in 0..size {
                    force[c] += self.trial[i].force * g[c];
                }
            }
        }
        if let Some((_, k)) = tangent {
            k[..size * size].fill(0.0);
            for i in 0..n {
                if stiff[i] == 0.0 {
                    continue;
                }
                gradient(i, &mut g);
                for r in 0..size {
                    let scaled = stiff[i] * g[r];
                    if scaled != 0.0 {
                        for c in 0..size {
                            k[r * size + c] += scaled * g[c];
                        }
                    }
                }
            }
        }
        Ok(())
    }

    pub fn commit(&mut self) {
        self.committed.copy_from_slice(&self.trial);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hole(points: usize, capacity: f64) -> HoleBearing {
        let radial: Vec<[f64; 3]> = (0..points).map(|i| { let t = std::f64::consts::TAU * i as f64 / points as f64; [t.cos(), t.sin(), 0.0] }).collect();
        HoleBearing::new(0, (1..=points as u32).collect(), radial, vec![1e5; points], vec![capacity; points], &vec![1.0; points]).unwrap()
    }

    fn evaluate(bearing: &mut HoleBearing, u: &[f64]) -> (Vec<f64>, Vec<f64>) {
        let n = u.len();
        let (mut f, mut k) = (vec![0.0; n], vec![0.0; n * n]);
        bearing.evaluate(&Context { nodes: &[], materials: &[] }, u, u, &mut f, Some((TangentKind::Consistent, &mut k))).unwrap();
        (f, k)
    }

    fn pushed(points: usize, shift: [f64; 3], widen: f64) -> Vec<f64> {
        let mut u = vec![0.0; 3 + 3 * points];
        u[..3].copy_from_slice(&shift);
        for i in 0..points {
            let t = std::f64::consts::TAU * i as f64 / points as f64;
            u[3 + 3 * i] = widen * t.cos();
            u[3 + 3 * i + 1] = widen * t.sin();
        }
        u
    }

    #[test]
    fn a_shank_pushed_sideways_bears_on_the_half_of_the_edge_it_moves_towards() {
        let mut bearing = hole(12, 1e9);
        let (f, _) = evaluate(&mut bearing, &pushed(12, [1e-4, 0.0, 0.0], 0.0));
        bearing.commit();
        for (i, spring) in bearing.springs().iter().enumerate() {
            let towards = (std::f64::consts::TAU * i as f64 / 12.0).cos();
            assert_eq!(spring.force < -1e-9, towards > 1e-9, "point {i}");
        }
        let expected = 1e5 * 1e-4 * (0..12).map(|i| (std::f64::consts::TAU * i as f64 / 12.0).cos().max(0.0).powi(2)).sum::<f64>();
        assert!((bearing.resultant()[0] + expected).abs() < 1e-9 * expected, "{:?} against {expected}", bearing.resultant());
        assert!((f[0] - expected).abs() < 1e-9 * expected && f[1].abs() < 1e-9 * expected);
        for a in 0..3 {
            let total: f64 = (0..13).map(|node| f[3 * node + a]).sum();
            assert!(total.abs() < 1e-9 * expected, "the forces on the shank and the edge balance: {total}");
        }
    }

    #[test]
    fn a_hole_that_widens_still_holds_its_shank() {
        let mut bearing = hole(12, 1e9);
        let (f, k) = evaluate(&mut bearing, &pushed(12, [0.0; 3], 5e-5));
        assert!(f.iter().all(|v| v.abs() < 1e-9), "widening alone loads nothing");
        assert!(k[0] > 1e5 && k[39 + 1] > 1e5, "and leaves the shank held both ways: {} {}", k[0], k[39 + 1]);
        let (f, _) = evaluate(&mut bearing, &pushed(12, [1e-5, 0.0, 0.0], 5e-5));
        let (g, _) = evaluate(&mut hole(12, 1e9), &pushed(12, [1e-5, 0.0, 0.0], 0.0));
        for c in 0..f.len() {
            assert!((f[c] - g[c]).abs() < 1e-12, "the same push as in a hole that has not widened");
        }
    }

    #[test]
    fn the_tangent_is_the_derivative_of_the_force_and_symmetric() {
        let mut bearing = hole(8, 1e9);
        let mut u = pushed(8, [3e-5, -2e-5, 0.0], 1e-5);
        u[3 + 3 * 2] += 7e-6;
        u[3 + 3 * 5 + 1] -= 4e-6;
        let (_, k) = evaluate(&mut bearing, &u);
        let n = u.len();
        for c in 0..n {
            let h = 1e-9;
            let (mut up, mut down) = (u.clone(), u.clone());
            up[c] += h;
            down[c] -= h;
            let (fp, _) = evaluate(&mut bearing, &up);
            let (fm, _) = evaluate(&mut bearing, &down);
            for r in 0..n {
                let numeric = (fp[r] - fm[r]) / (2.0 * h);
                assert!((k[r * n + c] - numeric).abs() < 1e-3 * 1e5, "{r},{c}: {} against {numeric}", k[r * n + c]);
                assert!((k[r * n + c] - k[c * n + r]).abs() < 1e-9 * 1e5);
            }
        }
    }

    #[test]
    fn a_point_of_the_edge_gives_no_more_than_its_capacity_and_keeps_the_slip() {
        let mut bearing = hole(12, 2.0);
        evaluate(&mut bearing, &pushed(12, [1e-4, 0.0, 0.0], 0.0));
        bearing.commit();
        let front = bearing.springs()[0];
        assert_eq!(front.force, -2.0);
        assert!(front.slip < 0.0);
        let (_, k) = evaluate(&mut bearing, &pushed(12, [1.5e-4, 0.0, 0.0], 0.0));
        bearing.commit();
        assert_eq!(bearing.springs()[0].force, -2.0);
        assert!(bearing.springs()[0].slip < front.slip, "pushed further it slips further");
        assert!(k[0] < 12.0 * 1e5, "the points at their capacity add no stiffness");
        let slipped = bearing.springs()[0].slip;
        evaluate(&mut bearing, &pushed(12, [1.49e-4, 0.0, 0.0], 0.0));
        bearing.commit();
        let eased = bearing.springs()[0];
        assert!((eased.force + 1.9).abs() < 1e-9, "eased back by a micron it unloads along its stiffness: {eased:?}");
        assert_eq!(eased.slip, slipped);
        let (f, k) = evaluate(&mut bearing, &pushed(12, [0.0; 3], 0.0));
        bearing.commit();
        assert!(!bearing.springs()[0].pushing, "back at the start the shank is clear of where the hole gave");
        assert!(f.iter().all(|v| v.abs() < 1e-9) && k[0] > 0.0, "and still held by the rest of the edge, unloaded");
    }

    #[test]
    fn what_cannot_be_a_hole_is_refused() {
        assert!(HoleBearing::new(0, vec![1, 2], vec![[1.0, 0.0, 0.0], [0.0, 1.0, 0.0]], vec![1.0; 2], vec![1.0; 2], &[1.0; 2]).is_err());
        assert!(HoleBearing::new(0, vec![1, 2, 3], vec![[2.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]], vec![1.0; 3], vec![1.0; 3], &[1.0; 3]).is_err());
        assert!(HoleBearing::new(0, vec![1, 2, 3], vec![[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]], vec![1.0, 0.0, 1.0], vec![1.0; 3], &[1.0; 3]).is_err());
    }
}
