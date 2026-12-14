//! Automatic sizing of a cold-formed member to CIRSOC 303-2009: every candidate section is
//! checked with `cirsoc303::check_member`, the same computation the verification runs, against
//! the same member data and demands, and the alternatives come back ranked with the reason each
//! one was set aside. Only a candidate whose every check was evaluated and holds can be chosen.
//!
//! It does not re-analyse: the demands are those given. A pick made against one analysis is a
//! proposal until the structure is solved again with it.

use std::cmp::Ordering;
use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use super::cirsoc303::{check_member, msg, service_inertia, Cirsoc303CheckInput, Cirsoc303Demand, Cirsoc303MemberData, P};
use super::section::CfGeometry;
use crate::postprocess::cirsoc301_check::Msg;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SizingCandidate {
    pub name: String,
    #[serde(default)]
    pub family: String,
    pub geometry: CfGeometry,
    /// Published mass, kg/m. Absent: the gross area times 7850 kg/m³.
    #[serde(default)]
    pub mass: Option<f64>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum RankBy {
    #[default]
    Weight,
    Cost,
    Depth,
    Ratio,
}

/// The member's service deflection now, with the strong-axis second moment it was computed with.
/// A candidate's is read as `currentMm · referenceIxMm4 / I`, with I the effective second moment
/// at `serviceMomentKnm` (B.2.1(b)), or the gross one when that moment is not given: exact for a
/// member whose loads do not depend on its stiffness, an estimate inside a frame.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceDeflection {
    pub current_mm: f64,
    pub reference_ix_mm4: f64,
    pub limit_mm: f64,
    #[serde(default)]
    pub service_moment_knm: Option<f64>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SizingCriteria {
    /// Largest acceptable utilisation, at most 1. Default 1.
    #[serde(default)]
    pub target: Option<f64>,
    #[serde(default)]
    pub min_depth_mm: Option<f64>,
    #[serde(default)]
    pub max_depth_mm: Option<f64>,
    #[serde(default)]
    pub max_flange_mm: Option<f64>,
    #[serde(default)]
    pub min_thickness_mm: Option<f64>,
    #[serde(default)]
    pub deflection: Option<ServiceDeflection>,
    #[serde(default)]
    pub rank_by: RankBy,
    /// Price per kg by candidate family, for `rankBy: cost`.
    #[serde(default)]
    pub price_per_kg: BTreeMap<String, f64>,
}

/// The member as `check_member` takes it, without `geometry`: each candidate brings its own.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Cirsoc303SizingInput {
    pub member: Map<String, Value>,
    pub demands: Vec<Cirsoc303Demand>,
    pub candidates: Vec<SizingCandidate>,
    #[serde(default)]
    pub criteria: SizingCriteria,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum CandidateStatus {
    /// Every check evaluated and within the target, and the deflection within its limit.
    Passes,
    /// A check, the target or the deflection is exceeded.
    Fails,
    /// No evaluated check fails, but at least one could not be evaluated: never chosen.
    Incomplete,
    /// The section is outside the method (`refused`).
    Refused,
    /// Set aside by the size limits before any check.
    Filtered,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SizingAlternative {
    pub name: String,
    pub family: String,
    pub geometry: CfGeometry,
    pub mass: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cost_per_m: Option<f64>,
    pub status: CandidateStatus,
    #[serde(serialize_with = "crate::check::ser_ratio", deserialize_with = "crate::check::de_ratio")]
    pub ratio: f64,
    pub governing_check: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub deflection_ratio: Option<f64>,
    pub unevaluated: Vec<String>,
    pub reasons: Vec<Msg>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Cirsoc303SizingResult {
    /// The first passing alternative in the ranking, when any passes.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub chosen: Option<String>,
    /// Passing first in rank order, then incomplete, failing (lowest ratio first), refused and
    /// filtered.
    pub alternatives: Vec<SizingAlternative>,
    /// Why the incomplete alternatives could not be completed, each reason once: member data
    /// still to state, or a section the method cannot read.
    pub held_by: Vec<Msg>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub refused: Option<Msg>,
}

fn filtered(c: &SizingCriteria, g: &CfGeometry) -> Option<Msg> {
    let below = |v: f64, lim: Option<f64>| lim.is_some_and(|l| v < l - 1e-9);
    let above = |v: f64, lim: Option<f64>| lim.is_some_and(|l| l > 0.0 && v > l + 1e-9);
    if below(g.h, c.min_depth_mm) {
        return Some(msg("size.minDepth", &[("h", P::N(g.h, 1)), ("limit", P::N(c.min_depth_mm.unwrap_or_default(), 1))]));
    }
    if above(g.h, c.max_depth_mm) {
        return Some(msg("size.maxDepth", &[("h", P::N(g.h, 1)), ("limit", P::N(c.max_depth_mm.unwrap_or_default(), 1))]));
    }
    if above(g.b, c.max_flange_mm) {
        return Some(msg("size.maxFlange", &[("b", P::N(g.b, 1)), ("limit", P::N(c.max_flange_mm.unwrap_or_default(), 1))]));
    }
    if below(g.t, c.min_thickness_mm) {
        return Some(msg("size.minThickness", &[("t", P::N(g.t, 2)), ("limit", P::N(c.min_thickness_mm.unwrap_or_default(), 2))]));
    }
    None
}

fn rank_of(s: CandidateStatus) -> u8 {
    match s {
        CandidateStatus::Passes => 0,
        CandidateStatus::Incomplete => 1,
        CandidateStatus::Fails => 2,
        CandidateStatus::Refused => 3,
        CandidateStatus::Filtered => 4,
    }
}

fn by_number(a: f64, b: f64) -> Ordering {
    a.total_cmp(&b)
}

fn order(rank: RankBy) -> impl Fn(&SizingAlternative, &SizingAlternative) -> Ordering {
    move |a, b| {
        let head = rank_of(a.status).cmp(&rank_of(b.status));
        if head != Ordering::Equal {
            return head;
        }
        let key = match (a.status, rank) {
            (CandidateStatus::Passes, RankBy::Weight) => by_number(a.mass, b.mass),
            (CandidateStatus::Passes, RankBy::Cost) => match (a.cost_per_m, b.cost_per_m) {
                (Some(x), Some(y)) => by_number(x, y),
                (Some(_), None) => Ordering::Less,
                (None, Some(_)) => Ordering::Greater,
                (None, None) => Ordering::Equal,
            },
            (CandidateStatus::Passes, RankBy::Depth) => by_number(a.geometry.h, b.geometry.h),
            (CandidateStatus::Passes, RankBy::Ratio) => by_number(b.ratio, a.ratio),
            (CandidateStatus::Fails, _) => by_number(a.ratio, b.ratio),
            _ => Ordering::Equal,
        };
        key.then_with(|| by_number(a.mass, b.mass)).then_with(|| by_number(a.geometry.h, b.geometry.h)).then_with(|| a.name.cmp(&b.name))
    }
}

fn refused(why: Msg) -> Cirsoc303SizingResult {
    Cirsoc303SizingResult { chosen: None, alternatives: Vec::new(), held_by: Vec::new(), refused: Some(why) }
}

fn member_for(template: &Map<String, Value>, g: &CfGeometry) -> Result<Cirsoc303MemberData, String> {
    let mut m = template.clone();
    m.insert("geometry".into(), serde_json::to_value(g).map_err(|e| e.to_string())?);
    serde_json::from_value(Value::Object(m)).map_err(|e| e.to_string())
}

pub fn size_member(input: &Cirsoc303SizingInput) -> Cirsoc303SizingResult {
    let c = &input.criteria;
    let target = c.target.unwrap_or(1.0);
    if !(target > 0.0 && target <= 1.0) {
        return refused(msg("size.target", &[("target", P::N(target, 3))]));
    }
    if let Some(d) = &c.deflection {
        if !(d.current_mm.is_finite() && d.reference_ix_mm4 > 0.0 && d.limit_mm > 0.0) {
            return refused(msg("size.deflectionData", &[]));
        }
    }
    let mut alternatives = Vec::with_capacity(input.candidates.len());
    let mut held_by: Vec<Msg> = Vec::new();
    for cand in &input.candidates {
        let g = cand.geometry;
        let member = match member_for(&input.member, &g) {
            Ok(m) => m,
            Err(e) => return refused(msg("size.memberData", &[("why", P::S(e))])),
        };
        let gross_mass = g.outline().map(|o| o.gross(&g).mass).unwrap_or(f64::NAN);
        let mass = cand.mass.unwrap_or(gross_mass);
        let cost_per_m = c.price_per_kg.get(&cand.family).map(|p| p * mass);
        let mut alt = SizingAlternative {
            name: cand.name.clone(),
            family: cand.family.clone(),
            geometry: g,
            mass,
            cost_per_m,
            status: CandidateStatus::Filtered,
            ratio: f64::NAN,
            governing_check: String::new(),
            deflection_ratio: None,
            unevaluated: Vec::new(),
            reasons: Vec::new(),
        };
        if let Some(why) = filtered(c, &g) {
            alt.reasons.push(why);
            alternatives.push(alt);
            continue;
        }
        let r = check_member(&Cirsoc303CheckInput { member, demands: input.demands.clone() });
        if let Some(why) = r.refused {
            alt.status = CandidateStatus::Refused;
            alt.reasons.push(why);
            alternatives.push(alt);
            continue;
        }
        let (ratio, governing) = r.checks.iter().filter(|x| x.outcome.not_evaluated.is_none()).fold((0.0f64, String::new()), |(m, id), x| if x.outcome.ratio > m { (x.outcome.ratio, x.id.clone()) } else { (m, id) });
        alt.ratio = ratio;
        alt.governing_check = governing.clone();
        alt.unevaluated = r.unevaluated.clone();
        let evaluated_fail = r.checks.iter().any(|x| !x.outcome.pass && x.outcome.not_evaluated.is_none());
        let mut fails = true;
        if evaluated_fail || !(ratio <= 1.0) {
            alt.reasons.push(msg("size.fails", &[("check", P::S(governing)), ("ratio", P::N(ratio, 3))]));
        } else if ratio > target {
            alt.reasons.push(msg("size.overTarget", &[("ratio", P::N(ratio, 3)), ("target", P::N(target, 3))]));
        } else {
            fails = false;
        }
        if let Some(d) = &c.deflection {
            let i = match d.service_moment_knm {
                Some(ms) => service_inertia(&g, ms, member_e(&input.member)),
                None => g.outline().ok().map(|o| o.gross(&g).ix),
            };
            match i.filter(|i| *i > 0.0) {
                Some(i) => {
                    let ratio = d.current_mm.abs() * d.reference_ix_mm4 / i / d.limit_mm;
                    alt.deflection_ratio = Some(ratio);
                    if !(ratio <= 1.0) {
                        fails = true;
                        alt.reasons.push(msg("size.deflection", &[("ratio", P::N(ratio, 3)), ("value", P::N(ratio * d.limit_mm, 1)), ("limit", P::N(d.limit_mm, 1))]));
                    }
                }
                None => {
                    fails = true;
                    alt.reasons.push(msg("size.deflectionUnread", &[]));
                }
            }
        }
        alt.status = if fails {
            CandidateStatus::Fails
        } else if !r.unevaluated.is_empty() {
            let held: Vec<Msg> = r.checks.iter().filter(|x| r.unevaluated.contains(&x.id)).filter_map(|x| x.outcome.not_evaluated.clone()).collect();
            for h in &held {
                if !held_by.contains(h) {
                    held_by.push(h.clone());
                }
            }
            alt.reasons.push(msg("size.incomplete", &[("checks", P::S(r.unevaluated.join(", ")))]));
            CandidateStatus::Incomplete
        } else {
            CandidateStatus::Passes
        };
        if c.rank_by == RankBy::Cost && cost_per_m.is_none() && alt.status == CandidateStatus::Passes {
            alt.reasons.push(msg("size.noPrice", &[("family", P::S(cand.family.clone()))]));
        }
        alternatives.push(alt);
    }
    alternatives.sort_by(order(c.rank_by));
    let chosen = alternatives.first().filter(|a| a.status == CandidateStatus::Passes).map(|a| a.name.clone());
    Cirsoc303SizingResult { chosen, alternatives, held_by, refused: None }
}

fn member_e(member: &Map<String, Value>) -> f64 {
    member.get("E").and_then(Value::as_f64).filter(|e| *e > 0.0).unwrap_or(200000.0)
}
