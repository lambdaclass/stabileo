//! The second-order effect of rigid arms, for P-Delta, linear buckling and large displacements.
//!
//! The constraint transform ties a slave to its master, but the force it hands over leans with the
//! arm between them as it does with a member. A force `q` at the end of an arm `r` works, to the
//! second order of the master's rotations `θ`, through `½[(θ·r)θ − θ²r]`: the geometric stiffness
//! `(q·r)I − ½(r qᵀ + q rᵀ)`. Unlike the members', which comes from the axial force alone, it has to
//! count what crosses the arm: the head of a pile group leans over arms that carry it crosswise.
//! Rigid diaphragms are left out.
//!
//! What an arm carries follows from the equilibrium of the nodes it joins, whichever is the master.
//! Where more than one of a group of arms is held by something else, equilibrium leaves a choice, and
//! the smallest forces are taken.
//!
//! Under large displacements each arm turns with its master and ties its slave where it then is.

use super::assembly::{to_global, InclinedFrame};
use super::constraints::{diaphragm_dofs, inclined_dofs_2d, inclined_dofs_3d, InclinedDofs};
use super::dof::DofNumbering;
use crate::linalg::CscMatrix;
use crate::types::{Constraint, EccentricConnectionConstraint, SolverInput, SolverInput3D};
use std::collections::{BTreeMap, HashMap, HashSet};

#[derive(Clone)]
struct Arm {
    /// Its place in the model's constraints.
    constraint: usize,
    slave: usize,
    master: usize,
    r: [f64; 3],
    /// Global DOFs of the slave's tied translations and rotations, and of the master's.
    tied: [Option<usize>; 3],
    twisted: [Option<usize>; 3],
    translations: [Option<usize>; 3],
    rotations: [Option<usize>; 3],
}

impl Arm {
    fn rotation(&self, u: &[f64]) -> [f64; 3] { self.rotations.map(|d| d.map_or(0.0, |d| u[d])) }

    fn emit(&self, force: [f64; 3], emit: &mut dyn FnMut(usize, usize, f64)) {
        let along = dot(&self.r, &force);
        for a in 0..3 {
            for b in 0..3 {
                let (Some(i), Some(j)) = (self.rotations[a], self.rotations[b]) else { continue };
                let v = if a == b { along } else { 0.0 } - 0.5 * (self.r[a] * force[b] + force[a] * self.r[b]);
                if v != 0.0 { emit(i, j, v); }
            }
        }
    }
}

