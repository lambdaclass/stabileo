use crate::types::*;

const WARN: f64 = 1e-6;
const REFUSE: f64 = 1e-3;

fn diagnostic(phase: &str, value: f64, warn: f64, hard: f64) -> Result<StructuredDiagnostic, String> {
    if !value.is_finite() || value >= hard {
        return Err(format!("REFUSE: self-check {phase}: {value:.3e} exceeds {hard:.3e}"));
    }
    Ok(StructuredDiagnostic::global(
        if value >= warn { DiagnosticCode::ResidualHigh } else { DiagnosticCode::ResidualOk },
        if value >= warn { Severity::Warning } else { Severity::Info },
        format!("{}: self-check {phase}: {value:.3e} (warning at {warn:.3e}, refusal at {hard:.3e})",
            if value >= warn { "WARN" } else { "PASS" }),
    ).with_value(value, warn).with_phase(&format!("self_check:{phase}")))
}

pub(super) fn residual_from_difference(r: &[f64], f: &[f64]) -> Result<StructuredDiagnostic, String> {
    if r.iter().chain(f).any(|v| !v.is_finite()) {
        return Err("REFUSE: self-check static_residual: non-finite equation".into());
    }
    let scale = r.iter().chain(f).fold(0.0_f64, |a,b| a.max(b.abs()));
    if scale == 0.0 { return diagnostic("static_residual", 0.0, WARN, REFUSE); }
    let norm = |v: &[f64]| v.iter().fold(0.0_f64, |a, b| a.hypot(*b/scale));
    diagnostic("static_residual", norm(r)/norm(f), WARN, REFUSE)
}

/// Diagonal energy scaling: force / sqrt(stiffness) has units sqrt(energy),
/// including moment/rotation, bimoment/warping and MPC generalized equations.
/// It is invariant to a change of units for any generalized coordinate with
/// diagonal stiffness. A coordinate without one (an indefinite coupling) takes
/// the smallest positive scale, so its equation still counts at full weight.
pub(super) fn energy_scale(diagonal: &[f64]) -> Vec<f64> {
    let scales: Vec<f64> = diagonal.iter().map(|d| d.abs().sqrt()).collect();
    let fallback = scales.iter().copied().filter(|s| *s > 0.0 && s.is_finite()).fold(f64::INFINITY, f64::min);
    let fallback = if fallback.is_finite() { fallback } else { 1.0 };
    scales.into_iter().map(|s| if s == 0.0 { fallback } else { s }).collect()
}

pub(super) fn residual_energy(r: &[f64], f: &[f64], diagonal: &[f64]) -> Result<StructuredDiagnostic, String> {
    assert_eq!(r.len(), f.len());
    assert_eq!(r.len(), diagonal.len());
    if r.iter().chain(f).chain(diagonal).any(|v| !v.is_finite()) {
        return Err("REFUSE: self-check static_residual: non-finite equation".into());
    }
    let scales = energy_scale(diagonal);
    let scale = |v: &[f64]| v.iter().zip(&scales).map(|(v, s)| {
        if *s == 0.0 && *v == 0.0 { 0.0 } else { v / s }
    }).collect::<Vec<_>>();
    let (sr, sf) = (scale(r), scale(f));
    if r.iter().chain(f).zip(sr.iter().chain(&sf)).any(|(v, s)|
        *v != 0.0 && (*s == 0.0 || !s.is_finite())) && scales.iter().all(|s| *s > 0.0) {
        // Extreme finite unit scales can overflow/underflow before the norm.
        // Normalize in log space only in that exceptional case.
        let logs = |v: &[f64]| v.iter().zip(&scales)
            .map(|(v,s)| v.abs().ln() - s.ln()).collect::<Vec<_>>();
        let (lr, lf) = (logs(r), logs(f));
        let peak = lr.iter().chain(&lf).copied().fold(f64::NEG_INFINITY, f64::max);
        let normalized = |v: &[f64]| v.iter().map(|v| (v-peak).exp()).collect::<Vec<_>>();
        return residual_from_difference(&normalized(&lr), &normalized(&lf));
    }
    residual_from_difference(&sr, &sf)
}

fn statics(eq: &EquilibriumSummary, reactions: impl Iterator<Item = Vec<f64>>, dimensions: usize, relative_residual: f64) -> Result<Vec<StructuredDiagnostic>, String> {
    let reactions: Vec<_> = reactions.collect();
    let applied = &eq.applied_force_sum[..dimensions];
    let components = &eq.applied_force_components;
    if applied.iter().chain(components).chain(reactions.iter().flatten()).any(|v| !v.is_finite()) {
        return Err("REFUSE: self-check static_balance: non-finite force".into());
    }
    let peak = applied.iter().chain(components).chain(reactions.iter().flatten()).fold(1.0_f64, |a,b| a.max(b.abs()));
    let mut balance: Vec<_> = applied.iter().map(|v| v/peak).collect();
    let mut scale: f64 = components.iter().map(|v| (v/peak).abs()).sum();
    for reaction in reactions {
        for (sum, force) in balance.iter_mut().zip(reaction) {
            *sum += force/peak;
            scale += (force/peak).abs();
        }
    }
    let imbalance = balance.iter().fold(0.0_f64, |a, b| a.max(b.abs())) / scale.max(1.0/peak);
    Ok(vec![
        diagnostic("static_residual", relative_residual, WARN, REFUSE)?,
        diagnostic("static_balance", imbalance, WARN, REFUSE)?,
    ])
}

