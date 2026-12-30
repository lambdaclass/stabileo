use crate::types::unique_table;
/// Time-dependent structural solver for creep and shrinkage.
///
/// Steps through time intervals, computing creep strains from sustained stress
/// and shrinkage strains from drying, then applying as equivalent thermal loads.
///
/// Uses the age-adjusted effective modulus method (AEMM) per Bazant (1972):
///   E_eff(t, t0) = E_c(t0) / (1 + χ(t,t0) × φ(t,t0))
/// where χ ≈ 0.8 is the aging coefficient.
///
/// References:
/// - Bazant, Z.P. (1972). "Prediction of concrete creep effects..."
/// - Gilbert & Ranzi (2011). "Time-Dependent Behaviour of Concrete Structures"
/// - EN 1992-1-1 (EC2) Annex B: Creep and shrinkage

use std::collections::HashMap;
use serde::{Serialize, Deserialize};
use crate::types::*;
use super::linear;
use super::dof::DofNumbering;

/// Creep/shrinkage material parameters for concrete elements.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConcreteCreepParams {
    /// Mean cylinder strength at 28 days, fcm = fck + 8 (MPa)
    pub fc: f64,
    /// Relative humidity (%, e.g., 70)
    pub rh: f64,
    /// Notional size h0 = 2*Ac/u (mm)
    pub h0: f64,
    /// Age at loading (days)
    #[serde(default = "default_t0")]
    pub t0: f64,
    /// Cement class: "S" (slow), "N" (normal), "R" (rapid)
    #[serde(default = "default_cement")]
    pub cement_class: String,
}

fn default_t0() -> f64 { 28.0 }
fn default_cement() -> String { "N".into() }

/// Time step definition.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TimeStep {
    /// Time at end of step (days from casting)
    pub t_days: f64,
    /// Additional loads applied at this time step (optional)
    #[serde(default)]
    pub additional_loads: Vec<SolverLoad>,
}

/// Input for time-dependent analysis.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreepShrinkageInput {
    pub solver: SolverInput,
    /// Concrete creep parameters per material ID
    #[serde(deserialize_with = "unique_table::creep_params")]
    pub creep_params: HashMap<String, ConcreteCreepParams>,
    /// Time steps to analyze
    pub time_steps: Vec<TimeStep>,
    /// Aging coefficient χ (default 0.8)
    #[serde(default = "default_chi")]
    pub aging_coefficient: f64,
}

fn default_chi() -> f64 { 0.8 }

/// Per-step result.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TimeStepResult {
    pub t_days: f64,
    pub displacements: Vec<Displacement>,
    pub reactions: Vec<Reaction>,
    pub element_forces: Vec<ElementForces>,
    /// Creep coefficient φ(t, t0)
    pub creep_coefficient: f64,
    /// Shrinkage strain ε_sh(t)
    pub shrinkage_strain: f64,
}

/// Result of time-dependent analysis.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreepShrinkageResult {
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub structured_diagnostics: Vec<StructuredDiagnostic>,
    pub steps: Vec<TimeStepResult>,
    pub converged: bool,
}

/// The creep coefficient φ(t, t0) of EN 1992-1-1 B.1.
pub fn ec2_creep_coefficient(params: &ConcreteCreepParams, t_days: f64) -> f64 {
    let ConcreteCreepParams { fc: fcm, rh, h0, t0, .. } = *params;
    if t_days <= t0 { return 0.0; }

    let ratio = 35.0 / fcm;
    let drying = (1.0 - rh / 100.0) / (0.1 * h0.cbrt());
    let phi_rh = if fcm <= 35.0 { 1.0 + drying } else { (1.0 + drying * ratio.powf(0.7)) * ratio.powf(0.2) };

    // (B.9). The solvers refuse any other class (`validate_creep_params`); an unknown one is
    // read as "N" only for direct callers.
    let alpha = match params.cement_class.as_str() {
        "S" => -1.0,
        "R" => 1.0,
        _ => 0.0,
    };
    let t0_adj = (t0 * (9.0 / (2.0 + t0.powf(1.2)) + 1.0).powf(alpha)).max(0.5);
    let phi_0 = phi_rh * (16.8 / fcm.sqrt()) / (0.1 + t0_adj.powf(0.20));

    let alpha_3 = if fcm <= 35.0 { 1.0 } else { ratio.sqrt() };
    let beta_h = (1.5 * (1.0 + (0.012 * rh).powi(18)) * h0 + 250.0 * alpha_3).min(1500.0 * alpha_3);
    let dt = t_days - t0;
    phi_0 * (dt / (beta_h + dt)).powf(0.3)
}

