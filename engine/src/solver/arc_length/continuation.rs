use super::*;
use crate::solver::corotational::{build_planar_results, start_displacements_2d, PlaneInputs};
use crate::solver::path_following::{
    solve_by_arc_length, solve_by_displacement_control, ArcLengthControl, ArcLengthProblem,
    DisplacementControl, PathProblem, PathResponseError,
};
use crate::solver::planar_loads::PlanarLoadPath;

/// Solve using Crisfield spherical arc-length method.
pub fn solve_arc_length(input: &ArcLengthInput) -> Result<ArcLengthResult, String> {
    solve_arc_length_from(input, None)
}

/// Arc-length analysis that continues from `start` instead of the undeformed
/// state. The start model's loads stay applied and its supports stay where the
/// start state left them; the loads and prescribed support displacements of
/// `input` are the pattern the load factor scales, so equilibrium is
/// f_int(u) = f_start + λ·f_ref with each restrained DOF at u_start + λ·u_prescribed.
/// Prescribed rotations alone (no loads) are a valid pattern.
pub fn solve_arc_length_from(
    input: &ArcLengthInput,
    start: Option<&crate::solver::corotational::CorotationalStart2D>,
) -> Result<ArcLengthResult, String> {
    let mut r = solve_arc_length_contained(input, start)?;
    crate::known_issues::attach(
        &mut r.results.structured_diagnostics,
        crate::known_issues::for_2d(&input.solver, crate::known_issues::Analysis::Corotational),
    );
    Ok(r)
}

fn set_supports(u: &mut [f64], nf: usize, u_r_start: &[f64], du_support: &[f64], lambda: f64) {
    for (r, (&u0, &du)) in u_r_start.iter().zip(du_support).enumerate() {
        u[nf + r] = u0 + lambda * du;
    }
}

struct ArcLength2D<'a> {
    solver: &'a SolverInput,
    dof_num: &'a DofNumbering,
    cs: &'a Option<FreeConstraintSystem>,
    art: &'a [(usize, f64)],
    its: &'a [InclinedTransformData2D],
    metric: &'a crate::solver::convergence::EquilibriumMetric,
    sparse: bool,
    ns: usize,
    moves_supports: bool,
    f_ref: &'a [f64],
    loads: &'a PlanarLoadPath,
    f_start: &'a [f64],
    u_r_start: &'a [f64],
    du_support: &'a [f64],
    support_direction: &'a [f64],
    start_internal: &'a [f64],
    u_full: Vec<f64>,
    sparse_sym_cache: Option<SparseSymbolicCache>,
    asm_t: Option<TangentAssembly>,
    residual: Vec<f64>,
    steps: Vec<EquilibriumStep>,
}

impl ArcLength2D<'_> {
    fn set_trial_load(&mut self, lambda: f64) {
        set_supports(
            &mut self.u_full,
            self.dof_num.n_free,
            self.u_r_start,
            self.du_support,
            lambda,
        );
        if let Some(cs) = self.cs {
            cs.impose_motion(&mut self.u_full);
        }
    }

    fn reference(&self, asm_t: &TangentAssembly) -> Vec<f64> {
        let (n, nf) = (self.dof_num.n_total, self.dof_num.n_free);
        let support_direction = self.support_direction;
        let mut g = self.f_ref.to_vec();
        if self.moves_supports {
            if self.sparse {
                for ((&i, &j), &v) in asm_t
                    .trip_rows
                    .iter()
                    .zip(&asm_t.trip_cols)
                    .zip(&asm_t.trip_vals)
                {
                    if i < nf {
                        g[i] -= v * support_direction[j];
                    }
                    if i != j && j < nf {
                        g[j] -= v * support_direction[i];
                    }
                }
            } else {
                for (i, gi) in g.iter_mut().enumerate() {
                    *gi -= (0..n)
                        .map(|j| asm_t.k_t[i * n + j] * support_direction[j])
                        .sum::<f64>();
                }
            }
        }
        g
    }

    fn reduce(&self, v: &[f64]) -> Vec<f64> {
        if let Some(ref cs) = *self.cs {
            cs.reduce_vector(v)
        } else {
            v.to_vec()
        }
    }
}