pub(super) fn static_2d(r: &mut AnalysisResults, constraint_resultant: &[f64], input: &SolverInput, loads: &[SolverLoad]) -> Result<(), String> {
    if let Some(eq) = &mut r.equilibrium { super::applied_loads::replace(eq, super::applied_loads::plane(input, loads)); }
    if let Some(eq) = &r.equilibrium {
        let relative_residual = r.structured_diagnostics.iter()
            .find(|d| d.phase.as_deref() == Some("self_check:static_residual"))
            .and_then(|d| d.value).unwrap_or(eq.relative_residual);
        let checks = statics(eq, r.reactions.iter().map(|r| vec![r.rx, r.rz]).chain(std::iter::once(constraint_resultant.to_vec())), 2, relative_residual)?;
        crate::known_issues::attach(&mut r.structured_diagnostics, checks);
    }
    Ok(())
}

pub(super) fn static_3d(r: &mut AnalysisResults3D, constraint_resultant: &[f64], input: &SolverInput3D, loads: &[SolverLoad3D]) -> Result<(), String> {
    if let Some(eq) = &mut r.equilibrium { super::applied_loads::replace(eq, super::applied_loads::space(input, loads)); }
    if let Some(eq) = &r.equilibrium {
        let relative_residual = r.structured_diagnostics.iter()
            .find(|d| d.phase.as_deref() == Some("self_check:static_residual"))
            .and_then(|d| d.value).unwrap_or(eq.relative_residual);
        let checks = statics(eq, r.reactions.iter().map(|r| vec![r.fx, r.fy, r.fz]).chain(std::iter::once(constraint_resultant.to_vec())), 3, relative_residual)?;
        crate::known_issues::attach(&mut r.structured_diagnostics, checks);
    }
    Ok(())
}

/// Infinity norm of |D⁻¹ A D⁻¹| with D the energy scales, and the most nonzeros in a row:
/// the two inputs of the rounding bound on evaluating `A x` (Higham, Thm 3.5).
#[derive(Default, Clone, Copy)]
pub(super) struct ProductBound {
    pub norm: f64,
    pub row_nonzeros: usize,
}

impl ProductBound {
    pub fn sparse(a: &crate::linalg::CscMatrix, scales: &[f64]) -> Self {
        let mut sums = vec![0.0; a.n];
        let mut counts = vec![0usize; a.n];
        for j in 0..a.n { for p in a.col_ptr[j]..a.col_ptr[j+1] {
            let i = a.row_idx[p];
            let v = scaled_entry(a.values[p], scales, i, j);
            sums[i] += v; counts[i] += 1;
            if i != j { sums[j] += v; counts[j] += 1; }
        }}
        Self { norm: sums.into_iter().fold(0.0, f64::max), row_nonzeros: counts.into_iter().max().unwrap_or(0) }
    }

    pub fn dense(a: &[f64], n: usize, scales: &[f64]) -> Self {
        let mut bound = Self::default();
        for i in 0..n {
            let row = &a[i*n..(i+1)*n];
            bound.norm = bound.norm.max(row.iter().enumerate().map(|(j, v)| scaled_entry(*v, scales, i, j)).sum());
            bound.row_nonzeros = bound.row_nonzeros.max(row.iter().filter(|v| **v != 0.0).count());
        }
        bound
    }

    fn gamma(self) -> f64 {
        let nu = (self.row_nonzeros + 1) as f64 * f64::EPSILON;
        if nu < 1.0 { nu / (1.0 - nu) } else { f64::INFINITY }
    }
}

fn scaled_entry(v: f64, scales: &[f64], i: usize, j: usize) -> f64 {
    let (si, sj) = (scales.get(i).copied().unwrap_or(1.0), scales.get(j).copied().unwrap_or(1.0));
    if v == 0.0 { 0.0 } else { v.abs() / (si * sj) }
}

#[derive(Default)]
pub(super) struct ModalChecks {
    normalized: Vec<Vec<f64>>,
    gram_norm: f64,
    gram_bound: f64,
    pub diagnostics: Vec<StructuredDiagnostic>,
    pub scales: Vec<f64>,
    pub stiffness: ProductBound,
    pub mass: ProductBound,
}

