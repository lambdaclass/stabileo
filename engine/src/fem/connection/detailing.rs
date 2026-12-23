//! The detailing rules a joint is held to besides its strength, as CIRSOC 301-2018 sets them
//! (AISC 360 J3.3 to J3.5 and J2.2b): bolts far enough from each other and from the edges of every
//! plate they cross, and close enough for the plates to stay in contact; fillet welds no smaller
//! than the thicker part asks for, and no larger than the edge of a lapped part allows. Only real
//! edges count: the far end of a member's stub, and the edge where two lengths of a member meet,
//! are where the model stops, not where the steel does. A hole through a wall of a rolled member
//! stays off its root fillet.

use super::input::{cross, dot, PlateInput};

const MM: f64 = 1000.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Rule {
    /// Centre to centre, at least 3d (J.3.3).
    Spacing,
    /// Centre to the nearest edge, at least the distance of Table J.3.4.
    Edge,
    /// Centre to the nearest edge, at most 12 t and 150 mm (J.3.5).
    EdgeMax,
    /// Centre to centre, at most 24 t and 305 mm (J.3.5).
    SpacingMax,
    /// Leg of a fillet weld, at least that of Table J.2.4 for the thinner part joined.
    WeldMin,
    /// Leg of a fillet weld along the edge of a lapped part, at most t, or t − 2 mm from 6 mm (J.2.2b).
    WeldMax,
    /// Centre to the face of the wall a rolled wall meets, at least its root radius and half the hole.
    Root,
}

/// One rule applied: the bolt (and the plate) or the weld it is about, what the joint has and what
/// the rule asks for, both in metres; `minimum` says which way the rule reads.
#[derive(Debug, Clone, PartialEq)]
pub struct Detail {
    pub rule: Rule,
    pub part: String,
    pub actual: f64,
    pub required: f64,
}

impl Detail {
    /// Over one when the rule is broken.
    pub fn ratio(&self) -> f64 {
        match self.rule {
            Rule::Spacing | Rule::Edge | Rule::WeldMin | Rule::Root => if self.actual > 0.0 { self.required / self.actual } else { f64::MAX },
            Rule::EdgeMax | Rule::SpacingMax | Rule::WeldMax => if self.required > 0.0 { self.actual / self.required } else { f64::MAX },
        }
    }
}

/// The least distance from a bolt's centre to the edge of a plate for a standard hole, m (Table J.3.4M).
pub fn min_edge(diameter: f64) -> f64 {
    let d = (diameter * MM).round();
    let mm = match d as i64 {
        ..=12 => 1.5 * d,
        13..=14 => 20.0,
        15..=16 => 22.0,
        17..=20 => 26.0,
        21..=22 => 28.0,
        23..=24 => 30.0,
        25..=27 => 34.0,
        28..=30 => 38.0,
        31..=36 => 46.0,
        _ => 1.25 * d,
    };
    mm / MM
}

/// The least leg of a fillet weld on a part of thickness `t`, m (Table J.2.4).
pub fn min_fillet(t: f64) -> f64 {
    let t = t * MM;
    (if t <= 6.0 { 3.0 } else if t <= 13.0 { 5.0 } else if t <= 19.0 { 6.0 } else { 8.0 }) / MM
}

fn to_segment(p: [f64; 2], a: [f64; 2], b: [f64; 2]) -> f64 {
    let (dx, dy) = (b[0] - a[0], b[1] - a[1]);
    let l2 = dx * dx + dy * dy;
    let s = if l2 > 0.0 { (((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2).clamp(0.0, 1.0) } else { 0.0 };
    ((p[0] - a[0] - s * dx).powi(2) + (p[1] - a[1] - s * dy).powi(2)).sqrt()
}

/// A bolt as the rules read it: where its axis crosses each plate it clamps.
pub struct BoltSite<'a> {
    pub id: &'a str,
    pub position: [f64; 3],
    pub direction: [f64; 3],
    pub diameter: f64,
    pub hole: f64,
    pub plates: &'a [String],
}

/// A weld as the rules read it.
pub struct WeldSite<'a> {
    pub id: &'a str,
    pub plate: &'a str,
    pub to: &'a str,
    pub throat: f64,
    pub lap: bool,
}