impl PathProblem for ArcLength2D<'_> {
    fn unknowns(&self) -> usize {
        self.dof_num.n_free
    }

    fn linearize_at(&mut self, lambda: f64) {
        self.set_trial_load(lambda);
        self.asm_t = Some(assemble_tangent(
            self.solver,
            self.dof_num,
            &self.u_full,
            self.art,
            self.sparse,
            self.its,
        ));
    }

    fn measure(&mut self, lambda: f64) -> f64 {
        let nf = self.dof_num.n_free;
        let Some(asm_t) = self.asm_t.as_ref() else {
            return f64::INFINITY;
        };
        let applied = self.loads.at(lambda).forces();
        let residual: Vec<_> = (0..nf).map(|i| applied[i] - asm_t.f_int[i]).collect();
        let measure = self.metric.continuation_residual(
            &residual,
            &applied,
            &self.u_full[nf..],
            self.f_start,
            self.start_internal,
            self.cs.as_ref(),
        );
        self.residual = residual;
        measure
    }

    fn responses(&mut self) -> Result<(Vec<f64>, Vec<f64>), PathResponseError> {
        let (n, nf, ns) = (self.dof_num.n_total, self.dof_num.n_free, self.ns);
        let Some(asm_t) = self.asm_t.take() else {
            return Err(PathResponseError::InvalidState(
                "Arc-length analysis: no tangent assembled".into(),
            ));
        };
        let residual = std::mem::take(&mut self.residual);
        let residual_s = if let Some(ref cs) = *self.cs {
            cs.reduce_vector(&residual)
        } else {
            residual
        };
        let tangent = factor_assembled(&asm_t, n, nf, ns, self.cs, &mut self.sparse_sym_cache)
            .map_err(PathResponseError::Numerical)?;
        let du_r_s =
            solve_with_tangent(&tangent, &residual_s, ns).map_err(PathResponseError::Numerical)?;
        let du_t_s = solve_with_tangent(&tangent, &self.reduce(&self.reference(&asm_t)), ns)
            .map_err(PathResponseError::Numerical)?;
        let du_r = if let Some(ref cs) = *self.cs {
            cs.expand_solution(&du_r_s, MasterMotion::Homogeneous)
        } else {
            du_r_s
        };
        let du_t = if let Some(ref cs) = *self.cs {
            cs.expand_solution(&du_t_s, MasterMotion::Prescribed(self.du_support))
        } else {
            du_t_s
        };
        Ok((du_r, du_t))
    }

    fn advance(&mut self, step: &[f64]) {
        if let Some(cs) = self.cs {
            cs.advance_independent(&mut self.u_full, step);
        } else {
            for (displacement, increment) in self.u_full.iter_mut().zip(step) {
                *displacement += increment;
            }
        }
    }

    fn unknown(&self, index: usize) -> f64 {
        self.u_full[index]
    }

    fn record(&mut self, step: usize, lambda: f64, iterations: usize, converged: bool) {
        let n = self.dof_num.n_total;
        self.steps.push(EquilibriumStep {
            step,
            load_factor: lambda,
            control_displacement: self.u_full.get(0).copied().unwrap_or(0.0),
            converged,
            iterations,
            displacements: crate::solver::linear::build_displacements_2d(
                self.dof_num,
                &assembly::to_global(&self.u_full, n, self.its),
            ),
        });
    }
}

impl ArcLengthProblem for ArcLength2D<'_> {
    fn load_weight(&self) -> f64 {
        1.0
    }

    fn displacement_weights(&self) -> Vec<f64> {
        self.metric.displacement_weights().to_vec()
    }

    fn displacement_scale(&self, predictor: &[f64]) -> f64 {
        let free = self.metric.displacement_norm(predictor);
        if free > 0.0 {
            free
        } else {
            self.metric
                .displacement_norm_with_supports(predictor, self.du_support)
        }
    }

    fn free_displacements(&self) -> &[f64] {
        &self.u_full[..self.dof_num.n_free]
    }

    fn restore(&mut self, free_displacements: &[f64], load_factor: f64) {
        let nf = self.dof_num.n_free;
        self.u_full[..nf].copy_from_slice(free_displacements);
        self.set_trial_load(load_factor);
    }

    fn reference_response(&mut self) -> Result<Vec<f64>, String> {
        let (n, nf, ns) = (self.dof_num.n_total, self.dof_num.n_free, self.ns);
        let Some(asm_t) = self.asm_t.take() else {
            return Err("Arc-length analysis: no tangent assembled".into());
        };
        let tangent = factor_assembled(&asm_t, n, nf, ns, self.cs, &mut self.sparse_sym_cache)?;
        let du_hat_s = solve_with_tangent(&tangent, &self.reduce(&self.reference(&asm_t)), ns)?;
        Ok(if let Some(ref cs) = *self.cs {
            cs.expand_solution(&du_hat_s, MasterMotion::Prescribed(self.du_support))
        } else {
            du_hat_s
        })
    }
}

