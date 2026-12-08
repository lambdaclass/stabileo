//! Incremental-iterative solution of a model under a load that grows with a factor λ from 0 to
//! 1: `base + λ·reference` forces and `λ·motion` prescribed displacements. Steps adapt to the
//! iterations they need; with arc-length control λ is an unknown of each step, so the solution
//! follows the equilibrium path through a limit load.

use serde::{Deserialize, Serialize};

use super::dof::{Dof, Group, Reduction};
use super::element::{Context, TangentKind};
use super::model::Model;
use super::system::{ElementMap, Factor, SparseSystem, Storage};

#[derive(Debug, Clone, Default)]
pub struct Loading {
    /// Forces on every degree of freedom that do not grow.
    pub base: Vec<f64>,
    /// Forces at λ = 1, on top of `base`.
    pub reference: Vec<f64>,
    /// Prescribed displacement increments at λ = 1, from where the solve starts.
    pub motion: Vec<(u32, f64)>,
}

impl Loading {
    pub fn new(n_dofs: usize) -> Self {
        Loading { base: vec![0.0; n_dofs], reference: vec![0.0; n_dofs], motion: Vec::new() }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum TangentUpdate {
    #[default]
    EveryIteration,
    EveryStep,
    /// The elastic stiffness, factorized once.
    Never,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Control {
    /// Out-of-balance force over the forces in play, both weighted by the flexibility of each
    /// unknown so forces, moments and flows add up as energies whatever the units.
    pub tolerance: f64,
    pub max_iterations: usize,
    pub first_step: f64,
    pub min_step: f64,
    pub max_step: f64,
    pub max_steps: usize,
    pub desired_iterations: usize,
    pub tangent: TangentUpdate,
    pub line_search: bool,
    pub arc_length: bool,
    /// Stiffness along the path over the initial one below which the model has collapsed.
    pub collapse_stiffness: f64,
    /// When the tangent is singular, go on with the elastic stiffness for that iteration instead
    /// of giving the step up. For ground: soil at its apex beside a bared face has no tangent
    /// stiffness and is no mechanism. Off, a singular tangent is reported with where it is.
    pub elastic_when_singular: bool,
}

impl Default for Control {
    fn default() -> Self {
        Control {
            tolerance: 1e-5,
            max_iterations: 30,
            first_step: 0.25,
            min_step: 1e-6,
            max_step: 1.0,
            max_steps: 500,
            desired_iterations: 6,
            tangent: TangentUpdate::EveryIteration,
            line_search: false,
            arc_length: false,
            collapse_stiffness: 1e-3,
            elastic_when_singular: false,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Stop {
    Completed,
    /// The path flattened: the load cannot grow further.
    Collapse,
    StepTooSmall,
    StepLimit,
    /// The caller, watching each step, asked for no more.
    Halted,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StepReport {
    pub load_factor: f64,
    pub iterations: usize,
    /// Stiffness along the path over that of the first step.
    pub stiffness: f64,
    pub positive_definite: bool,
    /// The out-of-balance force the step was accepted at, over the forces in play.
    pub residual: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Outcome {
    pub stop: Stop,
    /// Load factor of the state the model is left in.
    pub load_factor: f64,
    pub peak_load_factor: f64,
    pub steps: Vec<StepReport>,
    pub iterations: usize,
    /// Why the last attempted step failed, when one did.
    pub failure: Option<String>,
    /// The node and the unknown at which the tangent lost its stiffness, when that is why.
    #[serde(skip)]
    pub singular: Option<(usize, Dof)>,
}

impl Outcome {
    pub fn completed(&self) -> bool {
        self.stop == Stop::Completed
    }
}

struct Workspace<'a> {
    model: &'a mut Model,
    reduction: &'a Reduction,
    maps: Vec<ElementMap>,
    system: SparseSystem,
    base: Vec<f64>,
    reference: Vec<f64>,
    motion: &'a [(u32, f64)],
    start: Vec<f64>,
    rate: Vec<f64>,
    moves: bool,
    residual: Vec<f64>,
    flux: Vec<f64>,
    load_rate: Vec<f64>,
    /// Diagonal of the last tangent assembled.
    diagonal: Vec<f64>,
    factor: Option<Factor>,
    translation: Vec<bool>,
    /// The out-of-balance measure of the last assembly.
    measure: f64,
}

impl<'a> Workspace<'a> {
    fn new(model: &'a mut Model, reduction: &'a Reduction, loading: &'a Loading) -> Result<Self, String> {
        let n_dofs = model.dofs.len();
        if reduction.n_dofs() != n_dofs || loading.base.len() != n_dofs || loading.reference.len() != n_dofs {
            return Err("The loading and the constraints must cover every degree of freedom of the model".into());
        }
        if loading.base.iter().chain(&loading.reference).any(|v| !v.is_finite()) || loading.motion.iter().any(|&(_, v)| !v.is_finite()) {
            return Err("The loading has a value that is not finite".into());
        }
        for &(dof, _) in &loading.motion {
            if !reduction.prescribed().contains(&dof) {
                return Err(format!("Degree of freedom {dof} is given a motion but is not prescribed"));
            }
        }
        let maps: Vec<ElementMap> = model.elements.iter().map(|e| ElementMap::new(e.dofs(&model.dofs), reduction)).collect();
        let storage = if model.symmetric() {
            Storage::Symmetric
        } else if model.symmetric_now() {
            Storage::Either
        } else {
            Storage::General
        };
        let system = SparseSystem::new(reduction.n_eq, maps.iter(), storage);
        let n = reduction.n_eq;
        let (mut base, mut reference) = (vec![0.0; n], vec![0.0; n]);
        reduction.reduce(&loading.base, &mut base);
        reduction.reduce(&loading.reference, &mut reference);
        let mut rate = vec![0.0; n_dofs];
        for &(dof, value) in &loading.motion {
            rate[dof as usize] = value;
        }
        reduction.apply_ties(&mut rate);
        let moves = rate.iter().any(|&v| v != 0.0);
        let translation = (0..n).map(|e| reduction.group(e) == Group::Force).collect();
        let start = model.u.clone();
        Ok(Workspace { model, reduction, maps, system, base, reference, motion: &loading.motion, start, rate, moves, residual: vec![0.0; n], flux: vec![0.0; n], load_rate: vec![0.0; n], diagonal: vec![0.0; n], factor: None, translation, measure: f64::INFINITY })
    }

    fn place_motion(&mut self, lambda: f64) {
        for &(dof, value) in self.motion {
            self.model.u[dof as usize] = self.start[dof as usize] + lambda * value;
        }
        self.reduction.apply_ties(&mut self.model.u);
    }

    /// Residual at the current displacements and load factor, and its size over the forces in
    /// play. With `tangent` the system matrix and the derivative of the residual with respect
    /// to the load factor are assembled too.
    fn assemble(&mut self, lambda: f64, tangent: Option<TangentKind>) -> Result<f64, String> {
        let n = self.reduction.n_eq;
        self.residual.fill(0.0);
        self.flux.fill(0.0);
        self.model.internal_force.fill(0.0);
        if tangent.is_some() {
            self.system.clear(!self.model.symmetric_now());
            self.load_rate.copy_from_slice(&self.reference);
            self.diagonal.fill(0.0);
        }
        let (mut u, mut du, mut f, mut k, mut v) = (Vec::new(), Vec::new(), Vec::new(), Vec::new(), Vec::new());
        let ctx = Context { nodes: &self.model.nodes, materials: &self.model.materials };
        for (element, map) in self.model.elements.iter_mut().zip(&self.maps) {
            let m = map.dofs.len();
            u.resize(m, 0.0);
            du.resize(m, 0.0);
            f.resize(m, 0.0);
            map.gather(&self.model.u, &mut u);
            map.gather(&self.model.committed_u, &mut du);
            for i in 0..m {
                du[i] = u[i] - du[i];
            }
            match tangent {
                Some(kind) => {
                    k.resize(m * m, 0.0);
                    element.evaluate(&ctx, &u, &du, &mut f, Some((kind, &mut k)))?;
                    self.system.add(map, &k);
                    for &(a, e, c) in &map.entries {
                        self.diagonal[e as usize] += c * c * k[a as usize * m + a as usize];
                    }
                    if self.moves {
                        v.resize(m, 0.0);
                        map.gather(&self.rate, &mut v);
                        if v.iter().any(|&x| x != 0.0) {
                            for &(a, e, c) in &map.entries {
                                let kv: f64 = (0..m).map(|b| k[a as usize * m + b] * v[b]).sum();
                                self.load_rate[e as usize] -= c * kv;
                            }
                        }
                    }
                }
                None => element.evaluate(&ctx, &u, &du, &mut f, None)?,
            }
            for (local, &d) in map.dofs.iter().enumerate() {
                self.model.internal_force[d as usize] += f[local];
            }
            for &(a, e, c) in &map.entries {
                let v = c * f[a as usize];
                self.residual[e as usize] -= v;
                self.flux[e as usize] += v.abs();
            }
        }
        let (mut num, mut den) = (0.0, 0.0);
        for e in 0..n {
            let external = self.base[e] + lambda * self.reference[e];
            self.residual[e] += external;
            let flux = self.flux[e] + external.abs();
            let stiffness = self.diagonal[e].abs();
            if stiffness > 0.0 {
                num += self.residual[e] * self.residual[e] / stiffness;
                den += flux * flux / stiffness;
            }
        }
        let measure = if num > 0.0 { if den > 0.0 { (num / den).sqrt() } else { f64::INFINITY } } else { 0.0 };
        if measure.is_nan() {
            return Err("The residual is not a number".into());
        }
        self.measure = measure;
        Ok(measure)
    }

    fn tangent_kind(control: &Control) -> TangentKind {
        if control.tangent == TangentUpdate::Never { TangentKind::Elastic } else { TangentKind::Consistent }
    }

    /// Factorize the tangent assembled at `lambda`.
    fn factorize(&mut self, lambda: f64, control: &Control) -> Result<(), String> {
        match self.system.factorize() {
            Ok(factor) => self.factor = Some(factor),
            Err(_) if control.elastic_when_singular && control.tangent != TangentUpdate::Never => {
                self.assemble(lambda, Some(TangentKind::Elastic))?;
                self.factor = Some(self.system.factorize()?);
            }
            Err(e) => return Err(e),
        }
        Ok(())
    }

    fn solve(&self, rhs: &[f64]) -> Vec<f64> {
        self.factor.as_ref().expect("a factorized tangent").solve(rhs)
    }

    fn dot(&self, a: &[f64], b: &[f64]) -> f64 {
        (0..a.len()).filter(|&e| self.translation[e]).map(|e| a[e] * b[e]).sum()
    }

    fn singular(&self) -> Option<(usize, Dof)> {
        let equation = self.system.singular_equation()? as u32;
        let dofs = &self.model.dofs;
        (0..dofs.len() as u32).find(|&d| self.reduction.equation(d) == Some(equation)).map(|d| (dofs.node(d), dofs.kind(d)))
    }

    /// Back to the committed displacements. The elements' trial states and the internal forces
    /// stay those of the attempt until the next assembly.
    fn rollback(&mut self) {
        let committed = self.model.committed_u.clone();
        self.model.u.copy_from_slice(&committed);
    }

    fn commit(&mut self) {
        for element in self.model.elements.iter_mut() {
            element.commit();
        }
        let u = self.model.u.clone();
        self.model.committed_u.copy_from_slice(&u);
    }

    fn search(&mut self, lambda: f64, delta: &[f64], measure: f64) -> Result<(), String> {
        let mut taken = 0.0;
        for s in [1.0, 0.5, 0.25, 0.125] {
            self.reduction.add_correction(&mut self.model.u, delta, s - taken);
            taken = s;
            if s == 0.125 {
                break;
            }
            match self.assemble(lambda, None) {
                Ok(next) if next < measure => break,
                _ => {}
            }
        }
        Ok(())
    }

    /// From the committed state at `lambda` to equilibrium at `target`: a predictor with the
    /// tangent of the committed state, which carries the prescribed motion through the stiffness
    /// instead of imposing it on a field that has not moved yet, then corrections at fixed load.
    /// `Ok(None)` when the iterations run out.
    fn load_step(&mut self, lambda: f64, target: f64, control: &Control) -> Result<Option<usize>, String> {
        let kind = Self::tangent_kind(control);
        let wants = control.tangent != TangentUpdate::Never || self.factor.is_none();
        self.assemble(lambda, wants.then_some(kind))?;
        if wants {
            self.factorize(lambda, control)?;
        }
        let rhs: Vec<f64> = (0..self.residual.len()).map(|e| self.residual[e] + (target - lambda) * self.load_rate[e]).collect();
        let delta = self.solve(&rhs);
        self.reduction.add_correction(&mut self.model.u, &delta, 1.0);
        self.place_motion(target);

        let mut first = f64::INFINITY;
        for iteration in 1..=control.max_iterations {
            let wants = control.tangent == TangentUpdate::EveryIteration;
            let measure = self.assemble(target, wants.then_some(kind))?;
            if measure <= control.tolerance {
                return Ok(Some(iteration));
            }
            if iteration == control.max_iterations || measure > 1e8 * first.max(control.tolerance) {
                return Ok(None);
            }
            first = first.min(measure);
            if wants {
                self.factorize(target, control)?;
            }
            let delta = self.solve(&self.residual);
            if control.line_search {
                self.search(target, &delta, measure)?;
            } else {
                self.reduction.add_correction(&mut self.model.u, &delta, 1.0);
            }
        }
        Ok(None)
    }

    /// One arc-length step from the committed state at `lambda`: the load factor it reaches,
    /// the iterations, and the displacement increment on the equations.
    fn arc_step(&mut self, lambda: f64, arc: &mut Arc, step: f64, control: &Control) -> Result<Option<(f64, usize, Vec<f64>)>, String> {
        let kind = Self::tangent_kind(control);
        let wants = control.tangent != TangentUpdate::Never || self.factor.is_none();
        self.assemble(lambda, wants.then_some(kind))?;
        if wants {
            self.factorize(lambda, control)?;
        }
        let tangential = self.solve(&self.load_rate);
        let size = self.dot(&tangential, &tangential).sqrt();
        if !(size > 0.0) || !size.is_finite() {
            return Err("The load moves no free translation, so the path has no arc length to control".into());
        }
        let unit = *arc.unit.get_or_insert(size);
        let sign = match &arc.previous {
            Some(previous) if self.dot(previous, &tangential) < 0.0 => -1.0,
            _ => 1.0,
        };
        let mut d_lambda = sign * step * unit / size;
        let mut increment: Vec<f64> = tangential.iter().map(|t| d_lambda * t).collect();
        self.reduction.add_correction(&mut self.model.u, &increment, 1.0);
        self.place_motion(lambda + d_lambda);

        let mut first = f64::INFINITY;
        for iteration in 1..=control.max_iterations {
            let wants = control.tangent == TangentUpdate::EveryIteration;
            let measure = self.assemble(lambda + d_lambda, wants.then_some(kind))?;
            if measure <= control.tolerance {
                return Ok(Some((lambda + d_lambda, iteration, increment)));
            }
            if iteration == control.max_iterations || measure > 1e8 * first.max(control.tolerance) {
                return Ok(None);
            }
            first = first.min(measure);
            let tangential = if wants {
                self.factorize(lambda + d_lambda, control)?;
                self.solve(&self.load_rate)
            } else {
                tangential.clone()
            };
            let correction = self.solve(&self.residual);
            let denominator = self.dot(&increment, &tangential);
            if denominator == 0.0 {
                return Ok(None);
            }
            let dd_lambda = -self.dot(&increment, &correction) / denominator;
            let delta: Vec<f64> = (0..correction.len()).map(|e| correction[e] + dd_lambda * tangential[e]).collect();
            for e in 0..delta.len() {
                increment[e] += delta[e];
            }
            d_lambda += dd_lambda;
            self.reduction.add_correction(&mut self.model.u, &delta, 1.0);
            self.place_motion(lambda + d_lambda);
        }
        Ok(None)
    }
}

/// A model kept under forces that do not change while something else about it does between one
/// equilibrium and the next: its materials weakened step by step. The system and its ordering
/// are set up once, and the elastic stiffness is factorized once for every step that uses it.
pub struct Settling<'a> {
    w: Workspace<'a>,
    elastic_factor: bool,
}

impl<'a> Settling<'a> {
    /// `loading.base` are the forces; its reference and motion are not used.
    pub fn new(model: &'a mut Model, reduction: &'a Reduction, loading: &'a Loading) -> Result<Self, String> {
        Ok(Settling { w: Workspace::new(model, reduction, loading)?, elastic_factor: false })
    }

    pub fn model(&mut self) -> &mut Model {
        self.w.model
    }

    /// Iterate to equilibrium from the state the model is in. The iterations it took when it
    /// is found, and the state is kept; nothing when it is not, and the state is put back.
    pub fn settle(&mut self, control: &Control) -> Option<usize> {
        let elastic = control.tangent == TangentUpdate::Never;
        if elastic != self.elastic_factor {
            self.w.factor = None;
        }
        self.elastic_factor = elastic;
        match self.w.load_step(0.0, 0.0, control) {
            Ok(Some(iterations)) => {
                self.w.commit();
                Some(iterations)
            }
            _ => {
                self.w.rollback();
                None
            }
        }
    }
}

#[derive(Default)]
struct Arc {
    unit: Option<f64>,
    previous: Option<Vec<f64>>,
}

/// Bring `model` from its committed state towards λ = 1. The model is left at the last
/// converged step, whose load factor the outcome gives. `on_step` sees the model after each one.
pub fn solve(model: &mut Model, reduction: &Reduction, loading: &Loading, control: &Control, mut on_step: impl FnMut(&Model, &StepReport)) -> Result<Outcome, String> {
    solve_while(model, reduction, loading, control, |model, step| {
        on_step(model, step);
        true
    })
}

/// As `solve`, stopping after the first step for which `on_step` answers false.
pub fn solve_while(model: &mut Model, reduction: &Reduction, loading: &Loading, control: &Control, mut on_step: impl FnMut(&Model, &StepReport) -> bool) -> Result<Outcome, String> {
    if !(control.tolerance > 0.0) || control.max_iterations == 0 || !(control.first_step > 0.0) || !(control.min_step > 0.0) || !(control.max_step >= control.first_step) {
        return Err("The solution control needs a positive tolerance, iterations and step sizes with first step ≤ largest step".into());
    }
    let mut w = Workspace::new(model, reduction, loading)?;
    let mut outcome = Outcome { stop: Stop::Completed, load_factor: 0.0, peak_load_factor: 0.0, steps: Vec::new(), iterations: 0, failure: None, singular: None };
    let mut lambda = 0.0_f64;
    let mut step = control.first_step.min(1.0);
    let mut arc = Arc::default();
    let mut first_stiffness: Option<f64> = None;
    let mut flat_steps = 0;

    loop {
        if lambda >= 1.0 - 1e-12 {
            outcome.stop = Stop::Completed;
            break;
        }
        if outcome.steps.len() >= control.max_steps {
            outcome.stop = Stop::StepLimit;
            break;
        }
        let by_load = !control.arc_length || lambda + step >= 1.0 - 1e-9;
        let committed = w.model.committed_u.clone();
        let attempt = if by_load {
            let target = if lambda + step >= 1.0 - 1e-9 { 1.0 } else { lambda + step };
            w.load_step(lambda, target, control).map(|found| {
                found.map(|iterations| {
                    let increment: Vec<f64> = (0..w.model.u.len()).filter_map(|d| reduction.equation(d as u32).map(|_| w.model.u[d] - committed[d])).collect();
                    (target, iterations, increment)
                })
            })
        } else {
            w.arc_step(lambda, &mut arc, step, control)
        };
        match attempt {
            Ok(Some((reached, iterations, increment))) => {
                let travelled = w.dot(&increment, &increment).sqrt();
                let slope = if travelled > 0.0 { (reached - lambda) / travelled } else { f64::INFINITY };
                let reference = *first_stiffness.get_or_insert(slope);
                let stiffness = if reference.is_finite() && reference != 0.0 && slope.is_finite() { slope / reference } else { 1.0 };
                let positive_definite = w.factor.as_ref().is_none_or(Factor::positive_definite);
                w.commit();
                arc.previous = Some(increment);
                lambda = reached;
                outcome.iterations += iterations;
                outcome.load_factor = lambda;
                outcome.peak_load_factor = outcome.peak_load_factor.max(lambda);
                let report = StepReport { load_factor: lambda, iterations, stiffness, positive_definite, residual: w.measure };
                outcome.steps.push(report);
                outcome.failure = None;
                outcome.singular = None;
                if !on_step(w.model, &report) {
                    outcome.stop = Stop::Halted;
                    break;
                }
                if control.arc_length {
                    flat_steps = if stiffness < control.collapse_stiffness { flat_steps + 1 } else { 0 };
                    if flat_steps >= 3 {
                        outcome.stop = Stop::Collapse;
                        break;
                    }
                }
                let ratio = (control.desired_iterations as f64 / iterations.max(1) as f64).sqrt().clamp(0.5, 2.0);
                step = (step * ratio).min(control.max_step);
            }
            failed => {
                outcome.singular = if failed.is_err() { w.singular() } else { None };
                outcome.failure = Some(match failed {
                    Err(message) => message,
                    _ => format!("No equilibrium within {} iterations at a step of {step:.3e}", control.max_iterations),
                });
                w.rollback();
                step *= 0.25;
                if step < control.min_step {
                    outcome.stop = Stop::StepTooSmall;
                    break;
                }
            }
        }
    }
    if outcome.stop != Stop::Completed {
        w.rollback();
        w.assemble(lambda, None)?;
    }
    Ok(outcome)
}

/// A mode of buckling: the multiple of the loads in place at which it starts, and its shape on
/// every degree of freedom, its largest translation one.
#[derive(Debug, Clone, PartialEq)]
pub struct BucklingMode {
    pub factor: f64,
    pub shape: Vec<f64>,
}

/// The first `count` modes of buckling of `model` at its committed state: the elastic stiffness
/// there against the geometric stiffness of the stresses it carries (K·φ = λ·(−Kg)·φ), found as
/// the largest μ = 1/λ of K⁻¹·(−Kg). Modes of a negative factor, which the loads reversed would
/// set off, are left out.
pub fn buckling_modes(model: &mut Model, reduction: &Reduction, count: usize) -> Result<Vec<BucklingMode>, String> {
    let maps: Vec<ElementMap> = model.elements.iter().map(|e| ElementMap::new(e.dofs(&model.dofs), reduction)).collect();
    let n = reduction.n_eq;
    if n == 0 {
        return Ok(Vec::new());
    }
    let mut stiffness = SparseSystem::new(n, maps.iter(), Storage::Symmetric);
    let mut geometric = SparseSystem::new(n, maps.iter(), Storage::Symmetric);
    stiffness.clear(false);
    geometric.clear(false);
    let ctx = Context { nodes: &model.nodes, materials: &model.materials };
    let (mut u, mut f, mut k) = (Vec::new(), Vec::new(), Vec::new());
    let mut any = false;
    for (element, map) in model.elements.iter_mut().zip(&maps) {
        let m = map.dofs.len();
        u.resize(m, 0.0);
        f.resize(m, 0.0);
        k.resize(m * m, 0.0);
        map.gather(&model.u, &mut u);
        let zero = vec![0.0; m];
        element.evaluate(&ctx, &u, &zero, &mut f, Some((TangentKind::Elastic, &mut k)))?;
        stiffness.add(map, &k);
        if let Some(kg) = element.geometric_stiffness() {
            let negative: Vec<f64> = kg.iter().map(|v| -v).collect();
            geometric.add(map, &negative);
            any = true;
        }
    }
    if !any {
        return Ok(Vec::new());
    }
    let wanted = count.clamp(1, n);
    let Some(result) = crate::linalg::lanczos_buckling_eigen_sparse(stiffness.lower(), geometric.lower(), wanted) else {
        return Err("The modes of buckling could not be found".into());
    };
    let mut modes = Vec::new();
    let floor = 1e-10 * result.values.iter().fold(0.0f64, |a, &mu| a.max(mu));
    for (j, &mu) in result.values.iter().enumerate() {
        if !(mu > 1e-12 && mu > floor) {
            continue;
        }
        let factor = 1.0 / mu;
        let reduced: Vec<f64> = (0..n).map(|i| result.vectors[i * result.values.len() + j]).collect();
        let mut shape = vec![0.0; model.u.len()];
        reduction.add_correction(&mut shape, &reduced, 1.0);
        let largest = (0..shape.len()).filter(|&d| model.dofs.kind(d as u32).group() == Group::Force).map(|d| shape[d].abs()).fold(0.0, f64::max);
        if largest > 0.0 {
            for v in shape.iter_mut() {
                *v /= largest;
            }
        }
        modes.push(BucklingMode { factor, shape });
    }
    modes.sort_by(|a, b| a.factor.total_cmp(&b.factor));
    modes.truncate(count);
    Ok(modes)
}
