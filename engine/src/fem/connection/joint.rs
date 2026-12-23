//! A joint of a frame turned into a connection model: each member becomes a stub of plates cut
//! where the connection begins, connection plates and bolts are placed as given, and what joins
//! what is found from the geometry. An edge that lies on another plate is welded to it, or is
//! one piece with it when both belong to the same member; a bolt clamps the plates its axis
//! crosses. The members' end forces from the frame analysis become the loads.

use serde::{Deserialize, Serialize};

use super::block::{block_geometry, BlockGeometry, CRUSHING_STRAIN};
use super::build::{lapping, mesh_plates, touching};
use super::anchors::{anchor_checks, on_face, Anchor, AnchorCheck};
use super::detailing::{detailing, BoltSite, Rule, WeldSite};
use super::input::{cross, dot, unit, BoltInput, ConnectionInput, EndInput, EndLoadInput, FoundationInput, JointInput as RigidJoint, OptionsInput, PedestalInput, PlateInput, SteelInput, Strip, WeldCriterion, WeldInput, WeldSides, WeldStress};
use super::result::ConnectionResult;
use super::section::{FilletStrip, SectionInput, PIPE_FACETS};
use super::Limit;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JointInput {
    pub steels: Vec<JointSteel>,
    pub members: Vec<MemberInput>,
    #[serde(default)]
    pub plates: Vec<PartPlate>,
    #[serde(default)]
    pub bolts: Vec<PartBolt>,
    pub welds: WeldRule,
    #[serde(default)]
    pub weld_overrides: Vec<WeldOverride>,
    #[serde(default)]
    pub foundation: Option<FoundationInput>,
    /// The member whose far end holds the joint. A column base has none: its concrete and its
    /// anchors hold it.
    #[serde(default)]
    pub bearing: Option<String>,
    pub cases: Vec<CaseInput>,
    /// The yield stress of every plate is multiplied by this for the analysis: the resistance
    /// factor of the design code.
    #[serde(default = "one")]
    pub plate_factor: f64,
    /// Look, for each combination, for the multiple of its forces at which the joint reaches a
    /// limit, up to this many times them. The plastic strain of a plate or a weld rises steeply
    /// once it yields, so its share of the limit says little of the load that is left; this says
    /// it. None leaves the search out.
    #[serde(default)]
    pub limit_up_to: Option<f64>,
    #[serde(default)]
    pub options: OptionsInput,
}

