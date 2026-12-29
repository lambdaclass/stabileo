//! A posteriori certification of solver results. See `testing/docs/CERTIFY.md`.

pub mod buckling;
pub mod bundle;
pub mod combination_bundle;
pub mod combinations;
pub mod constrained;
pub mod deflection;
pub mod design;
pub mod dynamics;
pub mod exact;
pub mod finite;
pub mod forces;
pub mod harmonic;
pub mod interval;
pub mod linear;
pub mod modal;
pub mod pdelta;
pub mod pdelta_bundle;
pub mod plastic;
pub mod plastic_3d;
pub mod plastic_bundle;
pub mod plastic_budget;
pub mod provenance;
pub mod reactions;
pub mod real;
pub mod reassembly;
pub mod solver;
pub mod spectral;
pub mod stations;
pub mod sparse;

pub use linear::{
    certify_linear_system, certify_linear_system_auto, Certificate, MAX_CERTIFY_N,
};
pub use solver::{
    certify_linear_2d, certify_linear_2d_full, certify_linear_3d, certify_linear_3d_full, certify_results_2d,
    certify_results_3d, certify_load_cases_2d, certify_load_cases_3d, solver_assembly_2d, solver_assembly_3d, CertificateLevel,
    CertifiedResults2D, CertifiedResults3D, SolverAssembly,
};
