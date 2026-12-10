use serde::{Deserialize, Serialize};

use crate::fem::solve::Control;

/// A steel connection described by its parts in space. Lengths in metres, forces in kN.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionInput {
    pub steels: Vec<SteelInput>,
    pub plates: Vec<PlateInput>,
    #[serde(default)]
    pub joints: Vec<JointInput>,
    #[serde(default)]
    pub welds: Vec<WeldInput>,
    #[serde(default)]
    pub bolts: Vec<BoltInput>,
    #[serde(default)]
    pub contacts: Vec<ContactInput>,
    #[serde(default)]
    pub foundations: Vec<FoundationInput>,
    pub ends: Vec<EndInput>,
    pub loads: Vec<EndLoadInput>,
    #[serde(default)]
    pub options: OptionsInput,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SteelInput {
    pub id: String,
    pub e: f64,
    pub nu: f64,
    /// Yield stress the analysis uses: the design value, with the resistance factor applied.
    pub yield_stress: f64,
    /// Slope after yield over the elastic modulus.
    #[serde(default = "default_hardening")]
    pub hardening: f64,
}

fn default_hardening() -> f64 {
    1e-3
}

/// A flat plate: a polygon in the plane through `origin` spanned by `u` and `v`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlateInput {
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
    /// Strips of the plate thicker than the rest: the root fillets of a rolled section, their
    /// material taken into the walls they join.
    #[serde(default)]
    pub thicker: Vec<Strip>,
}

/// A strip of a plate `width` wide on the left of the line from `from` to `to`, in the plate's own
/// coordinates, `extra` thicker than the plate.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Strip {
    pub from: [f64; 2],
    pub to: [f64; 2],
    pub width: f64,
    pub extra: f64,
}

impl Strip {
    /// How far a point stands into the strip from its line, and whether it lies along it.
    pub fn depth(&self, p: [f64; 2]) -> Option<f64> {
        let d = [self.to[0] - self.from[0], self.to[1] - self.from[1]];
        let length = (d[0] * d[0] + d[1] * d[1]).sqrt();
        if length <= 0.0 {
            return None;
        }
        let r = [p[0] - self.from[0], p[1] - self.from[1]];
        let along = (r[0] * d[0] + r[1] * d[1]) / length;
        (along >= 0.0 && along <= length).then(|| (d[0] * r[1] - d[1] * r[0]) / length)
    }

    pub fn covers(&self, p: [f64; 2]) -> bool {
        self.depth(p).is_some_and(|k| k >= 0.0 && k <= self.width)
    }
}

/// The edge nodes of `plate` that lie on the surface of `to` follow it rigidly: the junction of
/// web and flange in a rolled section, or a full-penetration weld.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JointInput {
    pub plate: String,
    pub to: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum WeldSides {
    One,
    #[default]
    Both,
}

/// A fillet weld between the edge of `plate` and the surface of `to`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WeldInput {
    pub id: String,
    pub plate: String,
    pub to: String,
    pub throat: f64,
    #[serde(default)]
    pub sides: WeldSides,
    /// Stress at which the throat yields.
    pub strength: f64,
    /// How the stresses on the throat combine into the one compared with `strength`.
    #[serde(default)]
    pub criterion: WeldCriterion,
    /// Only the part of the edge between these two points is welded.
    #[serde(default)]
    pub between: Option<[[f64; 3]; 2]>,
    /// `plate` lies flat on `to`, and the weld runs along its edge on the face of `to`: a lap.
    #[serde(default)]
    pub lap: bool,
    /// The length of seam its stress is averaged over for the check, m (the weld elements of the
    /// usual method). Without it, a twentieth of the longer side of `plate`, from 8 to 50 mm.
    #[serde(default)]
    pub segment: Option<f64>,
    /// The limit of the stress normal to the throat on its own, as EN 1993-1-8 4.5.3.2(6) sets
    /// it at 0,9·fu/γM2. Without it, only the combined stress is held to `strength`.
    #[serde(default)]
    pub perpendicular: Option<f64>,
}

