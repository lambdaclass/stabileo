//! The concrete round the anchors of a base plate, checked as ACI 318-25 chapter 17 sets it for
//! cast-in headed anchors (CIRSOC 201, Appendix D, gives the same): the breakout of the concrete
//! cone in tension (17.6.2), the pullout of each head (17.6.3), the blowout of the side face near
//! an edge (17.6.4), the breakout of the edge in shear (17.7.2), the pryout behind the anchors
//! (17.7.3) and the two together (17.8). The forces are those the analysis gives each anchor; the
//! pedestal is the block the anchors are cast in, measured from the plate's centre.

use super::input::{cross, dot, unit, AnchorInteraction, PedestalInput};

/// The resistance factors of 17.5.3 for a cast-in anchor, without and with supplementary
/// reinforcement (condition B and A): concrete breakout, pullout and pryout.
const PHI_CONCRETE: [f64; 2] = [0.70, 0.75];
const PHI_PULLOUT: f64 = 0.70;
/// kc for cast-in and for post-installed anchors (17.6.2.2.1), in N, mm and MPa.
const KC: f64 = 10.0;
const KC_POST_INSTALLED: f64 = 7.0;

/// One anchor in the pedestal's frame: where it stands on the top face from the plate's centre, its
/// depth of embedment, shank and head diameters (m), and its tension and shear (kN, the shear along
/// the face's two axes).
#[derive(Debug, Clone, Copy)]
pub struct Anchor {
    pub at: [f64; 2],
    pub embedment: f64,
    pub diameter: f64,
    pub head: f64,
    pub tension: f64,
    pub shear: [f64; 2],
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AnchorCheck {
    Breakout,
    Pullout,
    SideBlowout,
    ShearBreakout,
    Pryout,
    Interaction,
    /// The shear the plate takes by friction on the concrete, against the compression it presses with.
    Friction,
}

/// One check of the concrete round the anchors: the anchor it is about (None for the group), the
/// demand and the design strength (kN, or the sum of ratios for the interaction) and the working.
#[derive(Debug, Clone, PartialEq)]
pub struct AnchorResult {
    pub check: AnchorCheck,
    pub anchor: Option<usize>,
    pub demand: f64,
    pub capacity: f64,
}

/// The four edges of the pedestal's top face, as the distance from a point (x, y) to each, in the
/// order −x, +x, −y, +y.
fn edges(p: &PedestalInput, at: [f64; 2]) -> [f64; 4] {
    let (x, y) = (at[0] - p.offset[0], at[1] - p.offset[1]);
    [p.length / 2.0 + x, p.length / 2.0 - x, p.width / 2.0 + y, p.width / 2.0 - y]
}

/// The projected area of the failure surfaces of a group, in mm², from the anchors' positions
/// (mm), each reaching `reach` (mm) round it and cut at the pedestal's edges.
fn projected(p: &PedestalInput, anchors: &[[f64; 2]], reach: f64) -> f64 {
    let mm = 1000.0;
    let (cx, cy) = (p.offset[0] * mm, p.offset[1] * mm);
    let (hl, hw) = (p.length * mm / 2.0, p.width * mm / 2.0);
    let xs = anchors.iter().map(|a| a[0]);
    let ys = anchors.iter().map(|a| a[1]);
    let x0 = (xs.clone().fold(f64::INFINITY, f64::min) - reach).max(cx - hl);
    let x1 = (xs.fold(f64::NEG_INFINITY, f64::max) + reach).min(cx + hl);
    let y0 = (ys.clone().fold(f64::INFINITY, f64::min) - reach).max(cy - hw);
    let y1 = (ys.fold(f64::NEG_INFINITY, f64::max) + reach).min(cy + hw);
    (x1 - x0).max(0.0) * (y1 - y0).max(0.0)
}

/// The basic breakout strength of one anchor in cracked concrete, N (17.6.2.2.1 and .3).
fn basic_breakout(fc: f64, lambda: f64, hef: f64, post_installed: bool) -> f64 {
    if post_installed {
        KC_POST_INSTALLED * lambda * fc.sqrt() * hef.powf(1.5)
    } else if (280.0..=635.0).contains(&hef) {
        3.9 * lambda * fc.sqrt() * hef.powf(5.0 / 3.0)
    } else {
        KC * lambda * fc.sqrt() * hef.powf(1.5)
    }
}

/// The breakout strength of `group` in tension, kN, with ψec,N from the eccentricity of the forces
/// on it when `forces` is given (17.6.2.1 to 17.6.2.6).
fn breakout(p: &PedestalInput, group: &[Anchor], forces: Option<&[f64]>) -> f64 {
    let mm = 1000.0;
    let fc = p.compressive_strength / 1000.0;
    let mut hef = group.iter().map(|a| a.embedment * mm).fold(0.0, f64::max);
    let near = group.iter().flat_map(|a| edges(p, a.at)).map(|e| e * mm).collect::<Vec<_>>();
    let ca_min = near.iter().copied().fold(f64::INFINITY, f64::min);
    let close: Vec<f64> = (0..4).map(|k| group.iter().map(|a| edges(p, a.at)[k] * mm).fold(f64::INFINITY, f64::min)).collect();
    if close.iter().filter(|&&c| c < 1.5 * hef).count() >= 3 {
        let ca_max = close.iter().copied().filter(|&c| c < 1.5 * hef).fold(0.0, f64::max);
        let spacing = group.iter().flat_map(|a| group.iter().map(move |b| ((a.at[0] - b.at[0]).powi(2) + (a.at[1] - b.at[1]).powi(2)).sqrt() * mm)).fold(0.0, f64::max);
        hef = hef.min((ca_max / 1.5).max(spacing / 3.0));
    }
    let points: Vec<[f64; 2]> = group.iter().map(|a| [a.at[0] * mm, a.at[1] * mm]).collect();
    let anc = projected(p, &points, 1.5 * hef);
    let anco = 9.0 * hef * hef;
    let psi_ec = forces.map_or(1.0, |f| {
        let total: f64 = f.iter().sum();
        if total <= 0.0 { return 1.0; }
        let centre = [points.iter().map(|q| q[0]).sum::<f64>() / points.len() as f64, points.iter().map(|q| q[1]).sum::<f64>() / points.len() as f64];
        let resultant = [points.iter().zip(f).map(|(q, t)| q[0] * t).sum::<f64>() / total, points.iter().zip(f).map(|(q, t)| q[1] * t).sum::<f64>() / total];
        (0..2).map(|k| 1.0 / (1.0 + (resultant[k] - centre[k]).abs() / (1.5 * hef))).product()
    });
    let psi_ed = if ca_min >= 1.5 * hef { 1.0 } else { 0.7 + 0.3 * ca_min / (1.5 * hef) };
    let psi_c = if p.cracked { 1.0 } else if p.post_installed { 1.4 } else { 1.25 };
    (anc / anco).min(group.len() as f64) * psi_ec * psi_ed * psi_c * basic_breakout(fc, p.lambda, hef, p.post_installed) / 1000.0
}

/// The checks of the concrete round `anchors` in `pedestal`. Anchors in tension make the group
/// for breakout; every anchor makes it for pryout. Shear breakout is checked towards each edge the
/// shear of the group points to, from the row of anchors nearest that edge. When the pedestal
/// takes shear by friction and the plate presses it with `compression` (kN) enough for the shear
/// of the anchors, friction is checked instead of the concrete's shear strength.
pub fn anchor_checks(p: &PedestalInput, anchors: &[Anchor], compression: f64) -> Vec<AnchorResult> {
    let mut out = Vec::new();
    if anchors.is_empty() || p.compressive_strength <= 0.0 {
        return out;
    }
    let mm = 1000.0;
    let fc = p.compressive_strength / 1000.0;
    let phi = PHI_CONCRETE[usize::from(p.supplementary_reinforcement)];

    let pulled: Vec<Anchor> = anchors.iter().copied().filter(|a| a.tension > 1e-9).collect();
    let nua: f64 = pulled.iter().map(|a| a.tension).sum();
    let tension_strength = if pulled.is_empty() { f64::INFINITY } else {
        let forces: Vec<f64> = pulled.iter().map(|a| a.tension).collect();
        let n = phi * breakout(p, &pulled, Some(&forces));
        out.push(AnchorResult { check: AnchorCheck::Breakout, anchor: None, demand: nua, capacity: n });
        n
    };

    let mut weakest_pullout = f64::INFINITY;
    for (k, a) in anchors.iter().enumerate() {
        if a.tension <= 1e-9 || p.post_installed {
            continue;
        }
        let abrg = std::f64::consts::FRAC_PI_4 * ((a.head * mm).powi(2) - (a.diameter * mm).powi(2));
        let psi = if p.cracked { 1.0 } else { 1.4 };
        let np = PHI_PULLOUT * psi * 8.0 * abrg * fc / 1000.0;
        weakest_pullout = weakest_pullout.min(np * nua / a.tension.max(1e-12));
        out.push(AnchorResult { check: AnchorCheck::Pullout, anchor: Some(k), demand: a.tension, capacity: np });
        let ca1 = edges(p, a.at).iter().copied().fold(f64::INFINITY, f64::min) * mm;
        if ca1 < 0.4 * a.embedment * mm {
            let nsb = phi * 13.0 * ca1 * abrg.sqrt() * p.lambda * fc.sqrt() / 1000.0;
            out.push(AnchorResult { check: AnchorCheck::SideBlowout, anchor: Some(k), demand: a.tension, capacity: nsb });
        }
    }

    let vua = [anchors.iter().map(|a| a.shear[0]).sum::<f64>(), anchors.iter().map(|a| a.shear[1]).sum::<f64>()];
    let mut vmag = (vua[0] * vua[0] + vua[1] * vua[1]).sqrt();
    let mut shear_strength = f64::INFINITY;
    if let Some(mu) = p.friction.filter(|&mu| mu > 0.0 && compression > 0.0 && vmag > 1e-9) {
        let held = mu * compression;
        out.push(AnchorResult { check: AnchorCheck::Friction, anchor: None, demand: vmag, capacity: held });
        if vmag <= held {
            vmag = 0.0;
        }
    }
    if vmag > 1e-9 {
        let points: Vec<[f64; 2]> = anchors.iter().map(|a| [a.at[0] * mm, a.at[1] * mm]).collect();
        for (edge, axis, sign) in [(0usize, 0usize, -1.0), (1, 0, 1.0), (2, 1, -1.0), (3, 1, 1.0)] {
            let toward = sign * vua[axis];
            if toward <= 1e-9 {
                continue;
            }
            let ca1 = anchors.iter().map(|a| edges(p, a.at)[edge] * mm).fold(f64::INFINITY, f64::min);
            let other = 1 - axis;
            let across: Vec<f64> = points.iter().map(|q| q[other]).collect();
            let centre_other = [p.offset[0] * mm, p.offset[1] * mm][other];
            let half_other = [p.length * mm, p.width * mm][other] / 2.0;
            let lo = (across.iter().copied().fold(f64::INFINITY, f64::min) - 1.5 * ca1).max(centre_other - half_other);
            let hi = (across.iter().copied().fold(f64::NEG_INFINITY, f64::max) + 1.5 * ca1).min(centre_other + half_other);
            let ha = p.depth * mm;
            let avc = (hi - lo).max(0.0) * (1.5 * ca1).min(ha);
            let avco = 4.5 * ca1 * ca1;
            let ca2 = across.iter().map(|&x| (x - (centre_other - half_other)).min(centre_other + half_other - x)).fold(f64::INFINITY, f64::min);
            let psi_ed = if ca2 >= 1.5 * ca1 { 1.0 } else { 0.7 + 0.3 * ca2 / (1.5 * ca1) };
            let psi_c = if p.cracked { 1.0 } else { 1.4 };
            let psi_h = ((1.5 * ca1) / ha).sqrt().max(1.0);
            let da = anchors.iter().map(|a| a.diameter * mm).fold(0.0, f64::max);
            let le = anchors.iter().map(|a| a.embedment * mm).fold(0.0, f64::max).min(8.0 * da);
            let vb = (0.6 * (le / da).powf(0.2) * da.sqrt() * p.lambda * fc.sqrt() * ca1.powf(1.5)).min(3.7 * p.lambda * fc.sqrt() * ca1.powf(1.5));
            let v = phi * (avc / avco).min(anchors.len() as f64) * psi_ed * psi_c * psi_h * vb / 1000.0;
            let share = toward / vmag;
            shear_strength = shear_strength.min(v / share.max(1e-12));
            out.push(AnchorResult { check: AnchorCheck::ShearBreakout, anchor: None, demand: toward, capacity: v });
        }
        let hef = anchors.iter().map(|a| a.embedment * mm).fold(0.0, f64::max);
        let kcp = if hef < 65.0 { 1.0 } else { 2.0 };
        let vcp = phi * kcp * breakout(p, anchors, None);
        shear_strength = shear_strength.min(vcp);
        out.push(AnchorResult { check: AnchorCheck::Pryout, anchor: None, demand: vmag, capacity: vcp });
    }

    let n = tension_strength.min(weakest_pullout);
    if nua > 1e-9 && vmag > 1e-9 && n.is_finite() && shear_strength.is_finite() {
        let (rn, rv) = (nua / n, vmag / shear_strength);
        let used = match p.interaction {
            AnchorInteraction::Linear => if rv <= 0.2 { rn } else if rn <= 0.2 { rv } else { (rn + rv) / 1.2 },
            AnchorInteraction::Exponential => (rn.powf(5.0 / 3.0) + rv.powf(5.0 / 3.0)).powf(0.6),
        };
        out.push(AnchorResult { check: AnchorCheck::Interaction, anchor: None, demand: used, capacity: 1.0 });
    }
    out
}

/// An anchor's position on the pedestal's top face, from the plate's centre `centre` along the
/// face's axes `u` and `w`.
pub fn on_face(point: &[f64; 3], centre: &[f64; 3], u: &[f64; 3], normal: &[f64; 3]) -> [f64; 2] {
    let w = unit(&cross(normal, u));
    let d = [point[0] - centre[0], point[1] - centre[1], point[2] - centre[2]];
    [dot(&d, u), dot(&d, &w)]
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pedestal(length: f64, width: f64, depth: f64) -> PedestalInput {
        PedestalInput { length, width, depth, offset: [0.0, 0.0], compressive_strength: 25_000.0, cracked: true, lambda: 1.0, supplementary_reinforcement: false, friction: None, post_installed: false, interaction: Default::default() }
    }
    fn anchor(x: f64, y: f64, tension: f64, shear: [f64; 2]) -> Anchor {
        Anchor { at: [x, y], embedment: 0.3, diameter: 0.02, head: 0.044, tension, shear }
    }

    #[test]
    fn a_single_anchor_far_from_every_edge_breaks_out_at_the_basic_strength() {
        let p = pedestal(4.0, 4.0, 2.0);
        let checks = anchor_checks(&p, &[anchor(0.0, 0.0, 10.0, [0.0, 0.0])], 0.0);
        let breakout = checks.iter().find(|c| c.check == AnchorCheck::Breakout).unwrap();
        let nb = 3.9 * 25f64.sqrt() * 300f64.powf(5.0 / 3.0) / 1000.0;
        assert!((breakout.capacity - 0.70 * nb).abs() < 1e-6 * nb, "{} vs {}", breakout.capacity, 0.70 * nb);
    }

    #[test]
    fn four_anchors_close_together_share_one_cone_and_an_edge_cuts_it() {
        let open = pedestal(4.0, 4.0, 2.0);
        let group = [anchor(-0.1, -0.1, 10.0, [0.0; 2]), anchor(0.1, -0.1, 10.0, [0.0; 2]), anchor(-0.1, 0.1, 10.0, [0.0; 2]), anchor(0.1, 0.1, 10.0, [0.0; 2])];
        let free = anchor_checks(&open, &group, 0.0).into_iter().find(|c| c.check == AnchorCheck::Breakout).unwrap().capacity;
        let single = anchor_checks(&open, &group[..1], 0.0).into_iter().find(|c| c.check == AnchorCheck::Breakout).unwrap().capacity;
        let area = (0.2 + 0.9) * (0.2 + 0.9) / (0.9 * 0.9);
        assert!((free / single - area).abs() < 1e-9, "{} vs {}", free / single, area);
        let narrow = pedestal(0.5, 0.5, 2.0);
        let cut = anchor_checks(&narrow, &group, 0.0).into_iter().find(|c| c.check == AnchorCheck::Breakout).unwrap().capacity;
        assert!(cut < 0.5 * free);
    }

    #[test]
    fn shear_toward_a_near_edge_is_checked_against_that_edge_only() {
        let p = pedestal(0.6, 2.0, 1.0);
        let checks = anchor_checks(&p, &[anchor(0.15, 0.0, 0.0, [20.0, 0.0])], 0.0);
        let edge: Vec<_> = checks.iter().filter(|c| c.check == AnchorCheck::ShearBreakout).collect();
        assert_eq!(edge.len(), 1);
        let ca1: f64 = 150.0;
        let vb = (0.6 * (160f64 / 20.0).powf(0.2) * 20f64.sqrt() * 5.0 * ca1.powf(1.5)).min(3.7 * 5.0 * ca1.powf(1.5));
        let avc = (2.0 * 1.5 * ca1) * (1.5 * ca1);
        let expected = 0.70 * avc / (4.5 * ca1 * ca1) * vb / 1000.0;
        assert!((edge[0].capacity - expected).abs() < 1e-6 * expected, "{} vs {}", edge[0].capacity, expected);
        assert!(checks.iter().any(|c| c.check == AnchorCheck::Pryout));
    }

    #[test]
    fn tension_and_shear_together_follow_the_five_thirds_curve_and_scale_with_the_load() {
        let p = pedestal(4.0, 4.0, 2.0);
        let at = |scale: f64| anchor_checks(&p, &[anchor(0.0, 0.0, 60.0 * scale, [40.0 * scale, 0.0])], 0.0);
        let checks = at(1.0);
        let t = checks.iter().filter(|c| matches!(c.check, AnchorCheck::Breakout | AnchorCheck::Pullout)).map(|c| c.capacity).fold(f64::INFINITY, f64::min);
        let v = checks.iter().filter(|c| matches!(c.check, AnchorCheck::ShearBreakout | AnchorCheck::Pryout)).map(|c| c.capacity).fold(f64::INFINITY, f64::min);
        let interaction = |c: &[AnchorResult]| c.iter().find(|c| c.check == AnchorCheck::Interaction).unwrap().demand;
        let (rn, rv) = (60.0 / t, 40.0 / v);
        assert!((interaction(&checks) - (rn.powf(5.0 / 3.0) + rv.powf(5.0 / 3.0)).powf(0.6)).abs() < 1e-9);
        assert!((interaction(&at(1.5)) - 1.5 * interaction(&checks)).abs() < 1e-9, "a utilization: half as much load again, half as much again of it");
        assert!(interaction(&checks) < rn + rv, "the curve lies outside the straight line between the two strengths");
    }

    #[test]
    fn tension_and_shear_together_follow_the_linear_rule_of_17_8() {
        let p = PedestalInput { interaction: AnchorInteraction::Linear, ..pedestal(4.0, 4.0, 2.0) };
        let checks = anchor_checks(&p, &[anchor(0.0, 0.0, 60.0, [40.0, 0.0])], 0.0);
        let t = checks.iter().filter(|c| matches!(c.check, AnchorCheck::Breakout | AnchorCheck::Pullout)).map(|c| c.capacity).fold(f64::INFINITY, f64::min);
        let v = checks.iter().filter(|c| matches!(c.check, AnchorCheck::ShearBreakout | AnchorCheck::Pryout)).map(|c| c.capacity).fold(f64::INFINITY, f64::min);
        let interaction = checks.iter().find(|c| c.check == AnchorCheck::Interaction).unwrap();
        let (rn, rv) = (60.0 / t, 40.0 / v);
        let want = if rv <= 0.2 { rn } else if rn <= 0.2 { rv } else { (rn + rv) / 1.2 };
        assert!((interaction.demand - want).abs() < 1e-9);
    }

    #[test]
    fn a_plate_pressed_hard_enough_takes_the_shear_by_friction_and_its_anchors_none() {
        let mut p = pedestal(0.6, 2.0, 1.0);
        p.friction = Some(0.75 * 0.55);
        let pressed = anchor_checks(&p, &[anchor(0.15, 0.0, 0.0, [20.0, 0.0])], 300.0);
        let friction = pressed.iter().find(|c| c.check == AnchorCheck::Friction).unwrap();
        assert!((friction.capacity - 0.75 * 0.55 * 300.0).abs() < 1e-9 && (friction.demand - 20.0).abs() < 1e-9);
        assert!(!pressed.iter().any(|c| matches!(c.check, AnchorCheck::ShearBreakout | AnchorCheck::Pryout)));
        let lifted = anchor_checks(&p, &[anchor(0.15, 0.0, 0.0, [20.0, 0.0])], 0.0);
        assert!(lifted.iter().any(|c| c.check == AnchorCheck::ShearBreakout) && !lifted.iter().any(|c| c.check == AnchorCheck::Friction));
        let light = anchor_checks(&p, &[anchor(0.15, 0.0, 0.0, [20.0, 0.0])], 30.0);
        assert!(light.iter().any(|c| c.check == AnchorCheck::Friction && c.demand > c.capacity));
        assert!(light.iter().any(|c| c.check == AnchorCheck::ShearBreakout), "when friction is not enough the anchors take all the shear");
    }

    #[test]
    fn an_anchor_near_a_side_face_is_checked_for_blowout() {
        let p = pedestal(0.5, 2.0, 1.0);
        let checks = anchor_checks(&p, &[anchor(0.18, 0.0, 30.0, [0.0; 2])], 0.0);
        assert!(checks.iter().any(|c| c.check == AnchorCheck::SideBlowout));
        let far = pedestal(2.0, 2.0, 1.0);
        assert!(!anchor_checks(&far, &[anchor(0.0, 0.0, 30.0, [0.0; 2])], 0.0).iter().any(|c| c.check == AnchorCheck::SideBlowout));
    }

    #[test]
    fn a_post_installed_anchor_breaks_out_at_seven_tenths_and_has_no_pullout_or_blowout() {
        let a = Anchor { at: [0.0, 0.0], embedment: 0.22, diameter: 0.019, head: 0.032, tension: 50.0, shear: [0.0, 0.0] };
        let cast = pedestal(2.0, 2.0, 1.0);
        let post = PedestalInput { post_installed: true, ..cast.clone() };
        let of = |p: &PedestalInput, check: AnchorCheck| anchor_checks(p, &[a], 0.0).into_iter().filter(|r| r.check == check).map(|r| r.capacity).collect::<Vec<_>>();
        let (nc, np) = (of(&cast, AnchorCheck::Breakout)[0], of(&post, AnchorCheck::Breakout)[0]);
        assert!((np / nc - 0.7).abs() < 1e-12, "cracked: kc 7 against 10, {np} against {nc}");
        let expected = 0.70 * 7.0 * (25.0_f64).sqrt() * 220.0_f64.powf(1.5) / 1000.0;
        assert!((np - expected).abs() < 1e-9 * expected, "{np} against φ·7·√fc·hef^1,5 = {expected}");
        assert!(of(&post, AnchorCheck::Pullout).is_empty() && of(&post, AnchorCheck::SideBlowout).is_empty());
        let uncracked = |p: &PedestalInput| of(&PedestalInput { cracked: false, ..p.clone() }, AnchorCheck::Breakout)[0];
        assert!((uncracked(&post) / np - 1.4).abs() < 1e-12 && (uncracked(&cast) / nc - 1.25).abs() < 1e-12, "uncracked, ψc,N is 1,4 post-installed and 1,25 cast in");
    }

}