fn one() -> f64 {
    1.0
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JointSteel {
    pub id: String,
    pub e: f64,
    pub nu: f64,
    pub yield_stress: f64,
    pub ultimate: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum MemberEnd {
    Start,
    End,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MemberInput {
    pub id: String,
    pub section: SectionInput,
    pub steel: String,
    /// The node of the frame the joint is at.
    pub node: [f64; 3],
    /// The member's axes in the frame analysis: along it from start to end, then y and z.
    pub axes: [[f64; 3]; 3],
    /// Which end of the member is at the node.
    pub end: MemberEnd,
    /// Where the stub begins, along the member from the node: negative for a member that runs on
    /// past the node, as a column does up to the top of the beam it carries.
    #[serde(default)]
    pub offset: f64,
    pub length: f64,
    /// A plane the stub is cut by instead of square at `offset`: a point and the normal towards
    /// the part that is kept.
    #[serde(default)]
    pub cut: Option<[[f64; 3]; 2]>,
    #[serde(default)]
    pub mesh_size: Option<f64>,
    /// The far end of the stub keeps its direction. For a member that brings no moment to the
    /// joint (a truss bar, an end released in the frame): it goes on beyond the stub to its other
    /// end, which holds it, and a stub free to turn would lean on the connection for that.
    #[serde(default)]
    pub rotations_held: bool,
    /// Which displacements along and rotations about the far end's axes (the member out of the
    /// connection, then the section's y and z) are held, when it is not the rotations alone: an
    /// end that carries the joint only in the plane of a frame. What is held there is taken by
    /// the support, not applied.
    #[serde(default)]
    pub held: Option<[bool; 6]>,
    /// Members this one is cut to fit against: its walls stop on the surface through the
    /// mid-lines of theirs, as a brace cut to the saddle of a tube it is welded onto.
    #[serde(default)]
    pub fit: Vec<String>,
    /// Corners of the section taken out at the end that reaches the connection.
    #[serde(default)]
    pub copes: Vec<Cope>,
    /// The radius of the root fillets of a rolled section, m: zero for a section cold-formed,
    /// welded up or of unknown make, whose walls meet at sharp corners.
    #[serde(default)]
    pub root_radius: f64,
    /// The outline of each wall as it is, in the order of the section's walls, instead of the
    /// strip `offset`, `length`, `cut`, `fit` and `copes` make: points (s, v), s along the member
    /// out of the connection from the node and v across the wall from where it starts. The far
    /// end must stay square at `offset + length`.
    #[serde(default)]
    pub shapes: Option<Vec<WallShape>>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WallShape {
    pub outline: Vec<[f64; 2]>,
    #[serde(default)]
    pub openings: Vec<Vec<[f64; 2]>>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum CopeSide {
    /// Towards the section's +z.
    Top,
    Bottom,
}

/// A notch at the start of a stub: everything within `length` of where it begins and `depth`
/// of the section's top or bottom face is cut away, as a beam coped to clear the flange of the
/// girder it frames into.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Cope {
    pub side: CopeSide,
    pub length: f64,
    pub depth: f64,
}

impl MemberInput {
    pub fn holds(&self) -> [bool; 6] {
        self.held.unwrap_or(if self.rotations_held { [false, false, false, true, true, true] } else { [false; 6] })
    }
}

/// A plate of the connection itself: an end plate, a base plate, a stiffener, a gusset.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PartPlate {
    pub id: String,
    pub origin: [f64; 3],
    pub u: [f64; 3],
    pub v: [f64; 3],
    pub outline: Vec<[f64; 2]>,
    #[serde(default)]
    pub openings: Vec<Vec<[f64; 2]>>,
    pub thickness: f64,
    pub steel: String,
    #[serde(default)]
    pub mesh_size: Option<f64>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Interaction {
    /// Tension allowed falls linearly with shear: `min(T, 1.3·T − (T/V)·shear)`.
    #[default]
    Linear,
    /// `shear/V + tension/(1.4·T) ≤ 1`.
    Combined,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PartBolt {
    pub id: String,
    /// A point of the axis inside the plates it clamps, and the direction from head to nut.
    pub position: [f64; 3],
    pub direction: [f64; 3],
    pub diameter: f64,
    pub hole_diameter: f64,
    pub tensile_area: f64,
    pub head_diameter: f64,
    pub yield_stress: f64,
    #[serde(default)]
    pub preload: f64,
    /// Design tension and design shear per shear plane.
    pub tension_capacity: f64,
    pub shear_capacity: f64,
    #[serde(default)]
    pub interaction: Interaction,
    /// A plate takes `bearing_factor · diameter · thickness · ultimate` from the bolt.
    pub bearing_factor: f64,
    #[serde(default)]
    pub anchored: Option<f64>,
    /// A slip-critical bolt: the plates must not slip under the shear it takes (J.3.8).
    #[serde(default)]
    pub slip: Option<SlipRule>,
    /// A plate also takes from the bolt no more than `tear_out_factor · lc · thickness ·
    /// ultimate`, lc the clear distance from the hole, the way the bolt pushes, to the plate's
    /// free edge or the next hole (AISC 360 J3.10: φ·1,2). None leaves tearing out unchecked.
    #[serde(default)]
    pub tear_out_factor: Option<f64>,
}

/// What a slip-critical bolt holds before the plates slip: `resistance` per slip plane (kN), the
/// design value φ·μ·Du·hf·Tb, over `planes` planes; tension `du_tb` (Du·Tb, kN) brings it down
/// as 1 − Tu/(Du·Tb) (J.3.9).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SlipRule {
    pub resistance: f64,
    #[serde(default = "one_plane")]
    pub planes: u32,
    pub du_tb: f64,
}

fn one_plane() -> u32 {
    1
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WeldRule {
    pub throat: f64,
    pub strength: f64,
    #[serde(default)]
    pub criterion: WeldCriterion,
    /// The limit of the stress normal to the throat on its own (EN 1993-1-8 4.5.3.2(6)).
    #[serde(default)]
    pub perpendicular: Option<f64>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum WeldKind {
    #[default]
    Fillet,
    /// Full penetration: the plates are one piece there.
    Butt,
    /// The edge only touches.
    None,
}

/// What joins the edge of one part to another, when it is not the default fillet on both sides.
/// A part is named by a member or a plate.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WeldOverride {
    pub part: String,
    pub to: String,
    #[serde(default)]
    pub kind: WeldKind,
    #[serde(default)]
    pub throat: Option<f64>,
    #[serde(default)]
    pub sides: Option<WeldSides>,
}

/// The end forces of each member at the node in one combination, as the frame analysis gives
/// them: N, Vy, Vz, Mx, My, Mz in the member's axes.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CaseInput {
    pub id: String,
    pub forces: Vec<MemberForces>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MemberForces {
    pub member: String,
    pub forces: [f64; 6],
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlateGeometry {
    pub id: String,
    /// The member it is a wall of, or itself.
    pub part: String,
    pub origin: [f64; 3],
    pub u: [f64; 3],
    pub v: [f64; 3],
    pub outline: Vec<[f64; 2]>,
    pub openings: Vec<Vec<[f64; 2]>>,
    pub thickness: f64,
    /// For a wall of a member, how far to draw it past its first and last edge across (v = 0
    /// and v = its width) to close the outside of a square corner with the wall it meets there.
    pub reach: [f64; 2],
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BoltGeometry {
    pub id: String,
    pub head: [f64; 3],
    pub end: [f64; 3],
    pub diameter: f64,
    pub head_diameter: f64,
    pub plates: Vec<String>,
    pub anchored: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WeldGeometry {
    pub id: String,
    pub plate: String,
    pub to: String,
    pub throat: f64,
    pub sides: WeldSides,
    pub from: [f64; 3],
    pub until: [f64; 3],
}

/// A seam welded in full penetration between two parts: the edge of `plate` where it meets `to`.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ButtGeometry {
    pub id: String,
    pub plate: String,
    pub to: String,
    pub from: [f64; 3],
    pub until: [f64; 3],
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EndGeometry {
    pub member: String,
    pub point: [f64; 3],
    pub axes: [[f64; 3]; 3],
    pub supported: bool,
}

/// The connection as assembled, for drawing it before it is analysed.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct JointGeometry {
    pub plates: Vec<PlateGeometry>,
    pub bolts: Vec<BoltGeometry>,
    pub welds: Vec<WeldGeometry>,
    pub butts: Vec<ButtGeometry>,
    pub ends: Vec<EndGeometry>,
    /// The plates made one piece where they meet: the walls of a member, two lengths of one
    /// member, and the seams welded in full.
    pub joined: Vec<[String; 2]>,
    /// The concrete block under the base plate, when it is meshed.
    pub block: Option<BlockGeometry>,
    /// The root fillets of the rolled members, where both walls they join are laid.
    pub fillets: Vec<FilletGeometry>,
}

/// A root fillet along a member: its corner line from `from` to `until`, where the faces of the two
/// walls meet, those faces' directions away from it, and its radius.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FilletGeometry {
    pub member: String,
    pub from: [f64; 3],
    pub until: [f64; 3],
    pub faces: [[f64; 3]; 2],
    pub radius: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Check {
    pub part: String,
    pub kind: CheckKind,
    pub demand: f64,
    pub capacity: f64,
    pub ratio: f64,
    /// Whether the check is a limit. The stress of a weld is not: it stays at the strength once
    /// the weld yields, and its plastic strain is what is then limited, as in a plate.
    pub decides: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum CheckKind {
    PlateStrain,
    WeldStress,
    WeldStrain,
    /// The stress normal to a weld's throat on its own (EN 1993-1-8 4.5.3.2(6)).
    WeldNormal,
    BoltTension,
    BoltShear,
    BoltTensionWithShear,
    Bearing,
    /// The bearing force of a bolt against the plate tearing out ahead of it, to its free edge or
    /// the next hole.
    BoltTearOut,
    /// The compressive strain of the concrete block under a base plate.
    ConcreteCrushing,
    /// The shear of a slip-critical bolt against what holds the plates from slipping.
    Slip,
    /// The concrete round the anchors (ACI 318-25, 17.6 to 17.8).
    AnchorBreakout,
    AnchorPullout,
    AnchorSideBlowout,
    AnchorShearBreakout,
    AnchorPryout,
    AnchorInteraction,
    AnchorFriction,
    /// Detailing rules: reported apart, they never make the joint's utilization.
    BoltSpacing,
    BoltEdge,
    BoltEdgeMax,
    BoltSpacingMax,
    WeldSizeMin,
    WeldSizeMax,
    /// A hole clear of the root fillet of a rolled member it goes through.
    BoltRoot,
}

impl CheckKind {
    /// Whether the check is a rule of detailing rather than of strength.
    pub fn is_detailing(self) -> bool {
        matches!(self, Self::BoltSpacing | Self::BoltEdge | Self::BoltEdgeMax | Self::BoltSpacingMax | Self::WeldSizeMin | Self::WeldSizeMax | Self::BoltRoot)
    }
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct JointCaseResult {
    pub id: String,
    pub analysis: ConnectionResult,
    pub checks: Vec<Check>,
    /// Largest ratio of the checks that decide, or the loads over what the connection carried
    /// when it did not carry them all.
    pub utilization: f64,
    pub passes: bool,
    /// Whether every rule of detailing holds; apart from `passes`, which is about strength.
    pub detailing_passes: bool,
    /// The multiple of the combination's forces at which the first check that decides reaches
    /// its limit, or the joint stops carrying them; when it was asked for.
    pub limit: Option<Limit>,
    /// Force and moment the bearing member's support gives beyond that member's own end forces,
    /// in the axes of its end: what the forces given leave out of balance at the node. Zero
    /// when no member bears. The moment a stub with its rotations held takes at its far end,
    /// beyond the one given for it, is the member's own and is not counted.
    pub unbalanced_force: [f64; 3],
    pub unbalanced_moment: [f64; 3],
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct JointResult {
    pub geometry: JointGeometry,
    pub cases: Vec<JointCaseResult>,
}

struct Assembly {
    connection: ConnectionInput,
    geometry: JointGeometry,
    /// For each member: direction out of the joint and distance from the node to its cut end.
    members: Vec<([f64; 3], f64)>,
}

const FACE_GAP: f64 = 2e-3;

/// The two ends of the line along which an edge touches a plate.
type Span = ([f64; 3], [f64; 3]);

fn add(a: &[f64; 3], b: &[f64; 3], s: f64) -> [f64; 3] {
    [a[0] + s * b[0], a[1] + s * b[1], a[2] + s * b[2]]
}

fn sub(a: &[f64; 3], b: &[f64; 3]) -> [f64; 3] {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

/// The part of a polygon where `value` is not negative.
fn clip(polygon: &[[f64; 2]], value: impl Fn(&[f64; 2]) -> f64) -> Vec<[f64; 2]> {
    let mut out = Vec::with_capacity(polygon.len() + 2);
    for i in 0..polygon.len() {
        let (a, b) = (polygon[i], polygon[(i + 1) % polygon.len()]);
        let (fa, fb) = (value(&a), value(&b));
        if fa >= 0.0 {
            out.push(a);
        }
        if (fa >= 0.0) != (fb >= 0.0) {
            let t = fa / (fa - fb);
            out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
        }
    }
    out
}

fn inside(p: [f64; 2], outline: &[[f64; 2]]) -> bool {
    let mut within = false;
    for i in 0..outline.len() {
        let (a, b) = (outline[i], outline[(i + 1) % outline.len()]);
        if (a[1] > p[1]) != (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0] {
            within = !within;
        }
    }
    within
}

fn out_of(member: &MemberInput) -> [f64; 3] {
    match member.end {
        MemberEnd::Start => member.axes[0],
        MemberEnd::End => member.axes[0].map(|c| -c),
    }
}

impl JointInput {
    fn validate(&self) -> Result<(), String> {
        let mut ids = std::collections::BTreeSet::new();
        for id in self.members.iter().map(|m| &m.id).chain(self.plates.iter().map(|p| &p.id)) {
            if id.contains('/') || id.contains('>') {
                return Err(format!("The id \"{id}\" may not contain '/' or '>'"));
            }
            if !ids.insert(id) {
                return Err(format!("Two parts share the id \"{id}\""));
            }
        }
        if self.members.is_empty() {
            return Err("A joint needs at least one member".into());
        }
        if !(0.25..=4.0).contains(&self.options.mesh_factor) {
            return Err("The mesh factor must be between 0.25 and 4".into());
        }
        match &self.bearing {
            Some(bearing) if !self.members.iter().any(|m| &m.id == bearing) => return Err(format!("The bearing member \"{bearing}\" does not exist")),
            None if self.foundation.is_none() && !self.bolts.iter().any(|b| b.anchored.is_some()) => return Err("A joint needs a bearing member, a foundation or anchors to hold it".into()),
            _ => {}
        }
        if self.limit_up_to.is_some_and(|up_to| !(up_to > 1.0) || !(up_to <= 10.0)) {
            return Err("The limit is looked for up to a multiple of the forces above one and no more than ten".into());
        }
        if !(self.plate_factor > 0.0) || !self.plate_factor.is_finite() {
            return Err("The plate factor must be positive".into());
        }
        if !(self.welds.throat > 0.0 && self.welds.strength > 0.0) {
            return Err("The welds need a positive throat and strength".into());
        }
        for steel in &self.steels {
            if !(steel.ultimate >= steel.yield_stress && steel.yield_stress > 0.0) || !steel.ultimate.is_finite() {
                return Err(format!("Steel \"{}\" needs a positive yield stress and an ultimate stress no smaller", steel.id));
            }
        }
        let steel = |id: &String, of: &str| if self.steels.iter().any(|s| &s.id == id) { Ok(()) } else { Err(format!("{of} names the steel \"{id}\", which does not exist")) };
        for member in &self.members {
            member.section.validate().map_err(|e| format!("Member \"{}\": {e}", member.id))?;
            if !(member.root_radius >= 0.0) || !member.root_radius.is_finite() || !member.section.takes_fillet(member.root_radius) {
                return Err(format!("Member \"{}\": a root radius of {} mm does not fit its section", member.id, member.root_radius * 1e3));
            }
            for other in &member.fit {
                if other == &member.id || !self.members.iter().any(|m| &m.id == other) {
                    return Err(format!("Member \"{}\" is cut to fit \"{other}\", which is not another member", member.id));
                }
            }
            if let Some(shapes) = &member.shapes {
                let far = member.offset + member.length;
                let reach = |o: &Vec<[f64; 2]>| o.iter().map(|p| p[0]).fold(f64::NEG_INFINITY, f64::max);
                if shapes.len() != member.section.walls().len() || shapes.iter().any(|w| w.outline.len() < 3 || w.outline.iter().chain(w.openings.iter().flatten()).any(|p| !p[0].is_finite() || !p[1].is_finite()) || (reach(&w.outline) - far).abs() > 1e-6) {
                    return Err(format!("Member \"{}\" needs an outline for each of its {} walls, every one reaching its far end at {far}", member.id, member.section.walls().len()));
                }
            }
            for cope in &member.copes {
                if !(cope.length > 0.0 && cope.depth > 0.0) || !cope.length.is_finite() || !cope.depth.is_finite() || cope.length >= member.length {
                    return Err(format!("Member \"{}\" needs copes of positive length and depth, shorter than its stub", member.id));
                }
            }
            steel(&member.steel, &format!("Member \"{}\"", member.id))?;
            for i in 0..3 {
                for j in 0..3 {
                    if (dot(&member.axes[i], &member.axes[j]) - if i == j { 1.0 } else { 0.0 }).abs() > 1e-6 {
                        return Err(format!("Member \"{}\": its axes must be perpendicular unit vectors", member.id));
                    }
                }
            }
            if !(member.length > 0.0) || !(member.offset + member.length > 0.0) || !member.length.is_finite() || !member.offset.is_finite() || member.node.iter().any(|v| !v.is_finite()) {
                return Err(format!("Member \"{}\" needs a positive length that takes it out past the node and a finite node", member.id));
            }
            if let Some([_, normal]) = member.cut {
                if !(dot(&normal, &out_of(member)) > 0.1) {
                    return Err(format!("Member \"{}\": its cut must face along the member, away from the joint", member.id));
                }
            }
        }
        for plate in &self.plates {
            steel(&plate.steel, &format!("Plate \"{}\"", plate.id))?;
        }
        for bolt in &self.bolts {
            if !(bolt.tension_capacity > 0.0 && bolt.shear_capacity > 0.0 && bolt.bearing_factor > 0.0) {
                return Err(format!("Bolt \"{}\" needs positive capacities", bolt.id));
            }
        }
        for case in &self.cases {
            for forces in &case.forces {
                if !self.members.iter().any(|m| m.id == forces.member) {
                    return Err(format!("Case \"{}\" names the member \"{}\", which does not exist", case.id, forces.member));
                }
                if forces.forces.iter().any(|v| !v.is_finite()) {
                    return Err(format!("Case \"{}\" has a force that is not finite", case.id));
                }
            }
        }
        for o in &self.weld_overrides {
            let known = |name: &str| ids.iter().any(|id| id.as_str() == part_of(name));
            if !known(&o.part) || !known(&o.to) {
                return Err(format!("A weld between \"{}\" and \"{}\" names a part that does not exist", o.part, o.to));
            }
        }
        Ok(())
    }
}

/// Elements across each wall of a member, at the least. The plastic strain of the weld at the end
/// of a wall is read at its edge nodes, and with fewer of them it comes out too large: a flange
/// four elements wide gave more than twice the strain of one meshed finely.
const ACROSS_A_WALL: f64 = 6.0;

fn member_plates(member: &MemberInput, members: &[MemberInput], mesh_factor: f64) -> Result<Vec<PlateInput>, String> {
    let out = out_of(member);
    let depth = member.section.depth();
    let far = member.offset + member.length;
    let (point, normal) = match member.cut {
        Some([point, normal]) => (point, unit(&normal)),
        None => (add(&member.node, &out, member.offset), out),
    };
    let back = match member.cut {
        Some(_) => member.offset - 3.0 * depth,
        None => member.offset,
    };
    let shaped = !member.fit.is_empty() || !member.copes.is_empty();
    let hulls: Vec<Vec<([f64; 3], [f64; 3])>> = member.fit.iter().filter_map(|id| members.iter().find(|m| &m.id == id)).map(hull_faces).collect();
    let walls = member.section.walls();
    let top = walls.iter().map(|w| (w.start[1] + 0.5 * w.thickness).max(w.start[1] + w.width * w.across[1] + 0.5 * w.thickness)).fold(f64::NEG_INFINITY, f64::max);
    let bottom = walls.iter().map(|w| (w.start[1] - 0.5 * w.thickness).min(w.start[1] + w.width * w.across[1] - 0.5 * w.thickness)).fold(f64::INFINITY, f64::min);
    let fillets = member.section.root_fillets(member.root_radius);
    let mut plates = Vec::new();
    for (index, wall) in walls.into_iter().enumerate() {
        let strips: Vec<FilletStrip> = fillets.iter().flat_map(|f| f.strips).filter(|s| s.wall == index).collect();
        let across = add(&[member.axes[1][0] * wall.across[0], member.axes[1][1] * wall.across[0], member.axes[1][2] * wall.across[0]], &member.axes[2], wall.across[1]);
        let start = add(&add(&member.node, &member.axes[1], wall.start[0]), &member.axes[2], wall.start[1]);
        let origin = add(&start, &out, back);
        let rectangle = [[0.0, 0.0], [far - back, 0.0], [far - back, wall.width], [0.0, wall.width]];
        let value = |p: &[f64; 2]| dot(&sub(&add(&add(&origin, &out, p[0]), &across, p[1]), &point), &normal);
        if let Some(shape) = member.shapes.as_ref().and_then(|s| s.get(index)) {
            let origin = start;
            let size = member.mesh_size.unwrap_or_else(|| mesh_factor * (0.125 * depth).min(wall.width / ACROSS_A_WALL).clamp(0.008, 0.05));
            let thicker = strips_along(&shape.outline, &strips);
            plates.push(PlateInput { id: format!("{}/{}", member.id, wall.name), origin, u: out, v: across, outline: shape.outline.clone(), openings: shape.openings.clone(), thickness: wall.thickness, steel: member.steel.clone(), mesh_size: Some(size), thicker });
            continue;
        }
        let outline = if shaped {
            let bounds = start_bounds(member, &wall, &origin, &out, &across, back, &point, &normal, &hulls, top, bottom);
            shaped_outline(&bounds, far - back, wall.width)
        } else if member.cut.is_some() {
            clip(&rectangle, value)
        } else {
            rectangle.to_vec()
        };
        if outline.len() < 3 {
            return Err(format!("Member \"{}\": its cut leaves nothing of the {}", member.id, wall.name));
        }
        let size = member.mesh_size.unwrap_or_else(|| mesh_factor * (0.125 * depth).min(wall.width / ACROSS_A_WALL).clamp(0.008, 0.05));
        let thicker = strips_along(&outline, &strips);
        plates.push(PlateInput { id: format!("{}/{}", member.id, wall.name), origin, u: out, v: across, outline, openings: Vec::new(), thickness: wall.thickness, steel: member.steel.clone(), mesh_size: Some(size), thicker });
    }
    Ok(plates)
}

/// The root fillets of a member as laid: each along the stretch where the walls it joins both reach
/// its corner line, cut, coped or fitted as they are.
fn fillets_of(member: &MemberInput, walls: &[PlateInput]) -> Vec<FilletGeometry> {
    let out = out_of(member);
    let names: Vec<&str> = member.section.walls().iter().map(|w| w.name).collect();
    let in_section = |p: [f64; 2]| add(&add(&member.node, &member.axes[1], p[0]), &member.axes[2], p[1]);
    member
        .section
        .root_fillets(member.root_radius)
        .iter()
        .filter_map(|f| {
            let reach = f.strips.iter().map(|strip| {
                let plate = walls.iter().find(|p| p.id == format!("{}/{}", member.id, names[strip.wall]))?;
                let (lo, hi) = span_at(&plate.outline, strip.line)?;
                let base = dot(&sub(&plate.origin, &member.node), &out);
                Some((base + lo, base + hi))
            });
            let (lo, hi) = reach.fold(Some((f64::NEG_INFINITY, f64::INFINITY)), |acc, r| acc.zip(r).map(|((a, b), (c, d))| (a.max(c), b.min(d))))?;
            if hi - lo < 1e-6 {
                return None;
            }
            let corner = in_section(f.corner);
            let face = |d: [f64; 2]| add(&[member.axes[1][0] * d[0], member.axes[1][1] * d[0], member.axes[1][2] * d[0]], &member.axes[2], d[1]);
            Some(FilletGeometry { member: member.id.clone(), from: add(&corner, &out, lo), until: add(&corner, &out, hi), faces: [face(f.faces[0]), face(f.faces[1])], radius: f.radius })
        })
        .collect()
}

/// Where along u the line across a plate at `v` lies within its outline, from its first entry to
/// its last exit.
fn span_at(outline: &[[f64; 2]], v: f64) -> Option<(f64, f64)> {
    let mut at: Vec<f64> = Vec::new();
    for k in 0..outline.len() {
        let (a, b) = (outline[k], outline[(k + 1) % outline.len()]);
        if (a[1] > v) != (b[1] > v) {
            at.push(a[0] + (v - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
        }
    }
    let lo = at.iter().copied().fold(f64::INFINITY, f64::min);
    let hi = at.iter().copied().fold(f64::NEG_INFINITY, f64::max);
    (hi > lo).then_some((lo, hi))
}

/// The strips of a wall along the whole of its outline, each on the line where the other wall's
/// face meets it and reaching away from that face.
fn strips_along(outline: &[[f64; 2]], strips: &[FilletStrip]) -> Vec<Strip> {
    let (lo, hi) = outline.iter().fold((f64::INFINITY, f64::NEG_INFINITY), |(lo, hi), p| (lo.min(p[0]), hi.max(p[0])));
    strips
        .iter()
        .map(|s| {
            let up = s.from >= s.line - 1e-12;
            let (from, to) = if up { ([lo, s.line], [hi, s.line]) } else { ([hi, s.line], [lo, s.line]) };
            Strip { from, to, width: s.to - s.from, extra: s.extra }
        })
        .collect()
}

/// The faces of the prism through the mid-lines of a member's walls, each a point and its
/// outward normal: the convex hull of the mid-lines in the section, along the member's axis.
fn hull_faces(member: &MemberInput) -> Vec<([f64; 3], [f64; 3])> {
    let mut points: Vec<[f64; 2]> = Vec::new();
    for w in member.section.walls() {
        points.push(w.start);
        points.push([w.start[0] + w.width * w.across[0], w.start[1] + w.width * w.across[1]]);
    }
    points.sort_by(|a, b| a[0].total_cmp(&b[0]).then(a[1].total_cmp(&b[1])));
    points.dedup_by(|a, b| (a[0] - b[0]).abs() < 1e-12 && (a[1] - b[1]).abs() < 1e-12);
    let turn = |o: &[f64; 2], a: &[f64; 2], b: &[f64; 2]| (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    let mut hull: Vec<[f64; 2]> = Vec::new();
    for pass in 0..2 {
        let start = hull.len();
        let iter: Box<dyn Iterator<Item = &[f64; 2]>> = if pass == 0 { Box::new(points.iter()) } else { Box::new(points.iter().rev()) };
        for p in iter {
            while hull.len() >= start + 2 && turn(&hull[hull.len() - 2], &hull[hull.len() - 1], p) <= 1e-15 {
                hull.pop();
            }
            hull.push(*p);
        }
        hull.pop();
    }
    let at = |p: &[f64; 2]| add(&add(&member.node, &member.axes[1], p[0]), &member.axes[2], p[1]);
    (0..hull.len())
        .map(|i| {
            let (a, b) = (hull[i], hull[(i + 1) % hull.len()]);
            let outward = [b[1] - a[1], a[0] - b[0]];
            let normal = unit(&add(&[member.axes[1][0] * outward[0], member.axes[1][1] * outward[0], member.axes[1][2] * outward[0]], &member.axes[2], outward[1]));
            (at(&a), normal)
        })
        .collect()
}

/// Where a wall begins along the member, as a function of the distance across it: pieces
/// `(from, to, s(v))`, linear in between, the largest of the bounds that apply there.
type Bound<'a> = Box<dyn Fn(f64) -> f64 + 'a>;

#[allow(clippy::too_many_arguments)]
fn start_bounds<'a>(member: &'a MemberInput, wall: &super::section::Wall, origin: &[f64; 3], out: &[f64; 3], across: &[f64; 3], back: f64, point: &[f64; 3], normal: &[f64; 3], hulls: &[Vec<([f64; 3], [f64; 3])>], top: f64, bottom: f64) -> (Vec<Bound<'a>>, Vec<f64>) {
    let floor = member.offset - back;
    let mut bounds: Vec<Bound<'a>> = vec![Box::new(move |_| floor)];
    let mut breaks = Vec::new();
    if member.cut.is_some() {
        let (along, sideways, base) = (dot(out, normal), dot(across, normal), dot(&sub(origin, point), normal));
        if along > 1e-12 {
            bounds.push(Box::new(move |v| -(base + sideways * v) / along));
        }
    }
    for hull in hulls {
        let planes: Vec<(f64, f64, f64)> = hull.iter().map(|(p, n)| (dot(out, n), dot(across, n), dot(&sub(origin, p), n))).collect();
        for i in 0..planes.len() {
            for j in i + 1..planes.len() {
                let ((a1, b1, c1), (a2, b2, c2)) = (planes[i], planes[j]);
                let det = a1 * b2 - a2 * b1;
                if det.abs() > 1e-14 {
                    breaks.push((c2 * a1 - c1 * a2) / det);
                }
            }
        }
        bounds.push(Box::new(move |v| {
            let (mut low, mut high) = (f64::NEG_INFINITY, f64::INFINITY);
            for &(a, b, c) in &planes {
                let rest = c + b * v;
                if a.abs() < 1e-14 {
                    if rest > 1e-12 {
                        return floor;
                    }
                } else if a > 0.0 {
                    high = high.min(-rest / a);
                } else {
                    low = low.max(-rest / a);
                }
            }
            if low <= high { high } else { floor }
        }));
    }
    for cope in &member.copes {
        let (z0, dz) = (wall.start[1], wall.across[1]);
        let z = move |v: f64| z0 + v * dz;
        let (edge, side) = match cope.side {
            CopeSide::Top => (top - cope.depth, 1.0),
            CopeSide::Bottom => (bottom + cope.depth, -1.0),
        };
        let reach = member.offset - back + cope.length;
        let thickness = wall.thickness;
        let flat = wall.across[1].abs() < 1e-12;
        if !flat {
            breaks.push((edge - wall.start[1]) / wall.across[1]);
        }
        bounds.push(Box::new(move |v| {
            let inside = if flat { side * (z(v) + side * 0.5 * thickness - edge) > 0.0 && side * (z(v) - side * 0.5 * thickness - edge) >= -1e-12 } else { side * (z(v) - edge) > 1e-12 };
            if inside { reach } else { f64::NEG_INFINITY }
        }));
    }
    (bounds, breaks)
}

/// The outline of a wall that begins at the largest of `bounds` across it and runs to `length`.
fn shaped_outline((bounds, breaks): &(Vec<Bound<'_>>, Vec<f64>), length: f64, width: f64) -> Vec<[f64; 2]> {
    let start = |v: f64| bounds.iter().map(|b| b(v)).fold(f64::NEG_INFINITY, f64::max);
    let step = 1e-9 * width.max(1e-6);
    let mut at: Vec<f64> = vec![0.0, width];
    for &b in breaks {
        if b > step && b < width - step {
            at.extend([b - step, b, b + step]);
        }
    }
    at.sort_by(f64::total_cmp);
    at.dedup_by(|a, b| (*a - *b).abs() < 0.1 * step);
    let mut edge: Vec<[f64; 2]> = at.iter().map(|&v| [start(v), v]).collect();
    if edge.iter().any(|p| p[0] >= length - 1e-9) {
        return Vec::new();
    }
    let mut outline = vec![[edge[0][0], 0.0], [length, 0.0], [length, width]];
    edge.reverse();
    outline.extend(edge);
    outline.pop();
    let mut simple: Vec<[f64; 2]> = Vec::with_capacity(outline.len());
    for p in outline {
        if simple.last().is_some_and(|q: &[f64; 2]| (q[0] - p[0]).abs() < 1e-12 && (q[1] - p[1]).abs() < 1e-12) {
            continue;
        }
        simple.push(p);
    }
    let mut k = 0;
    while simple.len() > 3 && k < simple.len() {
        let n = simple.len();
        let (a, b, c) = (simple[(k + n - 1) % n], simple[k], simple[(k + 1) % n]);
        let cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
        if cross.abs() < 1e-14 {
            simple.remove(k);
        } else {
            k += 1;
        }
    }
    simple
}

/// Whether a name in a weld rule is this plate's: the plate itself, or the member it is a wall of.
fn names(name: &str, plate: &str) -> bool {
    name == plate || name == part_of(plate)
}

/// The rule for the seam between two plates: the one that names the most of them by plate
/// rather than by member, so a wall can be told apart from the rest of its member.
fn rule_between<'a>(rules: &'a [WeldOverride], a: &str, b: &str) -> Option<&'a WeldOverride> {
    let exact = |o: &WeldOverride| [a, b].iter().filter(|id| o.part == **id || o.to == **id).count();
    rules.iter().filter(|o| (names(&o.part, a) && names(&o.to, b)) || (names(&o.part, b) && names(&o.to, a))).max_by_key(|o| exact(o))
}

/// The stretches of a plate's outline that the nodes given lie along: for each side of the
/// outline with two of them or more, the two furthest apart.
fn lapped_edges(plate: &PlateInput, nodes: &[[f64; 3]]) -> Vec<([f64; 3], [f64; 3])> {
    let local = |p: &[f64; 3]| { let r = sub(p, &plate.origin); [dot(&r, &plate.u), dot(&r, &plate.v)] };
    let tolerance = 1e-6 + 1e-3 * plate.thickness;
    let mut out = Vec::new();
    for k in 0..plate.outline.len() {
        let (p, q) = (plate.outline[k], plate.outline[(k + 1) % plate.outline.len()]);
        let d = [q[0] - p[0], q[1] - p[1]];
        let length = (d[0] * d[0] + d[1] * d[1]).sqrt();
        if !(length > 0.0) {
            continue;
        }
        let mut span: Option<(f64, [f64; 3], f64, [f64; 3])> = None;
        for node in nodes {
            let x = local(node);
            let r = [x[0] - p[0], x[1] - p[1]];
            let along = (r[0] * d[0] + r[1] * d[1]) / length;
            let off = (r[0] * d[1] - r[1] * d[0]).abs() / length;
            if off > tolerance || along < -tolerance || along > length + tolerance {
                continue;
            }
            span = Some(match span {
                None => (along, *node, along, *node),
                Some((low, first, high, last)) => (low.min(along), if along < low { *node } else { first }, high.max(along), if along > high { *node } else { last }),
            });
        }
        if let Some((low, first, high, last)) = span {
            if high - low > tolerance {
                out.push((first, last));
            }
        }
    }
    out
}

/// The length of seam a weld's stress is averaged over, as the usual method's weld elements
/// follow the mesh of the edge welded: a twelfth of the widest wall of a member, or a twentieth
/// of the longer side of a plate, from 8 to 50 mm.
fn weld_segment(plates: &[PlateInput], welded: &PlateInput) -> f64 {
    let extent = |p: &PlateInput, k: usize| {
        let (low, high) = p.outline.iter().fold((f64::INFINITY, f64::NEG_INFINITY), |(l, h), q| (l.min(q[k]), h.max(q[k])));
        if high > low { high - low } else { 0.0 }
    };
    let part = part_of(&welded.id);
    let size = if part == welded.id {
        extent(welded, 0).max(extent(welded, 1)) / 20.0
    } else {
        plates.iter().filter(|p| part_of(&p.id) == part).map(|p| extent(p, 1)).fold(0.0, f64::max) / 12.0
    };
    size.clamp(0.008, 0.050)
}

fn part_of(plate: &str) -> &str {
    plate.split('/').next().unwrap_or(plate)
}

/// The plates a bolt clamps: those its axis crosses inside their outline, stacked face to face
/// around the point given.
fn grip(bolt: &PartBolt, plates: &[PlateInput]) -> Result<Vec<usize>, String> {
    let axis = unit(&bolt.direction);
    let mut crossed: Vec<(f64, usize)> = Vec::new();
    for (index, plate) in plates.iter().enumerate() {
        let normal = cross(&plate.u, &plate.v);
        let across = dot(&axis, &normal);
        if across.abs() < 0.5 {
            continue;
        }
        let station = dot(&sub(&plate.origin, &bolt.position), &normal) / across;
        let relative = sub(&add(&bolt.position, &axis, station), &plate.origin);
        let at = [dot(&relative, &plate.u), dot(&relative, &plate.v)];
        if inside(at, &plate.outline) && !plate.openings.iter().any(|o| inside(at, o)) {
            crossed.push((station, index));
        }
    }
    crossed.sort_by(|a, b| a.0.total_cmp(&b.0));
    let Some(seed) = (0..crossed.len()).min_by(|&a, &b| crossed[a].0.abs().total_cmp(&crossed[b].0.abs())) else {
        return Err(format!("Bolt \"{}\" crosses no plate", bolt.id));
    };
    let touch = |a: usize, b: usize| (crossed[b].0 - crossed[a].0) - 0.5 * (plates[crossed[a].1].thickness + plates[crossed[b].1].thickness) <= FACE_GAP;
    let (mut first, mut last) = (seed, seed);
    while first > 0 && touch(first - 1, first) {
        first -= 1;
    }
    while last + 1 < crossed.len() && touch(last, last + 1) {
        last += 1;
    }
    if last == first && bolt.anchored.is_none() {
        return Err(format!("Bolt \"{}\" clamps a single plate", bolt.id));
    }
    Ok(crossed[first..=last].iter().map(|&(_, index)| index).collect())
}

/// The joint with the facets of each tube a plate is slotted into turned so that an edge lies in
/// the plate's plane: a slot through the middle of a facet would leave of it two strips thinner
/// than the tube wall, which yield long before the tube does.
fn tubes_turned(input: &JointInput) -> JointInput {
    let mut out = input.clone();
    for member in &mut out.members {
        let SectionInput::Pipe { d, t, turn } = member.section else { continue };
        if member.shapes.as_ref().is_some_and(|s| !s.is_empty()) {
            continue;
        }
        let r = 0.5 * (d - t);
        let [x, y, z] = member.axes;
        let slotted = input.plates.iter().find(|p| {
            let n = cross(&p.u, &p.v);
            if dot(&n, &x).abs() > 1e-3 {
                return false;
            }
            let reach = member.offset.abs() + member.length;
            dot(&std::array::from_fn::<f64, 3, _>(|k| member.node[k] - p.origin[k]), &n).abs() < r
                && (0..=20).any(|i| {
                    let s = reach * (i as f64 / 10.0 - 1.0);
                    let at: [f64; 3] = std::array::from_fn(|k| member.node[k] + s * x[k] - p.origin[k]);
                    inside([dot(&at, &p.u), dot(&at, &p.v)], &p.outline)
                })
        });
        if let Some(p) = slotted {
            let along = cross(&cross(&p.u, &p.v), &x);
            let phi = dot(&along, &z).atan2(dot(&along, &y));
            let step = 2.0 * std::f64::consts::PI / PIPE_FACETS as f64;
            let wanted = (-phi / step).rem_euclid(1.0);
            if (wanted - turn).abs() > 1e-9 {
                member.section = SectionInput::Pipe { d, t, turn: wanted };
            }
        }
    }
    out
}

fn assemble(input: &JointInput) -> Result<Assembly, String> {
    input.validate()?;
    let turned = tubes_turned(input);
    let input = &turned;
    let mut plates: Vec<PlateInput> = Vec::new();
    let mut members = Vec::with_capacity(input.members.len());
    let mut ends = Vec::with_capacity(input.members.len());
    let mut end_geometry = Vec::new();
    let mut fillet_geometry = Vec::new();
    let mut reaches: std::collections::BTreeMap<String, [f64; 2]> = std::collections::BTreeMap::new();
    for member in &input.members {
        let walls = member_plates(member, &input.members, input.options.mesh_factor)?;
        fillet_geometry.extend(fillets_of(member, &walls));
        for (wall, reach) in member.section.walls().iter().zip(member.section.corner_reach()) {
            reaches.insert(format!("{}/{}", member.id, wall.name), reach);
        }
        let out = out_of(member);
        let far = member.offset + member.length;
        let axes = [out, member.axes[1], cross(&out, &member.axes[1])];
        let point = add(&member.node, &out, far);
        let supported = input.bearing.as_ref() == Some(&member.id);
        ends.push(EndInput { id: member.id.clone(), plates: walls.iter().map(|p| p.id.clone()).collect(), point, axes, supported, held: member.holds().contains(&true).then(|| member.holds()) });
        end_geometry.push(EndGeometry { member: member.id.clone(), point, axes, supported });
        members.push((out, far));
        plates.extend(walls);
    }
    for part in &input.plates {
        plates.push(PlateInput { id: part.id.clone(), origin: part.origin, u: part.u, v: part.v, outline: part.outline.clone(), openings: part.openings.clone(), thickness: part.thickness, steel: part.steel.clone(), mesh_size: part.mesh_size, thicker: Vec::new() });
    }
    let steels: Vec<SteelInput> = input.steels.iter().map(|s| SteelInput { id: s.id.clone(), e: s.e, nu: s.nu, yield_stress: s.yield_stress * input.plate_factor, hardening: 1e-3 }).collect();
    let ultimate = |plate: &PlateInput| input.steels.iter().find(|s| s.id == plate.steel).map_or(0.0, |s| s.ultimate);

    let mut bolts = Vec::with_capacity(input.bolts.len());
    let mut bolt_geometry = Vec::with_capacity(input.bolts.len());
    for bolt in &input.bolts {
        let clamped = grip(bolt, &plates)?;
        let axis = unit(&bolt.direction);
        let station = |index: usize| dot(&sub(&plates[index].origin, &bolt.position), &cross(&plates[index].u, &plates[index].v)) / dot(&axis, &cross(&plates[index].u, &plates[index].v));
        let (first, last) = (clamped[0], clamped[clamped.len() - 1]);
        let head = add(&bolt.position, &axis, station(first) - 0.5 * plates[first].thickness);
        let end = add(&bolt.position, &axis, station(last) + 0.5 * plates[last].thickness + bolt.anchored.unwrap_or(0.0));
        bolt_geometry.push(BoltGeometry { id: bolt.id.clone(), head, end, diameter: bolt.diameter, head_diameter: bolt.head_diameter, plates: clamped.iter().map(|&i| plates[i].id.clone()).collect(), anchored: bolt.anchored.is_some() });
        bolts.push(BoltInput {
            id: bolt.id.clone(),
            position: bolt.position,
            direction: bolt.direction,
            plates: clamped.iter().map(|&i| plates[i].id.clone()).collect(),
            diameter: bolt.diameter,
            hole_diameter: bolt.hole_diameter,
            tensile_area: bolt.tensile_area,
            head_diameter: bolt.head_diameter,
            e: 210e6,
            yield_stress: bolt.yield_stress,
            preload: bolt.preload,
            bearing_capacity: clamped.iter().map(|&i| bolt.bearing_factor * bolt.diameter * plates[i].thickness * ultimate(&plates[i])).collect(),
            bearing_stiffness: clamped.iter().map(|&i| 24.0 * 1.25 * (1.5 * plates[i].thickness / 0.016).min(2.5) * bolt.diameter * ultimate(&plates[i])).collect(),
            anchored: bolt.anchored,
        });
    }

    let mut connection = ConnectionInput { steels, plates, joints: Vec::new(), welds: Vec::new(), bolts, contacts: Vec::new(), foundations: input.foundation.iter().cloned().collect(), ends, loads: Vec::new(), options: input.options.clone() };
    connection.validate()?;
    let (model, meshes) = mesh_plates(&connection)?;

    let count = connection.plates.len();
    let mut found: Vec<Vec<usize>> = vec![vec![0; count]; count];
    let mut span: Vec<Vec<Option<Span>>> = vec![vec![None; count]; count];
    let reach = |i: usize| {
        let mut low = [f64::INFINITY; 3];
        let mut high = [f64::NEG_INFINITY; 3];
        for node in meshes[i].nodes.clone() {
            for a in 0..3 {
                low[a] = low[a].min(model.nodes[node as usize][a]);
                high[a] = high[a].max(model.nodes[node as usize][a]);
            }
        }
        (low, high)
    };
    let boxes: Vec<_> = (0..count).map(reach).collect();
    for slave in 0..count {
        for master in 0..count {
            let margin = connection.plates[master].thickness + connection.plates[slave].thickness;
            if slave == master || (0..3).any(|a| boxes[slave].0[a] > boxes[master].1[a] + margin || boxes[master].0[a] > boxes[slave].1[a] + margin) {
                continue;
            }
            let nodes = touching(&connection, &meshes, &model, slave, master);
            found[slave][master] = nodes.len();
            if nodes.len() >= 2 {
                let positions: Vec<[f64; 3]> = nodes.iter().map(|(n, _, _)| model.nodes[*n as usize]).collect();
                let mut ends = (positions[0], positions[0]);
                let mut longest = 0.0;
                for a in &positions {
                    for b in &positions {
                        let d = sub(a, b);
                        if dot(&d, &d) > longest {
                            longest = dot(&d, &d);
                            ends = (*a, *b);
                        }
                    }
                }
                span[slave][master] = Some(ends);
            }
        }
    }
    let mut weld_geometry = Vec::new();
    let mut butt_geometry = Vec::new();
    for slave in 0..count {
        for master in 0..count {
            let n = found[slave][master];
            if n < 2 || found[master][slave] > n || (found[master][slave] == n && master < slave) {
                continue;
            }
            let (a, b) = (&connection.plates[slave], &connection.plates[master]);
            let (part_a, part_b) = (part_of(&a.id), part_of(&b.id));
            let coplanar = dot(&cross(&a.u, &a.v), &cross(&b.u, &b.v)).abs() > 0.99;
            let rule = rule_between(&input.weld_overrides, &a.id, &b.id);
            let kind = if part_a == part_b || coplanar { WeldKind::Butt } else { rule.map_or(WeldKind::Fillet, |o| o.kind) };
            match kind {
                WeldKind::None => {}
                WeldKind::Butt => {
                    let walls = a.id.contains('/') && b.id.contains('/');
                    if part_a != part_b && !(walls && coplanar) {
                        let (from, until) = span[slave][master].expect("two touching nodes span a line");
                        butt_geometry.push(ButtGeometry { id: format!("{}>{}", a.id, b.id), plate: a.id.clone(), to: b.id.clone(), from, until });
                    }
                    connection.joints.push(RigidJoint { plate: a.id.clone(), to: b.id.clone() });
                }
                WeldKind::Fillet => {
                    let throat = rule.and_then(|o| o.throat).unwrap_or(input.welds.throat);
                    let sides = rule.and_then(|o| o.sides).unwrap_or_default();
                    let id = format!("{}>{}", a.id, b.id);
                    let (from, until) = span[slave][master].expect("two touching nodes span a line");
                    weld_geometry.push(WeldGeometry { id: id.clone(), plate: a.id.clone(), to: b.id.clone(), throat, sides, from, until });
                    connection.welds.push(WeldInput { id, plate: a.id.clone(), to: b.id.clone(), throat, sides, strength: input.welds.strength, criterion: input.welds.criterion, between: None, lap: false, segment: Some(weld_segment(&connection.plates, a)), perpendicular: input.welds.perpendicular });
                }
            }
        }
    }

    for rule in input.weld_overrides.iter().filter(|o| o.kind == WeldKind::Fillet) {
        for slave in 0..count {
            for master in 0..count {
                let (a, b) = (&connection.plates[slave], &connection.plates[master]);
                let named = (names(&rule.part, &a.id) && names(&rule.to, &b.id)) || (names(&rule.to, &a.id) && names(&rule.part, &b.id));
                if slave == master || !named || rule_between(&input.weld_overrides, &a.id, &b.id) != Some(rule) {
                    continue;
                }
                let shared: std::collections::BTreeSet<u32> = connection
                    .joints
                    .iter()
                    .filter_map(|j| if j.plate == a.id { Some(&j.to) } else if j.to == a.id { Some(&j.plate) } else { None })
                    .filter_map(|other| connection.plates.iter().position(|p| &p.id == other))
                    .flat_map(|other| touching(&connection, &meshes, &model, slave, other).into_iter().map(|(n, _, _)| n))
                    .collect();
                let nodes: Vec<[f64; 3]> = lapping(&connection, &meshes, &model, slave, master).iter().filter(|(n, _, _)| !shared.contains(n)).map(|(n, _, _)| model.nodes[*n as usize]).collect();
                let throat = rule.throat.unwrap_or(input.welds.throat);
                for (k, (from, until)) in lapped_edges(a, &nodes).into_iter().enumerate() {
                    let id = format!("{}>{}#{}", a.id, b.id, k + 1);
                    weld_geometry.push(WeldGeometry { id: id.clone(), plate: a.id.clone(), to: b.id.clone(), throat, sides: WeldSides::One, from, until });
                    connection.welds.push(WeldInput { id, plate: a.id.clone(), to: b.id.clone(), throat, sides: WeldSides::One, strength: input.welds.strength, criterion: input.welds.criterion, between: Some([from, until]), lap: true, segment: Some(weld_segment(&connection.plates, a)), perpendicular: input.welds.perpendicular });
                }
            }
        }
    }

    let geometry = JointGeometry {
        plates: connection.plates.iter().map(|p| PlateGeometry { id: p.id.clone(), part: part_of(&p.id).to_string(), origin: p.origin, u: p.u, v: p.v, outline: p.outline.clone(), openings: p.openings.clone(), thickness: p.thickness, reach: reaches.get(&p.id).copied().unwrap_or([0.0; 2]) }).collect(),
        bolts: bolt_geometry,
        welds: weld_geometry,
        butts: butt_geometry,
        ends: end_geometry,
        joined: connection.joints.iter().map(|j| [j.plate.clone(), j.to.clone()]).collect(),
        fillets: fillet_geometry,
        block: connection.foundations.iter().find_map(|f| f.block.as_ref().map(|b| block_geometry(&connection, f, b))),
    };
    Ok(Assembly { connection, geometry, members })
}

/// The force and the moment the rest of a member puts on the cut end of its stub, in global
/// axes, from the member's end forces at the node. `lever` is the distance from the node to the
/// cut. With N positive in tension and the shears and moments as the frame analysis reports them
/// at each end, the rest of the member acts on a stub that starts at the node with
/// (N, −Vy, −Vz) and (−Mx, −My − lever·Vz, −Mz + lever·Vy), and on one that ends at the node
/// with (−N, Vy, Vz) and (Mx, My − lever·Vz, Mz + lever·Vy), in the member's axes.
pub fn end_load(member: &MemberInput, forces: &[f64; 6], lever: f64) -> ([f64; 3], [f64; 3]) {
    let [n, vy, vz, mx, my, mz] = *forces;
    let (force, moment) = match member.end {
        MemberEnd::Start => ([n, -vy, -vz], [-mx, -my - lever * vz, -mz + lever * vy]),
        MemberEnd::End => ([-n, vy, vz], [mx, my - lever * vz, mz + lever * vy]),
    };
    let global = |local: [f64; 3]| -> [f64; 3] { std::array::from_fn(|c| (0..3).map(|a| local[a] * member.axes[a][c]).sum()) };
    (global(force), global(moment))
}

/// The clear distance in `plate` from the edge of the bolt's hole, the way the bolt pushes, to
/// the free edge of the plate, an opening or the next hole; None when nothing free lies ahead,
/// as where the plate goes on into the plate it is welded or joined to.
fn clear_ahead(input: &JointInput, assembly: &Assembly, bolt: &PartBolt, plate_id: &str, push: &[f64; 3]) -> Option<f64> {
    let plates = &assembly.connection.plates;
    let plate = plates.iter().find(|p| p.id == plate_id)?;
    let normal = cross(&plate.u, &plate.v);
    let axis = unit(&bolt.direction);
    let across = dot(&axis, &normal);
    if across.abs() < 1e-9 {
        return None;
    }
    let local = |point: &[f64; 3]| -> [f64; 2] {
        let r = sub(point, &plate.origin);
        [dot(&r, &plate.u), dot(&r, &plate.v)]
    };
    let crossing = |b: &PartBolt| -> [f64; 3] {
        let a = unit(&b.direction);
        let t = dot(&sub(&plate.origin, &b.position), &normal) / dot(&a, &normal);
        add(&b.position, &a, t)
    };
    let centre = local(&crossing(bolt));
    let d = [dot(push, &plate.u), dot(push, &plate.v)];
    let length = (d[0] * d[0] + d[1] * d[1]).sqrt();
    if length < 1e-9 {
        return None;
    }
    let d = [d[0] / length, d[1] / length];
    let ray = |a: [f64; 2], b: [f64; 2]| -> Option<f64> {
        let e = [b[0] - a[0], b[1] - a[1]];
        let det = d[0] * (-e[1]) - d[1] * (-e[0]);
        if det.abs() < 1e-14 {
            return None;
        }
        let r = [a[0] - centre[0], a[1] - centre[1]];
        let s = (r[0] * (-e[1]) - r[1] * (-e[0])) / det;
        let t = (d[0] * r[1] - d[1] * r[0]) / det;
        (s > 1e-9 && (-1e-9..=1.0 + 1e-9).contains(&t)).then_some(s)
    };
    let attached = |a: [f64; 2], b: [f64; 2]| -> bool {
        let middle = [0.5 * (a[0] + b[0]), 0.5 * (a[1] + b[1])];
        let point = add(&add(&plate.origin, &plate.u, middle[0]), &plate.v, middle[1]);
        plates.iter().any(|other| {
            let n = cross(&other.u, &other.v);
            if other.id == plate.id || dot(&n, &normal).abs() > 0.99 {
                return false;
            }
            let height = dot(&sub(&point, &other.origin), &n);
            if height.abs() > 0.5 * other.thickness + 0.5 * plate.thickness + 1e-3 {
                return false;
            }
            let foot = sub(&point, &[n[0] * height, n[1] * height, n[2] * height]);
            let r = sub(&foot, &other.origin);
            let at = [dot(&r, &other.u), dot(&r, &other.v)];
            inside(at, &other.outline) || near_outline(at, &other.outline, 1e-3)
        })
    };
    let mut best: Option<(f64, bool)> = None;
    let mut consider = |s: f64, free: bool| {
        if best.is_none_or(|(b, _)| s < b) {
            best = Some((s, free));
        }
    };
    let n = plate.outline.len();
    for i in 0..n {
        let (a, b) = (plate.outline[i], plate.outline[(i + 1) % n]);
        if let Some(s) = ray(a, b) {
            consider(s, !attached(a, b));
        }
    }
    for opening in &plate.openings {
        for i in 0..opening.len() {
            if let Some(s) = ray(opening[i], opening[(i + 1) % opening.len()]) {
                consider(s, true);
            }
        }
    }
    for (other, placed) in input.bolts.iter().zip(&assembly.connection.bolts) {
        if other.id == bolt.id || !placed.plates.iter().any(|p| p == plate_id) {
            continue;
        }
        let c = local(&crossing(other));
        let r = [c[0] - centre[0], c[1] - centre[1]];
        let along = r[0] * d[0] + r[1] * d[1];
        let side = (r[0] * r[0] + r[1] * r[1] - along * along).max(0.0);
        let radius = 0.5 * other.hole_diameter;
        if along > 0.0 && side < radius * radius && inside(c, &plate.outline) {
            consider(along - (radius * radius - side).sqrt(), true);
        }
    }
    match best {
        Some((s, true)) => Some(s - 0.5 * bolt.hole_diameter),
        _ => None,
    }
}

fn near_outline(p: [f64; 2], outline: &[[f64; 2]], tolerance: f64) -> bool {
    (0..outline.len()).any(|i| {
        let (a, b) = (outline[i], outline[(i + 1) % outline.len()]);
        let e = [b[0] - a[0], b[1] - a[1]];
        let l2 = e[0] * e[0] + e[1] * e[1];
        let t = if l2 > 0.0 { (((p[0] - a[0]) * e[0] + (p[1] - a[1]) * e[1]) / l2).clamp(0.0, 1.0) } else { 0.0 };
        let q = [a[0] + t * e[0] - p[0], a[1] + t * e[1] - p[1]];
        q[0] * q[0] + q[1] * q[1] <= tolerance * tolerance
    })
}

fn checks(input: &JointInput, assembly: &Assembly, result: &ConnectionResult) -> Vec<Check> {
    let ratio = |demand: f64, capacity: f64| if capacity > 0.0 { demand / capacity } else if demand > 0.0 { f64::MAX } else { 0.0 };
    let limit = input.options.strain_limit;
    let mut out = Vec::new();
    for plate in &result.plates {
        out.push(Check { part: plate.id.clone(), kind: CheckKind::PlateStrain, demand: plate.max_regularized_strain, capacity: limit, ratio: ratio(plate.max_regularized_strain, limit), decides: true });
    }
    for (weld, spec) in result.welds.iter().zip(&assembly.connection.welds) {
        let segment = input.options.weld_stress == WeldStress::Segment;
        let stress = if segment {
            weld.critical.iter().map(|c| c.equivalent_stress).fold(0.0, f64::max)
        } else {
            weld.points.iter().map(|p| p.equivalent_stress).fold(0.0, f64::max)
        };
        out.push(Check { part: weld.id.clone(), kind: CheckKind::WeldStress, demand: stress, capacity: spec.strength, ratio: ratio(stress, spec.strength), decides: false });
        if let Some(limit) = spec.perpendicular {
            let normal = if segment {
                weld.critical.iter().map(|c| c.stress[0].abs()).fold(0.0, f64::max)
            } else {
                weld.points.iter().map(|p| p.stress[0].abs()).fold(0.0, f64::max)
            };
            out.push(Check { part: weld.id.clone(), kind: CheckKind::WeldNormal, demand: normal, capacity: limit, ratio: ratio(normal, limit), decides: true });
        }
        out.push(Check { part: weld.id.clone(), kind: CheckKind::WeldStrain, demand: weld.max_regularized_strain, capacity: limit, ratio: ratio(weld.max_regularized_strain, limit), decides: true });
    }
    for (bolt, spec) in result.bolts.iter().zip(&input.bolts) {
        let tension = bolt.tension.max(0.0);
        out.push(Check { part: bolt.id.clone(), kind: CheckKind::BoltTension, demand: tension, capacity: spec.tension_capacity, ratio: ratio(tension, spec.tension_capacity), decides: true });
        out.push(Check { part: bolt.id.clone(), kind: CheckKind::BoltShear, demand: bolt.shear, capacity: spec.shear_capacity, ratio: ratio(bolt.shear, spec.shear_capacity), decides: true });
        let combined = match spec.interaction {
            Interaction::Linear => {
                let allowed = spec.tension_capacity.min(1.3 * spec.tension_capacity - spec.tension_capacity / spec.shear_capacity * bolt.shear);
                Check { part: bolt.id.clone(), kind: CheckKind::BoltTensionWithShear, demand: tension, capacity: allowed.max(0.0), ratio: ratio(tension, allowed.max(0.0)), decides: true }
            }
            Interaction::Combined => {
                let used = bolt.shear / spec.shear_capacity + tension / (1.4 * spec.tension_capacity);
                Check { part: bolt.id.clone(), kind: CheckKind::BoltTensionWithShear, demand: used, capacity: 1.0, ratio: used, decides: true }
            }
        };
        out.push(combined);
        for bearing in &bolt.bearing {
            out.push(Check { part: format!("{}@{}", bolt.id, bearing.plate), kind: CheckKind::Bearing, demand: bearing.force, capacity: bearing.capacity, ratio: ratio(bearing.force, bearing.capacity), decides: true });
            if let (Some(factor), true) = (spec.tear_out_factor, bearing.force > 0.0) {
                if let Some(clear) = clear_ahead(input, assembly, spec, &bearing.plate, &bearing.direction) {
                    let plate = assembly.connection.plates.iter().find(|p| p.id == bearing.plate).expect("a bolt bears on a plate of the joint");
                    let ultimate = input.steels.iter().find(|s| s.id == plate.steel).map_or(0.0, |s| s.ultimate);
                    let capacity = factor * clear.max(0.0) * plate.thickness * ultimate;
                    out.push(Check { part: format!("{}@{}", bolt.id, bearing.plate), kind: CheckKind::BoltTearOut, demand: bearing.force, capacity, ratio: ratio(bearing.force, capacity), decides: true });
                }
            }
        }
    }
    if let Some(block) = &result.block {
        out.push(Check { part: CONCRETE.into(), kind: CheckKind::ConcreteCrushing, demand: block.max_crushing_strain, capacity: CRUSHING_STRAIN, ratio: block.utilization, decides: true });
    }
    for (bolt, spec) in result.bolts.iter().zip(&input.bolts) {
        if let Some(slip) = spec.slip {
            let ksc = if slip.du_tb > 0.0 { (1.0 - bolt.tension.max(0.0) / slip.du_tb).max(0.0) } else { 1.0 };
            let capacity = slip.resistance * f64::from(slip.planes) * ksc;
            out.push(Check { part: bolt.id.clone(), kind: CheckKind::Slip, demand: bolt.shear, capacity, ratio: ratio(bolt.shear, capacity), decides: true });
        }
    }
    out.extend(anchor_checks_of(input, assembly, result));
    out.extend(detailing_of(input, assembly));
    out
}

/// The checks of the concrete round the anchors, when the joint stands on a foundation whose
/// concrete is known: its pedestal, or the block it is analysed with.
fn anchor_checks_of(input: &JointInput, assembly: &Assembly, result: &ConnectionResult) -> Vec<Check> {
    let Some(foundation) = assembly.connection.foundations.first() else { return Vec::new() };
    let pedestal = foundation.pedestal.clone().or_else(|| foundation.block.as_ref().map(|b| PedestalInput {
        length: b.length, width: b.width, depth: b.depth, offset: b.offset, compressive_strength: b.compressive_strength, cracked: true, lambda: 1.0, supplementary_reinforcement: false, friction: None, post_installed: false, interaction: Default::default(),
    }));
    let Some(pedestal) = pedestal else { return Vec::new() };
    let Some(plate) = assembly.connection.plates.iter().position(|p| p.id == foundation.plate) else { return Vec::new() };
    let (centre, axes) = super::block::frame(&assembly.connection, foundation, plate);
    let mut anchors = Vec::new();
    let mut ids = Vec::new();
    for (bolt, spec) in result.bolts.iter().zip(&input.bolts) {
        let Some(embedment) = spec.anchored else { continue };
        anchors.push(Anchor {
            at: on_face(&spec.position, &centre, &axes[0], &axes[2]),
            embedment,
            diameter: spec.diameter,
            head: spec.head_diameter,
            tension: bolt.tension.max(0.0),
            shear: [dot(&bolt.shear_force, &axes[0]), dot(&bolt.shear_force, &axes[1])],
        });
        ids.push(bolt.id.clone());
    }
    let kind = |c: AnchorCheck| match c {
        AnchorCheck::Breakout => CheckKind::AnchorBreakout,
        AnchorCheck::Pullout => CheckKind::AnchorPullout,
        AnchorCheck::SideBlowout => CheckKind::AnchorSideBlowout,
        AnchorCheck::ShearBreakout => CheckKind::AnchorShearBreakout,
        AnchorCheck::Pryout => CheckKind::AnchorPryout,
        AnchorCheck::Interaction => CheckKind::AnchorInteraction,
        AnchorCheck::Friction => CheckKind::AnchorFriction,
    };
    let compression = result.foundations.iter().find(|f| f.plate == foundation.plate).map_or(0.0, |f| f.force);
    anchor_checks(&pedestal, &anchors, compression).into_iter().map(|a| {
        let ratio = if a.capacity > 0.0 { a.demand / a.capacity } else if a.demand > 0.0 { f64::MAX } else { 0.0 };
        Check { part: a.anchor.map_or_else(|| ANCHORS.to_string(), |k| ids[k].clone()), kind: kind(a.check), demand: a.demand, capacity: a.capacity, ratio, decides: true }
    }).collect()
}

/// The rules of detailing of the joint's bolts and welds. An edge of a plate counts unless it is
/// the far end of a member's stub, or lies on another plate in its plane that the steel goes on into.
fn detailing_of(input: &JointInput, assembly: &Assembly) -> Vec<Check> {
    let c = &assembly.connection;
    let stub_end = |plate: usize, a: &[f64; 2], b: &[f64; 2]| -> bool {
        let p = &c.plates[plate];
        let Some(index) = input.members.iter().position(|m| m.id == part_of(&p.id)) else { return false };
        let (out, far) = assembly.members[index];
        let node = input.members[index].node;
        let station = |q: &[f64; 2]| dot(&sub(&add(&add(&p.origin, &p.u, q[0]), &p.v, q[1]), &node), &out);
        (station(a) - far).abs() < 1e-6 && (station(b) - far).abs() < 1e-6
    };
    let goes_on = |plate: usize, a: &[f64; 2], b: &[f64; 2]| -> bool {
        let p = &c.plates[plate];
        let mid = add(&add(&p.origin, &p.u, 0.5 * (a[0] + b[0])), &p.v, 0.5 * (a[1] + b[1]));
        let n = cross(&p.u, &p.v);
        c.plates.iter().enumerate().any(|(k, q)| {
            if k == plate || dot(&n, &cross(&q.u, &q.v)).abs() < 0.99 {
                return false;
            }
            let d = sub(&mid, &q.origin);
            if dot(&d, &cross(&q.u, &q.v)).abs() > 1e-4 {
                return false;
            }
            let at = [dot(&d, &q.u), dot(&d, &q.v)];
            inside(at, &q.outline) || q.outline.iter().enumerate().any(|(e, x)| {
                let y = q.outline[(e + 1) % q.outline.len()];
                let (dx, dy) = (y[0] - x[0], y[1] - x[1]);
                let l2 = dx * dx + dy * dy;
                let s = if l2 > 0.0 { (((at[0] - x[0]) * dx + (at[1] - x[1]) * dy) / l2).clamp(0.0, 1.0) } else { 0.0 };
                ((at[0] - x[0] - s * dx).powi(2) + (at[1] - x[1] - s * dy).powi(2)).sqrt() < 1e-4
            })
        })
    };
    let real = |plate: usize, e: usize| {
        let o = &c.plates[plate].outline;
        let (a, b) = (o[e], o[(e + 1) % o.len()]);
        !stub_end(plate, &a, &b) && !goes_on(plate, &a, &b)
    };
    let sites: Vec<BoltSite> = c.bolts.iter().map(|b| BoltSite { id: &b.id, position: b.position, direction: b.direction, diameter: b.diameter, hole: b.hole_diameter, plates: &b.plates }).collect();
    let welds: Vec<WeldSite> = c.welds.iter().map(|w| WeldSite { id: &w.id, plate: &w.plate, to: &w.to, throat: w.throat, lap: w.lap }).collect();
    detailing(&c.plates, &sites, &welds, real).into_iter().map(|d| {
        let kind = match d.rule {
            Rule::Spacing => CheckKind::BoltSpacing,
            Rule::Edge => CheckKind::BoltEdge,
            Rule::EdgeMax => CheckKind::BoltEdgeMax,
            Rule::SpacingMax => CheckKind::BoltSpacingMax,
            Rule::WeldMin => CheckKind::WeldSizeMin,
            Rule::WeldMax => CheckKind::WeldSizeMax,
            Rule::Root => CheckKind::BoltRoot,
        };
        let ratio = d.ratio();
        let (demand, capacity) = (d.actual, d.required);
        Check { part: d.part, kind, demand, capacity, ratio, decides: false }
    }).collect()
}

/// The part name of the concrete block in the checks.
pub const CONCRETE: &str = "concrete";
/// The part the anchors' group checks are about.
pub const ANCHORS: &str = "anchors";

/// The connection as it will be analysed, without analysing it.
pub fn preview_joint(input: &JointInput) -> Result<JointGeometry, String> {
    Ok(assemble(input)?.geometry)
}

/// How far the analysis of a joint has got: the combination under way and the multiple of its
/// forces carried so far, which goes on past one when a limit is looked for.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct JointProgress {
    pub case: usize,
    pub cases: usize,
    pub id: String,
    pub multiple: f64,
    pub up_to: f64,
}

/// Assemble the joint and analyse it under each combination.
pub fn analyze_joint(input: &JointInput) -> Result<JointResult, String> {
    analyze_joint_watched(input, &mut |_| {})
}

/// The connection of a joint loaded with one combination: each member's end forces on its stub,
/// those of the member it bears on kept apart as what its support should give back, and what a
/// stub's held far end takes withheld.
type Loaded = (ConnectionInput, ([f64; 3], [f64; 3]), Vec<[f64; 6]>);

fn loaded(input: &JointInput, assembly: &Assembly, case: &CaseInput, bearing: Option<usize>) -> Loaded {
    let mut connection = assembly.connection.clone();
    let mut expected = ([0.0; 3], [0.0; 3]);
    let mut withheld = vec![[0.0; 6]; input.members.len()];
    for forces in &case.forces {
        let index = input.members.iter().position(|m| m.id == forces.member).expect("validated");
        let (force, moment) = end_load(&input.members[index], &forces.forces, assembly.members[index].1);
        let axes = &connection.ends[index].axes;
        let local = |v: [f64; 3]| -> [f64; 3] { std::array::from_fn(|a| dot(&axes[a], &v)) };
        if Some(index) == bearing {
            expected = (local(force), local(moment));
            continue;
        }
        let held = input.members[index].holds();
        let (mut force, mut moment) = (local(force), local(moment));
        for k in 0..3 {
            if held[k] {
                withheld[index][k] = force[k];
                force[k] = 0.0;
            }
            if held[k + 3] {
                withheld[index][k + 3] = moment[k];
                moment[k] = 0.0;
            }
        }
        connection.loads.push(EndLoadInput { end: forces.member.clone(), force, moment });
    }
    (connection, expected, withheld)
}

/// The modes of buckling of a joint under one combination: the elastic state its forces bring it
/// to, and the first modes from there, each with the multiple of the forces at which it starts.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CaseBuckling {
    pub id: String,
    pub analysis: ConnectionResult,
    pub modes: Vec<super::ConnectionBuckling>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct JointBuckling {
    pub geometry: JointGeometry,
    pub cases: Vec<CaseBuckling>,
}

/// The first `count` modes of buckling of a joint under each of its combinations (linear
/// buckling analysis of the elastic joint).
pub fn buckle_joint(input: &JointInput, count: usize) -> Result<JointBuckling, String> {
    let assembly = assemble(input)?;
    let bearing = input.bearing.as_ref().map(|id| input.members.iter().position(|m| &m.id == id).expect("validated"));
    let mut cases = Vec::with_capacity(input.cases.len());
    for case in &input.cases {
        let (connection, _, _) = loaded(input, &assembly, case, bearing);
        let (analysis, modes) = super::buckle(&connection, count)?;
        cases.push(CaseBuckling { id: case.id.clone(), analysis, modes });
    }
    Ok(JointBuckling { geometry: assembly.geometry, cases })
}

/// As `analyze_joint`, telling how far it has got.
pub fn analyze_joint_watched(input: &JointInput, tell: &mut dyn FnMut(&JointProgress)) -> Result<JointResult, String> {
    let assembly = assemble(input)?;
    let bearing = input.bearing.as_ref().map(|id| input.members.iter().position(|m| &m.id == id).expect("validated"));
    let mut cases = Vec::with_capacity(input.cases.len());
    for (k, case) in input.cases.iter().enumerate() {
        let mut at = JointProgress { case: k, cases: input.cases.len(), id: case.id.clone(), multiple: 0.0, up_to: input.limit_up_to.unwrap_or(1.0) };
        tell(&at);
        let (connection, expected, withheld) = loaded(input, &assembly, case, bearing);
        let used = |state: &ConnectionResult| checks(input, &assembly, state).iter().filter(|c| c.decides).map(|c| c.ratio).fold(0.0, f64::max);
        let (analysis, limit) = super::analyze_watched(&connection, input.limit_up_to, used, &mut |multiple| {
            at.multiple = multiple;
            tell(&at);
        })?;
        let checks = checks(input, &assembly, &analysis);
        let worst = checks.iter().filter(|c| c.decides).map(|c| c.ratio).fold(0.0, f64::max);
        let carried = analysis.load_factor >= 1.0 - 1e-9;
        let utilization = if carried { worst } else { worst.max(1.0 / analysis.load_factor.max(1e-6)) };
        let support = bearing.map(|index| &analysis.ends[index]);
        let mut taken = ([0.0; 3], [0.0; 3]);
        for (index, member) in input.members.iter().enumerate() {
            let held = member.holds();
            if !held.contains(&true) || Some(index) == bearing {
                continue;
            }
            let axes = &connection.ends[index].axes;
            let end = &analysis.ends[index];
            let point = connection.ends[index].point;
            let origin = bearing.map_or(point, |b| connection.ends[b].point);
            let mut force = [0.0; 3];
            for k in 0..3 {
                for a in 0..3 {
                    if held[k] {
                        force[a] += axes[k][a] * (end.reaction_force[k] - withheld[index][k]);
                    }
                    if held[k + 3] {
                        taken.1[a] += axes[k][a] * (end.reaction_moment[k] - withheld[index][k + 3]);
                    }
                }
            }
            let arm = cross(&sub(&point, &origin), &force);
            for a in 0..3 {
                taken.0[a] += force[a];
                taken.1[a] += arm[a];
            }
        }
        let taken: ([f64; 3], [f64; 3]) = bearing.map_or(([0.0; 3], [0.0; 3]), |index| {
            let axes = &connection.ends[index].axes;
            (std::array::from_fn(|a| dot(&axes[a], &taken.0)), std::array::from_fn(|a| dot(&axes[a], &taken.1)))
        });
        cases.push(JointCaseResult {
            limit,
            id: case.id.clone(),
            passes: carried && worst <= 1.0 + 1e-9,
            detailing_passes: checks.iter().filter(|c| c.kind.is_detailing()).all(|c| c.ratio <= 1.0 + 1e-9),
            utilization,
            unbalanced_force: std::array::from_fn(|a| support.map_or(0.0, |s| s.reaction_force[a] - expected.0[a] + taken.0[a])),
            unbalanced_moment: std::array::from_fn(|a| support.map_or(0.0, |s| s.reaction_moment[a] - expected.1[a] + taken.1[a])),
            checks,
            analysis,
        });
    }
    Ok(JointResult { geometry: assembly.geometry, cases })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tube_with(plate_along: [f64; 3]) -> JointInput {
        let section = SectionInput::Pipe { d: 0.0889, t: 0.0044, turn: 0.5 };
        let tube = MemberInput { id: "V".into(), section, steel: "S".into(), node: [0.0; 3], axes: [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]], end: MemberEnd::Start, offset: 0.0, length: 0.3, cut: None, mesh_size: None, rotations_held: false, held: None, fit: Vec::new(), copes: Vec::new(), shapes: None, root_radius: 0.0 };
        let gusset = PartPlate { id: "G".into(), origin: [-0.1, 0.0, 0.0], u: [1.0, 0.0, 0.0], v: plate_along, outline: vec![[0.0, -0.08], [0.2, -0.08], [0.2, 0.08], [0.0, 0.08]], openings: Vec::new(), thickness: 0.012, steel: "S".into(), mesh_size: None };
        JointInput {
            steels: vec![JointSteel { id: "S".into(), e: 210e6, nu: 0.3, yield_stress: 355e3, ultimate: 510e3 }],
            members: vec![tube], plates: vec![gusset], bolts: Vec::new(),
            welds: WeldRule { throat: 0.004, strength: 200e3, criterion: Default::default(), perpendicular: None },
            weld_overrides: Vec::new(), foundation: None, bearing: None, cases: Vec::new(), plate_factor: 1.0, limit_up_to: None, options: Default::default(),
        }
    }

    /// The angle of each edge between two facets of the tube, round its axis from y.
    fn edges(input: &JointInput) -> Vec<f64> {
        input.members[0].section.walls().iter().map(|w| w.start[1].atan2(w.start[0])).collect()
    }

    #[test]
    fn a_tube_a_plate_is_slotted_into_has_an_edge_of_its_facets_in_the_plate() {
        for degrees in [0.0_f64, 30.0, 90.0, 137.0] {
            let a = degrees.to_radians();
            let input = tubes_turned(&tube_with([0.0, a.cos(), a.sin()]));
            let gap = edges(&input).iter().map(|e| { let d = (e - a).rem_euclid(std::f64::consts::PI); d.min(std::f64::consts::PI - d) }).fold(f64::INFINITY, f64::min);
            assert!(gap < 1e-9, "a plate at {degrees}° is {gap} rad from the nearest edge");
        }
    }

    #[test]
    fn a_tube_nothing_is_slotted_into_keeps_a_flat_on_each_axis() {
        let mut input = tube_with([0.0, 1.0, 0.0]);
        input.plates[0].origin = [-0.1, 0.0, 0.2];
        assert_eq!(tubes_turned(&input).members[0].section, input.members[0].section);
        let mut lying = tube_with([0.0, 1.0, 0.0]);
        lying.plates[0].u = [0.0, 1.0, 0.0];
        lying.plates[0].v = [0.0, 0.0, 1.0];
        assert_eq!(tubes_turned(&lying).members[0].section, lying.members[0].section, "a plate across the tube is not slotted into it");
    }
}
