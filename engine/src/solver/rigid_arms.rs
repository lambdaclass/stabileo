//! The second-order effect of rigid arms, for P-Delta, linear buckling and large displacements.
//!
//! The constraint transform ties a slave to its master, but the force it hands over leans with the
//! arm between them as it does with a member. An arm `r` carrying `N` along itself has the geometric
//! stiffness a bar in its place would have, `N·|r|·(I − r̂ r̂ᵀ)` on the master's rotations. Like the
//! members', it comes from the axial force alone. Rigid diaphragms are left out: their arms carry
//! in-plane forces only.
//!
//! Under large displacements each arm turns with its master and ties its slave where it then is.

use super::assembly::{to_global, InclinedFrame};
use super::dof::DofNumbering;
use crate::linalg::CscMatrix;
use crate::types::{Constraint, EccentricConnectionConstraint, SolverInput, SolverInput3D};
use std::collections::{HashMap, HashSet};

#[derive(Clone)]
struct Arm {
    /// Its place in the model's constraints.
    constraint: usize,
    slave: usize,
    master: usize,
    r: [f64; 3],
    /// Global DOFs of the slave's tied translations, and of the master's rotations.
    tied: [Option<usize>; 3],
    rotations: [Option<usize>; 3],
}

impl Arm {
    fn rotation(&self, u: &[f64]) -> [f64; 3] { self.rotations.map(|d| d.map_or(0.0, |d| u[d])) }
}

