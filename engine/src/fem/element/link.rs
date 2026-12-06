//! A link between two points, each carried by nodes with six degrees of freedom (or fixed to
//! the ground), that resists their relative displacement along three local axes by a law of its
//! own: an elastic spring, a contact that only pushes, a bearing that pushes up to a capacity, or
//! a weld throat that yields.

use super::{Context, TangentKind};
use crate::fem::dof::{Dof, DofMap};

/// A point that moves with its carriers: u = Σ w·(u_c + θ_c × arm).
#[derive(Debug, Clone, PartialEq)]
pub struct Attachment {
    pub carriers: Vec<(u32, f64)>,
    pub arm: [f64; 3],
}

impl Attachment {
    pub fn node(node: u32) -> Self {
        Attachment { carriers: vec![(node, 1.0)], arm: [0.0; 3] }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub enum LinkLaw {
    /// Force = stiffness × relative displacement, per local axis.
    Elastic { stiffness: [f64; 3] },
    /// Along the first local axis only: closes when `gap + δ₀` turns negative and then pushes
    /// back with `stiffness`.
    Contact { stiffness: f64, gap: f64 },
    /// As a contact, with the push limited to `capacity`: beyond it the closure is plastic.
    Bearing { stiffness: f64, gap: f64, capacity: f64 },
    /// A weld throat. The local axes are the normal to the plate welded to, the direction across
    /// the weld in that plate, and the weld's axis; `strength` is the force at which the
    /// quadratic form `√(fᵀ·shape·f)` of the force yields, with no hardening.
    Weld { stiffness: [f64; 3], shape: [[f64; 3]; 3], strength: f64 },
}

#[derive(Debug, Clone, Copy, PartialEq, Default)]
pub struct LinkState {
    /// Force along the local axes, on the first point (the second takes the opposite).
    pub force: [f64; 3],
    pub plastic: [f64; 3],
    /// Accumulated plastic relative displacement.
    pub accumulated: f64,
    /// A contact or bearing is closed; a weld is yielding.
    pub active: bool,
}

#[derive(Debug, Clone)]
pub struct LinkElement {
    pub a: Attachment,
    /// `None` ties the first point to the ground.
    pub b: Option<Attachment>,
    /// Rows are the local axes in global components.
    pub axes: [[f64; 3]; 3],
    pub law: LinkLaw,
    committed: LinkState,
    trial: LinkState,
}

fn solve3(m: &[[f64; 3]; 3], b: &[f64; 3]) -> Option<[f64; 3]> {
    let det = m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    if !(det.abs() > 0.0) || !det.is_finite() {
        return None;
    }
    let column = |k: usize| -> f64 {
        let mut a = *m;
        for r in 0..3 {
            a[r][k] = b[r];
        }
        (a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) - a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0]) + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0])) / det
    };
    Some([column(0), column(1), column(2)])
}

fn invert3(m: &[[f64; 3]; 3]) -> Option<[[f64; 3]; 3]> {
    let columns = [solve3(m, &[1.0, 0.0, 0.0])?, solve3(m, &[0.0, 1.0, 0.0])?, solve3(m, &[0.0, 0.0, 1.0])?];
    Some(std::array::from_fn(|r| std::array::from_fn(|c| columns[c][r])))
}