fn solve_arc_length_contained(
    input: &ArcLengthInput,
    start: Option<&crate::solver::corotational::CorotationalStart2D>,
) -> Result<ArcLengthResult, String> {
    let plane = PlaneInputs::new(&input.solver, start);
    let solver = plane.target.as_ref();
    let start = plane.start();
    let start = start.as_ref();

    crate::solver::linear::validate_input_2d(solver)?;
    crate::solver::feature_gates::refuse_2d(
        solver,
        "Arc-length analysis",
        &[crate::solver::feature_gates::Feature::ThermalLoads],
    )?;
    crate::element::connector::refuse_for_corotational_2d(solver, "Arc-length analysis")?;
    crate::solver::corotational::refuse_inclined_motion_2d(solver, start.is_some())?;

    let dof_num = DofNumbering::build_2d(solver);
    if dof_num.n_free == 0 {
        return Err("No free DOFs".into());
    }

    let n = dof_num.n_total;
    let nf = dof_num.n_free;

    let cs = FreeConstraintSystem::build_2d(solver, &dof_num)?;
    let ns = cs.as_ref().map_or(nf, |c| c.n_free_indep);

    let sparse = ns >= SPARSE_THRESHOLD;

    let asm = assembly::assemble_stiffness_2d(solver, &dof_num);
    let art = asm.artificial_stiffness_entries();
    let its = asm.inclined_transforms_2d;
    let mut u_full = match start {
        Some(start) => start_displacements_2d(solver, start, &dof_num)?,
        None => vec![0.0; n],
    };
    if u_full.iter().all(|&u| u == 0.0) {
        crate::solver::stability::refuse_axial_tips_2d(
            solver,
            &dof_num,
            cs.as_ref(),
            std::iter::empty(),
        )?;
    }
    let loads =
        PlanarLoadPath::continuation(solver, start.map(|start| start.input), &dof_num, &its);
    let f_ref_full = loads.reference().forces();
    let f_ref = &f_ref_full[..nf];
    let f_start = loads.base().forces();
    let u_r_start: Vec<f64> = u_full[nf..].to_vec();
    let du_support = crate::solver::linear::prescribed_displacements_2d(solver, &dof_num);
    let moves_supports = du_support.iter().any(|&v| v != 0.0);
    if let Some(cs) = &cs {
        cs.impose_motion(&mut u_full);
    }
    let mut support_direction = vec![0.0; n];
    support_direction[nf..].copy_from_slice(&du_support);
    if let Some(ref cs) = cs {
        cs.impose_motion(&mut support_direction);
    }
    let support_extent: Vec<_> = u_r_start
        .iter()
        .zip(&du_support)
        .map(|(a, b)| a.abs() + b.abs())
        .collect();
    let metric = crate::solver::convergence::EquilibriumMetric::for_2d_with_state(
        solver,
        &dof_num,
        cs.as_ref(),
        Some(&support_extent),
        &[],
    )?;
    let start_internal = if start.is_some() {
        crate::solver::corotational::continuation_internal_2d(solver, &dof_num, &u_full, &its, &art)
    } else {
        vec![0.0; n]
    };
    let f_ref_norm = metric.free_norm(f_ref, cs.as_ref());
    if f_ref_norm == 0.0 && !moves_supports {
        return Err("Zero reference load".into());
    }
    let mut problem = ArcLength2D {
        solver,
        dof_num: &dof_num,
        cs: &cs,
        art: &art,
        its: &its,
        metric: &metric,
        sparse,
        ns,
        moves_supports,
        f_ref,
        loads: &loads,
        f_start: &f_start,
        u_r_start: &u_r_start,
        du_support: &du_support,
        support_direction: &support_direction,
        start_internal: &start_internal,
        u_full,
        sparse_sym_cache: None,
        asm_t: None,
        residual: Vec::new(),
        steps: Vec::new(),
    };
    let outcome = solve_by_arc_length(
        &mut problem,
        &ArcLengthControl {
            max_steps: input.max_steps,
            max_iter: input.max_iter,
            tolerance: input.tolerance,
            initial_ds: input.initial_ds,
            min_ds: input.min_ds,
            max_ds: input.max_ds,
            target_iter: input.target_iter,
        },
    )?;
    let ArcLength2D { u_full, steps, .. } = problem;
    let (lambda, overall_converged, total_iters) =
        (outcome.load_factor, outcome.converged, outcome.iterations);

    let results = build_planar_results(solver, &dof_num, &u_full, &cs, &its, &loads.at(lambda))?;

    let accepted_iterations = steps.iter().map(|step| step.iterations).sum::<usize>();
    let rejected_iterations = total_iters - accepted_iterations;
    Ok(ArcLengthResult {
        results,
        steps,
        final_load_factor: lambda,
        converged: overall_converged,
        total_iterations: total_iters,
        displacement_scale: outcome.displacement_scale,
        rejected_iterations: (rejected_iterations != 0).then_some(rejected_iterations),
    })
}

/// Solve using displacement control method.
pub fn solve_displacement_control(
    input: &DisplacementControlInput,
) -> Result<DisplacementControlResult, String> {
    let mut r = solve_displacement_control_contained(input)?;
    crate::known_issues::attach(
        &mut r.results.structured_diagnostics,
        crate::known_issues::for_2d(&input.solver, crate::known_issues::Analysis::Corotational),
    );
    Ok(r)
}

struct DisplacementControl2D<'a> {
    solver: &'a SolverInput,
    dof_num: &'a DofNumbering,
    cs: &'a Option<FreeConstraintSystem>,
    art: &'a [(usize, f64)],
    its: &'a [InclinedTransformData2D],
    metric: &'a crate::solver::convergence::EquilibriumMetric,
    sparse: bool,
    ns: usize,
    ctrl: usize,
    loads: &'a PlanarLoadPath,
    f_ref_s: &'a [f64],
    u_full: Vec<f64>,
    sparse_sym_cache: Option<SparseSymbolicCache>,
    asm_t: Option<TangentAssembly>,
    residual: Vec<f64>,
    steps: Vec<EquilibriumStep>,
}