/// The stress a weld is checked by.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum WeldStress {
    /// Averaged over each segment of the seam after the throat has yielded where it is most
    /// loaded: the forces are carried along the weld as a code check assumes.
    #[default]
    Segment,
    /// At each point of the seam. A weld's ends, and its points over a stiff edge, take a peak
    /// the code check spreads along the weld, and its size depends on the mesh.
    Peak,
}

#[derive(Debug, Clone, Copy, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum WeldCriterion {
    /// √(σ⊥² + 3·(τ⊥² + τ∥²)) on the throat plane at 45°.
    #[default]
    Directional,
    /// The force on the throat area, with `transverse` times more strength across the weld than
    /// along it.
    Elliptical { transverse: f64 },
    /// The force on the throat area against the strength raised by 1 + 0,5·sin^1,5 θ, θ the
    /// angle between the force and the weld's axis (AISC 360 J2-5). The weld yields on the
    /// ellipse through its strength along the axis and 1,5 times it across, which lies inside.
    Aisc,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BoltInput {
    pub id: String,
    /// A point of the axis and its direction, from the head to the nut.
    pub position: [f64; 3],
    pub direction: [f64; 3],
    /// The plates it clamps, from the head to the nut.
    pub plates: Vec<String>,
    pub diameter: f64,
    pub hole_diameter: f64,
    pub tensile_area: f64,
    /// Diameter of the head or washer bearing on the plates.
    pub head_diameter: f64,
    #[serde(default = "default_bolt_modulus")]
    pub e: f64,
    pub yield_stress: f64,
    #[serde(default)]
    pub preload: f64,
    /// Bearing force each plate can take from the bolt, by plate.
    pub bearing_capacity: Vec<f64>,
    /// Bearing stiffness of each plate, by plate.
    pub bearing_stiffness: Vec<f64>,
    /// The nut end is cast in concrete at this length beyond the last plate instead.
    #[serde(default)]
    pub anchored: Option<f64>,
}

fn default_bolt_modulus() -> f64 {
    210e6
}

/// Two plates that can press on each other but not pull.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContactInput {
    pub a: String,
    pub b: String,
}

/// A plate resting on concrete on the side opposite to `normal`, which pushes back in
/// proportion to how far the plate sinks into it and never pulls; or, with `block`, a block of
/// concrete meshed in solids under it that the plate bears on and the anchors are held in.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FoundationInput {
    pub plate: String,
    pub normal: [f64; 3],
    /// Pressure per unit of penetration.
    pub modulus: f64,
    #[serde(default)]
    pub block: Option<BlockInput>,
    /// The concrete the anchors are cast in, for the checks of chapter 17 of ACI 318: the block
    /// itself when there is one.
    #[serde(default)]
    pub pedestal: Option<PedestalInput>,
    /// The coefficient of friction of the plate on what it rests on: while pressed, it holds the
    /// plate from sliding up to this times the pressure. Without it the plate slides freely.
    #[serde(default)]
    pub friction: Option<f64>,
}

/// The concrete round the anchors of a base plate, as the anchors' checks read it: its top face,
/// `length` along the plate's `u` and `width` across, `offset` from the plate's centre, its depth
/// below, its specified compressive strength (kPa), whether it is taken as cracked, the factor of
/// lightweight concrete and whether supplementary reinforcement ties the failure surfaces.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PedestalInput {
    pub length: f64,
    pub width: f64,
    pub depth: f64,
    #[serde(default)]
    pub offset: [f64; 2],
    pub compressive_strength: f64,
    #[serde(default = "default_true")]
    pub cracked: bool,
    #[serde(default = "default_one")]
    pub lambda: f64,
    #[serde(default)]
    pub supplementary_reinforcement: bool,
    /// The shear the plate takes by friction on the concrete, per unit of the compression it
    /// presses with: φ·μ, 0,75·0,55 for steel on grout (AISC Design Guide 1). While the plate
    /// presses hard enough, the anchors take no shear; absent, or under uplift, they take it all.
    #[serde(default)]
    pub friction: Option<f64>,
    /// The anchors are set in holes drilled after the concrete (17.6.2.2.1: kc = 7 instead of 10,
    /// ψc,N = 1,4 uncracked): their pullout and side-face blowout are qualified by test, not checked.
    #[serde(default)]
    pub post_installed: bool,
    /// How tension and shear on the anchors combine.
    #[serde(default)]
    pub interaction: AnchorInteraction,
}

