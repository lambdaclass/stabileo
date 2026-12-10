//! Whether a result has stopped depending on the mesh: the grid convergence index of Roache as
//! Celik et al. (2008) give it, from a quantity found on three or four meshes refined
//! systematically. The quantity converges when its changes shrink in one direction, Roache's
//! ratio R = e21/e32 between 0 and ln r21 / ln r32; it oscillates when R ≤ 0, and does not
//! converge (a singularity, or a zero order) when R ≥ ln r21 / ln r32. The observed order comes
//! from Celik's equation for unequal ratios, solved by bisection where it is monotonic.
//!
//! An order found from the same three meshes always passes the asymptotic test, so it proves
//! nothing: the result is verified only when the order is corroborated, by the formal order of
//! the elements or by a fourth mesh giving the same order.

use serde::{Deserialize, Serialize};

/// A quantity found on one mesh, and the mesh's representative size, (area / elements)^(1/2) for
/// plates.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GridValue {
    pub size: f64,
    pub value: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GridStudyInput {
    pub grids: Vec<GridValue>,
    /// The order the elements converge at for this quantity, when it is known.
    #[serde(default)]
    pub formal_order: Option<f64>,
    /// Safety factor on the error: 1.25 for three meshes or more.
    #[serde(default = "default_safety")]
    pub safety_factor: f64,
    /// The index on the finest mesh up to which the quantity is taken as converged.
    #[serde(default = "default_limit")]
    pub limit: f64,
}

