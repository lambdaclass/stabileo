//! A bar in the x-y plane that only pulls or pushes along its direction, between two nodes or
//! from a node to a fixed point: an anchor, a strut, a prop. Its force grows with the increments
//! of length it sees from the moment it is placed, from the force it is placed with, and stays
//! within the pull and the push it can hold.

use super::{Context, TangentKind};
use crate::fem::dof::{Dof, DofMap};

#[derive(Debug, Clone, Copy, PartialEq, Default)]
pub struct BarState {
    /// Tension positive.
    pub force: f64,
    pub yielding: bool,
}

#[derive(Debug, Clone)]
pub struct PlaneBar {
    pub a: u32,
    /// `None` holds the far end fixed.
    pub b: Option<u32>,
    /// From the first end towards the second.
    direction: [f64; 2],
    stiffness: f64,
    tension_limit: Option<f64>,
    compression_limit: Option<f64>,
    committed: BarState,
    trial: BarState,
}

impl PlaneBar {
    /// `stiffness` is the force per unit of elongation; the limits are the largest pull and the
    /// largest push, both as positive forces.
    pub fn new(a: u32, b: Option<u32>, direction: [f64; 2], stiffness: f64, tension_limit: Option<f64>, compression_limit: Option<f64>) -> Result<Self, String> {
        let norm = (direction[0] * direction[0] + direction[1] * direction[1]).sqrt();
        if !(norm > 0.0) || !norm.is_finite() {
            return Err("A bar needs a direction".into());
        }
        if !(stiffness > 0.0) || !stiffness.is_finite() {
            return Err(format!("A bar needs a positive stiffness, got {stiffness}"));
        }
        if [tension_limit, compression_limit].iter().flatten().any(|limit| !(*limit >= 0.0) || !limit.is_finite()) {
            return Err("The pull and the push a bar holds are given as forces that are not negative".into());
        }
        if b == Some(a) {
            return Err("A bar needs two distinct ends".into());
        }
        Ok(PlaneBar { a, b, direction: [direction[0] / norm, direction[1] / norm], stiffness, tension_limit, compression_limit, committed: BarState::default(), trial: BarState::default() })
    }

    pub fn with_force(mut self, force: f64) -> Self {
        self.committed.force = force;
        self.trial.force = force;
        self
    }

    pub fn state(&self) -> &BarState {
        &self.committed
    }

    pub fn direction(&self) -> [f64; 2] {
        self.direction
    }

    fn ends(&self) -> impl Iterator<Item = (u32, f64)> + '_ {
        std::iter::once((self.a, -1.0)).chain(self.b.map(|b| (b, 1.0)))
    }

    pub fn activate(&self, dofs: &mut DofMap) {
        for (node, _) in self.ends() {
            dofs.activate(node as usize, Dof::Ux);
            dofs.activate(node as usize, Dof::Uy);
        }
    }

    pub fn dofs(&self, dofs: &DofMap) -> Vec<u32> {
        self.ends().flat_map(|(node, _)| [Dof::Ux, Dof::Uy].map(|d| dofs.get(node as usize, d).expect("an active element has its degrees of freedom"))).collect()
    }

    pub fn evaluate(&mut self, _ctx: &Context, _u: &[f64], du: &[f64], force: &mut [f64], tangent: Option<(TangentKind, &mut [f64])>) -> Result<(), String> {
        let operator: Vec<f64> = self.ends().flat_map(|(_, sign)| [sign * self.direction[0], sign * self.direction[1]]).collect();
        let n = operator.len();
        let elongation: f64 = (0..n).map(|c| operator[c] * du[c]).sum();
        let mut state = BarState { force: self.committed.force + self.stiffness * elongation, yielding: false };
        if let Some(limit) = self.tension_limit.filter(|&limit| state.force > limit) {
            state = BarState { force: limit, yielding: true };
        }
        if let Some(limit) = self.compression_limit.filter(|&limit| state.force < -limit) {
            state = BarState { force: -limit, yielding: true };
        }
        self.trial = state;
        for c in 0..n {
            force[c] = operator[c] * state.force;
        }
        if let Some((kind, k)) = tangent {
            let stiffness = if state.yielding && kind == TangentKind::Consistent { 0.0 } else { self.stiffness };
            for r in 0..n {
                for c in 0..n {
                    k[r * n + c] = stiffness * operator[r] * operator[c];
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

    fn evaluate(bar: &mut PlaneBar, du: &[f64]) -> (Vec<f64>, Vec<f64>) {
        let n = du.len();
        let (mut f, mut k) = (vec![0.0; n], vec![0.0; n * n]);
        bar.evaluate(&Context { nodes: &[], materials: &[] }, du, du, &mut f, Some((TangentKind::Consistent, &mut k))).unwrap();
        (f, k)
    }

    #[test]
    fn it_pulls_its_ends_together_along_its_direction_only() {
        let mut bar = PlaneBar::new(0, Some(1), [3.0, 4.0], 1000.0, None, None).unwrap();
        let (f, k) = evaluate(&mut bar, &[0.0, 0.0, 3e-3, 4e-3]);
        assert!((bar.trial.force - 5.0).abs() < 1e-12);
        assert!((f[0] + 3.0).abs() < 1e-12 && (f[1] + 4.0).abs() < 1e-12 && (f[2] - 3.0).abs() < 1e-12 && (f[3] - 4.0).abs() < 1e-12);
        let (f, _) = evaluate(&mut bar, &[0.0, 0.0, -4e-3, 3e-3]);
        assert!(f.iter().all(|v| v.abs() < 1e-12), "a motion across it stretches nothing");
        assert!((k[2 * 4 + 2] - 1000.0 * 0.36).abs() < 1e-9 && (k[4 + 2] + 1000.0 * 0.48).abs() < 1e-9);
    }

    #[test]
    fn it_holds_no_more_than_its_limits_and_keeps_the_force_it_was_placed_with() {
        let mut bar = PlaneBar::new(0, None, [1.0, 0.0], 1000.0, Some(8.0), Some(2.0)).unwrap().with_force(6.0);
        let (f, k) = evaluate(&mut bar, &[-1e-3, 0.0]);
        assert!((f[0] + 7.0).abs() < 1e-12 && k[0] == 1000.0);
        let (f, k) = evaluate(&mut bar, &[-5e-3, 0.0]);
        assert!((f[0] + 8.0).abs() < 1e-12 && k[0] == 0.0 && bar.trial.yielding);
        bar.commit();
        let (f, _) = evaluate(&mut bar, &[20e-3, 0.0]);
        assert!((f[0] - 2.0).abs() < 1e-12, "pushed beyond what it holds");
        assert!(PlaneBar::new(0, Some(0), [1.0, 0.0], 1.0, None, None).is_err());
        assert!(PlaneBar::new(0, None, [0.0, 0.0], 1.0, None, None).is_err());
    }
}