impl PathProblem for DisplacementControl2D<'_> {
    fn unknowns(&self) -> usize {
        self.dof_num.n_free
    }

    fn linearize_at(&mut self, _: f64) {
        self.asm_t = Some(assemble_tangent(
            self.solver,
            self.dof_num,
            &self.u_full,
            self.art,
            self.sparse,
            self.its,
        ));
    }

    fn measure(&mut self, lambda: f64) -> f64 {
        let nf = self.dof_num.n_free;
        let Some(asm_t) = self.asm_t.as_ref() else {
            return f64::INFINITY;
        };
        let applied = self.loads.at(lambda).forces();
        let residual: Vec<_> = (0..nf).map(|i| applied[i] - asm_t.f_int[i]).collect();
        let rel_error = self
            .metric
            .relative_residual(&residual, &applied, None, self.cs.as_ref());
        self.residual = residual;
        rel_error
    }

    fn responses(&mut self) -> Result<(Vec<f64>, Vec<f64>), PathResponseError> {
        let (n, nf, ns) = (self.dof_num.n_total, self.dof_num.n_free, self.ns);
        let Some(asm_t) = self.asm_t.take() else {
            return Err(PathResponseError::InvalidState(
                "Displacement-control analysis: no tangent assembled".into(),
            ));
        };
        let residual = std::mem::take(&mut self.residual);
        let residual_s = if let Some(ref cs) = *self.cs {
            cs.reduce_vector(&residual)
        } else {
            residual
        };
        let tangent = factor_assembled(&asm_t, n, nf, ns, self.cs, &mut self.sparse_sym_cache)
            .map_err(PathResponseError::Numerical)?;
        let du_r_s =
            solve_with_tangent(&tangent, &residual_s, ns).map_err(PathResponseError::Numerical)?;
        let du_t_s =
            solve_with_tangent(&tangent, self.f_ref_s, ns).map_err(PathResponseError::Numerical)?;
        let du_r = if let Some(ref cs) = *self.cs {
            cs.expand_solution(&du_r_s, MasterMotion::Homogeneous)
        } else {
            du_r_s
        };
        let du_t = if let Some(ref cs) = *self.cs {
            cs.expand_solution(&du_t_s, MasterMotion::Homogeneous)
        } else {
            du_t_s
        };
        Ok((du_r, du_t))
    }

    fn advance(&mut self, step: &[f64]) {
        if let Some(cs) = self.cs {
            cs.advance_independent(&mut self.u_full, step);
            cs.impose_motion(&mut self.u_full);
        } else {
            for (displacement, increment) in self.u_full.iter_mut().zip(step) {
                *displacement += increment;
            }
        }
    }

    fn unknown(&self, index: usize) -> f64 {
        self.u_full[index]
    }

    fn record(&mut self, step: usize, lambda: f64, iterations: usize, converged: bool) {
        let n = self.dof_num.n_total;
        self.steps.push(EquilibriumStep {
            step,
            load_factor: lambda,
            control_displacement: self.u_full[self.ctrl],
            converged,
            iterations,
            displacements: crate::solver::linear::build_displacements_2d(
                self.dof_num,
                &assembly::to_global(&self.u_full, n, self.its),
            ),
        });
    }
}

fn solve_displacement_control_contained(
    input: &DisplacementControlInput,
) -> Result<DisplacementControlResult, String> {
    let canonical = crate::solver::member_loads::plane_input(&input.solver);
    let solver = canonical.as_ref();

    crate::solver::linear::validate_input_2d(solver)?;
    crate::solver::feature_gates::refuse_2d(
        solver,
        "Displacement-control analysis",
        &[
            crate::solver::feature_gates::Feature::PrescribedDisplacements,
            crate::solver::feature_gates::Feature::InclinedSupports,
            crate::solver::feature_gates::Feature::ThermalLoads,
        ],
    )?;
    crate::element::connector::refuse_for_corotational_2d(solver, "Displacement-control analysis")?;

    let dof_num = DofNumbering::build_2d(solver);
    if dof_num.n_free == 0 {
        return Err("No free DOFs".into());
    }

    let n = dof_num.n_total;
    let nf = dof_num.n_free;

    let cs_dc = FreeConstraintSystem::for_displacement_control(solver, &dof_num)?;
    let metric =
        crate::solver::convergence::EquilibriumMetric::for_2d(solver, &dof_num, cs_dc.as_ref())?;
    let ns_dc = cs_dc.as_ref().map_or(nf, |c| c.n_free_indep);

    let sparse = ns_dc >= SPARSE_THRESHOLD;

    let control_global = dof_num
        .map
        .get(&(input.control_node, input.control_dof))
        .ok_or("Control node/DOF not found in free DOFs")?;
    if *control_global >= nf {
        return Err("Control DOF is restrained".into());
    }
    let ctrl = *control_global;

    if input.n_steps == 0 {
        return Err("Number of displacement steps must be at least 1".into());
    }
    if input.max_iter == 0 {
        return Err("Max iterations must be at least 1".into());
    }
    if !input.target_displacement.is_finite() || input.target_displacement == 0.0 {
        return Err("Target displacement must be finite and non-zero".into());
    }
    if !input.tolerance.is_finite() || input.tolerance <= 0.0 {
        return Err("Convergence tolerance must be finite and positive".into());
    }

    let asm = assembly::assemble_stiffness_2d(solver, &dof_num);
    let art = asm.artificial_stiffness_entries();
    let its = asm.inclined_transforms_2d;
    let loads = PlanarLoadPath::continuation(solver, None, &dof_num, &its);
    let f_ref_full = loads.reference().forces();
    let f_ref = &f_ref_full[..nf];
    let f_ref_s_dc = if let Some(ref cs) = cs_dc {
        cs.reduce_vector(f_ref)
    } else {
        f_ref.to_vec()
    };
    let f_ref_norm = metric.free_norm(f_ref, cs_dc.as_ref());
    if f_ref_norm == 0.0 {
        return Err("Zero reference load".into());
    }

    let mut problem = DisplacementControl2D {
        solver,
        dof_num: &dof_num,
        cs: &cs_dc,
        art: &art,
        its: &its,
        metric: &metric,
        sparse,
        ns: ns_dc,
        ctrl,
        loads: &loads,
        f_ref_s: &f_ref_s_dc,
        u_full: vec![0.0; n],
        sparse_sym_cache: None,
        asm_t: None,
        residual: Vec::new(),
        steps: Vec::new(),
    };
    let outcome = solve_by_displacement_control(
        &mut problem,
        &DisplacementControl {
            control: ctrl,
            target: input.target_displacement,
            n_steps: input.n_steps,
            max_iter: input.max_iter,
            tolerance: input.tolerance,
        },
    )?;
    let DisplacementControl2D { u_full, steps, .. } = problem;
    let (lambda, overall_converged, total_iters) =
        (outcome.load_factor, outcome.converged, outcome.iterations);

    let results = build_planar_results(solver, &dof_num, &u_full, &cs_dc, &its, &loads.at(lambda))?;

    Ok(DisplacementControlResult {
        results,
        steps,
        final_load_factor: lambda,
        converged: overall_converged,
        total_iterations: total_iters,
    })
}