fn crossing(p: &PlateInput, position: &[f64; 3], direction: &[f64; 3]) -> Option<[f64; 2]> {
    let n = cross(&p.u, &p.v);
    let across = dot(direction, &n);
    if across.abs() < 1e-9 {
        return None;
    }
    let s = dot(&[p.origin[0] - position[0], p.origin[1] - position[1], p.origin[2] - position[2]], &n) / across;
    let at = [position[0] + s * direction[0] - p.origin[0], position[1] + s * direction[1] - p.origin[1], position[2] + s * direction[2] - p.origin[2]];
    Some([dot(&at, &p.u), dot(&at, &p.v)])
}

/// Every rule applied to the bolts and welds of a joint. `real(plate, edge)` says whether the
/// edge from corner `edge` to the next of a plate is an edge of the steel.
pub fn detailing(plates: &[PlateInput], bolts: &[BoltSite], welds: &[WeldSite], real: impl Fn(usize, usize) -> bool) -> Vec<Detail> {
    let mut out = Vec::new();
    let index = |id: &str| plates.iter().position(|p| p.id == id);
    for (pi, plate) in plates.iter().enumerate() {
        let here: Vec<(&BoltSite, [f64; 2])> = bolts.iter().filter(|b| b.plates.iter().any(|x| x == &plate.id)).filter_map(|b| crossing(plate, &b.position, &b.direction).map(|at| (b, at))).collect();
        for (k, (bolt, at)) in here.iter().enumerate() {
            let part = format!("{}@{}", bolt.id, plate.id);
            let mut nearest = f64::INFINITY;
            for e in 0..plate.outline.len() {
                if real(pi, e) {
                    nearest = nearest.min(to_segment(*at, plate.outline[e], plate.outline[(e + 1) % plate.outline.len()]));
                }
            }
            for hole in &plate.openings {
                for e in 0..hole.len() {
                    nearest = nearest.min(to_segment(*at, hole[e], hole[(e + 1) % hole.len()]));
                }
            }
            if nearest.is_finite() {
                out.push(Detail { rule: Rule::Edge, part: part.clone(), actual: nearest, required: min_edge(bolt.diameter) });
                out.push(Detail { rule: Rule::EdgeMax, part: part.clone(), actual: nearest, required: (12.0 * plate.thickness).min(0.150) });
            }
            for strip in &plate.thicker {
                if let Some(depth) = strip.depth(*at).filter(|d| *d > -0.5 * bolt.hole) {
                    if depth < 3.0 * (strip.width + 0.5 * bolt.hole) {
                        out.push(Detail { rule: Rule::Root, part: part.clone(), actual: depth.max(0.0), required: strip.width + 0.5 * bolt.hole });
                    }
                }
            }
            let neighbour = here.iter().enumerate().filter(|(j, _)| *j != k).map(|(_, (_, b))| ((b[0] - at[0]).powi(2) + (b[1] - at[1]).powi(2)).sqrt()).fold(f64::INFINITY, f64::min);
            if neighbour.is_finite() {
                out.push(Detail { rule: Rule::Spacing, part: part.clone(), actual: neighbour, required: 3.0 * bolt.diameter });
                out.push(Detail { rule: Rule::SpacingMax, part, actual: neighbour, required: (24.0 * plate.thickness).min(0.305) });
            }
        }
    }
    for w in welds {
        let (Some(a), Some(b)) = (index(w.plate), index(w.to)) else { continue };
        let leg = w.throat * std::f64::consts::SQRT_2;
        let thinner = plates[a].thickness.min(plates[b].thickness);
        out.push(Detail { rule: Rule::WeldMin, part: w.id.to_string(), actual: leg, required: min_fillet(thinner) });
        if w.lap {
            let t = plates[a].thickness;
            out.push(Detail { rule: Rule::WeldMax, part: w.id.to_string(), actual: leg, required: if t < 0.006 { t } else { t - 0.002 } });
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn plate(id: &str, w: f64, h: f64, t: f64) -> PlateInput {
        PlateInput { id: id.into(), origin: [0.0; 3], u: [1.0, 0.0, 0.0], v: [0.0, 1.0, 0.0], outline: vec![[0.0, 0.0], [w, 0.0], [w, h], [0.0, h]], openings: vec![], thickness: t, steel: "s".into(), mesh_size: None, thicker: vec![] }
    }

    #[test]
    fn edge_distances_follow_table_j_3_4() {
        assert!((min_edge(0.016) - 0.022).abs() < 1e-12);
        assert!((min_edge(0.020) - 0.026).abs() < 1e-12);
        assert!((min_edge(0.024) - 0.030).abs() < 1e-12);
        assert!((min_edge(0.042) - 0.0525).abs() < 1e-12);
    }

    #[test]
    fn a_bolt_too_near_an_edge_and_its_neighbour_breaks_both_rules() {
        let plates = [plate("p", 0.2, 0.1, 0.01)];
        let ids = vec!["p".to_string()];
        let bolts = [
            BoltSite { id: "b1", position: [0.02, 0.05, 1.0], direction: [0.0, 0.0, -1.0], diameter: 0.02, hole: 0.022, plates: &ids },
            BoltSite { id: "b2", position: [0.07, 0.05, 1.0], direction: [0.0, 0.0, -1.0], diameter: 0.02, hole: 0.022, plates: &ids },
        ];
        let out = detailing(&plates, &bolts, &[], |_, _| true);
        let edge = out.iter().find(|d| d.rule == Rule::Edge && d.part == "b1@p").unwrap();
        assert!((edge.actual - 0.02).abs() < 1e-12 && edge.ratio() > 1.0);
        let spacing = out.iter().find(|d| d.rule == Rule::Spacing && d.part == "b1@p").unwrap();
        assert!((spacing.actual - 0.05).abs() < 1e-12 && (spacing.ratio() - 0.06 / 0.05).abs() < 1e-12);
    }

    #[test]
    fn an_edge_that_is_not_steel_is_not_an_edge() {
        let plates = [plate("p", 0.2, 0.1, 0.01)];
        let ids = vec!["p".to_string()];
        let bolts = [BoltSite { id: "b1", position: [0.02, 0.05, 1.0], direction: [0.0, 0.0, -1.0], diameter: 0.02, hole: 0.022, plates: &ids }];
        let out = detailing(&plates, &bolts, &[], |_, e| e != 3);
        let edge = out.iter().find(|d| d.rule == Rule::Edge).unwrap();
        assert!((edge.actual - 0.05).abs() < 1e-12);
    }

    #[test]
    fn a_hole_on_the_root_fillet_of_a_rolled_wall_is_flagged_and_one_clear_of_it_is_not() {
        use super::super::input::Strip;
        let mut flange = plate("m/topFlange", 0.4, 0.15, 0.0107);
        flange.thicker = vec![
            Strip { from: [0.0, 0.07855], to: [0.4, 0.07855], width: 0.015, extra: 0.0016 },
            Strip { from: [0.4, 0.07145], to: [0.0, 0.07145], width: 0.015, extra: 0.0016 },
        ];
        let ids = vec!["m/topFlange".to_string()];
        let site = |id, y: f64| BoltSite { id, position: [0.2, y, 1.0], direction: [0.0, 0.0, -1.0], diameter: 0.02, hole: 0.022, plates: &ids };
        let on = [site("on", 0.075 + 0.0036 + 0.02)];
        let out = detailing(&[flange.clone()], &on, &[], |_, _| true);
        let root = out.iter().find(|d| d.rule == Rule::Root).expect("a hole 20 mm off the web face is on a 15 mm fillet");
        assert!((root.actual - 0.02).abs() < 1e-4 && (root.required - 0.026).abs() < 1e-12 && root.ratio() > 1.0);
        let below = [site("below", 0.075 - 0.0036 - 0.02)];
        assert!(detailing(&[flange.clone()], &below, &[], |_, _| true).iter().any(|d| d.rule == Rule::Root && (d.actual - 0.02).abs() < 1e-4), "the other side of the web is read from its face too");
        let clear = [site("clear", 0.075 + 0.0036 + 0.03)];
        assert!(detailing(&[flange], &clear, &[], |_, _| true).iter().filter(|d| d.rule == Rule::Root).all(|d| d.ratio() <= 1.0), "a hole clear of the fillet passes");
    }

    #[test]
    fn fillet_welds_have_the_least_leg_of_table_j_2_4_and_a_lap_no_more_than_its_edge_allows() {
        let plates = [plate("a", 0.2, 0.1, 0.008), plate("b", 0.2, 0.1, 0.020)];
        let welds = [WeldSite { id: "a>b", plate: "a", to: "b", throat: 0.004 / std::f64::consts::SQRT_2, lap: true }];
        let out = detailing(&plates, &[], &welds, |_, _| true);
        let min = out.iter().find(|d| d.rule == Rule::WeldMin).unwrap();
        assert!((min.required - 0.005).abs() < 1e-12 && min.ratio() > 1.0);
        let max = out.iter().find(|d| d.rule == Rule::WeldMax).unwrap();
        assert!((max.required - 0.006).abs() < 1e-12 && max.ratio() < 1.0);
    }
}
