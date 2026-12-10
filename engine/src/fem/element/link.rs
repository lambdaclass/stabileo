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
    /// The carriers have no rotations, as the nodes of a solid: the point moves with them alone.
    pub translations_only: bool,
}

impl Attachment {
    /// A point of a solid, carried by its nodes with these weights.
    pub fn solid(carriers: Vec<(u32, f64)>) -> Self {
        Attachment { carriers, arm: [0.0; 3], translations_only: true }
    }

    pub fn node(node: u32) -> Self {
        Attachment { carriers: vec![(node, 1.0)], arm: [0.0; 3], translations_only: false }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub enum LinkLaw {
    /// Force = stiffness × relative displacement, per local axis.
    Elastic { stiffness: [f64; 3] },
    /// Along the first local axis only: closed while `gap + δ₀` is not positive, and then it
    /// pushes back with `stiffness`. A gap of zero starts closed, so parts that touch hold each
    /// other from the first iteration.
    Contact { stiffness: f64, gap: f64 },
    /// As a contact, with the push limited to `capacity`: beyond it the closure is plastic.
    Bearing { stiffness: f64, gap: f64, capacity: f64 },
    /// As a contact, and while closed it holds the two points from sliding along the other two
    /// local axes with `shear` up to `mu` times the push, past which they slip (Coulomb). Open, it
    /// holds nothing, and they stick again where they close.
    Friction { stiffness: f64, gap: f64, mu: f64, shear: f64 },
    /// A weld throat. The local axes are the normal to the plate welded to, the direction across
    /// the weld in that plate, and the weld's axis; `strength` is the force at which the
    /// quadratic form `√(fᵀ·shape·f)` of the force yields, with no hardening. A force beyond it
    /// is scaled back along its own direction, as the code check of a weld segment does: the
    /// throat then takes no force in a direction it is not pulled in, which an associated flow
    /// rule would add and count as strength.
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

/// A node that carries one of the link's points, and the rows of the relative displacement it
/// feeds.
struct Carrier {
    node: u32,
    weight: f64,
    arm: [f64; 3],
    sign: f64,
    rows: [bool; 3],
    spins: bool,
}

impl Carrier {
    fn kinds(&self) -> &'static [Dof] {
        if self.spins { &Dof::SHELL } else { &Dof::TRANSLATIONS }
    }
}

#[derive(Debug, Clone)]
pub struct LinkElement {
    pub a: Attachment,
    /// `None` ties the first point to the ground.
    pub b: Option<Attachment>,
    /// Another pair of points whose relative displacement is the one taken along the second
    /// local axis. The two fillets of a plate welded on both sides measure their slip across the
    /// weld between the same two points, so they cannot squeeze the plate between them and gain
    /// strength from it.
    pub across: Option<(Attachment, Attachment)>,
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
            LinkLaw::Friction { stiffness, gap, mu, shear } => {
                positive(*stiffness, "contact stiffness")?;
                positive(*shear, "sliding stiffness")?;
                if !(*mu >= 0.0 && mu.is_finite()) {
                    return Err(format!("A coefficient of friction cannot be negative, got {mu}"));
                }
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
                let closed = opening <= 0.0;
                if closed || kind == TangentKind::Elastic {
                    tangent[0][0] = *stiffness;
                }
                (LinkState { force: [if closed { stiffness * opening } else { 0.0 }, 0.0, 0.0], active: closed, ..*committed }, tangent)
            }
            LinkLaw::Friction { stiffness, gap, mu, shear } => {
                let opening = gap + total[0];
                let mut state = LinkState { force: [0.0; 3], active: false, ..*committed };
                if opening > 0.0 {
                    state.plastic[1] = total[1];
                    state.plastic[2] = total[2];
                    if kind == TangentKind::Elastic {
                        tangent[0][0] = *stiffness;
                    }
                    return (state, tangent);
                }
                state.force[0] = stiffness * opening;
                tangent[0][0] = *stiffness;
                let trial = [shear * (total[1] - committed.plastic[1]), shear * (total[2] - committed.plastic[2])];
                let size = (trial[0] * trial[0] + trial[1] * trial[1]).sqrt();
                let limit = mu * -state.force[0];
                if size <= limit || kind == TangentKind::Elastic {
                    tangent[1][1] = *shear;
                    tangent[2][2] = *shear;
                }
                if size <= limit {
                    state.force[1] = trial[0];
                    state.force[2] = trial[1];
                    return (state, tangent);
                }
                let ratio = limit / size;
                let along = [trial[0] / size, trial[1] / size];
                state.force[1] = ratio * trial[0];
                state.force[2] = ratio * trial[1];
                state.plastic[1] = committed.plastic[1] + (trial[0] - state.force[1]) / shear;
                state.plastic[2] = committed.plastic[2] + (trial[1] - state.force[2]) / shear;
                state.accumulated = committed.accumulated + (trial[0] - state.force[1]).hypot(trial[1] - state.force[2]) / shear;
                state.active = true;
                if kind == TangentKind::Consistent {
                    for i in 0..2 {
                        for j in 0..2 {
                            tangent[1 + i][1 + j] = shear * ratio * (if i == j { 1.0 } else { 0.0 } - along[i] * along[j]);
                        }
                        tangent[1 + i][0] = -mu * stiffness * along[i];
                    }
                }
                (state, tangent)
            }
            LinkLaw::Bearing { stiffness, gap, capacity } => {
                let opening = gap + total[0] - committed.plastic[0];
                let mut state = LinkState { force: [0.0; 3], active: opening <= 0.0, ..*committed };
                if opening <= 0.0 {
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
                let flow: [f64; 3] = std::array::from_fn(|i| (0..3).map(|j| shape[i][j] * trial[j]).sum());
                let size = (0..3).map(|i| trial[i] * flow[i]).sum::<f64>().sqrt();
                for i in 0..3 {
                    tangent[i][i] = stiffness[i];
                }
                if size <= *strength {
                    return (LinkState { force: trial, active: false, ..*committed }, tangent);
                }
                let ratio = strength / size;
                let force: [f64; 3] = std::array::from_fn(|i| ratio * trial[i]);
                let mut state = LinkState { force, active: true, ..*committed };
                let mut travelled = 0.0;
                for i in 0..3 {
                    let slip = (trial[i] - force[i]) / stiffness[i];
                    state.plastic[i] += slip;
                    travelled += slip * slip;
                }
                state.accumulated += travelled.sqrt();
                if kind == TangentKind::Consistent {
                    tangent = std::array::from_fn(|i| std::array::from_fn(|j| ratio * (if i == j { 1.0 } else { 0.0 } - trial[i] * flow[j] / (size * size)) * stiffness[j]));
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
        Ok(LinkElement { a, b, across: None, axes, law, committed: LinkState::default(), trial: LinkState::default() })
    }

    pub fn with_across(mut self, a: Attachment, b: Attachment) -> Self {
        self.across = Some((a, b));
        self
    }

    fn carriers(&self) -> Vec<Carrier> {
        let main = if self.across.is_some() { [true, false, true] } else { [true; 3] };
        let side = [false, true, false];
        let mut all = Vec::new();
        let push = |attachment: &Attachment, sign: f64, rows: [bool; 3], all: &mut Vec<Carrier>| {
            for &(node, weight) in &attachment.carriers {
                all.push(Carrier { node, weight, arm: attachment.arm, sign, rows, spins: !attachment.translations_only });
            }
        };
        push(&self.a, 1.0, main, &mut all);
        if let Some(b) = &self.b {
            push(b, -1.0, main, &mut all);
        }
        if let Some((a, b)) = &self.across {
            push(a, 1.0, side, &mut all);
            push(b, -1.0, side, &mut all);
        }
        all
    }

    pub fn activate(&self, dofs: &mut DofMap) {
        for carrier in self.carriers() {
            for &dof in carrier.kinds() {
                dofs.activate(carrier.node as usize, dof);
            }
        }
    }

    pub fn dofs(&self, dofs: &DofMap) -> Vec<u32> {
        self.carriers().iter().flat_map(|carrier| carrier.kinds().iter().map(|&d| dofs.get(carrier.node as usize, d).expect("an active element has its degrees of freedom")).collect::<Vec<_>>()).collect()
    }

    pub fn state(&self) -> &LinkState {
        &self.committed
    }

    /// Only a weld can have an unsymmetric tangent, and only while it yields. Scaling a force
    /// back along its own direction is the closest point of the yield surface in energy, and so
    /// has a symmetric tangent, when the stiffness times the yield shape is the same number on
    /// every axis; a weld with the directional criterion, whose shape couples two axes, is not
    /// such a one.
    pub fn symmetric_tangent(&self) -> bool {
        match &self.law {
            LinkLaw::Weld { stiffness, shape, .. } => {
                let scale = stiffness[0] * shape[0][0];
                (0..3).all(|i| (0..3).all(|j| (stiffness[i] * shape[i][j] - if i == j { scale } else { 0.0 }).abs() <= 1e-12 * scale.abs()))
            }
            LinkLaw::Friction { .. } => false,
            _ => true,
        }
    }

    pub fn symmetric_now(&self) -> bool {
        self.symmetric_tangent() || !self.trial.active
    }

    pub fn trial_state(&self) -> &LinkState {
        &self.trial
    }

    /// Relative displacement along the local axes per unit of each degree of freedom.
    fn operator(&self) -> Vec<[f64; 3]> {
        let mut columns = Vec::new();
        for Carrier { weight, arm, sign, rows, spins, .. } in self.carriers() {
            for axis in 0..3 {
                columns.push(std::array::from_fn(|row| if rows[row] { sign * weight * self.axes[row][axis] } else { 0.0 }));
            }
            if !spins {
                continue;
            }
            for axis in 0..3 {
                let mut rotation = [0.0; 3];
                rotation[axis] = 1.0;
                let spin = [rotation[1] * arm[2] - rotation[2] * arm[1], rotation[2] * arm[0] - rotation[0] * arm[2], rotation[0] * arm[1] - rotation[1] * arm[0]];
                columns.push(std::array::from_fn(|row| if rows[row] { sign * weight * (0..3).map(|k| self.axes[row][k] * spin[k]).sum::<f64>() } else { 0.0 }));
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
    fn a_point_of_a_solid_takes_only_the_translations_of_its_nodes() {
        let mut link = LinkElement::new(Attachment::node(0), Some(Attachment::solid(vec![(1, 0.25), (2, 0.75)])), IDENTITY, LinkLaw::Contact { stiffness: 1000.0, gap: 0.0 }).unwrap();
        let mut dofs = DofMap::new(3);
        link.activate(&mut dofs);
        assert_eq!(dofs.len(), 12);
        assert!(dofs.get(1, Dof::Rx).is_none() && dofs.get(2, Dof::Rz).is_none());
        assert_eq!(link.dofs(&dofs).len(), 12);
        let mut u = vec![0.0; 12];
        u[0] = -0.002;
        u[6] = 0.004;
        u[9] = -0.004;
        let (f, k) = evaluate(&mut link, &u, &u);
        let opening = -0.002 - (0.25 * 0.004 - 0.75 * 0.004);
        assert!((f[0] - 1000.0 * opening).abs() < 1e-12);
        assert!((f[6] + 0.25 * 1000.0 * opening).abs() < 1e-12 && (f[9] + 0.75 * 1000.0 * opening).abs() < 1e-12);
        assert!((k[6 * 12 + 9] - 1000.0 * 0.25 * 0.75).abs() < 1e-12);
    }

    #[test]
    fn an_arm_turns_a_rotation_into_displacement_and_a_force_into_a_moment() {
        let a = Attachment { carriers: vec![(0, 1.0)], arm: [0.0, 0.5, 0.0], translations_only: false };
        let mut link = LinkElement::new(a, None, IDENTITY, LinkLaw::Elastic { stiffness: [100.0, 100.0, 100.0] }).unwrap();
        let mut u = vec![0.0; 6];
        u[5] = 0.01;
        let (f, _) = evaluate(&mut link, &u, &u);
        assert!((f[0] + 100.0 * 0.01 * 0.5).abs() < 1e-12, "a turn about z moves the point along −x");
        assert!((f[5] - 0.5 * 0.5).abs() < 1e-12, "and the spring force gives the moment back");
        assert!(f[1].abs() < 1e-15 && f[2].abs() < 1e-15);
    }

    #[test]
    fn friction_holds_a_closed_contact_up_to_mu_times_the_push_and_lets_it_slip_beyond() {
        let law = LinkLaw::Friction { stiffness: 1000.0, gap: 0.0, mu: 0.5, shear: 1000.0 };
        let start = LinkState::default();
        let (stick, k) = law.update(&start, &[-1e-3, 1e-4, 0.0], &[-1e-3, 1e-4, 0.0], TangentKind::Consistent);
        assert!((stick.force[0] + 1.0).abs() < 1e-12 && (stick.force[1] - 0.1).abs() < 1e-12 && !stick.active, "{stick:?}");
        assert_eq!(k[1][1], 1000.0);
        let (slip, k) = law.update(&start, &[-1e-3, 0.0, 3e-3], &[-1e-3, 0.0, 3e-3], TangentKind::Consistent);
        assert!((slip.force[2] - 0.5).abs() < 1e-12 && slip.active, "held at half the push: {slip:?}");
        assert!((slip.plastic[2] - 2.5e-3).abs() < 1e-12, "it slipped the rest: {slip:?}");
        assert!(k[2][2].abs() < 1e-9 && (k[2][0] + 0.5 * 1000.0).abs() < 1e-9, "no stiffness along the slip, and more push holds more: {k:?}");
        let (back, _) = law.update(&slip, &[-1e-3, 0.0, 3e-3], &[0.0; 3], TangentKind::Consistent);
        assert!((back.force[2] - 0.5).abs() < 1e-12, "where it slipped to it is at the limit, not past it");
        let (open, k) = law.update(&slip, &[1e-4, 0.0, 4e-3], &[1.1e-3, 0.0, 1e-3], TangentKind::Consistent);
        assert!(open.force == [0.0; 3] && (open.plastic[2] - 4e-3).abs() < 1e-12, "open, it holds nothing and sticks again where it closes: {open:?}");
        assert!(k.iter().flatten().all(|v| *v == 0.0));
        assert!(LinkLaw::Friction { stiffness: 1.0, gap: 0.0, mu: -0.1, shear: 1.0 }.validate().is_err());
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
    fn the_weld_tangent_matches_finite_differences_and_is_not_symmetric() {
        let mut link = LinkElement::new(Attachment { carriers: vec![(0, 1.0)], arm: [0.01, -0.02, 0.005], translations_only: false }, Some(Attachment { carriers: vec![(1, 0.3), (2, 0.7)], arm: [0.0, 0.0, 0.004], translations_only: false }), IDENTITY, weld()).unwrap();
        let n = 18;
        let u: Vec<f64> = (0..n).map(|i| 2e-4 * ((i as f64 * 1.3).sin() + 0.4)).collect();
        assert!(link.symmetric_now() && !link.symmetric_tangent());
        let (_, k) = evaluate(&mut link, &u, &u);
        assert!(link.trial_state().active && !link.symmetric_now());
        let size = k.iter().fold(0.0_f64, |m, v| m.max(v.abs()));
        let mut skew = 0.0_f64;
        for j in 0..n {
            let (mut plus, mut minus) = (u.clone(), u.clone());
            plus[j] += 1e-9;
            minus[j] -= 1e-9;
            let fp = evaluate(&mut link, &plus, &plus).0;
            let fm = evaluate(&mut link, &minus, &minus).0;
            for i in 0..n {
                let numeric = (fp[i] - fm[i]) / 2e-9;
                assert!((k[i * n + j] - numeric).abs() <= 1e-5 * size, "K[{i}][{j}]: {} against {numeric}", k[i * n + j]);
                skew = skew.max((k[i * n + j] - k[j * n + i]).abs());
            }
        }
        assert!(skew > 1e-3 * size);
    }

    #[test]
    fn a_weld_whose_stiffness_follows_its_yield_shape_has_a_symmetric_tangent() {
        let law = LinkLaw::Weld { stiffness: [9e5, 9e5, 4e5], shape: [[1.0 / 2.25, 0.0, 0.0], [0.0, 1.0 / 2.25, 0.0], [0.0, 0.0, 1.0]], strength: 100.0 };
        let mut link = LinkElement::new(Attachment { carriers: vec![(0, 1.0)], arm: [0.01, -0.02, 0.005], translations_only: false }, Some(Attachment { carriers: vec![(1, 0.3), (2, 0.7)], arm: [0.0, 0.0, 0.004], translations_only: false }), IDENTITY, law).unwrap();
        assert!(link.symmetric_tangent());
        let n = 18;
        let u: Vec<f64> = (0..n).map(|i| 6e-4 * ((i as f64 * 1.3).sin() + 0.4)).collect();
        let (_, k) = evaluate(&mut link, &u, &u);
        assert!(link.trial_state().active, "it yields");
        let size = k.iter().fold(0.0_f64, |m, v| m.max(v.abs()));
        for j in 0..n {
            let (mut plus, mut minus) = (u.clone(), u.clone());
            plus[j] += 1e-9;
            minus[j] -= 1e-9;
            let fp = evaluate(&mut link, &plus, &plus).0;
            let fm = evaluate(&mut link, &minus, &minus).0;
            for i in 0..n {
                assert!((k[i * n + j] - (fp[i] - fm[i]) / 2e-9).abs() <= 1e-5 * size);
                assert!((k[i * n + j] - k[j * n + i]).abs() <= 1e-9 * size, "K[{i}][{j}] against K[{j}][{i}]");
            }
        }
        assert!(!LinkElement::new(Attachment::node(0), None, IDENTITY, LinkLaw::Weld { stiffness: [9e5, 9e5, 9e5], shape: [[1.0 / 2.25, 0.0, 0.0], [0.0, 1.0 / 2.25, 0.0], [0.0, 0.0, 1.0]], strength: 100.0 }).unwrap().symmetric_tangent());
    }

    #[test]
    fn a_weld_pulled_straight_takes_no_force_sideways() {
        let mut link = LinkElement::new(Attachment::node(0), None, IDENTITY, weld()).unwrap();
        let mut u = vec![0.0; 6];
        u[0] = 0.01;
        evaluate(&mut link, &u, &u);
        let f = link.trial_state().force;
        assert!((f[0] - 100.0 / 2.0_f64.sqrt()).abs() < 1e-9 && f[1] == 0.0 && f[2] == 0.0, "{f:?}");
    }

    #[test]
    fn rigid_motions_of_both_points_leave_a_link_unloaded() {
        let nodes = [[0.2, 0.1, 0.0], [0.5, 0.4, 0.3]];
        let point = [0.3, 0.3, 0.1];
        let a = Attachment { carriers: vec![(0, 1.0)], arm: std::array::from_fn(|i| point[i] - nodes[0][i]), translations_only: false };
        let b = Attachment { carriers: vec![(1, 1.0)], arm: std::array::from_fn(|i| point[i] - nodes[1][i]), translations_only: false };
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
    fn a_link_can_measure_its_slip_across_between_another_pair_of_points() {
        let law = LinkLaw::Elastic { stiffness: [10.0, 20.0, 30.0] };
        let mut link = LinkElement::new(Attachment::node(0), Some(Attachment::node(1)), IDENTITY, law).unwrap().with_across(Attachment::node(2), Attachment::node(3));
        let mut u = vec![0.0; 24];
        u[0] = 0.1;
        u[1] = 5.0;
        u[12 + 1] = 0.3;
        u[18 + 1] = 0.1;
        let (f, _) = evaluate(&mut link, &u, &u);
        let force = link.trial_state().force;
        assert!((force[0] - 1.0).abs() < 1e-12 && (force[1] - 4.0).abs() < 1e-12 && force[2] == 0.0, "{force:?}");
        assert!((f[0] - 1.0).abs() < 1e-12 && f[1] == 0.0, "the main points take no force across");
        assert!((f[13] - 4.0).abs() < 1e-12 && (f[19] + 4.0).abs() < 1e-12 && f[12] == 0.0);
    }

    #[test]
    fn invalid_links_are_refused() {
        assert!(LinkElement::new(Attachment::node(0), None, IDENTITY, LinkLaw::Contact { stiffness: 0.0, gap: 0.0 }).is_err());
        assert!(LinkElement::new(Attachment::node(0), None, [[1.0, 0.0, 0.0], [1.0, 0.0, 0.0], [0.0, 0.0, 1.0]], LinkLaw::Elastic { stiffness: [1.0; 3] }).is_err());
        assert!(LinkElement::new(Attachment { carriers: Vec::new(), arm: [0.0; 3], translations_only: false }, None, IDENTITY, LinkLaw::Elastic { stiffness: [1.0; 3] }).is_err());
        let skewed = LinkLaw::Weld { stiffness: [1.0; 3], shape: [[1.0, 2.0, 0.0], [2.0, 1.0, 0.0], [0.0, 0.0, 1.0]], strength: 1.0 };
        assert!(LinkElement::new(Attachment::node(0), None, IDENTITY, skewed).is_err());
    }
}