/// How the tension and the shear of a group of anchors combine (ACI 318-25 17.8).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum AnchorInteraction {
    /// (Nua/φNn)^5/3 + (Vua/φVn)^5/3 ≤ 1, the curve R17.8 gives for the tests the linear rule
    /// approximates, which design practice uses.
    #[default]
    Exponential,
    /// Each alone while the other is under a fifth of its strength, their sum up to 1,2 otherwise
    /// (17.8.2, 17.8.3).
    Linear,
}

fn default_true() -> bool {
    true
}

fn default_one() -> f64 {
    1.0
}

/// A block of plain concrete under a plate, its top face on the plate's underside and its bottom
/// face held, of Mohr-Coulomb with a tension cut-off. `length` runs along the plate's `u`,
/// `width` across it, `depth` away from the plate; `offset` moves its centre from the centre of
/// the plate along `u` and across.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BlockInput {
    pub length: f64,
    pub width: f64,
    pub depth: f64,
    #[serde(default)]
    pub offset: [f64; 2],
    pub e: f64,
    pub nu: f64,
    /// Uniaxial compressive strength the analysis uses: the design value.
    pub compressive_strength: f64,
    pub tensile_strength: f64,
    #[serde(default = "default_concrete_friction")]
    pub friction_angle: f64,
    #[serde(default = "default_concrete_dilation")]
    pub dilation_angle: f64,
    /// Size of the elements away from the plate; a fraction of the block when absent.
    #[serde(default)]
    pub mesh_size: Option<f64>,
}

fn default_concrete_friction() -> f64 {
    37.0
}

fn default_concrete_dilation() -> f64 {
    12.0
}

/// The cut end of a member: the nodes of its plates on the plane through `point` across `axes`'
/// first direction move as one rigid section about `point`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EndInput {
    pub id: String,
    pub plates: Vec<String>,
    pub point: [f64; 3],
    /// Rows: the member axis pointing out of the connection, then the two section axes.
    pub axes: [[f64; 3]; 3],
    /// The end is held in every direction.
    #[serde(default)]
    pub supported: bool,
    /// Which of the displacements along and rotations about the end's axes are held, when it is
    /// not all of them: a member that continues is often free to slide but not to turn.
    #[serde(default)]
    pub held: Option<[bool; 6]>,
}

impl EndInput {
    pub fn holds(&self) -> [bool; 6] {
        if self.supported { [true; 6] } else { self.held.unwrap_or([false; 6]) }
    }
}

/// Force and moment on an end, in the end's axes.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EndLoadInput {
    pub end: String,
    pub force: [f64; 3],
    pub moment: [f64; 3],
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct OptionsInput {
    pub layers: usize,
    /// Width of the ring of elements kept elastic around a bolt hole, over the bolt diameter.
    pub bearing_ring: f64,
    /// Equivalent plastic strain at which a plate is taken as failed.
    pub strain_limit: f64,
    /// The length the plastic strain of a plate, and of a weld along its seam, is averaged over
    /// before it is held to the limit, m. Without it each plate's own thickness, and for a weld
    /// the thinner of the plates it joins. At a weld toe or a re-entrant corner the strain of a
    /// point grows without end as the mesh is refined; its average over this length converges.
    pub strain_length: Option<f64>,
    /// Factor on the mesh size of the plates that state none: above one for a coarser, quicker model.
    pub mesh_factor: f64,
    pub control: Control,
    /// The plates follow their deflection out of their plane in their membrane strains
    /// (geometrically and materially nonlinear analysis): a plate in compression buckles.
    pub geometric: bool,
    /// The plates start out of true, in the shape of a mode of buckling of the connection under
    /// its loads (GMNIA). Only with `geometric`.
    pub imperfection: Option<ImperfectionInput>,
    /// With `geometric`, each plate element is followed in its own frame (corotational): its
    /// rigid turn is taken out exactly, so it stays unstrained and balanced however far it turns.
    /// The ends, bolts and welds still tie the plates as for small turns, so the joint as a whole
    /// gains from it only while those turn little.
    pub corotational: bool,
    /// The stress a weld is checked by.
    pub weld_stress: WeldStress,
    /// The coefficient of friction between plates pressed on each other: while pressed, they
    /// hold each other from sliding up to this times the pressure. Without it they slide freely,
    /// as the usual method takes them.
    pub friction: Option<f64>,
}