impl ModalChecks {
    pub fn check(&mut self, phi: &[f64], lambda: f64, k_phi: &[f64], m_phi: &[f64], abs_m_phi: &[f64]) -> Result<(), String> {
        if abs_m_phi.len() != phi.len() || abs_m_phi.iter().any(|v| !v.is_finite() || *v < 0.0) {
            return Err("REFUSE: self-check modal_orthogonality: invalid absolute mass product".into());
        }
        let dot = |a: &[f64], b: &[f64]| a.iter().zip(b).map(|(a,b)| a*b).sum::<f64>();
        let norm = |v: &[f64]| v.iter().fold(0.0_f64, |a, b| a.hypot(*b));
        let mass = dot(phi, m_phi);
        if !mass.is_finite() || mass <= 0.0 {
            return Err("REFUSE: self-check modal_mass: non-positive modal mass".into());
        }
        let scaled = |v: &[f64]| v.iter().enumerate().map(|(i, v)| {
            let s = self.scales.get(i).copied().unwrap_or(1.0);
            if s == 0.0 && *v == 0.0 { 0.0 } else { v/s }
        }).collect::<Vec<_>>();
        let k_phi = scaled(k_phi);
        let lm = scaled(&m_phi.iter().map(|m| lambda*m).collect::<Vec<_>>());
        if k_phi.iter().chain(&lm).any(|v| !v.is_finite()) {
            return Err("REFUSE: self-check modal_residual: non-finite equation".into());
        }
        let scale = k_phi.iter().chain(&lm).fold(f64::MIN_POSITIVE, |a,b| a.max(b.abs()));
        let k: Vec<_> = k_phi.iter().map(|v| v/scale).collect();
        let lm: Vec<_> = lm.iter().map(|v| v/scale).collect();
        let residual: Vec<_> = k.iter().zip(&lm).map(|(k,m)| k-m).collect();
        let phi_scaled = norm(&phi.iter().enumerate().map(|(i, p)| p * self.scales.get(i).copied().unwrap_or(1.0)).collect::<Vec<_>>());
        let rounding = (self.stiffness.gamma() * self.stiffness.norm + lambda.abs() * self.mass.gamma() * self.mass.norm) * phi_scaled / scale;
        if !rounding.is_finite() { return Err("REFUSE: self-check modal_residual: non-finite rounding bound".into()); }
        let relative = (norm(&residual) - rounding).max(0.0) / (norm(&k) + norm(&lm)).max(f64::MIN_POSITIVE);
        self.diagnostics.push(diagnostic(&format!("modal_residual:{}", self.normalized.len()+1), relative, WARN, REFUSE)?);
        let phi: Vec<_> = phi.iter().map(|p| p/mass.sqrt()).collect();
        let m_phi: Vec<_> = m_phi.iter().map(|p| p/mass.sqrt()).collect();
        let abs_m_phi: Vec<_> = abs_m_phi.iter().map(|p| p/mass.sqrt()).collect();
        if phi.iter().chain(&m_phi).chain(&abs_m_phi).any(|v| !v.is_finite()) {
            return Err("REFUSE: self-check modal_orthogonality: non-finite normalized mode".into());
        }
        let tau = crate::linalg::lanczos::LanczosParams::default().tol;
        let basis_bound = 2.0 * tau + tau * tau;
        let nu = (phi.len() + 4) as f64 * f64::EPSILON;
        let gamma = nu / (1.0 - nu);
        let bound = |previous: &[f64]| {
            let product = previous.iter().zip(&m_phi).map(|(p, m)| (p*m).abs()).sum::<f64>();
            let absolute_product = previous.iter().zip(&abs_m_phi).map(|(p, m)| p.abs()*m).sum::<f64>();
            let rounding = gamma * product + (self.mass.gamma() + gamma) * absolute_product;
            basis_bound + rounding
        };
        let mut gram_norm = self.gram_norm;
        let mut gram_bound = self.gram_bound;
        for (previous, diagonal) in std::iter::once((&phi, true))
            .chain(self.normalized.iter().map(|p| (p, false))) {
            let entry = (dot(previous, &m_phi) - if diagonal { 1.0 } else { 0.0 }).abs();
            let entry_bound = bound(previous);
            if !entry_bound.is_finite() || entry_bound >= REFUSE {
                return Err("REFUSE: self-check modal_orthogonality: rounding bound cannot establish an independent modal basis".into());
            }
            if !entry.is_finite() || entry >= entry_bound {
                return Err(format!("REFUSE: self-check modal_orthogonality: normalized Gram entry error {entry:.3e} exceeds derived bound {entry_bound:.3e}; no modes are returned"));
            }
            let weight = if diagonal { 1.0 } else { 2.0_f64.sqrt() };
            gram_norm = gram_norm.hypot(weight * entry);
            gram_bound = gram_bound.hypot(weight * entry_bound);
        }
        self.diagnostics.push(diagnostic(&format!("modal_orthogonality:{}", self.normalized.len()+1), gram_norm, (gram_bound/2.0).min(WARN), gram_bound)?);
        self.gram_norm = gram_norm;
        self.gram_bound = gram_bound;
        self.normalized.push(phi);
        Ok(())
    }
}

fn dense_product(a: &[f64], x: &[f64], n: usize) -> Vec<f64> {
    (0..n).map(|i| a[i * n..(i + 1) * n].iter().zip(x).map(|(a, x)| a * x).sum()).collect()
}

fn dense_absolute_product(a: &[f64], x: &[f64], n: usize) -> Vec<f64> {
    (0..n).map(|i| a[i * n..(i + 1) * n].iter().zip(x).map(|(a, x)| a.abs() * x).sum()).collect()
}