impl LinkLaw {
    pub fn validate(&self) -> Result<(), String> {
        let positive = |v: f64, what: &str| if v > 0.0 && v.is_finite() { Ok(()) } else { Err(format!("A link needs a positive {what}, got {v}")) };
        match self {
            LinkLaw::Elastic { stiffness } => stiffness.iter().try_for_each(|&k| if k >= 0.0 && k.is_finite() { Ok(()) } else { Err(format!("A link stiffness cannot be negative, got {k}")) }),
            LinkLaw::Contact { stiffness, gap } => {
                positive(*stiffness, "contact stiffness")?;
                if gap.is_finite() { Ok(()) } else { Err("A contact gap must be finite".into()) }
            }
            LinkLaw::Bearing { stiffness, gap, capacity } => {
                positive(*stiffness, "bearing stiffness")?;
                positive(*capacity, "bearing capacity")?;
                if gap.is_finite() { Ok(()) } else { Err("A bearing gap must be finite".into()) }
            }
            LinkLaw::Weld { stiffness, shape, strength } => {
                stiffness.iter().try_for_each(|&k| positive(k, "weld stiffness"))?;
                positive(*strength, "weld strength")?;
                let symmetric = (0..3).all(|i| (0..3).all(|j| shape[i][j] == shape[j][i]));
                let definite = shape[0][0] > 0.0 && shape[0][0] * shape[1][1] - shape[0][1] * shape[1][0] > 0.0 && invert3(shape).is_some_and(|inv| inv[2][2] > 0.0);
                if symmetric && definite { Ok(()) } else { Err("The yield shape of a weld must be symmetric and positive definite".into()) }
            }
        }
    }

    /// State and tangent after the relative displacement `total`, of which `increment` since the
    /// committed state.
    fn update(&self, committed: &LinkState, total: &[f64; 3], increment: &[f64; 3], kind: TangentKind) -> (LinkState, [[f64; 3]; 3]) {
        let mut tangent = [[0.0; 3]; 3];
        match self {
            LinkLaw::Elastic { stiffness } => {
                let force = std::array::from_fn(|i| stiffness[i] * total[i]);
                for i in 0..3 {
                    tangent[i][i] = stiffness[i];
                }
                (LinkState { force, ..*committed }, tangent)
            }
            LinkLaw::Contact { stiffness, gap } => {
                let opening = gap + total[0];
                let closed = opening < 0.0;
                if closed || kind == TangentKind::Elastic {
                    tangent[0][0] = *stiffness;
                }
                (LinkState { force: [if closed { stiffness * opening } else { 0.0 }, 0.0, 0.0], active: closed, ..*committed }, tangent)
            }
            LinkLaw::Bearing { stiffness, gap, capacity } => {
                let opening = gap + total[0] - committed.plastic[0];
                let mut state = LinkState { force: [0.0; 3], active: opening < 0.0, ..*committed };
                if opening < 0.0 {
                    let trial = stiffness * opening;
                    if trial < -capacity {
                        let slip = (trial + capacity) / stiffness;
                        state.force[0] = -capacity;
                        state.plastic[0] = committed.plastic[0] + slip;
                        state.accumulated = committed.accumulated + slip.abs();
                    } else {
                        state.force[0] = trial;
                        tangent[0][0] = *stiffness;
                    }
                }
                if kind == TangentKind::Elastic {
                    tangent[0][0] = *stiffness;
                }
                (state, tangent)
            }
            LinkLaw::Weld { stiffness, shape, strength } => {
                let trial: [f64; 3] = std::array::from_fn(|i| committed.force[i] + stiffness[i] * increment[i]);
                let size = |f: &[f64; 3]| (0..3).map(|i| f[i] * (0..3).map(|j| shape[i][j] * f[j]).sum::<f64>()).sum::<f64>().sqrt();
                for i in 0..3 {
                    tangent[i][i] = stiffness[i];
                }
                if size(&trial) <= *strength {
                    return (LinkState { force: trial, active: false, ..*committed }, tangent);
                }
                let returned = |lambda: f64| -> ([f64; 3], [[f64; 3]; 3]) {
                    let m: [[f64; 3]; 3] = std::array::from_fn(|i| std::array::from_fn(|j| if i == j { 1.0 } else { 0.0 } + lambda * stiffness[i] * shape[i][j]));
                    (solve3(&m, &trial).unwrap_or(trial), m)
                };
                let (mut lo, mut hi) = (0.0, 1.0 / (stiffness.iter().cloned().fold(f64::INFINITY, f64::min) * shape[0][0].min(shape[1][1]).min(shape[2][2])));
                while size(&returned(hi).0) > *strength {
                    hi *= 4.0;
                }
                let mut lambda = 0.5 * (lo + hi);
                for _ in 0..200 {
                    let value = size(&returned(lambda).0) - strength;
                    if value > 0.0 {
                        lo = lambda;
                    } else {
                        hi = lambda;
                    }
                    if value.abs() <= 1e-13 * strength || hi - lo <= 1e-16 * hi {
                        break;
                    }
                    let step = 1e-6 * (hi - lo).max(1e-12 * hi);
                    let slope = (size(&returned(lambda + step).0) - strength - value) / step;
                    let newton = lambda - value / slope;
                    lambda = if slope < 0.0 && newton > lo && newton < hi { newton } else { 0.5 * (lo + hi) };
                }
                let (force, _) = returned(lambda);
                let flow: [f64; 3] = std::array::from_fn(|i| (0..3).map(|j| shape[i][j] * force[j]).sum());
                let mut state = LinkState { force, active: true, ..*committed };
                let mut travelled = 0.0;
                for i in 0..3 {
                    let slip = lambda * flow[i];
                    state.plastic[i] += slip;
                    travelled += slip * slip;
                }
                state.accumulated += travelled.sqrt();
                if kind == TangentKind::Consistent {
                    let compliance: [[f64; 3]; 3] = std::array::from_fn(|i| std::array::from_fn(|j| if i == j { 1.0 / stiffness[i] } else { 0.0 } + lambda * shape[i][j]));
                    if let Some(xi) = invert3(&compliance) {
                        let n: [f64; 3] = std::array::from_fn(|i| (0..3).map(|j| xi[i][j] * flow[j]).sum());
                        let denominator: f64 = (0..3).map(|i| flow[i] * n[i]).sum();
                        tangent = std::array::from_fn(|i| std::array::from_fn(|j| xi[i][j] - n[i] * n[j] / denominator));
                    }
                }
                (state, tangent)
            }
        }
    }
}

