//! Solver paths: assembly, sparse/PCG, constraints, inclined supports, dynamics and nonlinear findings.
//!
//! One test binary for several test files, which stay where they were in engine/tests/:
//! every file used to be its own binary that linked the whole engine, and compiling and
//! linking 100+ of them was most of `cargo test`. Test names are `<file>::<test>`.
//! scripts/check-test-targets.py checks that each file is in exactly one binary.

#[path = "../common/mod.rs"]
mod common;
#[path = "../fuzz_models/mod.rs"]
mod fuzz_models;

#[path = "../assembly_paths.rs"]
mod assembly_paths;
#[path = "../chained_constraints.rs"]
mod chained_constraints;
#[path = "../connector_damping.rs"]
mod connector_damping;
#[path = "../constrained_residual.rs"]
mod constrained_residual;
#[path = "../constraints_inclined_supports.rs"]
mod constraints_inclined_supports;
#[path = "../diaphragm_rotation.rs"]
mod diaphragm_rotation;
#[path = "../duplicate_support_reactions.rs"]
mod duplicate_support_reactions;
#[path = "../fiber_nonlinear_gate.rs"]
mod fiber_nonlinear_gate;
#[path = "../inclined_reporting_gates.rs"]
mod inclined_reporting_gates;
#[path = "../inclined_support_analyses.rs"]
mod inclined_support_analyses;
#[path = "../kinematics_invalid_input.rs"]
mod kinematics_invalid_input;
#[path = "../modal_constrained_participation.rs"]
mod modal_constrained_participation;
#[path = "../rigid_arms_frames.rs"]
mod rigid_arms_frames;
#[path = "../rigid_arms_held.rs"]
mod rigid_arms_held;
#[path = "../rigid_arms_second_order.rs"]
mod rigid_arms_second_order;
#[path = "../modal_mechanism_refusal.rs"]
mod modal_mechanism_refusal;
#[path = "../nonlinear_solver_findings.rs"]
mod nonlinear_solver_findings;
#[path = "../orphan_rotation_relative.rs"]
mod orphan_rotation_relative;
#[path = "../pcg_solver_tests.rs"]
mod pcg_solver_tests;
#[path = "../pdelta_model_diagnostics.rs"]
mod pdelta_model_diagnostics;
#[path = "../silent_errors_settlement_winkler_imperfections.rs"]
mod silent_errors_settlement_winkler_imperfections;
#[path = "../soft_rotational_spring_orphan.rs"]
mod soft_rotational_spring_orphan;
#[path = "../sparse_solver_paths.rs"]
mod sparse_solver_paths;
#[path = "../stiffness_definiteness_warning.rs"]
mod stiffness_definiteness_warning;
#[path = "../time_history_massless_dofs.rs"]
mod time_history_massless_dofs;
#[path = "../tower_fixture_test.rs"]
mod tower_fixture_test;

#[path = "../benchmarks/cqc_1981.rs"]
mod cqc_1981;
#[path = "../benchmarks/timoshenko_1921.rs"]
mod timoshenko_1921;
#[path = "../benchmarks/marshall_1982.rs"]
mod marshall_1982;
#[path = "../benchmarks/burland_2003.rs"]
mod burland_2003;
#[path = "../benchmarks/park_2019.rs"]
mod park_2019;
#[path = "../benchmarks/jakobsen_1994.rs"]
mod jakobsen_1994;
#[path = "../benchmarks/billah_1991.rs"]
mod billah_1991;
#[path = "../benchmarks/seed_1988.rs"]
mod seed_1988;
#[path = "../benchmarks/cross_1932.rs"]
mod cross_1932;
#[path = "../benchmarks/mander_1988.rs"]
mod mander_1988;
#[path = "../benchmarks/ormondroyd_1928.rs"]
mod ormondroyd_1928;
#[path = "../benchmarks/irvine_1974.rs"]
mod irvine_1974;
#[path = "../benchmarks/fajfar_2000.rs"]
mod fajfar_2000;
#[path = "../benchmarks/westergaard_1933.rs"]
mod westergaard_1933;
#[path = "../benchmarks/bazant_zhou_2002.rs"]
mod bazant_zhou_2002;
#[path = "../benchmarks/turner_1956.rs"]
mod turner_1956;
#[path = "../benchmarks/hrennikoff_1941.rs"]
mod hrennikoff_1941;
#[path = "../benchmarks/maxwell_1864.rs"]
mod maxwell_1864;
#[path = "../benchmarks/calladine_1978.rs"]
mod calladine_1978;
#[path = "../benchmarks/courant_1943.rs"]
mod courant_1943;
#[path = "../benchmarks/batoz_1980.rs"]
mod batoz_1980;
#[path = "../benchmarks/bathe_dvorkin_1985.rs"]
mod bathe_dvorkin_1985;
#[path = "../benchmarks/shell_surfaces.rs"]
mod shell_surfaces;
#[path = "../benchmarks/bucalem_1993.rs"]
mod bucalem_1993;
#[path = "../benchmarks/bathe_dvorkin_1986.rs"]
mod bathe_dvorkin_1986;
#[path = "../benchmarks/chapelle_1998.rs"]
mod chapelle_1998;
#[path = "../benchmarks/bathe_2000.rs"]
mod bathe_2000;
#[path = "../benchmarks/zienkiewicz_zhu_1987.rs"]
mod zienkiewicz_zhu_1987;
#[path = "../benchmarks/kane_2014.rs"]
mod kane_2014;
#[path = "../benchmarks/zheng_2014.rs"]
mod zheng_2014;
#[path = "../benchmarks/schek_1974.rs"]
mod schek_1974;
#[path = "../benchmarks/michell_1904.rs"]
mod michell_1904;
#[path = "../benchmarks/gilbert_2003.rs"]
mod gilbert_2003;
#[path = "../benchmarks/strogatz_2005.rs"]
mod strogatz_2005;
#[path = "../benchmarks/der_kiureghian_1981.rs"]
mod der_kiureghian_1981;
#[path = "../benchmarks/der_kiureghian_neuenhofer_1992.rs"]
mod der_kiureghian_neuenhofer_1992;
#[path = "../benchmarks/menun_der_kiureghian_1998.rs"]
mod menun_der_kiureghian_1998;
#[path = "../benchmarks/menun_der_kiureghian_2000b.rs"]
mod menun_der_kiureghian_2000b;
#[path = "../benchmarks/pozzi_der_kiureghian_2015.rs"]
mod pozzi_der_kiureghian_2015;
#[path = "../benchmarks/igusa_der_kiureghian_1985.rs"]
mod igusa_der_kiureghian_1985;
#[path = "../benchmarks/wang_der_kiureghian_2014.rs"]
mod wang_der_kiureghian_2014;
#[path = "../benchmarks/smeby_der_kiureghian_1985.rs"]
mod smeby_der_kiureghian_1985;
#[path = "../lee_frame.rs"]
mod lee_frame;
#[path = "../benchmarks/dadeppo_arch.rs"]
mod dadeppo_arch;

#[path = "../static_solver_mutants.rs"]
mod static_solver_mutants;