/// An initial deviation of the plates from their planes, in the shape of a mode of buckling.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImperfectionInput {
    /// The mode, from 0 for the first.
    #[serde(default)]
    pub mode: usize,
    /// The largest deviation, m. Without it, EN 1993-1-5 C.5 (Table C.2): min(a, b)/200 of the
    /// plate the mode moves most, a and b the sides of the rectangle round it.
    #[serde(default)]
    pub amplitude: Option<f64>,
    /// The mode turned the other way.
    #[serde(default)]
    pub reversed: bool,
}

impl Default for OptionsInput {
    fn default() -> Self {
        OptionsInput { layers: 5, bearing_ring: 0.35, strain_limit: 0.05, strain_length: None, mesh_factor: 1.0, control: Control { first_step: 0.2, max_step: 0.25, min_step: 2e-3, max_iterations: 20, tolerance: 1e-4, ..Control::default() }, geometric: false, imperfection: None, corotational: false, weld_stress: WeldStress::Segment, friction: None }
    }
}

fn finite(values: &[f64]) -> bool {
    values.iter().all(|v| v.is_finite())
}

fn unique<'a>(ids: impl Iterator<Item = &'a String>, what: &str) -> Result<(), String> {
    let mut seen = std::collections::BTreeSet::new();
    for id in ids {
        if !seen.insert(id) {
            return Err(format!("Two {what} share the id \"{id}\""));
        }
    }
    Ok(())
}