fn sparse_absolute_product(a: &crate::linalg::CscMatrix, x: &[f64]) -> Vec<f64> {
    let mut y = vec![0.0; a.n];
    for j in 0..a.n {
        for p in a.col_ptr[j]..a.col_ptr[j + 1] {
            let (i, v) = (a.row_idx[p], a.values[p].abs());
            y[i] += v * x[j];
            if i != j { y[j] += v * x[i]; }
        }
    }
    y
}

pub(super) fn check_dense_eigen(
    k: &[f64],
    m: &[f64],
    n: usize,
    eigen: &crate::linalg::EigenResult,
) -> Result<Vec<StructuredDiagnostic>, String> {
    if eigen.vectors.len() != n * eigen.values.len() {
        return Err("REFUSE: self-check modal_basis: malformed eigenvector matrix".into());
    }
    let mut checks = ModalChecks::default();
    checks.scales = energy_scale(&(0..n).map(|i| k[i * n + i]).collect::<Vec<_>>());
    checks.stiffness = ProductBound::dense(k, n, &checks.scales);
    checks.mass = ProductBound::dense(m, n, &checks.scales);
    let nk = eigen.values.len();
    for (j, &lambda) in eigen.values.iter().enumerate() {
        let phi: Vec<f64> = (0..n).map(|i| eigen.vectors[i * nk + j]).collect();
        let m_phi = dense_product(m, &phi, n);
        let abs_phi: Vec<f64> = phi.iter().map(|v| v.abs()).collect();
        let abs_m_phi = dense_absolute_product(m, &abs_phi, n);
        checks.check(&phi, lambda, &dense_product(k, &phi, n), &m_phi, &abs_m_phi)?;
    }
    Ok(checks.diagnostics)
}

pub(super) fn check_sparse_eigen(
    k: &crate::linalg::CscMatrix,
    m: &crate::linalg::CscMatrix,
    eigen: &crate::linalg::EigenResult,
) -> Result<Vec<StructuredDiagnostic>, String> {
    let n = k.n;
    if m.n != n || eigen.vectors.len() != n * eigen.values.len() {
        return Err("REFUSE: self-check modal_basis: malformed eigenvector matrix".into());
    }
    let mut checks = ModalChecks::default();
    checks.scales = energy_scale(&k.diagonal());
    checks.stiffness = ProductBound::sparse(k, &checks.scales);
    checks.mass = ProductBound::sparse(m, &checks.scales);
    let nk = eigen.values.len();
    for (j, &lambda) in eigen.values.iter().enumerate() {
        let phi: Vec<f64> = (0..n).map(|i| eigen.vectors[i * nk + j]).collect();
        let m_phi = m.sym_mat_vec(&phi);
        let abs_phi: Vec<f64> = phi.iter().map(|v| v.abs()).collect();
        let abs_m_phi = sparse_absolute_product(m, &abs_phi);
        checks.check(&phi, lambda, &k.sym_mat_vec(&phi), &m_phi, &abs_m_phi)?;
    }
    Ok(checks.diagnostics)
}

#[cfg(test)]
mod tests {
    use super::*;

    impl ModalChecks {
        fn diagonals_severity(&self) -> Vec<Severity> { self.diagnostics.iter().map(|d| d.severity).collect() }
    }

    #[test]
    fn self_checks_zero_and_tiny_rhs() {
        residual_from_difference(&[0.0], &[0.0]).unwrap();
        assert!(residual_from_difference(&[1e-40], &[0.0]).is_err());
        assert!(residual_from_difference(&[1e-200], &[1e-200]).is_err());
        residual_from_difference(&[1e-212], &[1e-200]).unwrap();
        for stiffness in [1e-300, 1.0, 1e300] {
            assert!(residual_energy(&[1e-200], &[1e-200], &[stiffness]).is_err());
            assert!(residual_energy(&[1e-200], &[0.0], &[stiffness]).is_err());
            residual_energy(&[1e-212], &[1e-200], &[stiffness]).unwrap();
        }
    }

    #[test]
    fn self_checks_energy_scaled_rotational_corruption() {
        // Huge force terms must not mask a rotational equation error. Changing
        // rotation units scales its force by c and stiffness by c².
        for c in [1e-6, 1.0, 1e6] {
            let diagonal = [1e24, c*c];
            assert_eq!(residual_energy(&[0.0, 1e-5*c], &[1e12, c], &diagonal).unwrap().severity, Severity::Warning);
            let mut warned = ModalChecks { scales: energy_scale(&diagonal), ..Default::default() };
            warned.check(&[1.0, 1.0/c], 1.0, &[1e12, (1.0+1e-5)*c], &[1e12, c], &[1e12, c.abs()]).unwrap();
            assert_eq!(warned.diagnostics[0].severity, Severity::Warning);
            assert!(residual_energy(&[0.0, 0.01*c], &[1e12, c], &diagonal).is_err());
            let mut checks = ModalChecks { scales: energy_scale(&diagonal), ..Default::default() };
            assert!(checks.check(&[1.0, 1.0/c], 1.0, &[1e12, 1.01*c], &[1e12, c], &[1e12, c.abs()]).unwrap_err().contains("modal_residual"));
        }
    }

