use std::collections::BTreeSet;

use serde::{Deserialize, Serialize};

use crate::fem::element::plane::PlaneKind;
use crate::fem::material::Material;
use crate::fem::solve::Control;

/// A section through the ground and what is built in it, analysed in stages. Lengths in metres,
/// x horizontal and y upwards; forces in kN per metre across the section, or per radian about
/// the axis x = 0 when axisymmetric.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SoilInput {
    #[serde(default)]
    pub kind: PlaneKind,
    pub materials: Vec<SoilMaterialInput>,
    /// Polygons that share their boundaries and overlap nowhere: layers, fills, what is dug out.
    pub regions: Vec<RegionInput>,
    #[serde(default)]
    pub plates: Vec<PlateInput>,
    #[serde(default)]
    pub anchors: Vec<AnchorInput>,
    #[serde(default)]
    pub loads: Vec<LoadInput>,
    #[serde(default)]
    pub water: Vec<WaterInput>,
    /// Where the ground is held. When absent, the sides of the model are held horizontally and
    /// its bottom both ways.
    #[serde(default)]
    pub fixities: Option<Vec<FixityInput>>,
    /// Points whose displacement is followed step by step.
    #[serde(default)]
    pub watch: Vec<WatchInput>,
    pub stages: Vec<StageInput>,
    #[serde(default)]
    pub mesh: MeshInput,
    #[serde(default)]
    pub options: OptionsInput,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Drainage {
    /// Water moves freely: no pressure builds up beyond that of the water level.
    #[default]
    Drained,
    /// Water cannot leave while the load is applied: the change of volume raises its pressure.
    Undrained,
    /// No water inside: concrete, rock taken as solid.
    NonPorous,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SoilMaterialInput {
    pub id: String,
    /// Stiffness and strength in terms of effective stress.
    pub law: Material,
    /// Weight per unit volume above the water level.
    pub unit_weight: f64,
    /// Weight per unit volume below the water level; that above it when absent.
    #[serde(default)]
    pub saturated_unit_weight: Option<f64>,
    /// Horizontal over vertical effective stress at rest. When absent, 1 − sin φ for a material
    /// with friction and ν/(1 − ν) otherwise.
    #[serde(default)]
    pub k0: Option<f64>,
    #[serde(default)]
    pub drainage: Drainage,
    /// Poisson's ratio of the soil with its water when undrained.
    #[serde(default = "default_undrained_poisson")]
    pub undrained_poisson: f64,
}

fn default_undrained_poisson() -> f64 {
    0.495
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RegionInput {
    pub id: String,
    pub outline: Vec<[f64; 2]>,
    pub material: String,
}

/// A wall, a slab or a lining, as a line through the ground with stiffness per metre across.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlateInput {
    pub id: String,
    pub path: Vec<[f64; 2]>,
    /// EA, in kN per metre.
    pub axial_stiffness: f64,
    /// EI, in kN·m² per metre.
    pub bending_stiffness: f64,
    /// Weight per metre along the plate and per metre across.
    #[serde(default)]
    pub weight: f64,
    #[serde(default = "default_plate_poisson")]
    pub poisson: f64,
}

fn default_plate_poisson() -> f64 {
    0.15
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum AnchorEnd {
    /// Another point of the ground or of a plate.
    Point([f64; 2]),
    /// A point that does not move, `length` away along `direction`.
    Fixed { direction: [f64; 2], length: f64 },
}

/// An anchor, a strut or a prop: a bar that only pulls or pushes along itself.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnchorInput {
    pub id: String,
    pub from: [f64; 2],
    pub end: AnchorEnd,
    /// EA of one bar, in kN.
    pub axial_stiffness: f64,
    /// Distance between bars across the section.
    #[serde(default = "one")]
    pub spacing: f64,
    /// Largest pull and largest push one bar holds, in kN; unlimited when absent.
    #[serde(default)]
    pub tension_limit: Option<f64>,
    #[serde(default)]
    pub compression_limit: Option<f64>,
}

fn one() -> f64 {
    1.0
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum LoadInput {
    /// A force per unit length along a line of the ground, (x, y) at its start and at its end;
    /// uniform when the end is absent.
    #[serde(rename_all = "camelCase")]
    Line { id: String, from: [f64; 2], to: [f64; 2], start: [f64; 2], #[serde(default)] end: Option<[f64; 2]> },
    /// A force at a point, and a moment (counter-clockwise) when the point is on a plate.
    #[serde(rename_all = "camelCase")]
    Point { id: String, at: [f64; 2], force: [f64; 2], #[serde(default)] moment: f64 },
    /// A line of the ground moved as one piece by `x` and `y`; a direction left absent is free.
    #[serde(rename_all = "camelCase")]
    Displacement { id: String, from: [f64; 2], to: [f64; 2], #[serde(default)] x: Option<f64>, #[serde(default)] y: Option<f64> },
}

impl LoadInput {
    pub fn id(&self) -> &str {
        match self {
            LoadInput::Line { id, .. } | LoadInput::Point { id, .. } | LoadInput::Displacement { id, .. } => id,
        }
    }
}

/// A water level: below it the pores hold water at rest, above it none.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WaterInput {
    pub id: String,
    /// Points from left to right; the level goes on flat beyond the first and the last.
    pub level: Vec<[f64; 2]>,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FixityInput {
    pub from: [f64; 2],
    pub to: [f64; 2],
    #[serde(default)]
    pub x: bool,
    #[serde(default)]
    pub y: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WatchInput {
    pub id: String,
    pub at: [f64; 2],
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum StageKind {
    /// Stresses at rest under the ground's own weight, set from the depth: for level ground.
    K0,
    /// Stresses at rest found by loading the ground with its own weight: for any ground.
    Gravity,
    /// What changes from the stage before is applied step by step.
    Plastic,
    /// The strength is divided by a growing factor until the ground fails: the factor reached
    /// is the factor of safety of the stage it starts from.
    Safety,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum PoreInput {
    /// Each material as it says.
    #[default]
    Materials,
    /// No pressure builds up in this stage; that built before stays.
    Drained,
    /// The pressure built before is gone, and none builds up: the ground long after.
    Consolidated,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StageAnchorInput {
    pub id: String,
    /// Force, in kN per bar, the anchor is tensioned to in this stage; negative for a prop
    /// pushed against what it holds.
    #[serde(default)]
    pub prestress: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StageLoadInput {
    pub id: String,
    #[serde(default = "one")]
    pub factor: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RegionWaterInput {
    pub region: String,
    /// The water level of this region alone; dry when absent.
    #[serde(default)]
    pub water: Option<String>,
}

/// What is there in a stage. A safety stage lists nothing: it takes the stage it starts from.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StageInput {
    pub id: String,
    pub kind: StageKind,
    /// The stage this one starts from; when absent, the last one before it that is not a safety
    /// stage.
    #[serde(default)]
    pub from: Option<String>,
    #[serde(default)]
    pub regions: Vec<String>,
    #[serde(default)]
    pub plates: Vec<String>,
    #[serde(default)]
    pub anchors: Vec<StageAnchorInput>,
    #[serde(default)]
    pub loads: Vec<StageLoadInput>,
    #[serde(default)]
    pub water: Option<String>,
    #[serde(default)]
    pub region_water: Vec<RegionWaterInput>,
    /// Displacements are counted from the start of this stage.
    #[serde(default)]
    pub reset_displacements: bool,
    #[serde(default)]
    pub pore: PoreInput,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FinerInput {
    pub at: [f64; 2],
    pub size: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct MeshInput {
    /// Side of a triangle away from where the mesh is finer; 6 % of the model's diagonal when
    /// absent.
    pub size: Option<f64>,
    /// Multiplies the size, given or not.
    pub factor: f64,
    /// 2 for triangles of six nodes, 4 for fifteen.
    pub order: usize,
    pub finer: Vec<FinerInput>,
    /// Finer at the ends of loaded strips and of plates.
    pub refine_ends: bool,
}

impl Default for MeshInput {
    fn default() -> Self {
        MeshInput { size: None, factor: 1.0, order: 2, finer: Vec::new(), refine_ends: true }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct SafetyInput {
    /// The factor of safety is found to within this much.
    pub tolerance: f64,
    /// Above this factor the ground is taken not to fail.
    pub upper: f64,
    pub max_iterations: usize,
}

impl Default for SafetyInput {
    fn default() -> Self {
        SafetyInput { tolerance: 0.01, upper: 10.0, max_iterations: 60 }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct OptionsInput {
    /// Weight of water per unit volume.
    pub water_weight: f64,
    pub control: Control,
    pub safety: SafetyInput,
}

impl Default for OptionsInput {
    fn default() -> Self {
        OptionsInput { water_weight: 9.81, control: Control { tolerance: 1e-4, max_iterations: 40, line_search: true, elastic_when_singular: true, ..Control::default() }, safety: SafetyInput::default() }
    }
}

fn finite(values: &[f64]) -> bool {
    values.iter().all(|v| v.is_finite())
}

fn unique<'a>(ids: impl Iterator<Item = &'a str>, what: &str) -> Result<BTreeSet<&'a str>, String> {
    let mut seen = BTreeSet::new();
    for id in ids {
        if id.is_empty() {
            return Err(format!("A {what} has no name"));
        }
        if !seen.insert(id) {
            return Err(format!("Two {what}s are called \"{id}\""));
        }
    }
    Ok(seen)
}

impl SoilInput {
    pub fn validate(&self) -> Result<(), String> {
        let materials = unique(self.materials.iter().map(|m| m.id.as_str()), "material")?;
        let regions = unique(self.regions.iter().map(|r| r.id.as_str()), "region")?;
        let plates = unique(self.plates.iter().map(|p| p.id.as_str()), "plate")?;
        let anchors = unique(self.anchors.iter().map(|a| a.id.as_str()), "anchor")?;
        let loads = unique(self.loads.iter().map(LoadInput::id), "load")?;
        let water = unique(self.water.iter().map(|w| w.id.as_str()), "water level")?;
        unique(self.watch.iter().map(|w| w.id.as_str()), "watched point")?;
        unique(self.stages.iter().map(|s| s.id.as_str()), "stage")?;
        if self.regions.is_empty() {
            return Err("The model has no ground: it needs at least one region".into());
        }
        for material in &self.materials {
            let name = &material.id;
            material.law.validate().map_err(|e| format!("Material \"{name}\": {e}"))?;
            if !(material.unit_weight >= 0.0) || !material.unit_weight.is_finite() || material.saturated_unit_weight.is_some_and(|w| !(w >= 0.0) || !w.is_finite()) {
                return Err(format!("Material \"{name}\": a unit weight cannot be negative"));
            }
            if material.k0.is_some_and(|k| !(k > 0.0) || !k.is_finite()) {
                return Err(format!("Material \"{name}\": the stress ratio at rest must be positive"));
            }
            let nu = material.law.elastic().nu;
            if material.drainage == Drainage::Undrained && !(material.undrained_poisson > nu && material.undrained_poisson < 0.5) {
                return Err(format!("Material \"{name}\": undrained, its Poisson's ratio with the water must lie between its own ({nu}) and 0.5"));
            }
        }
        for region in &self.regions {
            if !materials.contains(region.material.as_str()) {
                return Err(format!("Region \"{}\" is of a material that is not given: \"{}\"", region.id, region.material));
            }
            if region.outline.len() < 3 || !finite(region.outline.as_flattened()) {
                return Err(format!("Region \"{}\" needs an outline of at least three points", region.id));
            }
        }
        for plate in &self.plates {
            if self.kind == PlaneKind::Axisymmetric {
                return Err("Plates are not available in an axisymmetric model".into());
            }
            if plate.path.len() < 2 || !finite(plate.path.as_flattened()) {
                return Err(format!("Plate \"{}\" needs a path of at least two points", plate.id));
            }
            if !(plate.axial_stiffness > 0.0) || !(plate.bending_stiffness > 0.0) || !(plate.weight >= 0.0) || !(plate.poisson > -1.0 && plate.poisson < 0.5) || !finite(&[plate.axial_stiffness, plate.bending_stiffness, plate.weight]) {
                return Err(format!("Plate \"{}\" needs positive stiffnesses, a weight that is not negative and a Poisson's ratio below 0.5", plate.id));
            }
        }
        for anchor in &self.anchors {
            if self.kind == PlaneKind::Axisymmetric {
                return Err("Anchors are not available in an axisymmetric model".into());
            }
            let ok = match anchor.end {
                AnchorEnd::Point(to) => finite(&to) && to != anchor.from,
                AnchorEnd::Fixed { direction, length } => finite(&direction) && direction != [0.0, 0.0] && length > 0.0 && length.is_finite(),
            };
            if !ok || !finite(&anchor.from) || !(anchor.axial_stiffness > 0.0) || !(anchor.spacing > 0.0) || !finite(&[anchor.axial_stiffness, anchor.spacing]) {
                return Err(format!("Anchor \"{}\" needs two distinct ends, or a direction and a length to a fixed point, with a positive stiffness and spacing", anchor.id));
            }
            if [anchor.tension_limit, anchor.compression_limit].iter().flatten().any(|limit| !(*limit >= 0.0) || !limit.is_finite()) {
                return Err(format!("Anchor \"{}\": the pull and the push it holds are forces that are not negative", anchor.id));
            }
        }
        for load in &self.loads {
            let ok = match load {
                LoadInput::Line { from, to, start, end, .. } => finite(from) && finite(to) && from != to && finite(start) && end.is_none_or(|e| finite(&e)),
                LoadInput::Point { at, force, moment, .. } => finite(at) && finite(force) && moment.is_finite(),
                LoadInput::Displacement { from, to, x, y, .. } => finite(from) && finite(to) && from != to && (x.is_some() || y.is_some()) && x.is_none_or(f64::is_finite) && y.is_none_or(f64::is_finite),
            };
            if !ok {
                return Err(format!("Load \"{}\" needs finite values, two distinct ends when it acts on a line, and a direction when it is a displacement", load.id()));
            }
        }
        for level in &self.water {
            if level.level.is_empty() || !finite(level.level.as_flattened()) || level.level.windows(2).any(|pair| pair[1][0] < pair[0][0]) {
                return Err(format!("Water level \"{}\" needs points from left to right", level.id));
            }
        }
        for fixity in self.fixities.iter().flatten() {
            if !finite(&fixity.from) || !finite(&fixity.to) {
                return Err("A fixity has an end that is not finite".into());
            }
        }
        if self.watch.iter().any(|w| !finite(&w.at)) {
            return Err("A watched point is not finite".into());
        }
        if !(self.options.water_weight > 0.0) || !self.options.water_weight.is_finite() {
            return Err("The unit weight of water must be positive".into());
        }
        let safety = &self.options.safety;
        if !(safety.tolerance > 0.0) || !(safety.upper > 1.0) || safety.max_iterations == 0 {
            return Err("The search for the factor of safety needs a positive tolerance, an upper bound above one and iterations".into());
        }
        if !(self.mesh.factor > 0.0) || self.mesh.size.is_some_and(|s| !(s > 0.0)) || ![1, 2, 4].contains(&self.mesh.order) {
            return Err("The mesh needs a positive size and triangles of order 1, 2 or 4".into());
        }
        if self.stages.is_empty() {
            return Err("The model has no stages".into());
        }
        let mut before: BTreeSet<&str> = BTreeSet::new();
        for (k, stage) in self.stages.iter().enumerate() {
            let name = &stage.id;
            let initial = matches!(stage.kind, StageKind::K0 | StageKind::Gravity);
            if initial != (k == 0) {
                return Err(if k == 0 { format!("The first stage, \"{name}\", must set the stresses at rest: by the depth (K0) or by gravity") } else { format!("Stage \"{name}\" sets the stresses at rest, which only the first stage does") });
            }
            if let Some(from) = &stage.from {
                if k == 0 || !before.contains(from.as_str()) {
                    return Err(format!("Stage \"{name}\" starts from \"{from}\", which is not a stage before it"));
                }
                if self.stages[..k].iter().any(|s| &s.id == from && s.kind == StageKind::Safety) {
                    return Err(format!("Stage \"{name}\" starts from \"{from}\", which finds a factor of safety and leaves the ground failed: start from the stage before it"));
                }
            }
            if stage.kind == StageKind::Safety {
                if !stage.regions.is_empty() || !stage.plates.is_empty() || !stage.anchors.is_empty() || !stage.loads.is_empty() || stage.water.is_some() || !stage.region_water.is_empty() {
                    return Err(format!("Stage \"{name}\" finds a factor of safety: it takes what is there in the stage it starts from and lists nothing of its own"));
                }
                before.insert(name);
                continue;
            }
            if stage.regions.is_empty() {
                return Err(format!("Stage \"{name}\" has no ground"));
            }
            unique(stage.regions.iter().map(String::as_str), "region of a stage")?;
            unique(stage.plates.iter().map(String::as_str), "plate of a stage")?;
            unique(stage.anchors.iter().map(|a| a.id.as_str()), "anchor of a stage")?;
            unique(stage.loads.iter().map(|l| l.id.as_str()), "load of a stage")?;
            unique(stage.region_water.iter().map(|w| w.region.as_str()), "region with its own water level")?;
            let missing = stage.regions.iter().find(|r| !regions.contains(r.as_str())).map(|r| ("region", r))
                .or(stage.plates.iter().find(|p| !plates.contains(p.as_str())).map(|p| ("plate", p)))
                .or(stage.anchors.iter().find(|a| !anchors.contains(a.id.as_str())).map(|a| ("anchor", &a.id)))
                .or(stage.loads.iter().find(|l| !loads.contains(l.id.as_str())).map(|l| ("load", &l.id)))
                .or(stage.water.iter().find(|w| !water.contains(w.as_str())).map(|w| ("water level", w)))
                .or(stage.region_water.iter().find(|w| !regions.contains(w.region.as_str())).map(|w| ("region", &w.region)))
                .or(stage.region_water.iter().filter_map(|w| w.water.as_ref()).find(|w| !water.contains(w.as_str())).map(|w| ("water level", w)));
            if let Some((what, id)) = missing {
                return Err(format!("Stage \"{name}\" has a {what} that is not given: \"{id}\""));
            }
            if stage.anchors.iter().any(|a| a.prestress.is_some_and(|p| !p.is_finite())) || stage.loads.iter().any(|l| !l.factor.is_finite()) {
                return Err(format!("Stage \"{name}\" has a prestress or a load factor that is not finite"));
            }
            before.insert(name);
        }
        Ok(())
    }
}