impl ConnectionInput {
    pub fn validate(&self) -> Result<(), String> {
        unique(self.steels.iter().map(|s| &s.id), "steels")?;
        unique(self.plates.iter().map(|p| &p.id), "plates")?;
        unique(self.welds.iter().map(|w| &w.id), "welds")?;
        unique(self.bolts.iter().map(|b| &b.id), "bolts")?;
        unique(self.ends.iter().map(|e| &e.id), "ends")?;
        if self.plates.is_empty() {
            return Err("A connection needs at least one plate".into());
        }
        let plate = |id: &String, what: &str| self.plates.iter().find(|p| &p.id == id).ok_or_else(|| format!("{what} names the plate \"{id}\", which does not exist"));
        for steel in &self.steels {
            if !(steel.e > 0.0 && steel.yield_stress > 0.0 && steel.hardening >= 0.0 && steel.hardening < 1.0) || !finite(&[steel.e, steel.nu, steel.yield_stress, steel.hardening]) || !(steel.nu > -1.0 && steel.nu < 0.5) {
                return Err(format!("Steel \"{}\" needs a positive modulus and yield stress, Poisson's ratio in (-1, 0.5) and hardening in [0, 1)", steel.id));
            }
        }
        for p in &self.plates {
            if !self.steels.iter().any(|s| s.id == p.steel) {
                return Err(format!("Plate \"{}\" names the steel \"{}\", which does not exist", p.id, p.steel));
            }
            if !(p.thickness > 0.0) || !finite(&[p.thickness]) || !finite(&p.origin) || !finite(&p.u) || !finite(&p.v) {
                return Err(format!("Plate \"{}\" needs a positive thickness and finite geometry", p.id));
            }
            if p.mesh_size.is_some_and(|s| !(s > 0.0) || !s.is_finite()) {
                return Err(format!("Plate \"{}\" has a mesh size that is not positive", p.id));
            }
            if p.thicker.iter().any(|t| !(t.width > 0.0) || !(t.extra >= 0.0) || !finite(&[t.width, t.extra, t.from[0], t.from[1], t.to[0], t.to[1]]) || t.from == t.to) {
                return Err(format!("Plate \"{}\" has a thicker strip with no line, no width or a negative thickness", p.id));
            }
            let (uu, vv, uv) = (dot(&p.u, &p.u), dot(&p.v, &p.v), dot(&p.u, &p.v));
            if (uu - 1.0).abs() > 1e-6 || (vv - 1.0).abs() > 1e-6 || uv.abs() > 1e-6 {
                return Err(format!("Plate \"{}\": its two axes must be perpendicular unit vectors", p.id));
            }
        }
        for j in &self.joints {
            plate(&j.plate, "A joint")?;
            plate(&j.to, "A joint")?;
        }
        for w in &self.welds {
            plate(&w.plate, &format!("Weld \"{}\"", w.id))?;
            plate(&w.to, &format!("Weld \"{}\"", w.id))?;
            let shape = match w.criterion {
                WeldCriterion::Directional | WeldCriterion::Aisc => true,
                WeldCriterion::Elliptical { transverse } => transverse > 0.0 && transverse.is_finite(),
            };
            if w.segment.is_some_and(|l| !(l > 0.0) || !l.is_finite()) || w.perpendicular.is_some_and(|f| !(f > 0.0) || !f.is_finite()) {
                return Err(format!("Weld \"{}\" needs a positive segment and limit of the normal stress", w.id));
            }
            if !(w.throat > 0.0 && w.strength > 0.0) || !finite(&[w.throat, w.strength]) || !shape {
                return Err(format!("Weld \"{}\" needs a positive throat and strength", w.id));
            }
        }
        for b in &self.bolts {
            if b.plates.is_empty() || b.bearing_capacity.len() != b.plates.len() || b.bearing_stiffness.len() != b.plates.len() {
                return Err(format!("Bolt \"{}\" needs at least one plate and a bearing capacity and stiffness for each", b.id));
            }
            for id in &b.plates {
                plate(id, &format!("Bolt \"{}\"", b.id))?;
            }
            let positive = [b.diameter, b.hole_diameter, b.tensile_area, b.head_diameter, b.e, b.yield_stress];
            if positive.iter().chain(&b.bearing_capacity).chain(&b.bearing_stiffness).any(|v| !(*v > 0.0) || !v.is_finite()) || !(b.hole_diameter >= b.diameter) || !(b.head_diameter > b.hole_diameter) {
                return Err(format!("Bolt \"{}\" needs positive sizes, a hole no smaller than the bolt and a head wider than the hole", b.id));
            }
            if !(b.preload >= 0.0) || b.preload > b.yield_stress * b.tensile_area || !finite(&b.position) || !(dot(&b.direction, &b.direction) > 0.0) {
                return Err(format!("Bolt \"{}\" needs a direction and a preload between zero and its yield force", b.id));
            }
            if b.anchored.is_some_and(|l| !(l > 0.0) || !l.is_finite()) {
                return Err(format!("Bolt \"{}\" has an anchored length that is not positive", b.id));
            }
        }
        for c in &self.contacts {
            plate(&c.a, "A contact")?;
            plate(&c.b, "A contact")?;
        }
        for f in &self.foundations {
            plate(&f.plate, "A foundation")?;
            if !(f.modulus > 0.0) || !f.modulus.is_finite() || !(dot(&f.normal, &f.normal) > 0.0) {
                return Err(format!("The foundation of plate \"{}\" needs a positive modulus and a normal", f.plate));
            }
            if let Some(b) = &f.block {
                let positive = [b.length, b.width, b.depth, b.e, b.compressive_strength, b.tensile_strength];
                if positive.iter().any(|v| !(*v > 0.0) || !v.is_finite()) || !finite(&b.offset) || !(b.nu >= 0.0 && b.nu < 0.5) || b.mesh_size.is_some_and(|h| !(h > 0.0) || !h.is_finite()) {
                    return Err(format!("The concrete block under plate \"{}\" needs positive sizes and strengths and a Poisson ratio from 0 to ½", f.plate));
                }
                if !(b.tensile_strength < b.compressive_strength) || !(b.friction_angle > 0.0 && b.friction_angle < 90.0) || !(b.dilation_angle >= 0.0 && b.dilation_angle <= b.friction_angle) {
                    return Err(format!("The concrete block under plate \"{}\" needs a tensile strength below the compressive one and angles of friction and dilation from 0 to 90°, the dilation no larger", f.plate));
                }
            }
        }
        if self.foundations.iter().filter(|f| f.block.is_some()).count() > 1 {
            return Err("A connection takes one concrete block".into());
        }
        if !self.ends.iter().any(|e| e.holds().contains(&true)) && self.foundations.is_empty() && !self.bolts.iter().any(|b| b.anchored.is_some()) {
            return Err("A connection needs a supported end or a foundation to hold it".into());
        }
        for e in &self.ends {
            for id in &e.plates {
                plate(id, &format!("End \"{}\"", e.id))?;
            }
            for i in 0..3 {
                for j in 0..3 {
                    if (dot(&e.axes[i], &e.axes[j]) - if i == j { 1.0 } else { 0.0 }).abs() > 1e-6 {
                        return Err(format!("End \"{}\": its axes must be perpendicular unit vectors", e.id));
                    }
                }
            }
            if e.plates.is_empty() || !finite(&e.point) {
                return Err(format!("End \"{}\" needs plates and a finite point", e.id));
            }
        }
        for l in &self.loads {
            let end = self.ends.iter().find(|e| e.id == l.end).ok_or_else(|| format!("A load names the end \"{}\", which does not exist", l.end))?;
            let held = end.holds();
            if (0..3).any(|k| (held[k] && l.force[k] != 0.0) || (held[k + 3] && l.moment[k] != 0.0)) {
                return Err(format!("End \"{}\" is loaded in a direction it is held in", l.end));
            }
            if !finite(&l.force) || !finite(&l.moment) {
                return Err(format!("The load on end \"{}\" is not finite", l.end));
            }
        }
        if self.options.friction.is_some_and(|mu| !(mu >= 0.0) || !mu.is_finite()) || self.foundations.iter().any(|f| f.friction.is_some_and(|mu| !(mu >= 0.0) || !mu.is_finite())) {
            return Err("A coefficient of friction cannot be negative".into());
        }
        if self.options.strain_length.is_some_and(|l| !(l > 0.0) || !l.is_finite()) {
            return Err("The length the plastic strain is averaged over must be positive".into());
        }
        if !(3..=7).contains(&self.options.layers) || !(self.options.bearing_ring > 0.0) || !(self.options.strain_limit > 0.0) {
            return Err("The options need 3 to 7 layers, a positive bearing ring and a positive strain limit".into());
        }
        if self.options.corotational && !self.options.geometric {
            return Err("Following the plates in their own frames needs them followed in their deflection".into());
        }
        if let Some(imperfection) = &self.options.imperfection {
            if !self.options.geometric {
                return Err("An imperfection needs the plates to follow their deflection".into());
            }
            if imperfection.mode > 20 || imperfection.amplitude.is_some_and(|a| !(a > 0.0) || !a.is_finite()) {
                return Err("An imperfection takes one of the first twenty modes and a positive amplitude".into());
            }
        }
        if !(0.25..=4.0).contains(&self.options.mesh_factor) {
            return Err("The mesh factor must be between 0.25 and 4".into());
        }
        Ok(())
    }
}

pub(super) fn dot(a: &[f64; 3], b: &[f64; 3]) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

pub(super) fn cross(a: &[f64; 3], b: &[f64; 3]) -> [f64; 3] {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

pub(super) fn unit(a: &[f64; 3]) -> [f64; 3] {
    let n = dot(a, a).sqrt();
    [a[0] / n, a[1] / n, a[2] / n]
}