fn cross(a: [f64; 3], b: [f64; 3]) -> [f64; 3] {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

fn dot(a: &[f64], b: &[f64]) -> f64 { a.iter().zip(b).map(|(a, b)| a * b).sum() }

/// What the rotation vector `theta` moves the end of `r` by. Subtracting the two lengths instead
/// leaves a rounding error the size of the arm's, which stiff members turn into force.
fn swing(theta: [f64; 3], r: [f64; 3]) -> [f64; 3] {
    let t = theta.iter().map(|x| x * x).sum::<f64>().sqrt();
    let sinc = |x: f64| if x < 1e-8 { 1.0 } else { x.sin() / x };
    let (along, back) = (cross(theta, r), cross(theta, cross(theta, r)));
    let half = sinc(t / 2.0);
    [0, 1, 2].map(|d| sinc(t) * along[d] + 0.5 * half * half * back[d])
}

/// The smallest `x` that leaves the least of `rows·x = b`.
fn least_squares(rows: &[Vec<(usize, f64)>], b: &[f64], unknowns: usize) -> Vec<f64> {
    let times = |x: &[f64]| -> Vec<f64> { rows.iter().map(|row| row.iter().map(|&(j, a)| a * x[j]).sum()).collect() };
    let back = |y: &[f64]| {
        let mut out = vec![0.0; unknowns];
        for (row, y) in rows.iter().zip(y) { for &(j, a) in row { out[j] += a * y; } }
        out
    };
    let (mut x, mut left) = (vec![0.0; unknowns], b.to_vec());
    let mut slope = back(&left);
    let mut way = slope.clone();
    let mut size = dot(&slope, &slope);
    let least = size * 1e-28;
    for _ in 0..8 * unknowns {
        if size <= least { break; }
        let step = times(&way);
        let alpha = size / dot(&step, &step);
        if !alpha.is_finite() { break; }
        for (x, w) in x.iter_mut().zip(&way) { *x += alpha * w; }
        for (l, s) in left.iter_mut().zip(&step) { *l -= alpha * s; }
        slope = back(&left);
        let next = dot(&slope, &slope);
        for (w, s) in way.iter_mut().zip(&slope) { *w = s + next / size * *w; }
        size = next;
    }
    x
}

#[derive(Clone, Copy, PartialEq)]
enum End { Slave, Master }

#[derive(Clone)]
pub(crate) struct RigidArms {
    /// Outermost first.
    arms: Vec<Arm>,
    /// The arms one end settles alone, in an order that leaves that end nothing unknown.
    settled: Vec<(usize, End)>,
    /// The rest, the DOFs whose equilibrium they have to meet, and the support frames among them.
    shared: Vec<usize>,
    balanced: HashSet<usize>,
    frames: Vec<InclinedDofs>,
}

/// What an arm carries at the linear solution.
pub(crate) struct ArmForce {
    pub force: [f64; 3],
    /// Tension positive.
    pub axial: f64,
    /// What rounding at the arm's own nodes can make of either.
    pub round_off: f64,
    pub dofs: Vec<usize>,
}

impl RigidArms {
    pub(crate) fn plane(input: &SolverInput, dofs: &DofNumbering) -> Option<Self> {
        let at: HashMap<usize, [f64; 3]> = crate::ordered::values(&input.nodes).map(|n| (n.id, [n.x, 0.0, n.z])).collect();
        Self::build(&input.constraints, dofs, &at, [Some(0), None, Some(1)], [None, Some(2), None], |o| [o[0], 0.0, o[1]])
            .map(|arms| arms.settle(&input.constraints, dofs, inclined_dofs_2d(input, dofs), false))
    }

    pub(crate) fn space(input: &SolverInput3D, dofs: &DofNumbering) -> Option<Self> {
        let at: HashMap<usize, [f64; 3]> = crate::ordered::values(&input.nodes).map(|n| (n.id, [n.x, n.y, n.z])).collect();
        Self::build(&input.constraints, dofs, &at, [Some(0), Some(1), Some(2)], [Some(3), Some(4), Some(5)], |o| o)
            .map(|arms| arms.settle(&input.constraints, dofs, inclined_dofs_3d(input, dofs), true))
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
            let mut held = |d: Option<usize>| global(slave, d.filter(|&d| ties(d))).filter(|&g| taken.insert(g));
            let (tied, twisted) = (translation.map(&mut held), rotation.map(&mut held));
            let (translations, rotations) = (translation.map(|d| global(master, d)), rotation.map(|d| global(master, d)));
            if r == [0.0; 3] || tied.iter().all(Option::is_none) || rotations.iter().all(Option::is_none) { continue; }
            arms.push(Arm { constraint: index, slave, master, r, tied, twisted, translations, rotations });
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
        Some(Self { arms, settled: Vec::new(), shared: Vec::new(), balanced: HashSet::new(), frames: Vec::new() })
    }

    fn settle(mut self, constraints: &[Constraint], dofs: &DofNumbering, frames: Vec<InclinedDofs>, space: bool) -> Self {
        let mut coupled = HashSet::new();
        for c in constraints {
            match c {
                Constraint::Diaphragm(c) => {
                    let Ok(plane) = diaphragm_dofs(&c.plane, space, dofs.dofs_per_node) else { continue };
                    for &node in c.slave_nodes.iter().chain([&c.master_node]) {
                        coupled.extend([Some(plane.d0), Some(plane.d1), plane.dr].into_iter().flatten().map(|d| (node, d)));
                    }
                }
                Constraint::EqualDOF(c) => coupled.extend(c.dofs.iter().flat_map(|&d| [(c.master_node, d), (c.slave_node, d)])),
                Constraint::LinearMPC(c) => coupled.extend(c.terms.iter().map(|t| (t.node_id, t.dof))),
                Constraint::RigidLink(_) | Constraint::EccentricConnection(_) => {}
            }
        }
        let open = |node: usize, d: usize| dofs.map.get(&(node, d)).copied().filter(|&g| g < dofs.n_free && !coupled.contains(&(node, d)));
        let inclined: HashSet<usize> = frames.iter().map(|f| f.node_id).collect();
        let mut arms_at: HashMap<usize, usize> = HashMap::new();
        for arm in &self.arms { for node in [arm.slave, arm.master] { *arms_at.entry(node).or_default() += 1; } }
        let free: HashSet<usize> = arms_at.keys().copied().filter(|n| !inclined.contains(n) && (0..dofs.dofs_per_node).all(|d| open(*n, d).is_some())).collect();

        let mut left: Vec<bool> = vec![true; self.arms.len()];
        loop {
            let before = self.settled.len();
            let (arms, settled) = (&self.arms, &mut self.settled);
            let mut pass = |k: usize, end: End| {
                let node = if end == End::Slave { arms[k].slave } else { arms[k].master };
                if !left[k] || arms_at[&node] != 1 || !free.contains(&node) { return; }
                left[k] = false;
                for n in [arms[k].slave, arms[k].master] { *arms_at.get_mut(&n).expect("every arm's nodes are counted") -= 1; }
                settled.push((k, end));
            };
            for k in 0..arms.len() { pass(k, End::Slave); }
            for k in (0..arms.len()).rev() { pass(k, End::Master); }
            if self.settled.len() == before { break; }
        }
        self.shared = (0..self.arms.len()).filter(|&k| left[k]).collect();
        let nodes: HashSet<usize> = self.shared.iter().flat_map(|&k| [self.arms[k].slave, self.arms[k].master]).collect();
        self.balanced = nodes.iter().flat_map(|&n| (0..dofs.dofs_per_node).filter_map(move |d| open(n, d))).collect();
        self.frames = frames.into_iter().filter(|f| nodes.contains(&f.node_id)).collect();
        self
    }

    /// The force each slave hands over, from what the loads and the members leave at each DOF.
    fn forces(&self, mut left: Vec<f64>) -> Vec<[f64; 3]> {
        let mut out = vec![[0.0; 3]; self.arms.len()];
        for &(k, end) in &self.settled {
            let arm = &self.arms[k];
            let at = |left: &[f64], dofs: [Option<usize>; 3]| dofs.map(|d| d.map_or(0.0, |d| left[d]));
            let (force, moment, to, turns, sign) = match end {
                End::Slave => {
                    let (force, own) = (at(&left, arm.tied), at(&left, arm.twisted));
                    let lever = cross(arm.r, force);
                    (force, [0, 1, 2].map(|a| own[a] + lever[a]), arm.translations, arm.rotations, 1.0)
                }
                End::Master => {
                    let held = |v: [f64; 3], by: [Option<usize>; 3]| [0, 1, 2].map(|a| if by[a].is_some() { -v[a] } else { 0.0 });
                    let force = held(at(&left, arm.translations), arm.tied);
                    let (own, lever) = (at(&left, arm.rotations), cross(arm.r, force));
                    (force, held([0, 1, 2].map(|a| own[a] + lever[a]), arm.twisted), arm.tied, arm.twisted, -1.0)
                }
            };
            for a in 0..3 {
                if let Some(d) = to[a] { left[d] += sign * force[a]; }
                if let Some(d) = turns[a] { left[d] += sign * moment[a]; }
            }
            out[k] = force;
        }
        if !self.shared.is_empty() { self.share(&left, &mut out); }
        out
    }

    fn share(&self, left: &[f64], out: &mut [[f64; 3]]) {
        let arms = || self.shared.iter().map(|&k| (k, &self.arms[k]));
        let length = arms().map(|(_, a)| dot(&a.r, &a.r)).fold(0.0f64, f64::max).sqrt();
        let mut rows: BTreeMap<usize, (Vec<(usize, f64)>, f64)> = BTreeMap::new();
        let mut add = |d: Option<usize>, unknown: usize, v: f64, scale: f64| {
            if let (Some(d), true) = (d, v != 0.0) { rows.entry(d).or_insert_with(|| (Vec::new(), -left[d] / scale)).0.push((unknown, v)); }
        };
        let mut unknowns = Vec::new();
        for (k, arm) in arms() {
            for a in 0..3 {
                if arm.tied[a].is_some() {
                    let mut unit = [0.0; 3];
                    unit[a] = 1.0;
                    let lever = cross(arm.r, unit);
                    add(arm.tied[a], unknowns.len(), -1.0, 1.0);
                    add(arm.translations[a], unknowns.len(), 1.0, 1.0);
                    for b in 0..3 { add(arm.rotations[b], unknowns.len(), lever[b] / length, length); }
                    unknowns.push(Some((k, a)));
                }
                if arm.twisted[a].is_some() {
                    add(arm.twisted[a], unknowns.len(), -1.0, length);
                    add(arm.rotations[a], unknowns.len(), 1.0, length);
                    unknowns.push(None);
                }
            }
        }
        for frame in &self.frames {
            let global: Vec<_> = frame.dofs.iter().map(|d| rows.remove(d).unwrap_or((Vec::new(), -left[*d]))).collect();
            for (&d, axis) in frame.dofs.iter().zip(&frame.r) {
                let row = global.iter().zip(axis).flat_map(|((row, _), c)| row.iter().map(move |&(j, v)| (j, c * v))).collect();
                rows.insert(d, (row, global.iter().zip(axis).map(|((_, b), c)| c * b).sum()));
            }
        }
        let (rows, b): (Vec<_>, Vec<_>) = rows.into_iter().filter(|(d, _)| self.balanced.contains(d)).map(|(_, row)| row).unzip();
        for (x, unknown) in least_squares(&rows, &b, unknowns.len()).into_iter().zip(unknowns) {
            if let Some((k, a)) = unknown { out[k][a] = x; }
        }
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
            for (axis, master) in arm.translations.iter().enumerate() {
                if let Some(d) = arm.tied[axis] { u[d] = master.map_or(0.0, |m| u[m]) + moved[axis]; }
            }
        }
    }

    /// Emits the arms' geometric stiffness, both orders of every pair. `unbalanced` is what the
    /// loads and the members leave at each DOF, in global axes.
    pub(crate) fn emit(&self, unbalanced: Vec<f64>, emit: &mut dyn FnMut(usize, usize, f64)) {
        for (arm, force) in self.arms.iter().zip(self.forces(unbalanced)) { arm.emit(force, emit); }
    }

    /// The force in each arm at the linear solution `u` (global axes) of `K·u = f` (support frames).
    pub(crate) fn at_linear<T: InclinedFrame>(&self, k: &CscMatrix, f: &[f64], u: &[f64], frames: &[T]) -> Vec<ArmForce> {
        let mut framed = u.to_vec();
        for frame in frames { frame.rotate(&mut framed); }
        let unbalanced = to_global(&super::equilibrium::sparse_residual(k, f, &framed), f.len(), frames);
        let mut terms: Vec<f64> = f.iter().map(|f| f.abs()).collect();
        for j in 0..k.n {
            for p in k.col_ptr[j]..k.col_ptr[j + 1] {
                let (i, v) = (k.row_idx[p], k.values[p].abs());
                terms[i] += v * framed[j].abs();
                if i != j { terms[j] += v * framed[i].abs(); }
            }
        }
        self.arms.iter().zip(self.forces(unbalanced)).map(|(arm, force)| {
            let dofs: Vec<usize> = arm.tied.iter().chain(&arm.translations).flatten().copied().collect();
            let round_off = 100.0 * f64::EPSILON * dofs.iter().map(|&d| terms[d]).fold(0.0f64, f64::max);
            ArmForce { force, axial: dot(&arm.r, &force) / dot(&arm.r, &arm.r).sqrt(), round_off, dofs }
        }).collect()
    }

    /// The lower entries of the geometric stiffness of the arms under `forces`.
    pub(crate) fn entries(&self, forces: impl Iterator<Item = [f64; 3]>) -> Vec<(usize, usize, f64)> {
        let mut out = Vec::new();
        for (arm, force) in self.arms.iter().zip(forces) { arm.emit(force, &mut |i, j, v| if i >= j { out.push((i, j, v)); }); }
        out
    }
}