impl LinkElement {
    pub fn new(a: Attachment, b: Option<Attachment>, axes: [[f64; 3]; 3], law: LinkLaw) -> Result<Self, String> {
        law.validate()?;
        for i in 0..3 {
            for j in 0..3 {
                let dot: f64 = (0..3).map(|k| axes[i][k] * axes[j][k]).sum();
                if (dot - if i == j { 1.0 } else { 0.0 }).abs() > 1e-9 {
                    return Err("The axes of a link must be orthonormal".into());
                }
            }
        }
        if a.carriers.is_empty() || b.as_ref().is_some_and(|b| b.carriers.is_empty()) {
            return Err("A link point needs at least one node to carry it".into());
        }
        Ok(LinkElement { a, b, axes, law, committed: LinkState::default(), trial: LinkState::default() })
    }

    fn carriers(&self) -> impl Iterator<Item = (u32, f64, &[f64; 3], f64)> {
        self.a.carriers.iter().map(|&(n, w)| (n, w, &self.a.arm, 1.0)).chain(self.b.iter().flat_map(|b| b.carriers.iter().map(|&(n, w)| (n, w, &b.arm, -1.0))))
    }

    pub fn activate(&self, dofs: &mut DofMap) {
        for (node, ..) in self.carriers() {
            for dof in Dof::SHELL {
                dofs.activate(node as usize, dof);
            }
        }
    }

    pub fn dofs(&self, dofs: &DofMap) -> Vec<u32> {
        self.carriers().flat_map(|(node, ..)| Dof::SHELL.map(|d| dofs.get(node as usize, d).expect("an active element has its degrees of freedom"))).collect()
    }

    pub fn state(&self) -> &LinkState {
        &self.committed
    }

    pub fn trial_state(&self) -> &LinkState {
        &self.trial
    }

