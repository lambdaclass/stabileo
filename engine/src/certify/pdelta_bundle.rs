//! P-Delta (second-order) certificate bundles: exact finite-element model data
//! (`K`, `f`, candidate `ũ`, affine geometric stiffness terms `KgAffineTerm`),
//! untrusted witnesses (Newton step `d`, Cholesky factors `L_J` and optional
//! `L_A`), and the claimed Newton–Kantorovich error radius, uniqueness radius,
//! and second-order stability margin, re-checked independently by `lake exe
//! certcheck` (`verify/Certify/PDeltaCheck.lean`, soundness
//! `Certify.PDelta.check_sound` and `Certify.PDelta.check_sound_stability`).

use serde::{Deserialize, Serialize};

use super::bundle::{to_dyadic, CscJson, Dyadic};
use super::pdelta::{certify_pdelta_system_with_witness, with_span_stiffness, PDeltaCertificate};
use super::provenance::Provenance;
use super::solver::{gather_u_2d, gather_u_3d};
use crate::linalg::sparse::CscMatrix;
use crate::solver::assembly::{assemble_load_vector_2d, assemble_sparse_3d};
use crate::solver::dof::DofNumbering;
use crate::solver::geometric_stiffness::{
    geometric_stiffness_terms_2d, geometric_stiffness_terms_3d, span_axial_geometric_stiffness_2d,
    span_axial_geometric_stiffness_3d, KgAffineTerm,
};
use crate::solver::linear::expand_curved_beams_3d;
use crate::solver::pdelta::{solve_pdelta_2d, solve_pdelta_3d};
use crate::solver::sparse_assembly::assemble_stiffness_sparse_2d;
use crate::types::{SolverInput, SolverInput3D};

pub const PDELTA_BUNDLE_FORMAT: &str = "stabileo.pdelta-certificate.v1";
pub const KIND_PDELTA: &str = "pdelta";
pub const KIND_PDELTA_STABILITY: &str = "pdelta-stability";

/// One affine geometric-stiffness element term with its dyadic witness enclosures.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PDeltaTermJson {
    pub element_id: usize,
    pub dofs: Vec<usize>,
    pub g: Vec<Dyadic>,
    pub elongation: Vec<(usize, Dyadic)>,
    pub e: Dyadic,
    pub a: Dyadic,
    pub l: Dyadic,
    pub alpha: Dyadic,
    pub dt: Dyadic,
    pub c_lo: Dyadic,
    pub c_hi: Dyadic,
    pub n_lo: Dyadic,
    pub n_hi: Dyadic,
    pub w: Dyadic,
}

/// Optional Gram/Gershgorin certificate for `sym((K + K_G(ũ))_FF) ⪰ μ_A I`
/// and exact-solution stability margin `0 < margin ≤ μ_A - β r`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PDeltaStabilityJson {
    pub perm_a: Vec<usize>,
    pub l_a: CscJson,
    pub mu_a: Dyadic,
    pub margin: Dyadic,
}

/// Human-readable copies of the certified quantities (ignored by the checker).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PDeltaBundleInfo {
    pub mu: f64,
    pub beta: f64,
    pub eta: f64,
    pub radius: f64,
    #[serde(serialize_with = "crate::check::ser_ratio", deserialize_with = "crate::check::de_ratio")]
    pub rel_bound: f64,
    #[serde(serialize_with = "crate::check::ser_ratio", deserialize_with = "crate::check::de_ratio")]
    pub uniqueness_radius: f64,
    pub residual_norm: f64,
    pub stability_margin: Option<f64>,
    pub note: String,
}

/// A P-Delta certificate bundle (JSON format `stabileo.pdelta-certificate.v1`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PDeltaBundle {
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub structured_diagnostics: Vec<crate::types::StructuredDiagnostic>,
    pub format: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub provenance: Option<Provenance>,
    pub dim: u8,
    pub n_total: usize,
    pub n_free: usize,
    pub k: CscJson,
    pub f: Vec<Dyadic>,
    pub u: Vec<Dyadic>,
    pub terms: Vec<PDeltaTermJson>,
    pub d: Vec<Dyadic>,
    pub dn: Dyadic,
    pub perm_j: Vec<usize>,
    pub l_j: CscJson,
    pub mu: Dyadic,
    pub beta: Dyadic,
    pub eta: Dyadic,
    pub radius: Dyadic,
    pub uniqueness_radius: Option<Dyadic>,
    pub stability: Option<PDeltaStabilityJson>,
    pub info: PDeltaBundleInfo,
}