fn default_safety() -> f64 {
    1.25
}
fn default_limit() -> f64 {
    0.03
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Regime {
    /// Its changes shrink in one direction.
    Converging,
    /// It swings either side of its limit.
    Oscillating,
    /// Its changes do not shrink: a singularity, or a quantity of order zero.
    Diverging,
    /// The same on every mesh, to round-off.
    Insensitive,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Verdict {
    /// Converging at an order corroborated, its index within the limit.
    Verified,
    /// Converging, its index within the limit, but its order not corroborated.
    Uncorroborated,
    /// Converging, but its index above the limit: the mesh is too coarse for it.
    Coarse,
    /// Oscillating, or converging on four meshes at an order the coarser three do not confirm, but
    /// within the limit on every mesh; or on four meshes within a third of the limit whatever its
    /// trend: the spread is its uncertainty.
    Bounded,
    /// Oscillating beyond the limit, or diverging: no index can be stated.
    Rejected,
    /// Independent of the mesh.
    Insensitive,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OrderCheck {
    /// None when the meshes it is found from do not converge.
    pub order: Option<f64>,
    /// |p − p_reference| / p_reference.
    pub deviation: Option<f64>,
    pub consistent: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GridConvergence {
    pub regime: Regime,
    pub verdict: Verdict,
    /// Size of the second mesh over the first, and of the third over the second.
    pub r21: f64,
    pub r32: f64,
    /// Roache's ratio e21/e32 (none when the finest two agree, or all three) and the bound below which it converges.
    pub ratio: Option<f64>,
    pub critical_ratio: f64,
    /// Observed order, when it converges.
    pub order: Option<f64>,
    /// Richardson's extrapolation to a mesh of size zero.
    pub extrapolated: Option<f64>,
    /// |f1 − f2| / |f1|; none when f1 is zero.
    pub change: Option<f64>,
    /// Grid convergence index on the finest mesh and on the middle one, as fractions.
    pub gci_fine: Option<f64>,
    pub gci_coarse: Option<f64>,
    /// A ratio of sizes under 1.3: the error is hard to tell from noise.
    pub small_ratio: bool,
    pub formal: Option<OrderCheck>,
    /// The order from the three coarsest of four meshes.
    pub fourth: Option<OrderCheck>,
    /// The finest value, the one the index is of.
    pub value: f64,
    /// (largest − least) / |finest| over every mesh; none when the finest is zero.
    pub spread: Option<f64>,
}

const MIN_RATIO: f64 = 1.3;
const ORDER_TOLERANCE: f64 = 0.25;
const INSENSITIVE: f64 = 1e-9;
/// Four meshes within this share of the limit of one another are within the noise of the
/// iterations and contacts: no trend among them is read as a divergence.
const NOISE: f64 = 1.0 / 3.0;

/// ln(e^x − 1) without cancellation or overflow, for x > 0.
fn ln_expm1(x: f64) -> f64 {
    if x < 50.0 { x.exp_m1().ln() } else { x + (-(-x).exp()).ln_1p() }
}

/// The order p > 0 at which e32/e21 = r21^p (r32^p − 1)/(r21^p − 1), for changes of one sign and
/// R inside (0, ln r21 / ln r32), where that has one root.
fn order(ln21: f64, ln32: f64, e21: f64, e32: f64) -> Option<f64> {
    let target = (e32 / e21).abs().ln();
    if (ln21 - ln32).abs() <= 1e-12 * ln21.max(ln32) {
        let p = target / ln21;
        return (p > 0.0 && p.is_finite()).then_some(p);
    }
    let f = |p: f64| p * ln21 + ln_expm1(p * ln32) - ln_expm1(p * ln21) - target;
    let mut lo = 1e-12;
    while f(lo) >= 0.0 {
        lo *= 0.1;
        if lo < 1e-300 {
            return None;
        }
    }
    let mut hi = (target / ln32 + 1.0).max(1.0);
    while f(hi) <= 0.0 {
        hi *= 2.0;
        if hi > 1e6 {
            return None;
        }
    }
    for _ in 0..200 {
        let mid = 0.5 * (lo + hi);
        let v = f(mid);
        if !v.is_finite() {
            return None;
        }
        if v.abs() <= 1e-14 || hi - lo <= 1e-14 * mid.max(1.0) {
            return Some(mid);
        }
        if v < 0.0 {
            lo = mid;
        } else {
            hi = mid;
        }
    }
    Some(0.5 * (lo + hi))
}

struct Three {
    regime: Regime,
    ratio: f64,
    critical: f64,
    order: Option<f64>,
    ln21: f64,
    ln32: f64,
}

fn three(g: &[GridValue; 3]) -> Three {
    let (f1, f2, f3) = (g[0].value, g[1].value, g[2].value);
    let ln21 = ((g[1].size - g[0].size) / g[0].size).ln_1p();
    let ln32 = ((g[2].size - g[1].size) / g[1].size).ln_1p();
    let critical = ln21 / ln32;
    let (e21, e32) = (f2 - f1, f3 - f2);
    let scale = f1.abs().max(f2.abs()).max(f3.abs());
    if e21.abs() <= INSENSITIVE * scale && e32.abs() <= INSENSITIVE * scale {
        return Three { regime: Regime::Insensitive, ratio: f64::NAN, critical, order: None, ln21, ln32 };
    }
    let ratio = if e32 == 0.0 { f64::INFINITY } else { e21 / e32 };
    let regime = if ratio <= 0.0 {
        Regime::Oscillating
    } else if ratio < critical {
        Regime::Converging
    } else {
        Regime::Diverging
    };
    let order = if regime == Regime::Converging && e21 != 0.0 { order(ln21, ln32, e21, e32) } else { None };
    Three { regime, ratio, critical, order, ln21, ln32 }
}

/// The convergence of a quantity found on three or four meshes, in any order (the finest four
/// are taken when there are more).
pub fn grid_convergence(input: &GridStudyInput) -> Result<GridConvergence, String> {
    let mut grids = input.grids.clone();
    if grids.len() < 3 {
        return Err("A grid convergence study needs the quantity on three meshes at least".into());
    }
    if grids.iter().any(|g| !(g.size > 0.0) || !g.size.is_finite() || !g.value.is_finite()) {
        return Err("Every mesh needs a positive, finite size and a finite value".into());
    }
    if !(input.safety_factor > 0.0) || !(input.limit > 0.0) || input.formal_order.is_some_and(|p| !(p > 0.0) || !p.is_finite()) {
        return Err("The safety factor, the limit and the formal order must be positive".into());
    }
    grids.sort_by(|a, b| a.size.total_cmp(&b.size));
    grids.truncate(4);
    if grids.windows(2).any(|w| w[1].size <= w[0].size * (1.0 + 1e-9)) {
        return Err("Two meshes of the same size: each must be coarser than the last".into());
    }
    let first = [grids[0], grids[1], grids[2]];
    let t = three(&first);
    let (f1, f2) = (first[0].value, first[1].value);
    let r21 = first[1].size / first[0].size;
    let r32 = first[2].size / first[1].size;
    let change = if f1 != 0.0 { ((f1 - f2) / f1).abs() } else { f64::INFINITY };
    let finite = |x: f64| x.is_finite().then_some(x);
    let small_ratio = r21 < MIN_RATIO - 1e-9 || r32 < MIN_RATIO - 1e-9;

    let (mut extrapolated, mut gci_fine, mut gci_coarse) = (None, None, None);
    if let Some(p) = t.order {
        let d21 = (p * t.ln21).exp_m1();
        let d32 = (p * t.ln32).exp_m1();
        extrapolated = Some(f1 + (f1 - f2) / d21);
        gci_fine = Some(input.safety_factor * change / d21);
        let f3 = first[2].value;
        gci_coarse = Some(if f2 != 0.0 { input.safety_factor * ((f3 - f2) / f2).abs() / d32 } else { f64::INFINITY });
    }
    let formal = match (input.formal_order, t.order) {
        (Some(formal), Some(p)) => {
            let deviation = (p - formal).abs() / formal;
            Some(OrderCheck { order: Some(p), deviation: finite(deviation), consistent: deviation <= ORDER_TOLERANCE })
        }
        _ => None,
    };
    let fourth = (grids.len() == 4).then(|| {
        let coarse = three(&[grids[1], grids[2], grids[3]]);
        match (t.order, coarse.order) {
            (Some(p), Some(q)) => {
                let deviation = (p - q).abs() / p.max(q);
                OrderCheck { order: Some(q), deviation: finite(deviation), consistent: deviation <= ORDER_TOLERANCE }
            }
            _ => OrderCheck { order: coarse.order, deviation: None, consistent: false },
        }
    });
    let corroborated = formal.is_some_and(|c| c.consistent) || fourth.is_some_and(|c| c.consistent);
    let (least, largest) = grids.iter().fold((f64::INFINITY, f64::NEG_INFINITY), |(lo, hi), g| (lo.min(g.value), hi.max(g.value)));
    let spread = if f1 != 0.0 { (largest - least) / f1.abs() } else { f64::INFINITY };
    let verdict = match t.regime {
        Regime::Insensitive => Verdict::Insensitive,
        Regime::Oscillating if spread <= input.limit => Verdict::Bounded,
        Regime::Diverging if grids.len() == 4 && spread <= NOISE * input.limit => Verdict::Bounded,
        Regime::Oscillating | Regime::Diverging => Verdict::Rejected,
        Regime::Converging => match gci_fine {
            None => Verdict::Rejected,
            Some(g) if g > input.limit => Verdict::Coarse,
            Some(_) if corroborated && !small_ratio => Verdict::Verified,
            Some(_) if grids.len() == 4 && spread <= input.limit => Verdict::Bounded,
            Some(_) => Verdict::Uncorroborated,
        },
    };
    Ok(GridConvergence {
        regime: t.regime,
        verdict,
        r21,
        r32,
        ratio: finite(t.ratio),
        critical_ratio: t.critical,
        order: t.order,
        extrapolated: extrapolated.and_then(finite),
        change: finite(change),
        gci_fine: gci_fine.and_then(finite),
        gci_coarse: gci_coarse.and_then(finite),
        small_ratio,
        formal,
        fourth,
        value: f1,
        spread: finite(spread),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn study(grids: &[(f64, f64)], formal: Option<f64>) -> GridConvergence {
        grid_convergence(&GridStudyInput { grids: grids.iter().map(|&(size, value)| GridValue { size, value }).collect(), formal_order: formal, safety_factor: 1.25, limit: 0.03 }).unwrap()
    }

    #[test]
    fn celiks_worked_example_gives_his_order_extrapolation_and_index() {
        let h = |n: f64| (1.0 / n).sqrt();
        let s = study(&[(h(18000.0), 6.063), (h(8000.0), 5.972), (h(4500.0), 5.863)], None);
        assert_eq!(s.regime, Regime::Converging);
        assert!((s.r21 - 1.5).abs() < 1e-12 && (s.r32 - 4.0 / 3.0).abs() < 1e-12);
        assert!((s.order.unwrap() - 1.53).abs() < 0.01, "{:?}", s.order);
        assert!((s.extrapolated.unwrap() - 6.1685).abs() < 2e-3, "{:?}", s.extrapolated);
        assert!((s.gci_fine.unwrap() - 0.022).abs() < 5e-4, "{:?}", s.gci_fine);
        assert_eq!(s.verdict, Verdict::Uncorroborated, "three meshes alone do not corroborate their own order");
    }

    #[test]
    fn a_quantity_that_converges_as_a_power_of_the_size_gives_back_that_power_and_its_limit() {
        for (sizes, p) in [([1.0, 1.3, 1.69, 2.197], 2.0), ([1.0, 1.5, 1.9, 2.8], 1.0), ([0.01, 0.014, 0.017, 0.025], 1.5)] {
            let f = |h: f64| 7.0 - 3.0 * h.powf(p);
            let s = study(&sizes.map(|h| (h, f(h))), Some(p));
            assert_eq!(s.regime, Regime::Converging);
            assert!((s.order.unwrap() - p).abs() < 1e-8, "{p}: {:?}", s.order);
            assert!((s.extrapolated.unwrap() - 7.0).abs() < 1e-8);
            assert!(s.fourth.unwrap().consistent && s.formal.unwrap().consistent);
            let exact_error = ((f(sizes[0]) - 7.0) / f(sizes[0])).abs();
            assert!((s.gci_fine.unwrap() - 1.25 * exact_error).abs() < 1e-8 * exact_error.max(1.0), "the index is the safety factor on the true error");
        }
    }

    #[test]
    fn it_is_verified_only_with_its_order_corroborated_by_the_elements_or_a_fourth_mesh() {
        let f = |h: f64| 10.0 + 0.05 * h * h;
        let grids = [(1.0, f(1.0)), (1.3, f(1.3)), (1.69, f(1.69)), (2.197, f(2.197))];
        assert_eq!(study(&grids[..3], None).verdict, Verdict::Uncorroborated);
        assert_eq!(study(&grids[..3], Some(2.0)).verdict, Verdict::Verified);
        assert_eq!(study(&grids[..3], Some(1.0)).verdict, Verdict::Uncorroborated, "an order half the formal one is not corroborated");
        assert_eq!(study(&grids, None).verdict, Verdict::Verified);
        let mixed = [(1.0, f(1.0)), (1.3, f(1.3)), (1.69, f(1.69)), (2.197, f(1.69) + 0.4)];
        assert!(!study(&mixed, None).fourth.unwrap().consistent);
        assert_eq!(study(&mixed, None).verdict, Verdict::Uncorroborated, "and its spread, {:?}, is beyond the limit", study(&mixed, None).spread);
        let creeping = [(1.0, 0.3132), (1.46, 0.3128), (2.11, 0.3125), (3.05, 0.3120)];
        assert_eq!(study(&creeping, None).verdict, Verdict::Bounded, "four meshes within 0.4 % are within the noise, whatever their trend: {:?}", study(&creeping, None).regime);
        let peak = [(1.0, 0.39), (1.46, 0.29), (2.11, 0.22), (3.05, 0.17)];
        assert_eq!(study(&peak, None).verdict, Verdict::Rejected, "a peak that grows with every mesh is not noise");
        let near = [(1.0, 0.3132), (1.49, 0.3136), (2.13, 0.3141), (2.85, 0.3120)];
        assert_eq!(study(&near, None).verdict, Verdict::Bounded, "four meshes within 0.7 % bound the quantity though the coarse three swing");
    }

    #[test]
    fn swings_and_growth_are_rejected_and_a_constant_is_insensitive() {
        let swing = study(&[(1.0, 5.0), (1.5, 5.2), (2.25, 4.9)], None);
        assert_eq!((swing.regime, swing.verdict), (Regime::Oscillating, Verdict::Rejected));
        assert!((swing.spread.unwrap() - 0.3 / 5.0).abs() < 1e-12);
        let narrow = study(&[(1.0, 45.70), (1.3, 45.77), (1.69, 45.56)], None);
        assert_eq!((narrow.regime, narrow.verdict), (Regime::Oscillating, Verdict::Bounded), "a swing within the limit bounds its own uncertainty: {:?}", narrow.spread);
        let peak = study(&[(1.0, 300.0), (1.5, 260.0), (2.25, 230.0)], None);
        assert_eq!(peak.regime, Regime::Diverging, "a peak at a re-entrant corner that keeps rising: R = {:?} ≥ {}", peak.ratio, peak.critical_ratio);
        assert_eq!(peak.verdict, Verdict::Rejected);
        assert!(peak.gci_fine.is_none());
        let flat = study(&[(1.0, 42.0), (1.5, 42.0), (2.25, 42.0)], None);
        assert_eq!((flat.regime, flat.verdict), (Regime::Insensitive, Verdict::Insensitive));
    }

    #[test]
    fn a_coarse_mesh_is_said_and_small_ratios_are_flagged() {
        let f = |h: f64| 1.0 + 0.2 * h;
        let coarse = study(&[(1.0, f(1.0)), (1.5, f(1.5)), (2.25, f(2.25))], Some(1.0));
        assert_eq!(coarse.verdict, Verdict::Coarse, "{:?}", coarse.gci_fine);
        let close = study(&[(1.0, 2.0 + 1e-3), (1.1, 2.0 + 1.21e-3), (1.21, 2.0 + 1.4641e-3)], Some(2.0));
        assert!(close.small_ratio);
        assert_eq!(close.verdict, Verdict::Uncorroborated);
    }

    #[test]
    fn meshes_out_of_order_are_sorted_and_bad_ones_refused() {
        let f = |h: f64| 3.0 - h * h;
        let s = study(&[(1.69, f(1.69)), (1.0, f(1.0)), (1.3, f(1.3))], Some(2.0));
        assert_eq!(s.value, f(1.0));
        let bad = |grids: Vec<GridValue>| grid_convergence(&GridStudyInput { grids, formal_order: None, safety_factor: 1.25, limit: 0.03 });
        assert!(bad(vec![GridValue { size: 1.0, value: 1.0 }; 2]).is_err());
        assert!(bad(vec![GridValue { size: 1.0, value: 1.0 }, GridValue { size: 1.0, value: 2.0 }, GridValue { size: 2.0, value: 3.0 }]).is_err());
        assert!(bad(vec![GridValue { size: -1.0, value: 1.0 }, GridValue { size: 1.0, value: 2.0 }, GridValue { size: 2.0, value: 3.0 }]).is_err());
        assert!(bad(vec![GridValue { size: 1.0, value: f64::NAN }, GridValue { size: 1.5, value: 2.0 }, GridValue { size: 2.0, value: 3.0 }]).is_err());
    }

    #[test]
    fn whatever_the_meshes_give_every_number_it_reports_is_finite() {
        let cases: [&[(f64, f64)]; 5] = [
            &[(1.0, 5.0), (1.5, 5.2), (2.25, 4.9), (3.0, 5.3)],
            &[(1.0, 42.0), (1.5, 42.0), (2.25, 42.0), (3.0, 42.0)],
            &[(1.0, 300.0), (1.5, 260.0), (2.25, 230.0), (3.0, 220.0)],
            &[(1.0, 0.0), (1.5, 0.1), (2.25, 0.3)],
            &[(1.0, 1.0), (1.3, 1.0), (1.69, 1.2)],
        ];
        for grids in cases {
            let s = study(grids, Some(2.0));
            let numbers = [Some(s.r21), Some(s.r32), s.ratio, Some(s.critical_ratio), s.order, s.extrapolated, s.change, s.gci_fine, s.gci_coarse, Some(s.value), s.spread, s.formal.and_then(|f| f.order), s.formal.and_then(|f| f.deviation), s.fourth.and_then(|f| f.order), s.fourth.and_then(|f| f.deviation)];
            assert!(numbers.iter().flatten().all(|x| x.is_finite()), "{grids:?}: {s:?}");
        }
    }
}
