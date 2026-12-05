"""certstruct: Zero-Trust Certified Structural Safety CLI & Python SDK (v0.5.0).

Zero-dependency Python CLI and SDK dispatching all 10 compiled Lean 4 native
certificate verifiers (including exact-Q + FixIv unstructured 3D P2 Alfeld
continuum FEM and exact-Q 2D/3D continuum static limit analysis with independent
problem-instance binding) and analytical theorem evaluators for the focused
4-pillar ``research-structural-engineering`` repository by Federico Carrone,
Bautista Chesta, and Diego Kingston.
"""

from .certificates import LEAN_CORE_AXIOMS, SafetyCertificate, VerificationReport
from .mechanics import (
    certify_cable,
    certify_risk,
    chernoff_rate_function,
)
from .seismic import (
    C1_WEAK_FRICTION,
    C2_WEAK_FRICTION,
    C_LIM_ROCKING,
    MU_C_ISOLATOR,
    QUARTIC_PREFACTOR_ROCKING,
    R_CRIT_ROCKING,
    T_STICK_ISOLATOR,
    certify_isolator,
    certify_rocking,
    isolator_E0,
    isolator_EK,
    isolator_E_star_global,
    rocking_k_phys,
    rocking_linear_floor,
    rocking_zero_impact_pareto,
    sinc_inv,
)
from .verifiers import (
    FORMAT_REGISTRY,
    inspect_certificate_header,
    locate_verifier_binary,
    verify_certificate,
)

__version__ = "0.5.0"

__all__ = [
    "__version__",
    "LEAN_CORE_AXIOMS",
    "SafetyCertificate",
    "VerificationReport",
    # Papers II & III: Rocking & Friction-Pendulum Base Isolation
    "C_LIM_ROCKING",
    "QUARTIC_PREFACTOR_ROCKING",
    "R_CRIT_ROCKING",
    "MU_C_ISOLATOR",
    "C1_WEAK_FRICTION",
    "C2_WEAK_FRICTION",
    "T_STICK_ISOLATOR",
    "rocking_k_phys",
    "rocking_linear_floor",
    "rocking_zero_impact_pareto",
    "certify_rocking",
    "sinc_inv",
    "isolator_E0",
    "isolator_EK",
    "isolator_E_star_global",
    "certify_isolator",
    # Papers XV & XVIII: Unilateral Cables & Sub-Gaussian Concentration
    "certify_cable",
    "chernoff_rate_function",
    "certify_risk",
    # Zero-Trust Compiled Lean 4 Certificate Verifiers (all 8 binaries)
    "FORMAT_REGISTRY",
    "inspect_certificate_header",
    "locate_verifier_binary",
    "verify_certificate",
]