#[cfg(all(test, feature = "experimental-nonlinear"))]
mod shared_driver_equivalence {
    use super::*;
    use std::collections::HashMap;

    fn rounded_member_load() -> (SolverInput, SolverInput) {
        let mut raw = frame(1, 0.0, None);
        raw.nodes.get_mut("1").unwrap().x = 100.0;
        raw.nodes.get_mut("2").unwrap().x = 106.0;
        let end = 6.0_f64.next_up();
        raw.loads = vec![SolverLoad::AxialDistributed(SolverAxialDistributedLoad {
            element_id: 1,
            q_i: 0.25,
            q_j: 0.19,
            a: Some(0.5),
            b: Some(end),
        })];
        let mut canonical = raw.clone();
        let SolverLoad::AxialDistributed(load) = &mut canonical.loads[0] else {
            unreachable!();
        };
        load.q_i *= end / 6.0;
        load.q_j *= end / 6.0;
        load.a = Some(0.5 / (end / 6.0));
        load.b = None;
        (raw, canonical)
    }

    #[test]
    fn issue_2484_arc_length_uses_the_canonical_member_pattern() {
        let (raw, canonical) = rounded_member_load();
        let input = |solver| {
            let mut input = asked(solver, 2, 20, 0.003);
            input.min_ds = input.initial_ds;
            input.max_ds = input.initial_ds;
            input
        };
        let expected = solve_arc_length(&input(canonical.clone())).unwrap();
        assert!(expected.converged);
        assert!(expected.final_load_factor > 0.0);
        let actual = solve_arc_length(&input(raw.clone())).unwrap();
        assert_eq!(format!("{actual:?}"), format!("{expected:?}"));

        let initial = crate::solver::experimental_nonlinear::solve_corotational_2d_by(
            &canonical,
            None,
            20,
            1e-8,
            2,
            crate::solver::experimental_nonlinear::IterationMethod::Newton,
        )
        .unwrap();
        assert!(initial.converged);
        let expected = solve_arc_length_from(
            &input(canonical.clone()),
            Some(&crate::solver::corotational::CorotationalStart2D {
                input: &canonical,
                displacements: &initial.results.displacements,
            }),
        )
        .unwrap();
        assert!(expected.converged);
        let actual = solve_arc_length_from(
            &input(raw.clone()),
            Some(&crate::solver::corotational::CorotationalStart2D {
                input: &raw,
                displacements: &initial.results.displacements,
            }),
        )
        .unwrap();
        assert_eq!(format!("{actual:?}"), format!("{expected:?}"));
    }

    #[test]
    fn issue_2484_displacement_control_uses_the_canonical_member_pattern() {
        let (raw, canonical) = rounded_member_load();
        let expected = solve_displacement_control(&driven(canonical, 2, 0, 0.02, 2, 20)).unwrap();
        assert!(expected.converged);
        assert!(expected.final_load_factor > 0.0);
        let actual = solve_displacement_control(&driven(raw, 2, 0, 0.02, 2, 20)).unwrap();
        assert_eq!(format!("{actual:?}"), format!("{expected:?}"));
    }

    fn two_bar_arc(
        rise: f64,
        e: f64,
        ds: f64,
        max_steps: usize,
        max_iter: usize,
    ) -> ArcLengthInput {
        let mut solver: SolverInput = serde_json::from_str(include_str!(
            "../../../../scripts/tests/fixtures/experimental-nonlinear-two-bar.json"
        ))
        .unwrap();
        solver.nodes.get_mut("2").unwrap().z = rise;
        solver.materials.get_mut("1").unwrap().e = e;
        let mut input = asked(solver, max_steps, max_iter, ds);
        input.min_ds = ds;
        input.max_ds = ds;
        input
    }