    #[test]
    fn issue_759_repeated_eigenvectors_need_a_basis_accuracy_check() {
        let mut checks = ModalChecks::default();
        let first = [1.0, 0.0];
        let second = [1e-5, 1.0];
        checks.check(&first, 1.0, &first, &first, &first).unwrap();
        let result = checks.check(&second, 1.0, &second, &second, &second);
        assert!(matches!(result, Err(ref e) if e.contains("modal_orthogonality")), "non-orthogonal exact eigenvectors accepted: {result:?}");
    }

    #[test]
    fn issue_759_orthogonality_diagnostic_measures_the_whole_gram_matrix() {
        let mut checks = ModalChecks::default();
        let first = [1.0, 0.0, 0.0];
        let second = [1e-12, 1.0, 0.0];
        let third = [1e-12, 1e-12, 1.0];
        for phi in [&first, &second, &third] {
            checks.check(phi, 1.0, phi, phi, phi).unwrap();
        }
        let measured = checks.diagnostics.last().unwrap().value.unwrap();
        let expected = (6.0_f64).sqrt() * 1e-12;
        assert!((measured / expected - 1.0).abs() < 1e-10, "Gram Frobenius norm {measured:e}, expected {expected:e}");
    }

    #[test]
    fn modal_basis_accepts_diagonal_mass_contrast_with_identity_stiffness() {
        let k = [1.0, 0.0, 0.0, 1.0];
        let m = [1.0, 0.0, 0.0, 1e12];
        for reversed in [false, true] {
            let mut checks = ModalChecks { scales: vec![1.0, 1.0], ..Default::default() };
            checks.stiffness = ProductBound::dense(&k, 2, &checks.scales);
            checks.mass = ProductBound::dense(&m, 2, &checks.scales);
            let mut modes = [([1.0, 0.0], 1.0), ([0.0, 1e-6], 1e-12)];
            if reversed { modes.reverse(); }
            for (phi, lambda) in modes {
                let mp = [m[0] * phi[0], m[3] * phi[1]];
                checks.check(&phi, lambda, &phi, &mp, &mp).unwrap();
            }
            assert_eq!(checks.diagnostics.len(), 4);
            assert!(checks.diagnostics.iter().all(|d| d.severity == Severity::Info));
            assert_eq!(checks.diagnostics.last().unwrap().value, Some(0.0));
        }
    }

    #[test]
    fn modal_basis_refuses_unresolved_mass_product_cancellation() {
        let m: [f64; 4] = [1e12, 1.0 - 1e12, 1.0 - 1e12, 1e12];
        let phi = [1.0, 1.0];
        let mp = [1.0, 1.0];
        let abs_mp = [m[0].abs() + m[1].abs(), m[2].abs() + m[3].abs()];
        let mut checks = ModalChecks { scales: vec![1.0, 1.0], ..Default::default() };
        checks.stiffness = ProductBound::dense(&[1.0, 0.0, 0.0, 1.0], 2, &checks.scales);
        checks.mass = ProductBound::dense(&m, 2, &checks.scales);
        let error = checks.check(&phi, 1.0, &phi, &mp, &abs_mp).unwrap_err();
        assert!(error.contains("rounding bound cannot establish an independent modal basis"), "{error}");
    }

    #[test]
    fn modal_basis_refuses_invalid_absolute_mass_products() {
        for abs_mp in [vec![], vec![f64::NAN, 0.0], vec![f64::INFINITY, 0.0], vec![-1.0, 0.0]] {
            let mut checks = ModalChecks::default();
            let phi = [1.0, 0.0];
            assert!(checks.check(&phi, 1.0, &phi, &phi, &abs_mp).unwrap_err().contains("invalid absolute mass product"));
        }
    }

    #[test]
    fn modal_basis_check_uses_mass_metric_under_coordinate_rescaling() {
        for scale in [1e-12_f64, 1.0, 1e12] {
            let diagonal = [scale * scale, 1.0 / (scale * scale)];
            let mut checks = ModalChecks { scales: energy_scale(&diagonal), ..Default::default() };
            checks.mass = ProductBound::dense(&[diagonal[0], 0.0, 0.0, diagonal[1]], 2, &checks.scales);
            checks.stiffness = checks.mass;
            let r = 2.0_f64.sqrt();
            let first = [1.0 / (r * scale), scale / r];
            let second = [-1.0 / (r * scale), scale / r];
            for phi in [first, second] {
                let mp = [diagonal[0] * phi[0], diagonal[1] * phi[1]];
                checks.check(&phi, 1.0, &mp, &mp, &mp.map(f64::abs)).unwrap();
            }
            let mixed = [second[0] + 1e-5 * first[0], second[1] + 1e-5 * first[1]];
            let mp = [diagonal[0] * mixed[0], diagonal[1] * mixed[1]];
            let mut rejected = ModalChecks { scales: checks.scales.clone(), mass: checks.mass, stiffness: checks.stiffness, ..Default::default() };
            let mp_first = [diagonal[0] * first[0], diagonal[1] * first[1]];
            rejected.check(&first, 1.0, &mp_first, &mp_first, &mp_first.map(f64::abs)).unwrap();
            assert!(rejected.check(&mixed, 1.0, &mp, &mp, &mp.map(f64::abs)).unwrap_err().contains("modal_orthogonality"));
        }
    }

