//! Automatic sizing of a group of cold-formed members that share one section, to CIRSOC
//! 303-2009: every candidate section is checked on every member with `cirsoc303::check_member`,
//! the same computation the verification runs, against the same member data and demands, and the alternatives come back ranked with the reason each
//! one was set aside. Only a candidate whose every check was evaluated and holds can be chosen.
//!
//! It does not re-analyse: the demands are those given. A pick made against one analysis is a
//! proposal until the structure is solved again with it.

use std::cmp::Ordering;
use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use super::cirsoc303::{check_member, msg, service_inertia_by, Cirsoc303CheckInput, Cirsoc303Demand, Cirsoc303MemberData, P};
use super::effective::LipRule;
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

/// The member's service deflection now, in the plane of the web (`currentMm`, bending about the
/// strong axis) and across it (`weakMm`), with the second moments it was computed with. A
/// candidate's is each component times the inverse ratio of second moments: the strong one at
/// `serviceMomentKnm` from B.2.1(b) when given, else the gross ones. Exact for a member whose loads
/// do not depend on its stiffness, an estimate inside a frame. `resultant` reads the vector sum,
/// otherwise the sum of what is given is one component and the other is zero.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceDeflection {
    pub current_mm: f64,
    pub reference_ix_mm4: f64,
    pub limit_mm: f64,
    #[serde(default)]
    pub service_moment_knm: Option<f64>,
    #[serde(default)]
    pub weak_mm: f64,
    #[serde(default)]
    pub reference_iy_mm4: Option<f64>,
    #[serde(default)]
    pub resultant: bool,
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
    pub rank_by: RankBy,
    /// Price per kg by candidate family, for `rankBy: cost`.
    #[serde(default)]
    pub price_per_kg: BTreeMap<String, f64>,
}

/// One member of the group: as `check_member` takes it, without `geometry` (each candidate
/// brings its own), with its demands and, when it has a deflection rule, its service deflection.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SizingMember {
    pub member: Map<String, Value>,
    pub demands: Vec<Cirsoc303Demand>,
    #[serde(default)]
    pub deflection: Option<ServiceDeflection>,
}

/// The members that share one section: a candidate passes only if it passes on every one.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Cirsoc303SizingInput {
    pub members: Vec<SizingMember>,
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
    /// kg/m; absent when neither published nor computable (a geometry the outline refuses).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mass: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cost_per_m: Option<f64>,
    pub status: CandidateStatus,
    /// The largest ratio over the evaluated checks of every member; absent when none was run,
    /// null when unbounded or unreadable.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ratio: Option<f64>,
    /// The search stops at the first member a failing section fails on: its ratio is then the
    /// largest over the members read so far, a lower bound.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub ratio_is_lower_bound: bool,
    pub governing_check: String,
    /// The member whose check governs (its `elementId`).
    pub governing_element: usize,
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
    /// Passing first in rank order, then incomplete, failing (lowest ratio first, a lower bound
    /// where `ratio_is_lower_bound`), refused and filtered.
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

fn mass_of(a: &SizingAlternative) -> f64 {
    a.mass.unwrap_or(f64::INFINITY)
}