/// kh of EN 1992-1-1 Table 3.3, interpolated.
fn ec2_kh(h0: f64) -> f64 {
    const POINTS: [(f64, f64); 4] = [(100.0, 1.0), (200.0, 0.85), (300.0, 0.75), (500.0, 0.70)];
    if h0 <= POINTS[0].0 { return POINTS[0].1; }
    for w in POINTS.windows(2) {
        let ((x0, y0), (x1, y1)) = (w[0], w[1]);
        if h0 <= x1 { return y0 + (y1 - y0) * (h0 - x0) / (x1 - x0); }
    }
    POINTS[3].1
}

/// The shrinkage strain ε_cs(t) of EN 1992-1-1 3.1.4(6) and B.2, a shortening: the autogenous part
/// grows from casting, the drying part from the end of curing at 3 days.
pub fn ec2_shrinkage_strain(params: &ConcreteCreepParams, t_days: f64) -> f64 {
    let ConcreteCreepParams { fc: fcm, rh, h0, .. } = *params;
    let t_s = 3.0;
    if t_days <= 0.0 { return 0.0; }

    let (alpha_ds1, alpha_ds2) = match params.cement_class.as_str() {
        "S" => (3.0, 0.13),
        "R" => (6.0, 0.11),
        _ => (4.0, 0.12),
    };
    let beta_rh = 1.55 * (1.0 - (rh / 100.0).powi(3));
    let eps_cd0 = 0.85 * (220.0 + 110.0 * alpha_ds1) * (-alpha_ds2 * fcm / 10.0).exp() * 1e-6 * beta_rh;
    let dt = (t_days - t_s).max(0.0);
    let beta_ds = dt / (dt + 0.04 * h0.powf(1.5));

    let eps_ca_inf = 2.5 * (fcm - 18.0).max(0.0) * 1e-6;
    let beta_as = 1.0 - (-0.2 * t_days.sqrt()).exp();

    beta_ds * ec2_kh(h0) * eps_cd0 + beta_as * eps_ca_inf
}

/// Accepted cement classes (EN 1992-1-1 B.1).
pub const CEMENT_CLASSES: [&str; 3] = ["S", "N", "R"];

/// Refuse an unknown cement class instead of silently using "N".
fn validate_creep_params(params: &HashMap<String, ConcreteCreepParams>) -> Result<(), String> {
    let mut keys: Vec<&String> = params.keys().collect();
    keys.sort();
    for k in keys {
        let c = &params[k].cement_class;
        if !CEMENT_CLASSES.contains(&c.as_str()) {
            return Err(format!(
                "creep parameters of material {k}: unknown cement class '{c}'; accepted: {}",
                CEMENT_CLASSES.join(", ")
            ));
        }
    }
    Ok(())
}