/// What the rotation vector `theta` moves the end of `r` by. Subtracting the two lengths instead
/// leaves a rounding error the size of the arm's, which stiff members turn into force.
fn swing(theta: [f64; 3], r: [f64; 3]) -> [f64; 3] {
    let cross = |a: [f64; 3], b: [f64; 3]| [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    let t = theta.iter().map(|x| x * x).sum::<f64>().sqrt();
    let sinc = |x: f64| if x < 1e-8 { 1.0 } else { x.sin() / x };
    let (along, back) = (cross(theta, r), cross(theta, cross(theta, r)));
    let half = sinc(t / 2.0);
    [0, 1, 2].map(|d| sinc(t) * along[d] + 0.5 * half * half * back[d])
}

#[derive(Clone)]
pub(crate) struct RigidArms {
    /// Outermost first, so the force a slave takes from its own slaves is known before it hands it over.
    arms: Vec<Arm>,
    translations: HashMap<usize, [Option<usize>; 3]>,
}

impl RigidArms {
    pub(crate) fn plane(input: &SolverInput, dofs: &DofNumbering) -> Option<Self> {
        let at: HashMap<usize, [f64; 3]> = crate::ordered::values(&input.nodes).map(|n| (n.id, [n.x, 0.0, n.z])).collect();
        Self::build(&input.constraints, dofs, &at, [Some(0), None, Some(1)], [None, Some(2), None], |o| [o[0], 0.0, o[1]])
    }

    pub(crate) fn space(input: &SolverInput3D, dofs: &DofNumbering) -> Option<Self> {
        let at: HashMap<usize, [f64; 3]> = crate::ordered::values(&input.nodes).map(|n| (n.id, [n.x, n.y, n.z])).collect();
        Self::build(&input.constraints, dofs, &at, [Some(0), Some(1), Some(2)], [Some(3), Some(4), Some(5)], |o| o)
    }

    fn build(
        constraints: &[Constraint],
        dofs: &DofNumbering,
        at: &HashMap<usize, [f64; 3]>,
        translation: [Option<usize>; 3],
        rotation: [Option<usize>; 3],
        offset: impl Fn([f64; 3]) -> [f64; 3],
    ) -> Option<Self> {
        let global = |node: usize, local: Option<usize>| local.and_then(|d| dofs.map.get(&(node, d)).copied());
        let mut taken = HashSet::new();
        let mut arms = Vec::new();
        for (index, constraint) in constraints.iter().enumerate().rev() {
            let (master, slave, r, ties): (usize, usize, [f64; 3], Box<dyn Fn(usize) -> bool>) = match constraint {
                Constraint::RigidLink(l) => {
                    let (Some(m), Some(s)) = (at.get(&l.master_node), at.get(&l.slave_node)) else { continue };
                    let held = l.effective_dofs(dofs.dofs_per_node).to_vec();
                    (l.master_node, l.slave_node, [s[0] - m[0], s[1] - m[1], s[2] - m[2]], Box::new(move |d| held.contains(&d)))
                }
                Constraint::EccentricConnection(c) => {
                    let free = c.releases.clone();
                    (c.master_node, c.slave_node, offset([c.offset_x, c.offset_y, c.offset_z]), Box::new(move |d| !free.get(d).copied().unwrap_or(false)))
                }
                _ => continue,
            };
            let tied = translation.map(|d| global(slave, d.filter(|&d| ties(d))).filter(|&g| taken.insert(g)));
            let rotations = rotation.map(|d| global(master, d));
            if r == [0.0; 3] || tied.iter().all(Option::is_none) || rotations.iter().all(Option::is_none) { continue; }
            arms.push(Arm { constraint: index, slave, master, r, tied, rotations });
        }
        if arms.is_empty() { return None; }
        let above: HashMap<usize, usize> = arms.iter().map(|a| (a.slave, a.master)).collect();
        let depth = |mut node: usize| {
            let mut n = 0;
            while let Some(&m) = above.get(&node) {
                if n > above.len() { break; }
                node = m;
                n += 1;
            }
            n
        };
        arms.sort_by_cached_key(|a| (std::cmp::Reverse(depth(a.slave)), a.slave));
        let translations = arms.iter().map(|a| (a.master, translation.map(|d| global(a.master, d)))).collect();
        Some(Self { arms, translations })
    }

    /// The arms as the masters' rotations in `u` (global axes) leave them.
    pub(crate) fn turned(&self, u: &[f64]) -> Self {
        let mut out = self.clone();
        for arm in &mut out.arms {
            let moved = swing(arm.rotation(u), arm.r);
            for (r, d) in arm.r.iter_mut().zip(moved) { *r += d; }
        }
        out
    }

    /// `constraints` with each arm tied at its present length, for the motion from this state.
    pub(crate) fn ties(&self, constraints: &[Constraint], dofs_per_node: usize) -> Vec<Constraint> {
        let mut out = constraints.to_vec();
        for arm in &self.arms {
            let releases = match &constraints[arm.constraint] {
                Constraint::RigidLink(l) => (0..dofs_per_node).map(|d| !l.effective_dofs(dofs_per_node).contains(&d)).collect(),
                Constraint::EccentricConnection(c) => c.releases.clone(),
                _ => unreachable!("only links and eccentric connections are arms"),
            };
            out[arm.constraint] = Constraint::EccentricConnection(EccentricConnectionConstraint {
                master_node: arm.master, slave_node: arm.slave,
                offset_x: arm.r[0], offset_y: arm.r[1], offset_z: arm.r[2], releases,
            });
        }
        out
    }

    /// Puts each slave at the end of its turned arm (`u` in global axes), from these unturned arms.
    pub(crate) fn place(&self, u: &mut [f64]) {
        for arm in self.arms.iter().rev() {
            let moved = swing(arm.rotation(u), arm.r);
            for (axis, master) in self.translations[&arm.master].iter().enumerate() {
                if let Some(d) = arm.tied[axis] { u[d] = master.map_or(0.0, |m| u[m]) + moved[axis]; }
            }
        }
    }

    /// Emits the arms' geometric stiffness, both orders of every pair. `unbalanced` is what the
    /// loads and the members leave at each DOF, in global axes.
    pub(crate) fn emit(&self, mut unbalanced: Vec<f64>, emit: &mut dyn FnMut(usize, usize, f64)) {
        for arm in &self.arms {
            let force = arm.tied.map(|d| d.map_or(0.0, |d| unbalanced[d]));
            for (d, f) in self.translations[&arm.master].iter().zip(force) {
                if let Some(d) = d { unbalanced[*d] += f; }
            }
            let along: f64 = arm.r.iter().zip(force).map(|(r, f)| r * f).sum();
            let length2: f64 = arm.r.iter().map(|r| r * r).sum();
            for a in 0..3 {
                for b in 0..3 {
                    let (Some(i), Some(j)) = (arm.rotations[a], arm.rotations[b]) else { continue };
                    let v = along * (if a == b { 1.0 } else { 0.0 } - arm.r[a] * arm.r[b] / length2);
                    if v != 0.0 { emit(i, j, v); }
                }
            }
        }
    }

    /// The same entries at the linear solution `u` (global axes) of `K·u = f` (support frames).
    pub(crate) fn at_linear<T: InclinedFrame>(&self, k: &CscMatrix, f: &[f64], u: &[f64], frames: &[T]) -> Vec<(usize, usize, f64)> {
        let mut framed = u.to_vec();
        for frame in frames { frame.rotate(&mut framed); }
        let unbalanced = to_global(&super::equilibrium::sparse_residual(k, f, &framed), f.len(), frames);
        let mut entries = Vec::new();
        self.emit(unbalanced, &mut |i, j, v| if i >= j { entries.push((i, j, v)); });
        entries
    }
}