    #[test]
    fn self_checks_corrupted_mode_and_duplicate_mode() {
        let mut c = ModalChecks::default();
        c.check(&[1.0,0.0], 2.0, &[2.0,0.0], &[1.0,0.0], &[1.0,0.0]).unwrap();
        assert!(c.check(&[1.0,0.1], 2.0, &[2.0,0.3], &[1.0,0.1], &[1.0,0.1]).unwrap_err().contains("modal_residual"));
        assert!(c.check(&[1.0,0.0], 2.0, &[2.0,0.0], &[1.0,0.0], &[1.0,0.0]).unwrap_err().contains("modal_orthogonality"));
        c.check(&[0.0,2.0], 3.0, &[0.0,6.0], &[0.0,2.0], &[0.0,2.0]).unwrap();
        for n in [2,3] {
            for scale in [1e-6,1.0,1e6] {
                let mut first = vec![0.0;n]; first[0] = scale;
                let mut second = vec![0.0;n]; second[1] = 1.0/scale;
                let absolute: Vec<_> = first.iter().map(|x| f64::abs(*x)).collect();
                let mut checks = ModalChecks::default();
                checks.check(&first,1.0,&first,&first,&absolute).unwrap();
                let dependent: Vec<_> = first.iter().map(|x| -3.0*x).collect();
                let abs_dependent: Vec<_> = dependent.iter().map(|x| x.abs()).collect();
                assert!(checks.check(&dependent,1.0,&dependent,&dependent,&abs_dependent).unwrap_err().contains("modal_orthogonality"));
                checks.check(&second,1.0,&second,&second,&second).unwrap();
            }
        }
    }

    #[test]
    fn self_checks_rigid_mode_at_rounding_level_passes_and_corruption_refuses() {
        let k = crate::linalg::CscMatrix::from_triplets(2, &[0, 1, 1], &[0, 0, 1], &[1.0, -1.0, 1.0]);
        let m = crate::linalg::CscMatrix::from_triplets(2, &[0, 1], &[0, 1], &[1e-4, 1e-4]);
        let checks = |k_phi: [f64; 2]| {
            let mut c = ModalChecks { scales: energy_scale(&k.diagonal()), ..Default::default() };
            c.stiffness = ProductBound::sparse(&k, &c.scales);
            c.mass = ProductBound::sparse(&m, &c.scales);
            let phi = [5e3, 5e3];
            c.check(&phi, 1e-12, &k_phi, &m.sym_mat_vec(&phi), &m.sym_mat_vec(&phi)).map(|_| c.diagonals_severity())
        };
        assert_eq!(checks([3e-13, -3e-13]).unwrap(), vec![Severity::Info, Severity::Info]);
        let mut unbounded = ModalChecks { scales: energy_scale(&k.diagonal()), ..Default::default() };
        assert!(unbounded.check(&[5e3, 5e3], 1e-12, &[3e-13, -3e-13], &m.sym_mat_vec(&[5e3, 5e3]), &m.sym_mat_vec(&[5e3, 5e3])).is_err());
        assert!(checks([1e-6, -1e-6]).unwrap_err().contains("modal_residual"));
    }

    #[test]
    fn self_checks_bounded_rounding_keeps_ordinary_mode_sensitivity() {
        let k = crate::linalg::CscMatrix::from_triplets(2, &[0, 1], &[0, 1], &[2.0, 3.0]);
        let m = crate::linalg::CscMatrix::from_triplets(2, &[0, 1], &[0, 1], &[1.0, 1.0]);
        let mut c = ModalChecks { scales: energy_scale(&k.diagonal()), ..Default::default() };
        c.stiffness = ProductBound::sparse(&k, &c.scales);
        c.mass = ProductBound::sparse(&m, &c.scales);
        c.check(&[1.0, 0.0], 2.0, &[2.0*(1.0+1e-5), 0.0], &[1.0, 0.0], &[1.0, 0.0]).unwrap();
        assert_eq!(c.diagnostics[0].severity, Severity::Warning);
        assert!(c.check(&[0.0, 1.0], 3.0, &[0.0, 3.0*1.01], &[0.0, 1.0], &[0.0, 1.0]).unwrap_err().contains("modal_residual"));
    }

    #[test]
    fn self_checks_zero_diagonal_coordinate_is_measured_not_refused() {
        let diagonal = [4.0, 0.0, 9.0];
        residual_energy(&[0.0, 0.0, 0.0], &[1.0, 10.0, 3.0], &diagonal).unwrap();
        assert_eq!(residual_energy(&[0.0, 1e-4, 0.0], &[1.0, 10.0, 3.0], &diagonal).unwrap().severity, Severity::Warning);
        assert!(residual_energy(&[0.0, 1.0, 0.0], &[1.0, 10.0, 3.0], &diagonal).unwrap_err().contains("static_residual"));
        assert_eq!(energy_scale(&[0.0, 0.0]), vec![1.0, 1.0]);
    }