    #[test]
    fn issue_2484_public_arc_checks_the_radius_of_the_two_bar_path() {
        let input = two_bar_arc(2.0, 0.01, 3.0, 2, 20);
        let result = solve_arc_length(&input).unwrap();
        assert!(!result.steps.is_empty());
        let (mut previous_displacement, mut previous_load) = (0.0, 0.0);
        for step in &result.steps {
            let radius = ((step.control_displacement - previous_displacement)
                / result.displacement_scale)
                .hypot(step.load_factor - previous_load);
            assert!(
                (radius / input.initial_ds - 1.0).abs() <= input.tolerance,
                "{radius}"
            );
            previous_displacement = step.control_displacement;
            previous_load = step.load_factor;
        }

        let smaller = two_bar_arc(2.0, 0.01, 1.5, 2, 20);
        assert!(solve_arc_length(&smaller).unwrap().converged);

        let mut fold = two_bar_arc(1.0, 0.01, 3.0, 15, 20);
        fold.min_ds = 0.1;
        let SolverLoad::Nodal(load) = &mut fold.solver.loads[0] else {
            unreachable!();
        };
        load.fz = -0.1;
        let mut unloaded = fold.solver.clone();
        unloaded.loads.clear();
        let initial = crate::solver::corotational::solve_corotational_2d(
            &unloaded,
            20,
            fold.tolerance,
            1,
            false,
        )
        .unwrap();
        assert!(initial.converged);
        let start = crate::solver::corotational::CorotationalStart2D {
            input: &unloaded,
            displacements: &initial.results.displacements,
        };
        for result in [
            solve_arc_length(&fold),
            solve_arc_length_from(&fold, Some(&start)),
        ] {
            let result = result.unwrap();
            assert!(result.converged);
            assert_eq!(result.steps.len(), fold.max_steps);
            for (i, pair) in result.steps.windows(2).enumerate() {
                assert!(
                    pair[1].control_displacement < pair[0].control_displacement,
                    "path reversed at step {}",
                    i + 2,
                );
            }
            let descent = &result.steps[result.steps.len() - 2..];
            assert!(descent[1].load_factor < descent[0].load_factor);
        }
    }

    #[test]
    fn issue_2484_public_arc_returns_the_recorded_checkpoint() {
        let mut input = two_bar_arc(1.0, 0.01, 3.0, 14, 20);
        let SolverLoad::Nodal(load) = &mut input.solver.loads[0] else {
            unreachable!();
        };
        load.fz = -0.1;
        let result = solve_arc_length(&input).unwrap();
        assert!(!result.converged);
        assert!(!result.steps.is_empty());
        let last = result.steps.last().unwrap();
        assert_eq!(result.final_load_factor, last.load_factor);
        assert_eq!(
            result.results.displacements[1].uz,
            last.control_displacement
        );
    }

    fn frame(n: usize, rise: f64, far_support: Option<&str>) -> SolverInput {
        let (mut nodes, mut elements, mut supports) =
            (HashMap::new(), HashMap::new(), HashMap::new());
        for i in 0..=n {
            let t = i as f64 / n as f64;
            nodes.insert(
                (i + 1).to_string(),
                SolverNode {
                    id: i + 1,
                    x: 6.0 * t,
                    z: rise * 4.0 * t * (1.0 - t),
                },
            );
        }
        for i in 0..n {
            elements.insert(
                (i + 1).to_string(),
                SolverElement {
                    id: i + 1,
                    elem_type: "frame".into(),
                    node_i: i + 1,
                    node_j: i + 2,
                    material_id: 1,
                    section_id: 1,
                    hinge_start: false,
                    hinge_end: false,
                },
            );
        }
        let support = |id: usize, node_id: usize, kind: &str| SolverSupport {
            id,
            node_id,
            support_type: kind.into(),
            kx: None,
            ky: None,
            kz: None,
            dx: None,
            dz: None,
            dry: None,
            angle: None,
        };
        supports.insert(
            "1".into(),
            support(
                1,
                1,
                if far_support.is_some() {
                    "pinned"
                } else {
                    "fixed"
                },
            ),
        );
        if let Some(kind) = far_support {
            supports.insert("2".into(), support(2, n + 1, kind));
        }
        let loaded = if far_support.is_some() {
            n / 2 + 1
        } else {
            n + 1
        };
        SolverInput {
            solver_options: None,
            masses: Default::default(),
            nodes,
            materials: HashMap::from([(
                "1".to_string(),
                SolverMaterial {
                    id: 1,
                    e: 200.0,
                    nu: 0.3,
                },
            )]),
            sections: HashMap::from([(
                "1".to_string(),
                SolverSection {
                    id: 1,
                    a: 0.01,
                    iz: 1e-4,
                    as_y: None,
                },
            )]),
            elements,
            supports,
            loads: vec![SolverLoad::Nodal(SolverNodalLoad {
                node_id: loaded,
                fx: 0.0,
                fz: -30.0,
                my: 0.0,
            })],
            constraints: vec![],
            connectors: HashMap::new(),
        }
    }

