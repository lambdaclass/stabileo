pub mod beam;
pub mod bearing;
pub mod link;
pub mod plane;
pub mod plane_bar;
pub mod plane_beam;
pub mod shell;
pub mod solid;

use super::dof::DofMap;
use super::material::Material;

pub struct Context<'a> {
    pub nodes: &'a [[f64; 3]],
    pub materials: &'a [Material],
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TangentKind {
    Consistent,
    Elastic,
}

#[derive(Debug, Clone)]
pub enum Element {
    Plane(plane::PlaneElement),
    Shell(shell::ShellElement),
    Link(link::LinkElement),
    Beam(beam::BeamElement),
    Bearing(bearing::HoleBearing),
    PlaneBeam(plane_beam::PlaneBeam),
    PlaneBar(plane_bar::PlaneBar),
    Solid(solid::SolidElement),
}

impl Element {
    pub fn activate(&self, dofs: &mut DofMap) {
        match self {
            Element::Plane(e) => e.activate(dofs),
            Element::Shell(e) => e.activate(dofs),
            Element::Link(e) => e.activate(dofs),
            Element::Beam(e) => e.activate(dofs),
            Element::Bearing(e) => e.activate(dofs),
            Element::PlaneBeam(e) => e.activate(dofs),
            Element::PlaneBar(e) => e.activate(dofs),
            Element::Solid(e) => e.activate(dofs),
        }
    }

    pub fn dofs(&self, dofs: &DofMap) -> Vec<u32> {
        match self {
            Element::Plane(e) => e.dofs(dofs),
            Element::Shell(e) => e.dofs(dofs),
            Element::Link(e) => e.dofs(dofs),
            Element::Beam(e) => e.dofs(dofs),
            Element::Bearing(e) => e.dofs(dofs),
            Element::PlaneBeam(e) => e.dofs(dofs),
            Element::PlaneBar(e) => e.dofs(dofs),
            Element::Solid(e) => e.dofs(dofs),
        }
    }

    /// Internal force, and tangent when asked, at displacements `u` reached by the increment `du`
    /// from the committed state. The state it reaches is kept as the trial state.
    pub fn evaluate(&mut self, ctx: &Context, u: &[f64], du: &[f64], force: &mut [f64], tangent: Option<(TangentKind, &mut [f64])>) -> Result<(), String> {
        match self {
            Element::Plane(e) => e.evaluate(ctx, u, du, force, tangent),
            Element::Shell(e) => e.evaluate(ctx, u, du, force, tangent),
            Element::Link(e) => e.evaluate(ctx, u, du, force, tangent),
            Element::Beam(e) => e.evaluate(ctx, u, du, force, tangent),
            Element::Bearing(e) => e.evaluate(ctx, u, du, force, tangent),
            Element::PlaneBeam(e) => e.evaluate(ctx, u, du, force, tangent),
            Element::PlaneBar(e) => e.evaluate(ctx, u, du, force, tangent),
            Element::Solid(e) => e.evaluate(ctx, u, du, force, tangent),
        }
    }

    pub fn commit(&mut self) {
        match self {
            Element::Plane(e) => e.commit(),
            Element::Shell(e) => e.commit(),
            Element::Link(e) => e.commit(),
            Element::Beam(e) => e.commit(),
            Element::Bearing(e) => e.commit(),
            Element::PlaneBeam(e) => e.commit(),
            Element::PlaneBar(e) => e.commit(),
            Element::Solid(e) => e.commit(),
        }
    }

    /// The stiffness the element's stresses at its committed state give it against buckling, in
    /// its degrees of freedom; none for an element that has none.
    pub fn geometric_stiffness(&self) -> Option<Vec<f64>> {
        match self {
            Element::Shell(e) => Some(e.geometric_stiffness()),
            _ => None,
        }
    }

    /// Whether the tangent is symmetric at every state the element can reach.
    pub fn symmetric_tangent(&self, materials: &[Material]) -> bool {
        match self {
            Element::Plane(e) => materials[e.material as usize].symmetric_tangent(),
            Element::Solid(e) => materials[e.material as usize].symmetric_tangent(),
            Element::Shell(_) | Element::Beam(_) | Element::Bearing(_) | Element::PlaneBeam(_) | Element::PlaneBar(_) => true,
            Element::Link(e) => e.symmetric_tangent(),
        }
    }

    /// Whether the tangent is symmetric at the state last evaluated.
    pub fn symmetric_now(&self, materials: &[Material]) -> bool {
        match self {
            Element::Link(e) => e.symmetric_now(),
            Element::Solid(e) => materials[e.material as usize].symmetric_tangent() || e.trial_states().iter().all(|s| s.mode == crate::fem::material::Mode::Elastic),
            other => other.symmetric_tangent(materials),
        }
    }
}
