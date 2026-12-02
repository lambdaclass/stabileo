//! Plastic moments of the 2D and 3D plastic solvers and their certificates.
//! Each value is the largest f64 not above the exact moment of the f64 inputs,
//! so a factor certified with it is a lower bound for the stated section.

use crate::certify::exact::{q, qi, qr, to_f64, to_f64_down, Q};
use crate::types::{PlasticSectionData, PlasticSectionData3D};
use num_traits::Signed;

fn round_down(m: Q) -> Option<f64> {
    let v = to_f64_down(&m)?;
    (v > 0.0).then_some(v)
}

fn kn_per_m2(fy: f64) -> Option<Q> {
    Some(q(fy)? * qi(1000))
}

/// `Ok(None)`: the section has no bending stiffness, so no hinge can form in it.
pub(crate) fn plastic_moment_2d(sec: &PlasticSectionData, fy: f64) -> Result<Option<f64>, String> {
    bending_mp(fy, sec.b.zip(sec.h), sec.iz, sec.a)
}

pub(crate) fn plastic_moments_3d(sec: &PlasticSectionData3D, fy: f64) -> [Result<Option<f64>, String>; 2] {
    let about_z = sec.b.zip(sec.d).or(sec.b.zip(sec.h)).map(|(b, d)| (d, b));
    [bending_mp(fy, sec.b.zip(sec.h), sec.iy, sec.a), bending_mp(fy, about_z, sec.iz, sec.a)]
}

fn bending_mp(fy: f64, width_depth: Option<(f64, f64)>, i: f64, a: f64) -> Result<Option<f64>, String> {
    if let Some((b, h)) = width_depth {
        rectangular_mp(fy, b, h).map(Some).ok_or_else(|| "non-positive plastic moment".into())
    } else if i > 1e-20 {
        shape_factor_mp(fy, i, a).map(Some)
    } else {
        Ok(None)
    }
}

fn rectangular_mp(fy: f64, b: f64, h: f64) -> Option<f64> {
    let (b, h) = (q(b)?, q(h)?);
    let m = kn_per_m2(fy)? * &b * &h * &h / qi(4);
    m.is_positive().then_some(())?;
    round_down(m)
}

fn shape_factor_mp(fy: f64, i: f64, a: f64) -> Result<f64, String> {
    let fyk = kn_per_m2(fy).ok_or("non-finite fy")?;
    if !fyk.is_positive() {
        return Err("non-positive plastic moment".into());
    }
    round_down(approx_mp(&fyk, i, a)?.0).ok_or_else(|| "non-positive plastic moment".into())
}

/// Enclosure of `fyk · 1.15 · I/(h/2)` with `h = √(12 I / A)`.
fn approx_mp(fyk: &Q, i: f64, a: f64) -> Result<(Q, Q), String> {
    let iz = q(i).ok_or("non-finite I")?;
    let a = q(a).ok_or("non-finite A")?;
    if !a.is_positive() {
        return Err("non-positive section area".into());
    }
    let x = qi(12) * &iz / &a;
    let r = to_f64(&x).sqrt();
    if !r.is_finite() || r <= 0.0 {
        return Err("section height out of range".into());
    }
    let (mut lo, mut hi) = (r, r);
    while q(lo).ok_or("range")?.pow(2) > x {
        lo = lo.next_down();
    }
    while q(hi).ok_or("range")?.pow(2) < x {
        hi = hi.next_up();
    }
    if lo <= 0.0 {
        return Err("section height out of range".into());
    }
    let k = fyk * qr(23, 20) * qi(2) * iz;
    Ok((&k / q(hi).unwrap(), &k / q(lo).unwrap()))
}