    fn asked(
        solver: SolverInput,
        max_steps: usize,
        max_iter: usize,
        initial_ds: f64,
    ) -> ArcLengthInput {
        ArcLengthInput {
            solver,
            max_steps,
            max_iter,
            tolerance: 1e-8,
            initial_ds,
            min_ds: 1e-5,
            max_ds: 2.0 * initial_ds,
            target_iter: 5,
        }
    }

    fn checked_arc(
        input: &ArcLengthInput,
        start: Option<&crate::solver::corotational::CorotationalStart2D>,
    ) -> ArcLengthResult {
        let result = if let Some(start) = start {
            solve_arc_length_from(input, Some(start))
        } else {
            solve_arc_length(input)
        }
        .unwrap();

        let dofs = DofNumbering::build_2d(&input.solver);
        let nf = dofs.n_free;
        let free_at = |displacements: &[Displacement]| {
            let mut free = vec![0.0; nf];
            for d in displacements {
                for (local, value) in [d.ux, d.uz, d.ry].into_iter().enumerate() {
                    if let Some(i) = dofs.global_dof(d.node_id, local).filter(|&i| i < nf) {
                        free[i] = value;
                    }
                }
            }
            free
        };
        let origin = [
            input.solver.nodes.values().map(|node| node.x).sum::<f64>()
                / input.solver.nodes.len() as f64,
            input.solver.nodes.values().map(|node| node.z).sum::<f64>()
                / input.solver.nodes.len() as f64,
        ];
        let length = input
            .solver
            .nodes
            .values()
            .map(|node| (node.x - origin[0]).hypot(node.z - origin[1]))
            .fold(0.0_f64, f64::max);
        let mut weights = vec![1.0; nf];
        for (&(_, local), &index) in &dofs.map {
            if index < nf && local >= 2 {
                weights[index] = length;
            }
        }
        assert_eq!(result.displacement_scale.is_finite() && result.displacement_scale > 0.0, input.max_steps > 0);
        let mut before = start.map_or_else(|| vec![0.0; nf], |start| free_at(start.displacements));
        let mut load = 0.0;
        let mut requested = input.initial_ds;
        assert!(result.steps.len() <= input.max_steps);
        assert_eq!(result.converged, result.steps.len() == input.max_steps);
        for (index, step) in result.steps.iter().enumerate() {
            assert!(step.converged);
            assert_eq!(step.step, index + 1);
            assert!((1..=input.max_iter).contains(&step.iterations));
            let free = free_at(&step.displacements);
            let radius = free.iter().zip(&before).zip(&weights).fold(
                step.load_factor - load,
                |length, ((current, previous), weight)| {
                    length.hypot((current - previous) * weight / result.displacement_scale)
                },
            );
            while radius < requested && (radius - requested).abs() / requested >= input.tolerance {
                requested *= 0.5;
                assert!(requested >= input.min_ds);
            }
            assert!((radius - requested).abs() / requested < input.tolerance);
            (before, load) = (free, step.load_factor);
            if step.iterations <= input.target_iter / 2 {
                requested = (requested * 2.0).min(input.max_ds);
            } else if step.iterations > input.target_iter * 2 {
                requested = (requested * 0.5).max(input.min_ds);
            }
        }

        assert_eq!(result.final_load_factor, load);
        assert_eq!(free_at(&result.results.displacements), before);
        if let Some(step) = result.steps.last() {
            assert_eq!(
                format!("{:?}", result.results.displacements),
                format!("{:?}", step.displacements),
            );
        }
        result
    }

    #[test]
    fn dense_and_sparse_arc_paths_record_only_accepted_points() {
        let (mut followed, mut cut_short, mut sparse, mut steps) = (0, 0, 0, 0);
        for n in [2, 6, 14, 30] {
            for (rise, far_support) in [
                (0.0, None),
                (0.3, None),
                (0.15, Some("pinned")),
                (0.6, Some("pinned")),
            ] {
                let solver = frame(n, rise, far_support);
                if DofNumbering::build_2d(&solver).n_free >= SPARSE_THRESHOLD {
                    sparse += 1;
                }
                for (max_steps, max_iter, initial_ds) in [
                    (12, 30, 0.05),
                    (30, 30, 0.2),
                    (8, 2, 0.5),
                    (6, 1, 0.05),
                    (0, 30, 0.1),
                ] {
                    let result = checked_arc(
                        &asked(solver.clone(), max_steps, max_iter, initial_ds),
                        None,
                    );
                    steps += result.steps.len();
                    if result.converged {
                        followed += 1
                    } else {
                        cut_short += 1
                    }
                }
            }
        }
        assert!(
            followed >= 30 && cut_short >= 4 && sparse >= 3 && steps >= 300,
            "{followed} followed, {cut_short} cut short, {sparse} sparse, {steps} steps"
        );
    }