/// Solve time-dependent 2D analysis with creep and shrinkage.
pub fn solve_creep_shrinkage_2d(input: &CreepShrinkageInput) -> Result<CreepShrinkageResult, String> {
    super::linear::validate_input_2d(&input.solver)?;
    validate_creep_params(&input.creep_params)?;

    let dof_num = DofNumbering::build_2d(&input.solver);
    if dof_num.n_free == 0 {
        return Err("No free DOFs".into());
    }

    // Sort time steps
    let mut steps = input.time_steps.clone();
    steps.sort_by(|a, b| a.t_days.partial_cmp(&b.t_days).unwrap());

    // Build O(1) lookup maps by numeric id
    let node_by_id: HashMap<usize, &SolverNode> =
        crate::ordered::values(&input.solver.nodes).map(|n| (n.id, n)).collect();
    let section_by_id: HashMap<usize, &SolverSection> =
        crate::ordered::values(&input.solver.sections).map(|s| (s.id, s)).collect();
    let material_by_id: HashMap<usize, &SolverMaterial> =
        crate::ordered::values(&input.solver.materials).map(|m| (m.id, m)).collect();

    // Initial elastic solution (used for sustained stress baseline). The
    // structure is prepared once: only the load vector changes between steps
    // (the age-adjusted modulus enters through equivalent loads, not
    // stiffness), so each step is one load vector and a back-substitution,
    // not a fresh assembly and factorization.
    //
    // Only without constraints: `prepare_static_2d` is the unconstrained solve, and a model
    // with a diaphragm or a tie must go through `solve_2d`, which hands it to the
    // constrained solver — prepared, every step came back with the constraints ignored.
    let prepared = if input.solver.constraints.is_empty() {
        Some(linear::prepare_static_2d(&input.solver)?)
    } else {
        None
    };
    let solve = |loads: &[SolverLoad]| match &prepared {
        Some(p) => p.solve_loads(loads),
        None => {
            let mut step = input.solver.clone();
            step.loads = loads.to_vec();
            linear::solve_2d(&step)
        }
    };
    let mut structured_diagnostics = solve(&input.solver.loads)?.structured_diagnostics;

    let mut results = Vec::new();
    let cumulative_creep_loads: Vec<SolverLoad> = Vec::new();

    for step in &steps {
        let t = step.t_days;

        // Compute creep and shrinkage for each material
        let mut max_phi = 0.0_f64;
        let mut max_eps_sh = 0.0_f64;

        // Build creep/shrinkage equivalent loads
        let mut cs_loads = Vec::new();

        for elem in crate::ordered::values(&input.solver.elements) {
            let mat_key = elem.material_id.to_string();
            let params = match input.creep_params.get(&mat_key) {
                Some(p) => p,
                None => continue,
            };

            let phi = ec2_creep_coefficient(params, t);
            let eps_sh = ec2_shrinkage_strain(params, t);
            max_phi = max_phi.max(phi);
            max_eps_sh = max_eps_sh.max(eps_sh.abs());

            let sec = match section_by_id.get(&elem.section_id) {
                Some(s) => s,
                None => continue,
            };

            let mat = match material_by_id.get(&elem.material_id) {
                Some(m) => m,
                None => continue,
            };

            let e_c = mat.e * 1000.0; // kN/m²

            // Age-adjusted effective modulus
            let e_eff = e_c / (1.0 + input.aging_coefficient * phi);

            // Shrinkage equivalent load: N_sh = E_eff * A * ε_sh (compressive)
            let n_sh = e_eff * sec.a * eps_sh;

            // Apply as axial load on element (via distributed)
            // Convert to equivalent nodal forces
            let ni = node_by_id.get(&elem.node_i).unwrap();
            let nj = node_by_id.get(&elem.node_j).unwrap();
            let dx = nj.x - ni.x;
            let dy = nj.z - ni.z;
            let l = (dx * dx + dy * dy).sqrt();
            let cos = dx / l;
            let sin = dy / l;

            // Shrinkage causes uniform compressive force → equivalent nodal loads
            cs_loads.push(SolverLoad::Nodal(SolverNodalLoad {
                node_id: elem.node_i,
                fx: n_sh * cos,
                fz: n_sh * sin,
                my: 0.0,
            }));
            cs_loads.push(SolverLoad::Nodal(SolverNodalLoad {
                node_id: elem.node_j,
                fx: -n_sh * cos,
                fz: -n_sh * sin,
                my: 0.0,
            }));
        }

        // Build the step's load vector: the model's loads plus creep/shrinkage
        let mut step_loads = input.solver.loads.clone();
        step_loads.extend(cs_loads);
        step_loads.extend(cumulative_creep_loads.clone());
        step_loads.extend(step.additional_loads.clone());

        let step_results = solve(&step_loads)?;
        crate::known_issues::attach(&mut structured_diagnostics, step_results.structured_diagnostics);

        results.push(TimeStepResult {
            t_days: t,
            displacements: step_results.displacements,
            reactions: step_results.reactions,
            element_forces: step_results.element_forces,
            creep_coefficient: max_phi,
            shrinkage_strain: max_eps_sh,
        });
    }

    Ok(CreepShrinkageResult {
        structured_diagnostics,
        steps: results,
        converged: true,
    })
}

/// Time step definition for 3D analysis.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TimeStep3D {
    pub t_days: f64,
    #[serde(default)]
    pub additional_loads: Vec<SolverLoad3D>,
}

/// Input for time-dependent 3D analysis.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreepShrinkageInput3D {
    #[serde(deserialize_with = "crate::types::units::deserialize_input_3d")]
    pub solver: SolverInput3D,
    #[serde(deserialize_with = "unique_table::creep_params")]
    pub creep_params: HashMap<String, ConcreteCreepParams>,
    pub time_steps: Vec<TimeStep3D>,
    #[serde(default = "default_chi")]
    pub aging_coefficient: f64,
}

/// Per-step result (3D).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TimeStepResult3D {
    pub t_days: f64,
    pub displacements: Vec<Displacement3D>,
    pub reactions: Vec<Reaction3D>,
    pub element_forces: Vec<ElementForces3D>,
    pub creep_coefficient: f64,
    pub shrinkage_strain: f64,
}

/// Result of 3D time-dependent analysis.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreepShrinkageResult3D {
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub structured_diagnostics: Vec<StructuredDiagnostic>,
    pub steps: Vec<TimeStepResult3D>,
    pub converged: bool,
}