impl PDeltaBundle {
    pub fn to_json(&self) -> String {
        serde_json::to_string(self).expect("bundle serializes")
    }

    pub fn from_json(s: &str) -> Result<Self, String> {
        serde_json::from_str(s).map_err(|e| format!("bundle parse error: {e}"))
    }
}

fn dyadics(xs: impl IntoIterator<Item = f64>) -> Result<Vec<Dyadic>, String> {
    xs.into_iter().map(to_dyadic).collect()
}

/// Export a P-Delta certificate bundle for a bare P-Delta system.
pub fn export_pdelta_bundle(
    dim: u8,
    k_full: &CscMatrix,
    nf: usize,
    f: &[f64],
    terms: &[KgAffineTerm],
    u: &[f64],
) -> Result<PDeltaBundle, String> {
    let witness = certify_pdelta_system_with_witness(k_full, nf, f, terms, u)?;
    let PDeltaCertificate::Certified {
        abs_bound: radius,
        rel_bound,
        uniqueness_radius,
        mu,
        beta,
        residual_norm,
        newton_step: eta,
        stability_margin,
    } = witness.cert
    else {
        return Err(format!("not certified: {:?}", witness.cert));
    };

    let mut term_jsons = Vec::with_capacity(terms.len());
    for (t, tw) in terms.iter().zip(&witness.term_witnesses) {
        let mut elong = Vec::with_capacity(t.elongation.len());
        for &(dof, coef) in &t.elongation {
            elong.push((dof, to_dyadic(coef)?));
        }
        term_jsons.push(PDeltaTermJson {
            element_id: t.element_id,
            dofs: t.dofs.clone(),
            g: dyadics(t.g.iter().copied())?,
            elongation: elong,
            e: to_dyadic(t.e)?,
            a: to_dyadic(t.a)?,
            l: to_dyadic(t.l)?,
            alpha: to_dyadic(t.alpha)?,
            dt: to_dyadic(t.dt)?,
            c_lo: to_dyadic(tw.c.lo)?,
            c_hi: to_dyadic(tw.c.hi)?,
            n_lo: to_dyadic(tw.n.lo)?,
            n_hi: to_dyadic(tw.n.hi)?,
            w: to_dyadic(tw.w)?,
        });
    }

    let sym_j = &witness.l_j.symbolic;
    let stability = match witness.stability_factor {
        None => None,
        Some((mu_a, l_a, margin)) => {
            let sym_a = &l_a.symbolic;
            Some(PDeltaStabilityJson {
                perm_a: sym_a.perm.clone(),
                l_a: CscJson {
                    col_ptr: sym_a.l_col_ptr.clone(),
                    row_idx: sym_a.l_row_idx.clone(),
                    values: dyadics(l_a.l_values.iter().copied())?,
                },
                mu_a: to_dyadic(mu_a)?,
                margin: to_dyadic(margin)?,
            })
        }
    };

    let uniq_dy = if beta == 0.0 {
        None
    } else {
        Some(to_dyadic(uniqueness_radius)?)
    };

    Ok(PDeltaBundle {
        structured_diagnostics: Vec::new(),
        format: PDELTA_BUNDLE_FORMAT.into(),
        provenance: None,
        dim,
        n_total: k_full.n,
        n_free: nf,
        k: CscJson {
            col_ptr: k_full.col_ptr.clone(),
            row_idx: k_full.row_idx.clone(),
            values: dyadics(k_full.values.iter().copied())?,
        },
        f: dyadics(f[..nf].iter().copied())?,
        u: dyadics(u.iter().copied())?,
        terms: term_jsons,
        d: dyadics(witness.d.iter().copied())?,
        dn: to_dyadic(witness.dn)?,
        perm_j: sym_j.perm.clone(),
        l_j: CscJson {
            col_ptr: sym_j.l_col_ptr.clone(),
            row_idx: sym_j.l_row_idx.clone(),
            values: dyadics(witness.l_j.l_values.iter().copied())?,
        },
        mu: to_dyadic(mu)?,
        beta: to_dyadic(beta)?,
        eta: to_dyadic(eta)?,
        radius: to_dyadic(radius)?,
        uniqueness_radius: uniq_dy,
        stability,
        info: PDeltaBundleInfo {
            mu,
            beta,
            eta,
            radius,
            rel_bound,
            uniqueness_radius,
            residual_norm,
            stability_margin,
            note: "values are [m, e] = m·2^e exactly; check with `lake exe certcheck`".into(),
        },
    })
}