    #[test]
    fn self_checks_warning_refusal_and_nonfinite() {
        assert_eq!(diagnostic("test", 2e-6, WARN, REFUSE).unwrap().severity, Severity::Warning);
        assert!(diagnostic("test", 1e-3, WARN, REFUSE).is_err());
        for v in [f64::NAN, f64::INFINITY] { assert!(diagnostic("test", v, WARN, REFUSE).is_err()); }
    }

    #[test]
    fn self_checks_corrupted_static_residual_and_reaction() {
        let mut eq = EquilibriumSummary { relative_residual: 0.0, residual_ok: true,
            applied_force_components: vec![0.0,-10.0], applied_force_sum: vec![0.0,-10.0], reaction_force_sum: vec![0.0,10.0],
            max_imbalance: 0.0, equilibrium_ok: true };
        statics(&eq, vec![vec![0.0,10.0]].into_iter(), 2, eq.relative_residual).unwrap();
        assert!(statics(&eq, vec![vec![0.0,9.0]].into_iter(), 2, eq.relative_residual).unwrap_err().contains("static_balance"));
        eq.relative_residual = (2.0_f64 * 1.1 - 2.0).abs()/2.0;
        assert!(statics(&eq, vec![vec![0.0,10.0]].into_iter(), 2, eq.relative_residual).unwrap_err().contains("static_residual"));
    }
    #[test]
    fn self_checks_static_modal_corpus() {
        let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures");
        let names = ["cantilever", "ex-simply-supported", "ex-cantilever-point", "ex-continuous-beam",
            "ex-portal-frame", "ex-two-story-frame", "ex-warren-truss", "ex-howe-truss",
            "ex-gerber-beam", "ex-spring-support", "ex-thermal", "ex-settlement",
            "ex-3d-portal-frame", "ex-3d-space-truss", "ex-3d-torsion-beam", "ex-3d-grid-slab", "ex-3d-tower"];
        let mut counts = [0,0];
        for name in names {
            let input = std::fs::read_to_string(root.join(format!("{name}-input.json"))).unwrap();
            let checks = if name.contains("3d-") {
                let input: SolverInput3D = serde_json::from_str(&input).unwrap();
                let r = super::super::linear::solve_3d(&input).unwrap_or_else(|e| panic!("{name}: {e}"));
                let prepared = super::super::linear::prepare_static_3d(&input).unwrap();
                let mut corrupt = r.clone();
                let d = corrupt.displacements.iter_mut().max_by(|a,b| a.ux.abs().max(a.uy.abs()).max(a.uz.abs()).total_cmp(&b.ux.abs().max(b.uy.abs()).max(b.uz.abs()))).unwrap();
                d.ux += 0.1;
                assert!(prepared.check_returned_displacements(&input.loads, &corrupt).is_err(), "{name}");
                let densities = input.materials.keys().map(|k| (k.clone(),7850.0)).collect();
                let modal = super::super::modal::solve_modal_3d(&input, &densities, 3).unwrap_or_else(|e| panic!("{name} modal: {e}"));
                counts[1] += 1;
                [r.structured_diagnostics, modal.structured_diagnostics].concat()
            } else {
                let input: SolverInput = serde_json::from_str(&input).unwrap();
                let r = super::super::linear::solve_2d(&input).unwrap_or_else(|e| panic!("{name}: {e}"));
                let prepared = super::super::linear::prepare_static_2d(&input).unwrap();
                let mut corrupt = r.clone();
                let d = corrupt.displacements.iter_mut().max_by(|a,b| a.ux.abs().max(a.uz.abs()).total_cmp(&b.ux.abs().max(b.uz.abs()))).unwrap();
                d.ux += 0.1;
                assert!(prepared.check_returned_displacements(&input.loads, &corrupt).is_err(), "{name}");
                let densities = input.materials.keys().map(|k| (k.clone(),7850.0)).collect();
                let modal = super::super::modal::solve_modal_2d(&input, &densities, 3).unwrap_or_else(|e| panic!("{name} modal: {e}"));
                counts[1] += 1;
                [r.structured_diagnostics, modal.structured_diagnostics].concat()
            };
            counts[0] += 1;
            let checks: Vec<_> = checks.iter().filter(|d| d.phase.as_deref().unwrap_or("").starts_with("self_check:")).collect();
            assert!(checks.len() >= 4, "{name}: missing checks");
            for check in checks { assert_eq!(check.severity, Severity::Info, "{name}: {}", check.message); }
        }
        assert_eq!(counts, [17,17]);
    }