/// Solve time-dependent 3D analysis with creep and shrinkage.
pub fn solve_creep_shrinkage_3d(input: &CreepShrinkageInput3D) -> Result<CreepShrinkageResult3D, String> {
    super::linear::validate_input_3d(&input.solver)?;
    validate_creep_params(&input.creep_params)?;

    let dof_num = DofNumbering::build_3d(&input.solver);
    if dof_num.n_free == 0 {
        return Err("No free DOFs".into());
    }

    let mut steps = input.time_steps.clone();
    steps.sort_by(|a, b| a.t_days.partial_cmp(&b.t_days).unwrap());

    // Build O(1) lookup maps by numeric id
    let node_by_id: HashMap<usize, &SolverNode3D> =
        crate::ordered::values(&input.solver.nodes).map(|n| (n.id, n)).collect();
    let section_by_id: HashMap<usize, &SolverSection3D> =
        crate::ordered::values(&input.solver.sections).map(|s| (s.id, s)).collect();
    let material_by_id: HashMap<usize, &SolverMaterial> =
        crate::ordered::values(&input.solver.materials).map(|m| (m.id, m)).collect();

    // Initial elastic solution (used for sustained stress baseline). As in
    // 2D, the structure is prepared once and each step re-solves loads only.
    // Constraints go through `solve_3d`, for the same reason.
    let prepared = if input.solver.constraints.is_empty() {
        Some(linear::prepare_static_3d(&input.solver)?)
    } else {
        None
    };
    let solve = |loads: &[SolverLoad3D]| match &prepared {
        Some(p) => p.solve_loads(loads),
        None => {
            let mut step = input.solver.clone();
            step.loads = loads.to_vec();
            linear::solve_3d(&step)
        }
    };
    let mut structured_diagnostics = solve(&input.solver.loads)?.structured_diagnostics;

    let mut results = Vec::new();
    let cumulative_creep_loads: Vec<SolverLoad3D> = Vec::new();

    for step in &steps {
        let t = step.t_days;

        let mut max_phi = 0.0_f64;
        let mut max_eps_sh = 0.0_f64;
        let mut cs_loads = Vec::new();

        for elem in crate::ordered::values(&input.solver.elements) {
            let mat_key = elem.material_id.to_string();
            let params = match input.creep_params.get(&mat_key) {
                Some(p) => p,
                None => continue,
            };

            let phi = ec2_creep_coefficient(params, t);
            let eps_sh = ec2_shrinkage_strain(params, t);
            max_phi = max_phi.max(phi);
            max_eps_sh = max_eps_sh.max(eps_sh.abs());

            let sec = match section_by_id.get(&elem.section_id) {
                Some(s) => s,
                None => continue,
            };

            let mat = match material_by_id.get(&elem.material_id) {
                Some(m) => m,
                None => continue,
            };

            let e_c = mat.e * 1000.0;
            let e_eff = e_c / (1.0 + input.aging_coefficient * phi);
            let n_sh = e_eff * sec.a * eps_sh;

            let ni = node_by_id.get(&elem.node_i).unwrap();
            let nj = node_by_id.get(&elem.node_j).unwrap();
            let dx = nj.x - ni.x;
            let dy = nj.y - ni.y;
            let dz = nj.z - ni.z;
            let l = (dx * dx + dy * dy + dz * dz).sqrt();
            let dir = [dx / l, dy / l, dz / l];

            cs_loads.push(SolverLoad3D::Nodal(SolverNodalLoad3D {
                node_id: elem.node_i,
                fx: n_sh * dir[0],
                fy: n_sh * dir[1],
                fz: n_sh * dir[2],
                mx: 0.0, my: 0.0, mz: 0.0,
                bw: None,
            }));
            cs_loads.push(SolverLoad3D::Nodal(SolverNodalLoad3D {
                node_id: elem.node_j,
                fx: -n_sh * dir[0],
                fy: -n_sh * dir[1],
                fz: -n_sh * dir[2],
                mx: 0.0, my: 0.0, mz: 0.0,
                bw: None,
            }));
        }

        let mut step_loads = input.solver.loads.clone();
        step_loads.extend(cs_loads);
        step_loads.extend(cumulative_creep_loads.clone());
        step_loads.extend(step.additional_loads.clone());

        let step_results = solve(&step_loads)?;
        crate::known_issues::attach(&mut structured_diagnostics, step_results.structured_diagnostics);

        results.push(TimeStepResult3D {
            t_days: t,
            displacements: step_results.displacements,
            reactions: step_results.reactions,
            element_forces: step_results.element_forces,
            creep_coefficient: max_phi,
            shrinkage_strain: max_eps_sh,
        });
    }

    Ok(CreepShrinkageResult3D {
        structured_diagnostics,
        steps: results,
        converged: true,
    })
}
