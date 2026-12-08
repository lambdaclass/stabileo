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
use super::input::{cross, dot, unit, BoltInput, ConnectionInput, EndInput, EndLoadInput, FoundationInput, JointInput as RigidJoint, OptionsInput, PedestalInput, PlateInput, SteelInput, WeldCriterion, WeldInput, WeldSides};
use super::result::ConnectionResult;
use super::section::SectionInput;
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
    pub ends: Vec<EndGeometry>,
    /// The plates made one piece where they meet: the walls of a member, two lengths of one
    /// member, and the seams welded in full.
    pub joined: Vec<[String; 2]>,
    /// The concrete block under the base plate, when it is meshed.
    pub block: Option<BlockGeometry>,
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
    BoltTension,
    BoltShear,
    BoltTensionWithShear,
    Bearing,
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
}

impl CheckKind {
    /// Whether the check is a rule of detailing rather than of strength.
    pub fn is_detailing(self) -> bool {
        matches!(self, Self::BoltSpacing | Self::BoltEdge | Self::BoltEdgeMax | Self::BoltSpacingMax | Self::WeldSizeMin | Self::WeldSizeMax)
    }
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CaseResult {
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
    pub cases: Vec<CaseResult>,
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

fn member_plates(member: &MemberInput, mesh_factor: f64) -> Result<Vec<PlateInput>, String> {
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
    let mut plates = Vec::new();
    for wall in member.section.walls() {
        let across = add(&[member.axes[1][0] * wall.across[0], member.axes[1][1] * wall.across[0], member.axes[1][2] * wall.across[0]], &member.axes[2], wall.across[1]);
        let start = add(&add(&member.node, &member.axes[1], wall.start[0]), &member.axes[2], wall.start[1]);
        let origin = add(&start, &out, back);
        let rectangle = [[0.0, 0.0], [far - back, 0.0], [far - back, wall.width], [0.0, wall.width]];
        let value = |p: &[f64; 2]| dot(&sub(&add(&add(&origin, &out, p[0]), &across, p[1]), &point), &normal);
        let outline = if member.cut.is_some() { clip(&rectangle, value) } else { rectangle.to_vec() };
        if outline.len() < 3 {
            return Err(format!("Member \"{}\": its cut leaves nothing of the {}", member.id, wall.name));
        }
        let size = member.mesh_size.unwrap_or_else(|| mesh_factor * (0.125 * depth).min(wall.width / ACROSS_A_WALL).clamp(0.008, 0.05));
        plates.push(PlateInput { id: format!("{}/{}", member.id, wall.name), origin, u: out, v: across, outline, openings: Vec::new(), thickness: wall.thickness, steel: member.steel.clone(), mesh_size: Some(size) });
    }
    Ok(plates)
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

fn assemble(input: &JointInput) -> Result<Assembly, String> {
    input.validate()?;
    let mut plates: Vec<PlateInput> = Vec::new();
    let mut members = Vec::with_capacity(input.members.len());
    let mut ends = Vec::with_capacity(input.members.len());
    let mut end_geometry = Vec::new();
    for member in &input.members {
        let walls = member_plates(member, input.options.mesh_factor)?;
        let out = out_of(member);
        let far = member.offset + member.length;
        let axes = [out, member.axes[1], cross(&out, &member.axes[1])];
        let point = add(&member.node, &out, far);
        let supported = input.bearing.as_ref() == Some(&member.id);
        ends.push(EndInput { id: member.id.clone(), plates: walls.iter().map(|p| p.id.clone()).collect(), point, axes, supported, held: member.rotations_held.then_some([false, false, false, true, true, true]) });
        end_geometry.push(EndGeometry { member: member.id.clone(), point, axes, supported });
        members.push((out, far));
        plates.extend(walls);
    }
    for part in &input.plates {
        plates.push(PlateInput { id: part.id.clone(), origin: part.origin, u: part.u, v: part.v, outline: part.outline.clone(), openings: part.openings.clone(), thickness: part.thickness, steel: part.steel.clone(), mesh_size: part.mesh_size });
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
                WeldKind::Butt => connection.joints.push(RigidJoint { plate: a.id.clone(), to: b.id.clone() }),
                WeldKind::Fillet => {
                    let throat = rule.and_then(|o| o.throat).unwrap_or(input.welds.throat);
                    let sides = rule.and_then(|o| o.sides).unwrap_or_default();
                    let id = format!("{}>{}", a.id, b.id);
                    let (from, until) = span[slave][master].expect("two touching nodes span a line");
                    weld_geometry.push(WeldGeometry { id: id.clone(), plate: a.id.clone(), to: b.id.clone(), throat, sides, from, until });
                    connection.welds.push(WeldInput { id, plate: a.id.clone(), to: b.id.clone(), throat, sides, strength: input.welds.strength, criterion: input.welds.criterion, between: None, lap: false });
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
                    connection.welds.push(WeldInput { id, plate: a.id.clone(), to: b.id.clone(), throat, sides: WeldSides::One, strength: input.welds.strength, criterion: input.welds.criterion, between: Some([from, until]), lap: true });
                }
            }
        }
    }

    let geometry = JointGeometry {
        plates: connection.plates.iter().map(|p| PlateGeometry { id: p.id.clone(), part: part_of(&p.id).to_string(), origin: p.origin, u: p.u, v: p.v, outline: p.outline.clone(), openings: p.openings.clone(), thickness: p.thickness }).collect(),
        bolts: bolt_geometry,
        welds: weld_geometry,
        ends: end_geometry,
        joined: connection.joints.iter().map(|j| [j.plate.clone(), j.to.clone()]).collect(),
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

fn checks(input: &JointInput, assembly: &Assembly, result: &ConnectionResult) -> Vec<Check> {
    let ratio = |demand: f64, capacity: f64| if capacity > 0.0 { demand / capacity } else if demand > 0.0 { f64::MAX } else { 0.0 };
    let limit = input.options.strain_limit;
    let mut out = Vec::new();
    for plate in &result.plates {
        out.push(Check { part: plate.id.clone(), kind: CheckKind::PlateStrain, demand: plate.max_regularized_strain, capacity: limit, ratio: ratio(plate.max_regularized_strain, limit), decides: true });
    }
    for (weld, spec) in result.welds.iter().zip(&assembly.connection.welds) {
        let stress = weld.points.iter().map(|p| p.equivalent_stress).fold(0.0, f64::max);
        out.push(Check { part: weld.id.clone(), kind: CheckKind::WeldStress, demand: stress, capacity: spec.strength, ratio: ratio(stress, spec.strength), decides: false });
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
        length: b.length, width: b.width, depth: b.depth, offset: b.offset, compressive_strength: b.compressive_strength, cracked: true, lambda: 1.0, supplementary_reinforcement: false, friction: None,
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
    let sites: Vec<BoltSite> = c.bolts.iter().map(|b| BoltSite { id: &b.id, position: b.position, direction: b.direction, diameter: b.diameter, plates: &b.plates }).collect();
    let welds: Vec<WeldSite> = c.welds.iter().map(|w| WeldSite { id: &w.id, plate: &w.plate, to: &w.to, throat: w.throat, lap: w.lap }).collect();
    detailing(&c.plates, &sites, &welds, real).into_iter().map(|d| {
        let kind = match d.rule {
            Rule::Spacing => CheckKind::BoltSpacing,
            Rule::Edge => CheckKind::BoltEdge,
            Rule::EdgeMax => CheckKind::BoltEdgeMax,
            Rule::SpacingMax => CheckKind::BoltSpacingMax,
            Rule::WeldMin => CheckKind::WeldSizeMin,
            Rule::WeldMax => CheckKind::WeldSizeMax,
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

/// As `analyze_joint`, telling how far it has got.
/// The connection of a joint loaded with one combination: each member's end forces on its stub,
/// those of the member it bears on kept apart as what its support should give back, and the
/// moment a stub with its rotations held takes at its far end withheld.
type Loaded = (ConnectionInput, ([f64; 3], [f64; 3]), Vec<[f64; 3]>);

fn loaded(input: &JointInput, assembly: &Assembly, case: &CaseInput, bearing: Option<usize>) -> Loaded {
    let mut connection = assembly.connection.clone();
    let mut expected = ([0.0; 3], [0.0; 3]);
    let mut withheld = vec![[0.0; 3]; input.members.len()];
    for forces in &case.forces {
        let index = input.members.iter().position(|m| m.id == forces.member).expect("validated");
        let (force, moment) = end_load(&input.members[index], &forces.forces, assembly.members[index].1);
        let axes = &connection.ends[index].axes;
        let local = |v: [f64; 3]| -> [f64; 3] { std::array::from_fn(|a| dot(&axes[a], &v)) };
        if Some(index) == bearing {
            expected = (local(force), local(moment));
        } else if input.members[index].rotations_held {
            withheld[index] = local(moment);
            connection.loads.push(EndLoadInput { end: forces.member.clone(), force: local(force), moment: [0.0; 3] });
        } else {
            connection.loads.push(EndLoadInput { end: forces.member.clone(), force: local(force), moment: local(moment) });
        }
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
    pub modes: Vec<super::BucklingResult>,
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
        let mut taken = [0.0; 3];
        for (index, member) in input.members.iter().enumerate() {
            if member.rotations_held && Some(index) != bearing {
                let axes = &connection.ends[index].axes;
                for k in 0..3 {
                    for a in 0..3 {
                        taken[a] += axes[k][a] * (analysis.ends[index].reaction_moment[k] - withheld[index][k]);
                    }
                }
            }
        }
        let taken: [f64; 3] = bearing.map_or([0.0; 3], |index| std::array::from_fn(|a| dot(&connection.ends[index].axes[a], &taken)));
        cases.push(CaseResult {
            limit,
            id: case.id.clone(),
            passes: carried && worst <= 1.0 + 1e-9,
            detailing_passes: checks.iter().filter(|c| c.kind.is_detailing()).all(|c| c.ratio <= 1.0 + 1e-9),
            utilization,
            unbalanced_force: std::array::from_fn(|a| support.map_or(0.0, |s| s.reaction_force[a] - expected.0[a])),
            unbalanced_moment: std::array::from_fn(|a| support.map_or(0.0, |s| s.reaction_moment[a] - expected.1[a] + taken[a])),
            checks,
            analysis,
        });
    }
    Ok(JointResult { geometry: assembly.geometry, cases })
}