    /// Relative displacement along the local axes per unit of each degree of freedom.
    fn operator(&self) -> Vec<[f64; 3]> {
        let mut columns = Vec::with_capacity(6 * (self.a.carriers.len() + self.b.as_ref().map_or(0, |b| b.carriers.len())));
        for (_, weight, arm, sign) in self.carriers() {
            for axis in 0..3 {
                columns.push(std::array::from_fn(|row| sign * weight * self.axes[row][axis]));
            }
            for axis in 0..3 {
                let mut rotation = [0.0; 3];
                rotation[axis] = 1.0;
                let spin = [rotation[1] * arm[2] - rotation[2] * arm[1], rotation[2] * arm[0] - rotation[0] * arm[2], rotation[0] * arm[1] - rotation[1] * arm[0]];
                columns.push(std::array::from_fn(|row| sign * weight * (0..3).map(|k| self.axes[row][k] * spin[k]).sum::<f64>()));
            }
        }
        columns
    }

    pub fn evaluate(&mut self, _ctx: &Context, u: &[f64], du: &[f64], force: &mut [f64], tangent: Option<(TangentKind, &mut [f64])>) -> Result<(), String> {
        let operator = self.operator();
        let n = operator.len();
        let relative = |v: &[f64]| -> [f64; 3] { std::array::from_fn(|row| (0..n).map(|c| operator[c][row] * v[c]).sum()) };
        let kind = tangent.as_ref().map_or(TangentKind::Consistent, |(kind, _)| *kind);
        let (state, d) = self.law.update(&self.committed, &relative(u), &relative(du), kind);
        self.trial = state;
        for c in 0..n {
            force[c] = (0..3).map(|row| operator[c][row] * state.force[row]).sum();
        }
        if let Some((_, k)) = tangent {
            for c in 0..n {
                let dc: [f64; 3] = std::array::from_fn(|row| (0..3).map(|q| d[row][q] * operator[c][q]).sum());
                for r in 0..n {
                    k[r * n + c] = (0..3).map(|row| operator[r][row] * dc[row]).sum();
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

    const IDENTITY: [[f64; 3]; 3] = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];

    fn evaluate(link: &mut LinkElement, u: &[f64], du: &[f64]) -> (Vec<f64>, Vec<f64>) {
        let n = u.len();
        let (mut f, mut k) = (vec![0.0; n], vec![0.0; n * n]);
        link.evaluate(&Context { nodes: &[], materials: &[] }, u, du, &mut f, Some((TangentKind::Consistent, &mut k))).unwrap();
        (f, k)
    }

    fn weld() -> LinkLaw {
        LinkLaw::Weld { stiffness: [2e6, 2e6, 8e5], shape: [[2.0, -1.0, 0.0], [-1.0, 2.0, 0.0], [0.0, 0.0, 3.0]], strength: 100.0 }
    }

    #[test]
    fn an_elastic_link_between_two_nodes_is_a_spring_in_equilibrium() {
        let mut link = LinkElement::new(Attachment::node(0), Some(Attachment::node(1)), IDENTITY, LinkLaw::Elastic { stiffness: [10.0, 20.0, 30.0] }).unwrap();
        let mut u = vec![0.0; 12];
        u[0] = 0.1;
        u[7] = -0.2;
        let (f, k) = evaluate(&mut link, &u, &u);
        assert_eq!(&f[0..3], &[1.0, 4.0, 0.0]);
        assert_eq!(&f[6..9], &[-1.0, -4.0, 0.0]);
        assert_eq!(k[0], 10.0);
        assert_eq!(k[6], -10.0);
        for i in 0..12 {
            for j in 0..12 {
                assert_eq!(k[i * 12 + j], k[j * 12 + i]);
            }
        }
    }

    #[test]
    fn an_arm_turns_a_rotation_into_displacement_and_a_force_into_a_moment() {
        let a = Attachment { carriers: vec![(0, 1.0)], arm: [0.0, 0.5, 0.0] };
        let mut link = LinkElement::new(a, None, IDENTITY, LinkLaw::Elastic { stiffness: [100.0, 100.0, 100.0] }).unwrap();
        let mut u = vec![0.0; 6];
        u[5] = 0.01;
        let (f, _) = evaluate(&mut link, &u, &u);
        assert!((f[0] + 100.0 * 0.01 * 0.5).abs() < 1e-12, "a turn about z moves the point along −x");
        assert!((f[5] - 0.5 * 0.5).abs() < 1e-12, "and the spring force gives the moment back");
        assert!(f[1].abs() < 1e-15 && f[2].abs() < 1e-15);
    }

    #[test]
    fn a_contact_pushes_only_when_closed() {
        let mut link = LinkElement::new(Attachment::node(0), None, IDENTITY, LinkLaw::Contact { stiffness: 1e6, gap: 0.001 }).unwrap();
        let mut u = vec![0.0; 6];
        u[0] = 0.01;
        let (f, k) = evaluate(&mut link, &u, &u);
        assert!(f.iter().all(|&v| v == 0.0) && k.iter().all(|&v| v == 0.0));
        assert!(!link.trial_state().active);
        u[0] = -0.003;
        let (f, k) = evaluate(&mut link, &u, &u);
        assert!((f[0] + 1e6 * 0.002).abs() < 1e-9);
        assert_eq!(k[0], 1e6);
        assert!(link.trial_state().active);
    }

    #[test]
    fn a_bearing_yields_at_its_capacity_and_keeps_the_closure_on_unloading() {
        let mut link = LinkElement::new(Attachment::node(0), None, IDENTITY, LinkLaw::Bearing { stiffness: 1e5, gap: 0.0, capacity: 50.0 }).unwrap();
        let mut u = vec![0.0; 6];
        u[0] = -0.002;
        let (f, k) = evaluate(&mut link, &u, &u);
        assert_eq!(f[0], -50.0);
        assert_eq!(k[0], 0.0);
        link.commit();
        assert!((link.state().plastic[0] + 0.0015).abs() < 1e-15);
        let before = u.clone();
        u[0] = -0.0018;
        let du: Vec<f64> = (0..6).map(|i| u[i] - before[i]).collect();
        let (f, k) = evaluate(&mut link, &u, &du);
        assert!((f[0] + 30.0).abs() < 1e-9, "it unloads elastically from the yielded closure: {}", f[0]);
        assert_eq!(k[0], 1e5);
        u[0] = -0.001;
        let (f, _) = evaluate(&mut link, &u, &u);
        assert_eq!(f[0], 0.0, "and opens once the plastic closure is recovered");
    }

    #[test]
    fn a_weld_yields_on_its_quadratic_surface_in_every_direction() {
        let law = weld();
        let LinkLaw::Weld { shape, strength, .. } = &law else { unreachable!() };
        for direction in [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0], [0.6, -0.5, 0.3], [-0.2, 0.9, -0.7]] {
            let mut link = LinkElement::new(Attachment::node(0), None, IDENTITY, law.clone()).unwrap();
            let mut u = vec![0.0; 6];
            for i in 0..3 {
                u[i] = 0.01 * direction[i];
            }
            evaluate(&mut link, &u, &u);
            let f = link.trial_state().force;
            let size = (0..3).map(|i| f[i] * (0..3).map(|j| shape[i][j] * f[j]).sum::<f64>()).sum::<f64>().sqrt();
            assert!((size - strength).abs() < 1e-9 * strength, "{direction:?}: {size}");
            assert!(link.trial_state().active && link.trial_state().accumulated > 0.0);
        }
        let mut longitudinal = LinkElement::new(Attachment::node(0), None, IDENTITY, law.clone()).unwrap();
        let mut u = vec![0.0; 6];
        u[2] = 0.01;
        evaluate(&mut longitudinal, &u, &u);
        assert!((longitudinal.trial_state().force[2] - 100.0 / 3.0_f64.sqrt()).abs() < 1e-9, "along its axis the throat yields in shear at strength/√3");
    }

    #[test]
    fn the_weld_tangent_matches_finite_differences() {
        let mut link = LinkElement::new(Attachment { carriers: vec![(0, 1.0)], arm: [0.01, -0.02, 0.005] }, Some(Attachment { carriers: vec![(1, 0.3), (2, 0.7)], arm: [0.0, 0.0, 0.004] }), IDENTITY, weld()).unwrap();
        let n = 18;
        let u: Vec<f64> = (0..n).map(|i| 2e-4 * ((i as f64 * 1.3).sin() + 0.4)).collect();
        let (_, k) = evaluate(&mut link, &u, &u);
        assert!(link.trial_state().active);
        let size = k.iter().fold(0.0_f64, |m, v| m.max(v.abs()));
        for j in 0..n {
            let (mut plus, mut minus) = (u.clone(), u.clone());
            plus[j] += 1e-9;
            minus[j] -= 1e-9;
            let fp = evaluate(&mut link, &plus, &plus).0;
            let fm = evaluate(&mut link, &minus, &minus).0;
            for i in 0..n {
                let numeric = (fp[i] - fm[i]) / 2e-9;
                assert!((k[i * n + j] - numeric).abs() <= 1e-5 * size, "K[{i}][{j}]: {} against {numeric}", k[i * n + j]);
            }
        }
    }

    #[test]
    fn rigid_motions_of_both_points_leave_a_link_unloaded() {
        let nodes = [[0.2, 0.1, 0.0], [0.5, 0.4, 0.3]];
        let point = [0.3, 0.3, 0.1];
        let a = Attachment { carriers: vec![(0, 1.0)], arm: std::array::from_fn(|i| point[i] - nodes[0][i]) };
        let b = Attachment { carriers: vec![(1, 1.0)], arm: std::array::from_fn(|i| point[i] - nodes[1][i]) };
        let mut link = LinkElement::new(a, Some(b), IDENTITY, LinkLaw::Elastic { stiffness: [1e3, 2e3, 3e3] }).unwrap();
        let (shift, turn) = ([0.01, -0.02, 0.03], [1e-3, 2e-3, -3e-3]);
        let mut u = Vec::new();
        for x in nodes {
            let spin = [turn[1] * x[2] - turn[2] * x[1], turn[2] * x[0] - turn[0] * x[2], turn[0] * x[1] - turn[1] * x[0]];
            u.extend((0..3).map(|i| shift[i] + spin[i]));
            u.extend(turn);
        }
        let (f, _) = evaluate(&mut link, &u, &u);
        assert!(f.iter().all(|v| v.abs() < 1e-12), "{f:?}");
    }

    #[test]
    fn invalid_links_are_refused() {
        assert!(LinkElement::new(Attachment::node(0), None, IDENTITY, LinkLaw::Contact { stiffness: 0.0, gap: 0.0 }).is_err());
        assert!(LinkElement::new(Attachment::node(0), None, [[1.0, 0.0, 0.0], [1.0, 0.0, 0.0], [0.0, 0.0, 1.0]], LinkLaw::Elastic { stiffness: [1.0; 3] }).is_err());
        assert!(LinkElement::new(Attachment { carriers: Vec::new(), arm: [0.0; 3] }, None, IDENTITY, LinkLaw::Elastic { stiffness: [1.0; 3] }).is_err());
        let skewed = LinkLaw::Weld { stiffness: [1.0; 3], shape: [[1.0, 2.0, 0.0], [2.0, 1.0, 0.0], [0.0, 0.0, 1.0]], strength: 1.0 };
        assert!(LinkElement::new(Attachment::node(0), None, IDENTITY, skewed).is_err());
    }
}