fn order(rank: RankBy) -> impl Fn(&SizingAlternative, &SizingAlternative) -> Ordering {
    move |a, b| {
        let head = rank_of(a.status).cmp(&rank_of(b.status));
        if head != Ordering::Equal {
            return head;
        }
        let key = match (a.status, rank) {
            (CandidateStatus::Passes, RankBy::Weight) => by_number(mass_of(a), mass_of(b)),
            (CandidateStatus::Passes, RankBy::Cost) => match (a.cost_per_m, b.cost_per_m) {
                (Some(x), Some(y)) => by_number(x, y),
                (Some(_), None) => Ordering::Less,
                (None, Some(_)) => Ordering::Greater,
                (None, None) => Ordering::Equal,
            },
            (CandidateStatus::Passes, RankBy::Depth) => by_number(a.geometry.h, b.geometry.h),
            (CandidateStatus::Passes, RankBy::Ratio) => by_number(b.ratio.unwrap_or(f64::NEG_INFINITY), a.ratio.unwrap_or(f64::NEG_INFINITY)),
            (CandidateStatus::Fails, _) => by_number(a.ratio.unwrap_or(f64::INFINITY), b.ratio.unwrap_or(f64::INFINITY)),
            _ => Ordering::Equal,
        };
        key.then_with(|| by_number(mass_of(a), mass_of(b))).then_with(|| by_number(a.geometry.h, b.geometry.h)).then_with(|| a.name.cmp(&b.name))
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

fn deflection_data_ok(d: &ServiceDeflection) -> bool {
    d.current_mm.is_finite()
        && d.reference_ix_mm4 > 0.0
        && d.limit_mm > 0.0
        && d.weak_mm.is_finite()
        && (d.weak_mm == 0.0 || d.reference_iy_mm4.is_some_and(|i| i > 0.0))
}

fn deflection_ratio(rule: LipRule, g: &CfGeometry, d: &ServiceDeflection, e: f64) -> Option<f64> {
    let gross = g.outline().ok()?.gross(g);
    let ix = match d.service_moment_knm {
        Some(ms) => service_inertia_by(rule, g, ms, e)?,
        None => gross.ix,
    };
    if !(ix > 0.0 && gross.iy > 0.0) {
        return None;
    }
    let strong = d.current_mm.abs() * d.reference_ix_mm4 / ix;
    let weak = if d.weak_mm == 0.0 { 0.0 } else { d.weak_mm.abs() * d.reference_iy_mm4.filter(|i| *i > 0.0)? / gross.iy };
    let value = if d.resultant { strong.hypot(weak) } else { strong + weak };
    Some(value / d.limit_mm)
}

pub fn size_member(input: &Cirsoc303SizingInput) -> Cirsoc303SizingResult {
    let c = &input.criteria;
    let target = c.target.unwrap_or(1.0);
    if !(target > 0.0 && target <= 1.0) {
        return refused(msg("size.target", &[("target", P::N(target, 3))]));
    }
    if input.members.is_empty() {
        return refused(msg("size.noMembers", &[]));
    }
    if input.members.iter().filter_map(|m| m.deflection.as_ref()).any(|d| !deflection_data_ok(d)) {
        return refused(msg("size.deflectionData", &[]));
    }
    let Some(first) = input.candidates.first() else {
        return Cirsoc303SizingResult { chosen: None, alternatives: Vec::new(), held_by: Vec::new(), refused: None };
    };
    let mut checks: Vec<(Cirsoc303CheckInput, Option<&ServiceDeflection>)> = Vec::with_capacity(input.members.len());
    for sm in &input.members {
        match member_for(&sm.member, &first.geometry) {
            Ok(member) => checks.push((Cirsoc303CheckInput { member, demands: sm.demands.clone() }, sm.deflection.as_ref())),
            Err(e) => return refused(msg("size.memberData", &[("why", P::S(e))])),
        }
    }
    let mut alternatives = Vec::with_capacity(input.candidates.len());
    let mut lead = 0usize;
    let mut held_by: Vec<Msg> = Vec::new();
    for cand in &input.candidates {
        let g = cand.geometry;
        let mass = cand.mass.filter(|m| m.is_finite() && *m > 0.0).or_else(|| g.outline().ok().map(|o| o.gross(&g).mass));
        let cost_per_m = mass.and_then(|m| c.price_per_kg.get(&cand.family).map(|p| p * m));
        let mut alt = SizingAlternative {
            name: cand.name.clone(),
            family: cand.family.clone(),
            geometry: g,
            mass,
            cost_per_m,
            status: CandidateStatus::Filtered,
            ratio: None,
            ratio_is_lower_bound: false,
            governing_check: String::new(),
            governing_element: 0,
            deflection_ratio: None,
            unevaluated: Vec::new(),
            reasons: Vec::new(),
        };
        if let Some(why) = filtered(c, &g) {
            alt.reasons.push(why);
            alternatives.push(alt);
            continue;
        }
        let mut ratio: Option<f64> = None;
        let mut worst_fail: Option<(f64, String, usize)> = None;
        let mut refusal: Option<Msg> = None;
        let mut held: Vec<Msg> = Vec::new();
        let mut deflection: Option<f64> = None;
        let mut deflection_unread = false;
        let order: Vec<usize> = std::iter::once(lead).chain((0..checks.len()).filter(|&i| i != lead)).collect();
        for (read, &i) in order.iter().enumerate() {
            let (check, service) = &mut checks[i];
            check.member.geometry = g;
            let element = check.member.element_id;
            let r = check_member(check);
            if let Some(why) = r.refused {
                refusal = Some(why);
                break;
            }
            for x in r.checks.iter().filter(|x| x.outcome.not_evaluated.is_none()) {
                let v = x.outcome.ratio;
                if !x.outcome.pass && worst_fail.as_ref().is_none_or(|(w, _, _)| v > *w || v.is_nan()) {
                    worst_fail = Some((v, x.id.clone(), element));
                }
                if !ratio.is_some_and(f64::is_nan) && ratio.is_none_or(|r| v > r || v.is_nan()) {
                    ratio = Some(v);
                    alt.governing_check = x.id.clone();
                    alt.governing_element = element;
                }
            }
            for x in r.checks.iter().filter(|x| r.unevaluated.contains(&x.id)) {
                if !alt.unevaluated.contains(&x.id) {
                    alt.unevaluated.push(x.id.clone());
                }
                if let Some(m) = &x.outcome.not_evaluated {
                    if !held.contains(m) {
                        held.push(m.clone());
                    }
                }
            }
            if let Some(d) = service {
                match deflection_ratio(check.member.code.deflection_rule(&g, check.member.fy), &g, d, check.member.e) {
                    Some(v) => deflection = Some(deflection.map_or(v, |w: f64| w.max(v))),
                    None => deflection_unread = true,
                }
            }
            let over = |v: Option<f64>, limit: f64| v.is_some_and(|v| !(v <= limit));
            if worst_fail.is_some() || over(ratio, target) || over(deflection, 1.0) || deflection_unread {
                lead = i;
                alt.ratio_is_lower_bound = read + 1 < order.len();
                break;
            }
        }
        if let Some(why) = refusal {
            alt.status = CandidateStatus::Refused;
            alt.reasons.push(why);
            alternatives.push(alt);
            continue;
        }
        alt.ratio = ratio;
        alt.deflection_ratio = deflection;
        let over_one = ratio.filter(|r| !(*r <= 1.0)).map(|r| (r, alt.governing_check.clone(), alt.governing_element));
        let mut fails = true;
        if let Some((v, id, element)) = worst_fail.or(over_one) {
            alt.reasons.push(msg("size.fails", &[("check", P::M(check_title(&id))), ("ratio", ratio_param(v))]));
            alt.governing_check = id;
            alt.governing_element = element;
        } else if let Some(r) = ratio.filter(|r| *r > target) {
            alt.reasons.push(msg("size.overTarget", &[("ratio", P::N(r, 3)), ("target", P::N(target, 3))]));
        } else {
            fails = false;
        }
        if let Some(v) = deflection.filter(|v| !(*v <= 1.0)) {
            fails = true;
            alt.reasons.push(msg("size.deflection", &[("ratio", P::N(v, 3))]));
        }
        if deflection_unread {
            fails = true;
            alt.reasons.push(msg("size.deflectionUnread", &[]));
        }
        alt.status = if fails {
            CandidateStatus::Fails
        } else if !alt.unevaluated.is_empty() {
            for h in held {
                if !held_by.contains(&h) {
                    held_by.push(h);
                }
            }
            alt.reasons.push(msg("size.incomplete", &[("n", P::N(alt.unevaluated.len() as f64, 0))]));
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

fn ratio_param(v: f64) -> P {
    if v.is_finite() {
        P::N(v, 3)
    } else {
        P::S("∞".into())
    }
}

fn check_title(id: &str) -> Msg {
    Msg { key: format!("check.c303.{}", id.trim_end_matches(|c: char| c.is_ascii_digit())), params: Map::new() }
}
