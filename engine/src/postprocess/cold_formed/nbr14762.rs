//! Shear and lateral-torsional buckling as NBR 14762:2010 writes them (9.8.3 and 9.8.2.2).

/// Web without intermediate stiffeners.
const KV: f64 = 5.0;

pub(super) struct ShearStress {
    pub stress: f64,
    pub yielding: f64,
    pub inelastic: f64,
}

/// VRk/(h·t) for a flat depth to thickness `ht`, MPa, with the two limits of h/t.
pub(super) fn shear(ht: f64, fy: f64, e: f64) -> ShearStress {
    let root = (e * KV / fy).sqrt();
    let (yielding, inelastic) = (1.08 * root, 1.4 * root);
    let stress = if ht <= yielding {
        0.6 * fy
    } else if ht <= inelastic {
        (0.65 * (KV * fy * e).sqrt() / ht).min(0.6 * fy)
    } else {
        0.905 * e * KV / (ht * ht)
    };
    ShearStress { stress, yielding, inelastic }
}

/// χFLT·fy for the elastic critical stress `fe`.
pub(super) fn buckling_stress(fy: f64, fe: f64) -> f64 {
    let l2 = fy / fe;
    if l2 <= 0.36 {
        fy
    } else if l2 < 1.336 * 1.336 {
        1.11 * (1.0 - 0.278 * l2) * fy
    } else {
        fe
    }
}