/// Solve a 2D P-Delta model and export its independently verifiable certificate bundle.
pub fn export_pdelta_bundle_2d(
    input: &SolverInput,
    max_iter: usize,
    tolerance: f64,
) -> Result<PDeltaBundle, String> {
    super::finite::check_input(&(input, tolerance))?;
    if !input.constraints.is_empty() {
        return Err("unsupported: constraints".into());
    }
    let results = solve_pdelta_2d(input, max_iter, tolerance)?;
    super::finite::check_results(&results)?;
    let dof_num = DofNumbering::build_2d(input);
    let stiff = assemble_stiffness_sparse_2d(input, &dof_num);
    if !stiff.inclined_transforms_2d.is_empty() {
        return Err("unsupported: inclined supports".into());
    }
    let f = assemble_load_vector_2d(input, &input.loads, &dof_num, &[]);
    let terms = geometric_stiffness_terms_2d(input, &dof_num);
    let k_full = with_span_stiffness(&stiff.k_full, span_axial_geometric_stiffness_2d(input, &dof_num));
    let u = gather_u_2d(&dof_num, &results.results.displacements)
        .map_err(|c| format!("displacements: {c:?}"))?;
    let mut b = export_pdelta_bundle(2, &k_full, dof_num.n_free, &f, &terms, &u)?;
    let kinds: &[&str] = if b.stability.is_some() {
        &[KIND_PDELTA, KIND_PDELTA_STABILITY]
    } else {
        &[KIND_PDELTA]
    };
    b.provenance = Some(Provenance::new(input, "SolverInput", kinds)?);
    super::finite::finite_output(Ok(b))
}

/// Solve a 3D P-Delta model and export its independently verifiable certificate bundle.
pub fn export_pdelta_bundle_3d(
    input: &SolverInput3D,
    max_iter: usize,
    tolerance: f64,
) -> Result<PDeltaBundle, String> {
    super::finite::check_input(&(input, tolerance))?;
    let expanded = expand_curved_beams_3d(input);
    if !expanded.constraints.is_empty() {
        return Err("unsupported: constraints".into());
    }
    let results = solve_pdelta_3d(input, max_iter, tolerance)?;
    super::finite::check_results(&results)?;
    let dof_num = DofNumbering::build_3d(&expanded);
    let asm = assemble_sparse_3d(&expanded, &dof_num, true);
    if !asm.inclined_transforms.is_empty() {
        return Err("unsupported: inclined supports".into());
    }
    let Some(k_full) = asm.k_full.as_ref() else {
        return Err("sparse assembly did not build the full K".into());
    };
    let terms = geometric_stiffness_terms_3d(&expanded, &dof_num);
    let k_full = with_span_stiffness(k_full, span_axial_geometric_stiffness_3d(&expanded, &dof_num).0);
    let u = gather_u_3d(&dof_num, &results.results.displacements)
        .map_err(|c| format!("displacements: {c:?}"))?;
    let mut b = export_pdelta_bundle(3, &k_full, dof_num.n_free, &asm.f, &terms, &u)?;
    let kinds: &[&str] = if b.stability.is_some() {
        &[KIND_PDELTA, KIND_PDELTA_STABILITY]
    } else {
        &[KIND_PDELTA]
    };
    b.provenance = Some(Provenance::new(input, "SolverInput3D", kinds)?);
    super::finite::finite_output(Ok(b))
}