    #[test]
    fn arc_paths_preserve_checkpoints_for_support_motion_and_warm_starts() {
        for n in [6, 30] {
            let mut settling = frame(n, 0.3, Some("pinned"));
            settling.supports.get_mut("2").unwrap().dz = Some(-0.05);
            checked_arc(&asked(settling.clone(), 10, 30, 0.05), None);
            settling.loads.clear();
            checked_arc(&asked(settling, 10, 30, 0.05), None);

            let first = frame(n, 0.3, Some("pinned"));
            let reached =
                crate::solver::corotational::solve_corotational_2d(&first, 60, 1e-8, 8, false)
                    .unwrap();
            let start = crate::solver::corotational::CorotationalStart2D {
                input: &first,
                displacements: &reached.results.displacements,
            };
            let mut next = frame(n, 0.3, Some("pinned"));
            next.loads = vec![SolverLoad::Nodal(SolverNodalLoad {
                node_id: n / 2 + 1,
                fx: 2.0,
                fz: -10.0,
                my: 0.0,
            })];
            checked_arc(&asked(next, 10, 30, 0.05), Some(&start));
        }
        let mut unloaded = frame(6, 0.3, None);
        unloaded.loads.clear();
        assert_eq!(
            solve_arc_length(&asked(unloaded, 10, 30, 0.05)).unwrap_err(),
            "Zero reference load",
        );
        let mut held = frame(1, 0.0, Some("fixed"));
        held.supports.get_mut("1").unwrap().support_type = "fixed".into();
        assert_eq!(
            solve_arc_length(&asked(held, 10, 30, 0.05)).unwrap_err(),
            "No free DOFs",
        );
    }

    fn driven(
        solver: SolverInput,
        control_node: usize,
        control_dof: usize,
        target_displacement: f64,
        n_steps: usize,
        max_iter: usize,
    ) -> DisplacementControlInput {
        DisplacementControlInput {
            solver,
            control_node,
            control_dof,
            target_displacement,
            n_steps,
            max_iter,
            tolerance: 1e-8,
        }
    }

    #[test]
    fn displacement_control_paths_reach_each_requested_displacement() {
        let (mut reached, mut stopped, mut sparse, mut steps) = (0, 0, 0, 0);
        for n in [2, 6, 14, 30] {
            for (rise, far_support) in [
                (0.0, None),
                (0.3, None),
                (0.15, Some("pinned")),
                (0.6, Some("pinned")),
            ] {
                let solver = frame(n, rise, far_support);
                if DofNumbering::build_2d(&solver).n_free >= SPARSE_THRESHOLD {
                    sparse += 1;
                }
                let node = if far_support.is_some() {
                    n / 2 + 1
                } else {
                    n + 1
                };
                for (dof, target, n_steps, max_iter) in [
                    (1, -0.05, 10, 30),
                    (1, -0.4, 8, 30),
                    (1, 0.02, 5, 30),
                    (2, 0.1, 6, 30),
                    (1, -0.4, 4, 2),
                    (1, -0.05, 3, 1),
                ] {
                    let input = driven(solver.clone(), node, dof, target, n_steps, max_iter);
                    let Ok(result) = solve_displacement_control(&input) else {
                        continue;
                    };
                    let delta = target / n_steps as f64;
                    for step in result.steps.iter().filter(|step| step.converged) {
                        let expected = step.step as f64 * delta;
                        assert!(
                            (step.control_displacement - expected).abs()
                                <= input.tolerance * delta.abs(),
                            "step {}: {} != {expected}",
                            step.step,
                            step.control_displacement
                        );
                    }
                    steps += result.steps.len();
                    if result.converged {
                        reached += 1
                    } else {
                        stopped += 1
                    }
                }
            }
        }
        assert!(
            reached >= 25 && stopped >= 10 && sparse >= 3 && steps >= 200,
            "{reached} reached, {stopped} stopped, {sparse} sparse, {steps} steps"
        );
    }

    #[test]
    fn invalid_displacement_control_inputs_report_their_cause() {
        let solver = frame(6, 0.3, None);
        for (input, expected) in [
            (
                driven(solver.clone(), 7, 1, -0.05, 0, 30),
                "Number of displacement steps must be at least 1",
            ),
            (
                driven(solver.clone(), 7, 1, -0.05, 10, 0),
                "Max iterations must be at least 1",
            ),
            (
                driven(solver.clone(), 7, 1, 0.0, 10, 30),
                "Target displacement must be finite and non-zero",
            ),
            (
                driven(solver.clone(), 7, 1, f64::NAN, 10, 30),
                "Target displacement must be finite and non-zero",
            ),
            (
                driven(solver.clone(), 1, 1, -0.05, 10, 30),
                "Control DOF is restrained",
            ),
            (
                driven(solver.clone(), 99, 1, -0.05, 10, 30),
                "Control node/DOF not found in free DOFs",
            ),
            (
                driven(solver.clone(), 7, 9, -0.05, 10, 30),
                "Control node/DOF not found in free DOFs",
            ),
        ] {
            assert_eq!(solve_displacement_control(&input).unwrap_err(), expected);
        }
        let mut unloaded = solver.clone();
        unloaded.loads.clear();
        assert_eq!(
            solve_displacement_control(&driven(unloaded, 7, 1, -0.05, 10, 30)).unwrap_err(),
            "Zero reference load",
        );
        let mut tolerance = driven(solver, 7, 1, -0.05, 10, 30);
        tolerance.tolerance = 0.0;
        assert_eq!(
            solve_displacement_control(&tolerance).unwrap_err(),
            "Convergence tolerance must be finite and positive",
        );
    }
}

#[cfg(test)]
mod nonlinear_rounding_tests;

#[cfg(test)]
mod exact_member_action_tests;

#[cfg(test)]
mod chord_equilibrium_tests;