    #[test]
    fn self_checks_sparse_modal_2d() {
        let mut input: SolverInput = serde_json::from_str(include_str!("../../tests/fixtures/cantilever-input.json")).unwrap();
        let template = input.elements["1"].clone();
        input.elements.clear();
        let segments = 24;
        for i in 1..segments {
            let id = i + 2;
            input.nodes.insert(id.to_string(), SolverNode { id, x: 4.0*i as f64/segments as f64, z: 0.0 });
        }
        for i in 0..segments {
            let mut element = template.clone();
            element.id = i+1;
            element.node_i = if i == 0 { 1 } else { i+2 };
            element.node_j = if i+1 == segments { 2 } else { i+3 };
            input.elements.insert(element.id.to_string(), element);
        }
        let densities = input.materials.keys().map(|k| (k.clone(),7850.0)).collect();
        let r = super::super::modal::solve_modal_2d(&input, &densities, 6).unwrap();
        assert!(r.n_dof >= super::super::linear::SPARSE_THRESHOLD);
        let checks: Vec<_> = r.structured_diagnostics.iter().filter(|d| d.phase.as_deref().unwrap_or("").starts_with("self_check:")).collect();
        assert_eq!(checks.len(), 12);
        assert!(checks.iter().all(|d| d.severity == Severity::Info));
    }

    #[test]
    fn self_checks_finite_extreme_scale_and_nonfinite_gram() {
        assert_eq!(residual_from_difference(&[1e293, -1e293], &[1e308, 1e308]).unwrap().severity, Severity::Info);
        let eq = EquilibriumSummary { relative_residual: 0.0, residual_ok: true,
            applied_force_components: vec![1e308,1e308], applied_force_sum: vec![1e308,1e308], reaction_force_sum: vec![], max_imbalance: 0.0, equilibrium_ok: true };
        assert!(statics(&eq, vec![vec![-1e308,-1e308]].into_iter(), 2, 0.0).unwrap().iter().all(|d| d.severity == Severity::Info));
        let mut checks = ModalChecks::default();
        checks.check(&[1.0,0.0], 1.0, &[1e308,0.0], &[1e308,0.0], &[1e308,0.0]).unwrap();
        assert!(checks.check(&[f64::NAN,1.0], 1.0, &[0.0,1.0], &[0.0,1.0], &[0.0,1.0]).is_err());
    }

    #[test]
    fn issue_759_consumer_eigen_checks_reject_duplicate_dense_and_sparse_modes() {
        let identity = [1.0, 0.0, 0.0, 1.0];
        let valid = crate::linalg::EigenResult { values: vec![1.0, 1.0], vectors: vec![1.0, 0.0, 0.0, 1.0] };
        let diagnostics = check_dense_eigen(&identity, &identity, 2, &valid).unwrap();
        assert_eq!(diagnostics.len(), 4);
        assert!(diagnostics.iter().all(|d| d.severity == Severity::Info));
        let duplicate = crate::linalg::EigenResult { values: vec![1.0, 1.0], vectors: vec![1.0, 0.0, 1.0, 0.0] };
        let error = check_dense_eigen(&identity, &identity, 2, &duplicate).unwrap_err();
        assert!(error.contains("modal_orthogonality"), "{error}");

        let sparse = crate::linalg::CscMatrix::from_triplets(2, &[0, 1], &[0, 1], &[1.0, 1.0]);
        assert_eq!(check_sparse_eigen(&sparse, &sparse, &valid).unwrap().len(), 4);
        let error = check_sparse_eigen(&sparse, &sparse, &duplicate).unwrap_err();
        assert!(error.contains("modal_orthogonality"), "{error}");
    }
}

#[cfg(test)]
mod narrow_span_2222 {
    use super::*;
    #[test]
    fn issue_2222_planted_dropped_load_cannot_balance_itself() {
        let input: SolverInput = serde_json::from_str(include_str!("../../tests/fixtures/narrow-span-2222.json")).unwrap();
        for q in [f64::MAX/4.0,f64::MAX] {
            let mut boundary=input.clone();
            boundary.loads=vec![SolverLoad::Distributed(SolverDistributedLoad {element_id:1,q_i:q,q_j:q,a:Some(0.0),b:Some(3.0)})];
            assert_eq!(crate::solver::linear::validate_loads_2d(&boundary,&boundary.loads).is_ok(),q<f64::MAX);
            let boundary=crate::metamorphic::planes::embed_2d(&boundary,crate::metamorphic::planes::Plane::XY).unwrap();
            assert_eq!(crate::solver::linear::validate_loads_3d(&boundary,&boundary.loads).is_ok(),q<f64::MAX);
        }
        let dofs = crate::solver::dof::DofNumbering::build_2d(&input);
        let zero = vec![0.0; dofs.n_total];
        let eq = crate::solver::reaction_recovery::balance_2d(&input,&dofs,&zero,&zero,&[],&[],1e-9);
        assert!(statics(&eq, std::iter::empty(), 2, 0.0).unwrap_err().contains("static_balance"));
        let input = crate::metamorphic::planes::embed_2d(&input,crate::metamorphic::planes::Plane::XY).unwrap();
        let dofs = crate::solver::dof::DofNumbering::build_3d(&input);
        let zero = vec![0.0; dofs.n_total];
        let eq = crate::solver::reaction_recovery::balance_3d(&input,&dofs,&zero,&zero,&[],&[],1e-9);
        assert!(statics(&eq, std::iter::empty(), 3, 0.0).unwrap_err().contains("static_balance"));
    }
}
