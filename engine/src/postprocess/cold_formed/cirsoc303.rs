//! CIRSOC 303-2009 member checks for cold-formed C and Z sections (LRFD, chapter C), on the
//! effective section of chapter B (`effective.rs`). The same reading serves the codes that adopt
//! AISI S100 (`spec.rs`), with their own factors and with distortional buckling
//! (`distortional.rs`); clauses are written here as CIRSOC 303 numbers them.
//!
//! Units: section geometry mm, member lengths m, stresses MPa, forces kN, moments kN·m.
//! Axial force is POSITIVE IN COMPRESSION. `mx` bends about the axis perpendicular to the web,
//! positive when it compresses the top flange; `my` about the axis parallel to the web,
//! positive when it compresses the web side of a C.
//!
//! Every step is a message `{ key, params }` (`c303.*`) the app localises, as CIRSOC 301 does.

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use super::distortional::{compression_factor, flexure_factor, in_bending, in_compression, Distortional};
use super::effective::{effective_in_bending_by, effective_in_compression, Bending, EffectiveError, EffectiveSection, ElementResult, Level, Rule};
use super::section::{CfGeometry, CfShape, GrossProps, Outline, Part};
use super::spec::ColdFormedCode;
use crate::postprocess::cirsoc301_check::{CheckOutcome, Msg};

pub const PHI_T: f64 = 0.90;
pub const PHI_T_RUPTURE: f64 = 0.75;
pub const PHI_C: f64 = 0.85;
pub const PHI_B_UNSTIFFENED: f64 = 0.90;
pub const PHI_B_LTB: f64 = 0.90;
pub const PHI_V: f64 = 0.95;
pub const PHI_T_COMBINED: f64 = 0.95;
/// φ of C3.5.2 in the S100 codes.
pub const PHI_BENDING_CRIPPLING: f64 = 0.90;
const TINY: f64 = 1e-6;
/// An axial force below this, kN, is solver round-off on a member that carries none.
const AXIAL_LOADED: f64 = 1e-3;

pub enum P {
    N(f64, i32),
    S(String),
    M(Msg),
}

fn num(v: f64, d: i32) -> Value {
    if !v.is_finite() {
        return Value::String(if v.is_nan() { "—".into() } else if v > 0.0 { "∞".into() } else { "−∞".into() });
    }
    let k = 10f64.powi(d);
    let r = (v * k).round() / k;
    serde_json::Number::from_f64(if r == 0.0 { 0.0 } else { r }).map(Value::Number).unwrap_or(Value::Null)
}

pub fn msg(key: &str, params: &[(&str, P)]) -> Msg {
    let mut m = Map::new();
    for (k, p) in params {
        let v = match p {
            P::N(x, d) => num(*x, *d),
            P::S(s) => Value::String(s.clone()),
            P::M(m) => serde_json::to_value(m).unwrap_or(Value::Null),
        };
        m.insert((*k).to_string(), v);
    }
    Msg { key: format!("c303.{key}"), params: m }
}

/// A text only the S100 codes have.
fn s100(key: &str, params: &[(&str, P)]) -> Msg {
    Msg { key: format!("s100.{key}"), ..msg(key, params) }
}

pub(super) fn n(v: f64, d: i32) -> P {
    P::N(v, d)
}
pub(super) fn s(v: impl Into<String>) -> P {
    P::S(v.into())
}

struct Steps(Vec<Msg>);

impl Steps {
    fn push(&mut self, key: &str, params: &[(&str, P)]) {
        self.0.push(msg(key, params));
    }
}

// ==================== Input ====================

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum LtbMethod {
    /// C.3.1.2.1(a), with σey and σt.
    #[default]
    General,
    /// C.3.1.2.1(b), with Iyc (C and Z bent about x only).
    Simplified,
}

/// What holds one flange along the member.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", rename_all_fields = "camelCase", tag = "kind")]
pub enum FlangeRestraint {
    /// Only the discrete braces the lengths state.
    #[default]
    None,
    /// The user states the flange is continuously braced (C.3.1.1 when it compresses).
    Continuous,
    /// Through-fastened to sheeting: C.3.1.3 when the OTHER flange compresses.
    ThroughFastened {
        /// The panel, fastener and insulation conditions (6), (9)–(14) of C.3.1.3, as declared.
        #[serde(default)]
        panel_conditions: bool,
        #[serde(default)]
        insulation_mm: f64,
        #[serde(default)]
        continuous: bool,
        /// Longest over shortest span of a continuous run, (8).
        #[serde(default)]
        span_ratio: Option<f64>,
    },
    /// Screws in the valleys of a profiled sheet, with the bracing of D.3.2.1 (C.3.1.4): when
    /// this flange compresses, C.3.1.2.1 with Lb = 2 × spacing.
    ScrewedInValleys {
        spacing_mm: f64,
        #[serde(default)]
        bracing_d321: bool,
    },
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum BearingPosition {
    #[default]
    End,
    Interior,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Bearing {
    #[serde(default)]
    pub position: BearingPosition,
    /// Opposite load within 1,5 h (two-flange loading).
    #[serde(default)]
    pub two_flange: bool,
    #[serde(default)]
    pub fastened: bool,
    /// Bearing length N, mm.
    pub n_mm: f64,
    /// Factored reaction or concentrated load, kN.
    pub pu: f64,
    /// Factored moment at the bearing, kN·m (C.3.5).
    #[serde(default)]
    pub mu: f64,
    #[serde(default)]
    pub label: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Cirsoc303MemberData {
    #[serde(default)]
    pub code: ColdFormedCode,
    #[serde(default)]
    pub element_id: usize,
    pub geometry: CfGeometry,
    #[serde(rename = "Fy")]
    pub fy: f64,
    #[serde(rename = "Fu", default)]
    pub fu: Option<f64>,
    #[serde(rename = "E", default = "e_default")]
    pub e: f64,
    #[serde(rename = "G", default = "g_default")]
    pub g: f64,
    /// Span, m (C.3.1.3 (7), slenderness).
    pub length: f64,
    /// Effective lengths kL, m, for flexure about x and y and for torsion. Default: length.
    #[serde(default)]
    pub kx_lx: Option<f64>,
    #[serde(default)]
    pub ky_ly: Option<f64>,
    #[serde(default)]
    pub kt_lt: Option<f64>,
    /// Unbraced length of the top and bottom flange for C.3.1.2.1, m. Default: ky_ly.
    #[serde(default)]
    pub lb_top: Option<f64>,
    #[serde(default)]
    pub lb_bottom: Option<f64>,
    #[serde(default)]
    pub cb_top: Option<f64>,
    #[serde(default)]
    pub cb_bottom: Option<f64>,
    #[serde(default)]
    pub ltb_method: LtbMethod,
    #[serde(default)]
    pub top_flange: FlangeRestraint,
    #[serde(default)]
    pub bottom_flange: FlangeRestraint,
    /// C.3.1: the twist from a load off the shear centre is restrained (sheeting, braces) or
    /// the load passes through it. None: not stated.
    #[serde(default)]
    pub torsion_restrained: Option<bool>,
    /// The demands already include second-order effects (C.6).
    #[serde(default)]
    pub second_order: bool,
    /// Net area for C.2(b), cm²; the gross one without holes.
    #[serde(default)]
    pub an_cm2: Option<f64>,
    /// The end connections were checked to chapter E (C.2(c)).
    #[serde(default)]
    pub connections_checked: bool,
    #[serde(default)]
    pub bearings: Vec<Bearing>,
}

fn e_default() -> f64 {
    200000.0
}
fn g_default() -> f64 {
    77200.0
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Cirsoc303Demand {
    #[serde(default)]
    pub n: f64,
    #[serde(default)]
    pub mx: f64,
    #[serde(default)]
    pub my: f64,
    /// Shear parallel to the web and parallel to the flanges, kN.
    #[serde(default)]
    pub vx: f64,
    #[serde(default)]
    pub vy: f64,
    #[serde(default)]
    pub label: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Cirsoc303CheckInput {
    pub member: Cirsoc303MemberData,
    pub demands: Vec<Cirsoc303Demand>,
}

// ==================== Output ====================

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NamedCheck {
    pub id: String,
    #[serde(flatten)]
    pub outcome: CheckOutcome,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Cirsoc303CheckResult {
    pub element_id: usize,
    pub checks: Vec<NamedCheck>,
    #[serde(serialize_with = "crate::check::ser_ratio", deserialize_with = "crate::check::de_ratio")]
    pub unity_ratio: f64,
    pub governing_check: String,
    pub pass: bool,
    pub unevaluated: Vec<String>,
    /// Hypotheses and scope notes, as messages.
    pub notes: Vec<Msg>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub refused: Option<Msg>,
}

pub(super) fn outcome(clause: &str, demand: f64, capacity: f64, steps: Vec<Msg>, values: &[(&str, f64)]) -> CheckOutcome {
    let ratio = if demand <= TINY { 0.0 } else if capacity > 0.0 { demand / capacity } else { f64::INFINITY };
    let mut v = Map::new();
    for (k, x) in values {
        v.insert((*k).into(), num(*x, 6));
    }
    CheckOutcome { demand, capacity, ratio, pass: ratio <= 1.0, clause: clause.into(), not_evaluated: None, values: v, steps }
}

/// The factor as its code prints it: φ to two digits, 1/γ to three.
fn factor(code: ColdFormedCode, phi: f64) -> P {
    n(phi, if code == ColdFormedCode::Nbr14762 { 3 } else { 2 })
}

fn beyond_round_off(v: f64) -> f64 {
    if v.abs() > TINY { v.abs() } else { 0.0 }
}

pub(super) fn not_evaluated(clause: &str, demand: f64, why: Msg, steps: Vec<Msg>) -> CheckOutcome {
    let loaded = demand > TINY;
    CheckOutcome {
        demand,
        capacity: 0.0,
        ratio: if loaded { f64::INFINITY } else { 0.0 },
        pass: !loaded,
        clause: clause.into(),
        not_evaluated: Some(why),
        values: Map::new(),
        steps,
    }
}

// ==================== Effective-section steps ====================

fn part_name(p: Part) -> &'static str {
    match p {
        Part::TopLip => "topLip",
        Part::TopFlange => "topFlange",
        Part::Web => "web",
        Part::BottomFlange => "bottomFlange",
        Part::BottomLip => "bottomLip",
    }
}

fn element_steps(st: &mut Steps, els: &[ElementResult], t: f64) {
    for el in els {
        let part = P::M(msg(&format!("part.{}", part_name(el.part)), &[]));
        match el.rule {
            Rule::Full => st.push("b.full", &[("part", part), ("w", n(el.w, 2)), ("f", n(el.f, 1))]),
            Rule::EdgeStiffened => {
                st.push(
                    "b.edge",
                    &[
                        ("part", part),
                        ("w", n(el.w, 2)),
                        ("wt", n(el.w / t, 2)),
                        ("f", n(el.f, 1)),
                        ("S", n(el.s.unwrap_or(f64::NAN), 2)),
                        ("Is", n(el.is.unwrap_or(f64::NAN), 1)),
                        ("Ia", n(el.ia.unwrap_or(f64::NAN), 1)),
                        ("RI", n(el.ri.unwrap_or(1.0), 3)),
                        ("k", n(el.k, 3)),
                        ("lambda", n(el.lambda, 3)),
                        ("rho", n(el.rho, 3)),
                        ("be", n(el.be, 2)),
                    ],
                );
            }
            Rule::StiffenedGradient => st.push(
                "b.gradient",
                &[
                    ("part", part),
                    ("w", n(el.w, 2)),
                    ("f1", n(el.f, 1)),
                    ("psi", n(el.psi.unwrap_or(f64::NAN), 3)),
                    ("k", n(el.k, 2)),
                    ("lambda", n(el.lambda, 3)),
                    ("be1", n(el.be1.unwrap_or(f64::NAN), 2)),
                    ("be2", n(el.be2.unwrap_or(f64::NAN), 2)),
                    ("eff", n(el.effective_width(), 2)),
                ],
            ),
            Rule::StiffenedUniform | Rule::UnstiffenedUniform | Rule::UnstiffenedGradient => st.push(
                "b.uniform",
                &[
                    ("part", part),
                    ("clause", s(el.rule.clause())),
                    ("w", n(el.w, 2)),
                    ("f", n(el.f, 1)),
                    ("k", n(el.k, 3)),
                    ("lambda", n(el.lambda, 3)),
                    ("rho", n(el.rho, 3)),
                    ("be", n(el.effective_width(), 2)),
                ],
            ),
        }
    }
}

pub(super) fn effective_error(e: EffectiveError) -> Msg {
    match e {
        EffectiveError::LipOutsideTable => msg("refuse.lipOutsideTable", &[]),
        EffectiveError::ZedWeakAxis => msg("refuse.zedWeakAxis", &[]),
        EffectiveError::NotConverged => msg("refuse.notConverged", &[]),
    }
}

// ==================== The checker ====================

struct Ctx<'a> {
    m: &'a Cirsoc303MemberData,
    g: CfGeometry,
    outline: Outline,
    gross: GrossProps,
}

impl Ctx<'_> {
    fn kx_lx(&self) -> f64 {
        self.m.kx_lx.unwrap_or(self.m.length)
    }
    fn ky_ly(&self) -> f64 {
        self.m.ky_ly.unwrap_or(self.m.length)
    }
    fn kt_lt(&self) -> f64 {
        self.m.kt_lt.unwrap_or(self.ky_ly())
    }
}

/// B.1.1(a) and B.1.2: flat width to thickness of each element against its limit.
fn element_slenderness(c: &Ctx, compressed: bool) -> CheckOutcome {
    let t = c.g.t;
    let mut st = Steps(Vec::new());
    let mut worst: f64 = 0.0;
    let web = c.g.flat_web() / t;
    let web_limit = if c.m.code == ColdFormedCode::Nbr14762 && compressed && !c.g.lipped() { 90.0 } else { 200.0 };
    st.push("b1.web", &[("ht", n(web, 2)), ("limit", n(web_limit, 0))]);
    worst = worst.max(web / web_limit);
    let flange = c.g.flat_flange() / t;
    let flange_limit = 60.0;
    st.push(if c.g.lipped() { "b1.flangeLipped" } else { "b1.flangeFree" }, &[("wt", n(flange, 2)), ("limit", n(flange_limit, 0))]);
    worst = worst.max(flange / flange_limit);
    if c.g.lipped() {
        let lip = c.g.flat_lip() / t;
        st.push("b1.lip", &[("dt", n(lip, 2)), ("limit", n(60.0, 0))]);
        worst = worst.max(lip / 60.0);
    }
    let mut o = outcome("B.1", worst, 1.0, st.0, &[("webHt", web), ("flangeWt", flange)]);
    o.demand = worst;
    o.capacity = 1.0;
    o
}

fn first_yield(c: &Ctx, bending: Bending) -> Result<EffectiveSection, Msg> {
    effective_in_bending_by(c.m.code.lip_rule(), &c.g, &c.outline, bending, Level::FirstYield(c.m.fy), c.m.e).map_err(effective_error)
}

/// The φ of C.3.1.1: 0,95 when the compressed flange is stiffened (lipped flange of a C or Z in
/// strong-axis bending, web side of a C in weak-axis bending), 0,90 otherwise. NCh 427/2 has 0,90
/// for both.
fn phi_yield(c: &Ctx, bending: Bending) -> f64 {
    match bending {
        Bending::Strong if c.g.lipped() => c.m.code.phi_b_stiffened(),
        Bending::WeakWebCompressed => c.m.code.phi_b_stiffened(),
        _ if c.m.code == ColdFormedCode::Nbr14762 => c.m.code.factors().flexure,
        _ => PHI_B_UNSTIFFENED,
    }
}

struct FlexCap {
    /// φMn governing, kN·m, and φMnxo of C.3.1.1, kN·m.
    design: f64,
    design_yield: f64,
    clause: String,
    refused: Option<Msg>,
}

fn ltb_fe(c: &Ctx, lb: f64, cb: f64, st: &mut Steps) -> f64 {
    let (e, gm) = (c.m.e, c.m.g);
    let gp = &c.gross;
    let lb_mm = lb * 1000.0;
    let zed = c.g.shape == CfShape::Z;
    match c.m.ltb_method {
        LtbMethod::General => {
            let sigma_ey = std::f64::consts::PI.powi(2) * e / (lb_mm / gp.ry).powi(2);
            let sigma_t = (gm * gp.j + std::f64::consts::PI.powi(2) * e * gp.cw / lb_mm.powi(2)) / (gp.a * gp.ro * gp.ro);
            let mut fe = cb * gp.ro * gp.a / gp.sx * (sigma_ey * sigma_t).sqrt();
            if zed {
                fe *= 0.5;
            }
            st.push(
                "ltb.general",
                &[
                    ("Lb", n(lb, 3)),
                    ("Cb", n(cb, 3)),
                    ("sey", n(sigma_ey, 2)),
                    ("st", n(sigma_t, 2)),
                    ("ro", n(gp.ro, 2)),
                    ("Sf", n(gp.sx / 1000.0, 3)),
                    ("factor", n(if zed { 0.5 } else { 1.0 }, 1)),
                    ("Fe", n(fe, 2)),
                ],
            );
            fe
        }
        LtbMethod::Simplified => {
            let iyc = gp.iy / 2.0;
            let mut fe = cb * std::f64::consts::PI.powi(2) * e * c.g.h * iyc / (gp.sx * lb_mm.powi(2));
            if zed {
                fe *= 0.5;
            }
            st.push(
                "ltb.simplified",
                &[
                    ("Lb", n(lb, 3)),
                    ("Cb", n(cb, 3)),
                    ("Iyc", n(iyc / 1e4, 3)),
                    ("Sf", n(gp.sx / 1000.0, 3)),
                    ("factor", n(if zed { 0.5 } else { 1.0 }, 1)),
                    ("Fe", n(fe, 2)),
                ],
            );
            fe
        }
    }
}

fn fc_of(fy: f64, fe: f64) -> f64 {
    if fe >= 2.78 * fy {
        fy
    } else if fe > 0.56 * fy {
        10.0 / 9.0 * fy * (1.0 - 10.0 * fy / (36.0 * fe))
    } else {
        fe
    }
}

/// C.3.1.3 (1)–(5), (7), (15): the geometric conditions; None when all hold.
fn r_method_violation(c: &Ctx, continuous: bool, span_ratio: Option<f64>) -> Option<Msg> {
    let g = &c.g;
    let (d, t) = (g.h, g.t);
    let s100_code = c.m.code.is_s100();
    let lim = c.m.code.r_limits();
    // Table D6.1.1-1 of NCh 427/2 stops at 292 mm for a simple span, below the 305 mm it admits.
    let depth = if continuous { lim.depth } else { lim.depth.min(292.0) };
    if s100_code && !(d <= depth) {
        return Some(s100("c313.depth", &[("d", n(d, 1)), ("limit", n(depth, 0))]));
    }
    if !s100_code && !(d < 292.0) {
        return Some(msg("c313.depth", &[("d", n(d, 1))]));
    }
    if !g.lipped() {
        return Some(msg("c313.lip", &[]));
    }
    let dt = d / t;
    if !(60.0..=170.0).contains(&dt) {
        return Some(msg("c313.dt", &[("dt", n(dt, 1))]));
    }
    let db = d / g.b;
    if !(2.8..=lim.depth_to_flange).contains(&db) {
        return Some(if s100_code { s100("c313.db", &[("db", n(db, 2)), ("limit", n(lim.depth_to_flange, 1))]) } else { msg("c313.db", &[("db", n(db, 2))]) });
    }
    if let Some(least) = lim.min_flange.filter(|least| !(g.b >= *least)) {
        return Some(s100("c313.flange", &[("b", n(g.b, 1)), ("limit", n(least, 0))]));
    }
    let wt = g.flat_flange() / t;
    if !(16.0..=43.0).contains(&wt) {
        return Some(msg("c313.wt", &[("wt", n(wt, 1))]));
    }
    if c.m.length > 10.0 {
        return Some(msg("c313.span", &[("L", n(c.m.length, 2))]));
    }
    if continuous {
        match span_ratio {
            Some(r) if r <= 1.2 => {}
            Some(r) => return Some(msg("c313.spanRatio", &[("ratio", n(r, 2))])),
            None => return Some(msg("c313.spanRatioUnknown", &[])),
        }
    }
    if let Some(most) = lim.max_fy.filter(|most| c.m.fy > *most) {
        return Some(if s100_code { s100("c313.fy", &[("Fy", n(c.m.fy, 0)), ("limit", n(most, 0))]) } else { msg("c313.fy", &[("Fy", n(c.m.fy, 0))]) });
    }
    if let Some(least) = lim.min_fu_to_fy {
        match c.m.fu {
            Some(fu) if fu >= least * c.m.fy => {}
            Some(fu) => return Some(s100("c313.fuFy", &[("ratio", n(fu / c.m.fy, 3)), ("limit", n(least, 2))])),
            None => return Some(s100("c313.fuUnknown", &[])),
        }
    }
    None
}

fn distortional_steps(st: &mut Steps, title: &str, clause: String, d: &Distortional) {
    st.0.push(s100(title, &[("cl", s(clause))]));
    st.0.push(s100(
        "dist.fd",
        &[("Lcr", n(d.l_cr, 0)), ("kfe", n(d.k_fe, 1)), ("kwe", n(d.k_we, 1)), ("kfg", n(d.k_fg, 3)), ("kwg", n(d.k_wg, 3)), ("Fd", n(d.f_d, 2))],
    ));
}

/// The lesser of `cap` and the distortional strength; the R factor of the sheeting excludes it.
fn with_distortional(c: &Ctx, cap: FlexCap, st: &mut Steps) -> FlexCap {
    if !c.m.code.is_s100() || !c.g.lipped() || cap.refused.is_some() {
        return cap;
    }
    let d = in_bending(&c.g, c.m.e, c.m.g);
    let my = c.gross.sx * c.m.fy * 1e-6;
    let (lambda, k) = flexure_factor(c.m.fy, d.f_d);
    let md = c.m.code.factors().flexure * k * my;
    distortional_steps(st, "dist.flexure", c.m.code.clause("dist.flexure"), &d);
    st.0.push(s100("dist.mn", &[("My", n(my, 3)), ("lambda", n(lambda, 3)), ("Mn", n(k * my, 3)), ("phi", factor(c.m.code, c.m.code.factors().flexure)), ("Md", n(md, 3))]));
    if md < cap.design { FlexCap { design: md, clause: "dist.flexure".into(), ..cap } } else { cap }
}

/// Strong-axis flexure with the flange `top` compressed (mx > 0) or the bottom one.
fn strong_flexure(c: &Ctx, top: bool, st: &mut Steps) -> FlexCap {
    let fy = c.m.fy;
    let ey = match first_yield(c, Bending::Strong) {
        Ok(v) => v,
        Err(why) => return FlexCap { design: 0.0, design_yield: 0.0, clause: "B.4.2".into(), refused: Some(why) },
    };
    let phi_y = phi_yield(c, Bending::Strong);
    let phi_b = c.m.code.factors().flexure;
    let mn_y = ey.s * fy * 1e-6;
    st.push("c311.title", &[]);
    element_steps(st, &ey.elements, c.g.t);
    st.push(
        "c311.se",
        &[("Ie", n(ey.i / 1e4, 2)), ("yc", n(ey.y_c, 2)), ("Se", n(ey.s / 1000.0, 3)), ("Mn", n(mn_y, 3)), ("phi", factor(c.m.code, phi_y)), ("Md", n(phi_y * mn_y, 3))],
    );
    let design_yield = phi_y * mn_y;
    let (own, other) = if top { (&c.m.top_flange, &c.m.bottom_flange) } else { (&c.m.bottom_flange, &c.m.top_flange) };

    if matches!(own, FlangeRestraint::Continuous) {
        st.push("c311.continuous", &[]);
        return with_distortional(c, FlexCap { design: design_yield, design_yield, clause: "C.3.1.1".into(), refused: None }, st);
    }

    if let FlangeRestraint::ThroughFastened { panel_conditions, insulation_mm, continuous, span_ratio } = other {
        st.push("c313.title", &[]);
        let violation = if c.m.code == ColdFormedCode::Nbr14762 { Some(s100("c313.nbr", &[])) } else if !panel_conditions { Some(msg("c313.panel", &[])) } else { r_method_violation(c, *continuous, *span_ratio) };
        match violation {
            None => {
                let base = if *continuous {
                    if c.g.shape == CfShape::C { 0.60 } else { 0.70 }
                } else if c.g.h <= 165.0 {
                    0.70
                } else if c.g.h <= 216.0 {
                    0.65
                } else if c.g.shape == CfShape::Z {
                    0.50
                } else {
                    0.40
                };
                let r_ins = if *continuous { 1.0 } else { 1.0 - 0.0004 * insulation_mm };
                let r = base * r_ins;
                let mn = r * ey.s * fy * 1e-6;
                st.push("c313.r", &[("R0", n(base, 2)), ("r", n(r_ins, 3)), ("R", n(r, 3)), ("Mn", n(mn, 3)), ("phi", factor(c.m.code, phi_b)), ("Md", n(phi_b * mn, 3))]);
                let design = (phi_b * mn).min(design_yield);
                return FlexCap { design, design_yield, clause: "C.3.1.3".into(), refused: None };
            }
            Some(why) => {
                st.0.push(msg("c313.notApplicable", &[]));
                st.0.push(why);
            }
        }
    }

    let (lb, cb) = if top { (c.m.lb_top, c.m.cb_top) } else { (c.m.lb_bottom, c.m.cb_bottom) };
    let mut lb = lb.unwrap_or_else(|| c.ky_ly());
    let mut cb = cb.unwrap_or(1.0);
    let mut clause = "C.3.1.2.1";
    if let FlangeRestraint::ScrewedInValleys { spacing_mm, bracing_d321 } = own {
        if c.m.code.is_s100() {
            st.0.push(s100("valleys", &[]));
        } else if !(*spacing_mm > 0.0) {
            return FlexCap { design: 0.0, design_yield, clause: "C.3.1.4".into(), refused: Some(msg("refuse.spacing", &[])) };
        } else if *bracing_d321 {
            let between = 2.0 * spacing_mm / 1000.0;
            if between < lb {
                lb = between;
                cb = 1.0;
            }
            clause = "C.3.1.4";
            st.push("c314.lb", &[("spacing", n(*spacing_mm, 0)), ("Lb", n(lb, 3))]);
        } else {
            st.push("c314.noBracing", &[]);
        }
    }
    if lb <= TINY {
        return with_distortional(c, FlexCap { design: design_yield, design_yield, clause: "C.3.1.1".into(), refused: None }, st);
    }
    st.push("ltb.title", &[]);
    let fe = ltb_fe(c, lb, cb, st);
    let fc = if c.m.code == ColdFormedCode::Nbr14762 { super::nbr14762::buckling_stress(fy, fe) } else { fc_of(fy, fe) };
    st.push("ltb.fc", &[("Fe", n(fe, 2)), ("Fy", n(fy, 0)), ("Fc", n(fc, 2))]);
    let sc_sec = match effective_in_bending_by(c.m.code.lip_rule(), &c.g, &c.outline, Bending::Strong, Level::Compression(fc), c.m.e) {
        Ok(v) => v,
        Err(e) => return FlexCap { design: 0.0, design_yield, clause: clause.into(), refused: Some(effective_error(e)) },
    };
    if !sc_sec.fully_effective {
        element_steps(st, &sc_sec.elements, c.g.t);
    }
    let mn = sc_sec.s * fc * 1e-6;
    st.push("ltb.mn", &[("Sc", n(sc_sec.s / 1000.0, 3)), ("Fc", n(fc, 2)), ("Mn", n(mn, 3)), ("phi", factor(c.m.code, phi_b)), ("Md", n(phi_b * mn, 3))]);
    let design = (phi_b * mn).min(design_yield);
    let clause = if phi_b * mn < design_yield { clause } else { "C.3.1.1" };
    with_distortional(c, FlexCap { design, design_yield, clause: clause.into(), refused: None }, st)
}

fn weak_flexure(c: &Ctx, web_side: bool, st: &mut Steps) -> FlexCap {
    let bending = if web_side { Bending::WeakWebCompressed } else { Bending::WeakTipsCompressed };
    match first_yield(c, bending) {
        Ok(ey) => {
            let phi = phi_yield(c, bending);
            let mn = ey.s * c.m.fy * 1e-6;
            st.push(if web_side { "c311.weakWeb" } else { "c311.weakTips" }, &[]);
            element_steps(st, &ey.elements, c.g.t);
            st.push(
                "c311.seWeak",
                &[("Ie", n(ey.i / 1e4, 3)), ("yc", n(ey.y_c, 2)), ("yt", n(ey.y_t, 2)), ("Se", n(ey.s / 1000.0, 3)), ("Mn", n(mn, 3)), ("phi", factor(c.m.code, phi)), ("Md", n(phi * mn, 3))],
            );
            if !web_side && c.g.lipped() {
                st.push("c311.tipsCriterion", &[]);
            }
            FlexCap { design: phi * mn, design_yield: phi * mn, clause: "C.3.1.1".into(), refused: None }
        }
        Err(why) => FlexCap { design: 0.0, design_yield: 0.0, clause: "C.3.1.1".into(), refused: Some(why) },
    }
}

/// C.3.2.1 on plates of flat depth h: Vn = Aw·Fv.
fn shear_capacity(code: ColdFormedCode, h: f64, t: f64, plates: f64, fy: f64, e: f64, st: &mut Steps) -> f64 {
    let phi = code.factors().shear;
    let ht = h / t;
    if code == ColdFormedCode::Nbr14762 {
        let v = super::nbr14762::shear(ht, fy, e);
        let aw = plates * h * t;
        let vn = aw * v.stress / 1000.0;
        st.0.push(s100(
            "shear",
            &[("ht", n(ht, 2)), ("low", n(v.yielding, 2)), ("high", n(v.inelastic, 2)), ("Fv", n(v.stress, 2)), ("Aw", n(aw, 1)), ("Vn", n(vn, 3)), ("phi", factor(code, phi)), ("Vd", n(phi * vn, 3))],
        ));
        return phi * vn;
    }
    let kv = 5.34;
    let lim = (e * kv / fy).sqrt();
    let (fv, eq) = if ht <= lim {
        (0.60 * fy, "C.3.2.1-2")
    } else if ht <= 1.51 * lim {
        (0.60 * (e * kv * fy).sqrt() / ht, "C.3.2.1-3")
    } else {
        (0.904 * e * kv / (ht * ht), "C.3.2.1-4")
    };
    let aw = plates * h * t;
    let vn = aw * fv / 1000.0;
    st.push("c321", &[("h", n(h, 2)), ("t", n(t, 2)), ("ht", n(ht, 2)), ("lim", n(lim, 2)), ("Fv", n(fv, 2)), ("eq", s(eq)), ("Aw", n(aw, 1)), ("Vn", n(vn, 3)), ("phi", factor(code, phi)), ("Vd", n(phi * vn, 3))]);
    phi * vn
}

struct Crip {
    c: f64,
    cr: f64,
    cn: f64,
    ch: f64,
    phi: f64,
    rt_max: f64,
}

/// Tables C.3-3 (C) and C.3-4 (Z). NCh 427/2 and the NSR-10 print the same coefficients.
fn crippling_coefficients(shape: CfShape, fastened: bool, stiffened: bool, two_flange: bool, end: bool) -> Option<Crip> {
    let row = |c, cr, cn, ch, phi, rt_max| Some(Crip { c, cr, cn, ch, phi, rt_max });
    match (shape, fastened, stiffened, two_flange, end) {
        (_, true, true, false, true) => row(4.0, 0.14, 0.35, 0.02, 0.85, 9.0),
        (_, true, true, false, false) => row(13.0, 0.23, 0.14, 0.01, 0.90, 5.0),
        (CfShape::C, true, true, true, true) => row(7.5, 0.08, 0.12, 0.048, 0.85, 12.0),
        (CfShape::C, true, true, true, false) => row(20.0, 0.10, 0.08, 0.031, 0.85, 12.0),
        (CfShape::Z, true, true, true, true) => row(9.0, 0.05, 0.16, 0.052, 0.85, 12.0),
        (CfShape::Z, true, true, true, false) => row(24.0, 0.07, 0.07, 0.04, 0.80, 12.0),
        (CfShape::C, false, true, false, true) => row(4.0, 0.14, 0.35, 0.02, 0.80, 5.0),
        (CfShape::Z, false, true, false, true) => row(5.0, 0.09, 0.02, 0.001, 0.85, 5.0),
        (_, false, true, false, false) => row(13.0, 0.23, 0.14, 0.01, 0.90, 5.0),
        (_, false, true, true, true) => row(13.0, 0.32, 0.05, 0.04, 0.90, 3.0),
        (_, false, true, true, false) => row(24.0, 0.52, 0.15, 0.001, 0.80, 3.0),
        (_, false, false, false, true) => row(4.0, 0.40, 0.60, 0.03, 0.85, 2.0),
        (_, false, false, false, false) => row(13.0, 0.32, 0.10, 0.01, 0.85, 1.0),
        (_, false, false, true, true) => row(2.0, 0.11, 0.37, 0.01, 0.75, 1.0),
        (_, false, false, true, false) => row(13.0, 0.47, 0.25, 0.04, 0.80, 1.0),
        (_, true, false, _, _) => None,
    }
}

fn web_crippling(c: &Ctx, b: &Bearing, st: &mut Steps) -> Result<(f64, f64), Msg> {
    let g = &c.g;
    let (t, r, h) = (g.t, g.r, g.flat_web());
    let end = b.position == BearingPosition::End;
    let s100_code = c.m.code.is_s100();
    if c.m.code == ColdFormedCode::Nbr14762 {
        return Err(s100("refuse.annexD", &[]));
    }
    if g.shape == CfShape::Z && !g.lipped() && !s100_code {
        return Err(msg("refuse.cripplingZedUnstiffened", &[]));
    }
    let mut k = crippling_coefficients(g.shape, b.fastened, g.lipped(), b.two_flange, end).ok_or_else(|| msg("refuse.cripplingFastenedUnstiffened", &[]))?;
    if s100_code && g.shape == CfShape::Z && b.fastened && !b.two_flange && !end {
        k.rt_max = 5.5;
    }
    if c.m.code == ColdFormedCode::Nch4272 && g.shape == CfShape::C && b.fastened && b.two_flange && !end && g.h < 110.0 {
        return Err(s100("refuse.cripplingDepth", &[("h", n(g.h, 0)), ("limit", n(110.0, 0))]));
    }
    let (ht, nt, nh, rt) = (h / t, b.n_mm / t, b.n_mm / h, r / t);
    if ht > 200.0 || nt > 210.0 || nh > 2.0 || b.n_mm < c.m.code.min_bearing() {
        return Err(msg("refuse.cripplingLimits", &[("ht", n(ht, 1)), ("Nt", n(nt, 1)), ("Nh", n(nh, 2)), ("N", n(b.n_mm, 0))]));
    }
    if rt > k.rt_max {
        return Err(msg("refuse.cripplingRadius", &[("Rt", n(rt, 2)), ("limit", n(k.rt_max, if k.rt_max.fract() == 0.0 { 0 } else { 1 }))]));
    }
    let pn = k.c * t * t * c.m.fy * (1.0 - k.cr * rt.sqrt()) * (1.0 + k.cn * nt.sqrt()) * (1.0 - k.ch * ht.sqrt()) / 1000.0;
    st.push(
        "c341",
        &[
            ("table", s(if g.shape == CfShape::C { "C.3-3" } else { "C.3-4" })),
            ("case", s(format!("{}{}{}{}", if b.fastened { "F" } else { "U" }, if g.lipped() { "S" } else { "N" }, if b.two_flange { "2" } else { "1" }, if end { "E" } else { "I" }))),
            ("C", n(k.c, 3)),
            ("CR", n(k.cr, 3)),
            ("CN", n(k.cn, 3)),
            ("Ch", n(k.ch, 3)),
            ("N", n(b.n_mm, 1)),
            ("Pn", n(pn, 3)),
            ("phi", n(k.phi, 2)),
            ("Pd", n(k.phi * pn, 3)),
        ],
    );
    Ok((k.phi * pn, k.phi))
}

fn compression_capacity(c: &Ctx, st: &mut Steps) -> Result<(f64, &'static str), Msg> {
    let (e, fy) = (c.m.e, c.m.fy);
    let gp = &c.gross;
    let phi_c = c.m.code.factors().compression;
    let pi2 = std::f64::consts::PI.powi(2);
    let (kx, ky, kt) = (c.kx_lx() * 1000.0, c.ky_ly() * 1000.0, c.kt_lt() * 1000.0);
    let fe = match c.g.shape {
        CfShape::C => {
            let f_ey = pi2 * e / (ky / gp.ry).powi(2);
            let s_ex = pi2 * e / (kx / gp.rx).powi(2);
            let s_t = (c.m.g * gp.j + pi2 * e * gp.cw / (kt * kt)) / (gp.a * gp.ro * gp.ro);
            let beta = 1.0 - (gp.x_o / gp.ro).powi(2);
            let sum = s_ex + s_t;
            let f_ft = (sum - crate::check::positive_part(sum * sum - 4.0 * beta * s_ex * s_t).sqrt()) / (2.0 * beta);
            st.push("c42", &[("Fey", n(f_ey, 2)), ("sex", n(s_ex, 2)), ("st", n(s_t, 2)), ("beta", n(beta, 4)), ("Fft", n(f_ft, 2))]);
            f_ey.min(f_ft)
        }
        CfShape::Z => {
            let r_min = (gp.i_min / gp.a).sqrt();
            let f_min = pi2 * e / (ky.max(kx) / r_min).powi(2);
            let s_t = (c.m.g * gp.j + pi2 * e * gp.cw / (kt * kt)) / (gp.a * gp.ro * gp.ro);
            st.push("c43", &[("rmin", n(r_min, 2)), ("Fe1", n(f_min, 2)), ("st", n(s_t, 2))]);
            f_min.min(s_t)
        }
    };
    let lc = (fy / fe).sqrt();
    let fn_ = if lc <= 1.5 { 0.658f64.powf(lc * lc) * fy } else { 0.877 / (lc * lc) * fy };
    st.push("c4.fn", &[("Fe", n(fe, 2)), ("lambda", n(lc, 3)), ("Fn", n(fn_, 2))]);
    let ae = effective_in_compression(&c.g, &c.outline, fn_, e).map_err(effective_error)?;
    element_steps(st, &ae.elements, c.g.t);
    let pn = ae.ae * fn_ / 1000.0;
    st.push("c4.pn", &[("Ae", n(ae.ae, 1)), ("Ag", n(ae.ag, 1)), ("Pn", n(pn, 3)), ("phi", factor(c.m.code, phi_c)), ("Pd", n(phi_c * pn, 3))]);
    let global = phi_c * pn;
    if !c.m.code.is_s100() || !c.g.lipped() {
        return Ok((global, "C.4"));
    }
    let d = in_compression(&c.g, e, c.m.g);
    let py = gp.a * fy / 1000.0;
    let (lambda, k) = compression_factor(fy, d.f_d);
    let pd = phi_c * k * py;
    distortional_steps(st, "dist.compression", c.m.code.clause("dist.compression"), &d);
    st.0.push(s100("dist.pn", &[("Py", n(py, 3)), ("lambda", n(lambda, 3)), ("Pn", n(k * py, 3)), ("phi", factor(c.m.code, phi_c)), ("Pd", n(pd, 3))]));
    Ok(if pd < global { (pd, "dist.compression") } else { (global, "C.4") })
}

pub fn check_member(input: &Cirsoc303CheckInput) -> Cirsoc303CheckResult {
    let code = input.member.code;
    if code == ColdFormedCode::Is801 {
        return super::is801::check(input);
    }
    let r = read_member(input);
    if !code.is_s100() {
        return r;
    }
    let own = |v: Vec<Msg>| v.into_iter().map(|m| code.reword(m)).collect::<Vec<_>>();
    let checks = r.checks.into_iter().map(|NamedCheck { id, outcome: o }| {
        let outcome = CheckOutcome { clause: code.clause(&o.clause), steps: own(o.steps), not_evaluated: o.not_evaluated.map(|m| code.reword(m)), ..o };
        NamedCheck { id, outcome }
    });
    Cirsoc303CheckResult { checks: checks.collect(), notes: own(r.notes), refused: r.refused.map(|m| code.reword(m)), ..r }
}

fn read_member(input: &Cirsoc303CheckInput) -> Cirsoc303CheckResult {
    let m = &input.member;
    let g = m.geometry;
    let mut notes = match m.code {
        ColdFormedCode::Cirsoc303 | ColdFormedCode::Is801 => vec![msg("note.code", &[]), msg("note.distortional", &[])],
        ColdFormedCode::Nch4272 => vec![s100("note.nch427", &[]), s100("note.distortional", &[])],
        ColdFormedCode::Nbr14762 => vec![s100("note.nbr14762", &[]), s100("note.distortional", &[])],
        ColdFormedCode::Nsr10F4 => vec![s100("note.nsr10", &[]), s100("note.distortional", &[])],
    };
    let refused_result = |why: Msg, notes: Vec<Msg>| Cirsoc303CheckResult {
        element_id: m.element_id,
        checks: Vec::new(),
        unity_ratio: f64::INFINITY,
        governing_check: "geometry".into(),
        pass: false,
        unevaluated: vec!["geometry".into()],
        notes,
        refused: Some(why),
    };
    let outline = match g.outline() {
        Ok(o) => o,
        Err(e) => return refused_result(msg("refuse.geometry", &[("why", s(format!("{e:?}")))]), notes),
    };
    if !(m.fy > 0.0) || !(m.length > 0.0) {
        return refused_result(msg("refuse.material", &[]), notes);
    }
    if input.demands.is_empty() || input.demands.iter().any(|x| ![x.n, x.mx, x.my, x.vx, x.vy].iter().all(|v| v.is_finite())) {
        return refused_result(msg("refuse.noDemands", &[]), notes);
    }
    let gross = outline.gross(&g);
    let c = Ctx { m, g, outline, gross };

    let d = &input.demands;
    let max_of = |f: &dyn Fn(&Cirsoc303Demand) -> f64| d.iter().map(f).fold(0.0f64, f64::max);
    let nu_c = max_of(&|x| crate::check::positive_part(x.n));
    let nu_t = max_of(&|x| crate::check::positive_part(-x.n));
    let mx_pos = max_of(&|x| crate::check::positive_part(x.mx));
    let mx_neg = max_of(&|x| crate::check::positive_part(-x.mx));
    let my_pos = max_of(&|x| crate::check::positive_part(x.my));
    let my_neg = max_of(&|x| crate::check::positive_part(-x.my));
    let vx = max_of(&|x| x.vx.abs());
    let vy = max_of(&|x| x.vy.abs());

    let mut checks: Vec<NamedCheck> = Vec::new();
    let push = |checks: &mut Vec<NamedCheck>, id: &str, o: CheckOutcome| checks.push(NamedCheck { id: id.into(), outcome: o });

    push(&mut checks, "elements", element_slenderness(&c, nu_c > AXIAL_LOADED));


    let klr = match g.shape {
        CfShape::C => (c.kx_lx() / c.gross.rx).max(c.ky_ly() / c.gross.ry) * 1000.0,
        CfShape::Z => c.kx_lx().max(c.ky_ly()) * 1000.0 / (c.gross.i_min / c.gross.a).sqrt(),
    };

    // ── C.2 tension ──
    if nu_t > AXIAL_LOADED {
        let mut st = Steps(Vec::new());
        let ag = c.gross.a;
        let phi = m.code.factors();
        let ty = phi.tension * ag * m.fy / 1000.0;
        st.push("c2.yield", &[("Ag", n(ag, 1)), ("Tn", n(ag * m.fy / 1000.0, 3)), ("phi", factor(m.code, phi.tension)), ("Td", n(ty, 3))]);
        let mut cap = ty;
        if let Some(fu) = m.fu {
            let an = m.an_cm2.map(|a| a * 100.0).unwrap_or(ag);
            let tr = phi.rupture * an * fu / 1000.0;
            st.push("c2.rupture", &[("An", n(an, 1)), ("Tn", n(an * fu / 1000.0, 3)), ("phi", factor(m.code, phi.rupture)), ("Td", n(tr, 3))]);
            cap = cap.min(tr);
        }
        let o = if !m.connections_checked {
            not_evaluated("C.2(c)", nu_t, msg("refuse.connection", &[]), st.0)
        } else {
            outcome("C.2", nu_t, cap, st.0, &[])
        };
        push(&mut checks, "tension", o);
        if !m.code.is_s100() {
            push(&mut checks, "slendernessTension", outcome("C.2(d)", klr, 300.0, vec![msg("c2.klr", &[("klr", n(klr, 1))])], &[]));
        }
    }

    // ── C.4 compression ──
    let mut pd = f64::NAN;
    if nu_c > AXIAL_LOADED {
        let mut st = Steps(Vec::new());
        match compression_capacity(&c, &mut st) {
            Ok((cap, clause)) => {
                pd = cap;
                push(&mut checks, "compression", outcome(clause, nu_c, cap, st.0, &[]));
            }
            Err(why) => push(&mut checks, "compression", not_evaluated("C.4", nu_c, why, st.0)),
        }
        if !m.code.is_s100() || m.code == ColdFormedCode::Nbr14762 {
            push(&mut checks, "slendernessCompression", outcome("C.4(c)", klr, 200.0, vec![msg("c4.klr", &[("klr", n(klr, 1))])], &[]));
        }
    }

    // ── C.3.1 strong axis ──
    let mut mdx_pos = f64::NAN;
    let mut mdx_neg = f64::NAN;
    let mut mnxo = f64::NAN;
    for (top, demand, id) in [(true, mx_pos, "flexureXTop"), (false, mx_neg, "flexureXBottom")] {
        if demand <= TINY {
            continue;
        }
        let mut st = Steps(Vec::new());
        let cap = strong_flexure(&c, top, &mut st);
        if cap.refused.is_none() {
            mnxo = cap.design_yield;
            if top {
                mdx_pos = cap.design;
            } else {
                mdx_neg = cap.design;
            }
        }
        let o = match cap.refused {
            Some(why) => not_evaluated(&cap.clause, demand, why, st.0),
            None => outcome(&cap.clause, demand, cap.design, st.0, &[("Md", cap.design), ("Mdxo", cap.design_yield)]),
        };
        push(&mut checks, id, o);
    }

    // ── C.3.1 weak axis ──
    let mut mdy_pos = f64::NAN;
    let mut mdy_neg = f64::NAN;
    for (web, demand, id) in [(true, my_pos, "flexureYWeb"), (false, my_neg, "flexureYTips")] {
        if demand <= TINY {
            continue;
        }
        let mut st = Steps(Vec::new());
        let cap = weak_flexure(&c, web, &mut st);
        if cap.refused.is_none() {
            if web {
                mdy_pos = cap.design;
            } else {
                mdy_neg = cap.design;
            }
        }
        let o = match cap.refused {
            Some(why) => not_evaluated(&cap.clause, demand, why, st.0),
            None => outcome(&cap.clause, demand, cap.design, st.0, &[]),
        };
        push(&mut checks, id, o);
    }

    // ── C.3.1 torsion from a load off the shear centre ──
    if g.shape == CfShape::C && (mx_pos.max(mx_neg) > TINY) {
        match m.torsion_restrained {
            Some(true) => notes.push(msg("note.torsionRestrained", &[])),
            _ => push(&mut checks, "torsion", not_evaluated("C.3.1", 1.0, msg("refuse.torsion", &[]), vec![msg("c31.torsion", &[])])),
        }
    }

    // ── C.3.2 shear ──
    let mut vdx = f64::NAN;
    if vx > TINY {
        let mut st = Steps(Vec::new());
        vdx = shear_capacity(m.code, g.flat_web(), g.t, 1.0, m.fy, m.e, &mut st);
        push(&mut checks, "shearWeb", outcome("C.3.2.1", vx, vdx, st.0, &[]));
    }
    if vy > TINY {
        let mut st = Steps(Vec::new());
        let vd = shear_capacity(m.code, g.flat_flange(), g.t, 2.0, m.fy, m.e, &mut st);
        push(&mut checks, "shearFlanges", outcome("C.3.2.1", vy, vd, st.0, &[]));
    }

    // ── C.3.3 flexure and shear at the same station ──
    if vdx > 0.0 && mnxo > 0.0 {
        let mut worst = 0.0f64;
        let mut at = String::new();
        for x in d {
            let v = ((x.mx.abs() / mnxo).powi(2) + (x.vx.abs() / vdx).powi(2)).sqrt();
            if v > worst {
                worst = v;
                at = x.label.clone().unwrap_or_default();
            }
        }
        let st = vec![msg("c33", &[("value", n(worst * worst, 3)), ("at", s(at))])];
        push(&mut checks, "flexureShear", outcome("C.3.3", worst * worst, 1.0, st, &[]));
    }

    // ── C.3.4 / C.3.5 at bearings ──
    for (i, b) in m.bearings.iter().enumerate() {
        let mut st = Steps(Vec::new());
        let id = format!("webCrippling{}", i + 1);
        match web_crippling(&c, b, &mut st) {
            Ok((pd_b, phi_w)) => {
                push(&mut checks, &id, outcome("C.3.4.1", b.pu.abs(), pd_b, st.0, &[]));
                if b.mu.abs() > TINY {
                    let id = format!("flexureCrippling{}", i + 1);
                    let fallback = || {
                        let cap = strong_flexure(&c, b.mu > 0.0, &mut Steps(Vec::new()));
                        match cap.refused {
                            Some(why) => Err(why),
                            None => Ok(cap.design_yield),
                        }
                    };
                    match if mnxo > 0.0 { Ok(mnxo) } else { fallback() } {
                        Ok(mxo) if mxo > 0.0 => {
                            let (p, mu) = (b.pu.abs() / pd_b, b.mu.abs() / mxo);
                            let (v, limit) = if m.code.is_s100() { (0.91 * phi_w * p + phi_yield(&c, Bending::Strong) * mu, 1.33 * PHI_BENDING_CRIPPLING) } else { (1.07 * p + mu, 1.42) };
                            let st2 = vec![msg("c35", &[("value", n(v, 3)), ("limit", n(limit, if m.code.is_s100() { 3 } else { 2 }))])];
                            push(&mut checks, &id, outcome("C.3.5", v, limit, st2, &[]));
                        }
                        Ok(_) => push(&mut checks, &id, not_evaluated("C.3.5", 1.0, msg("refuse.interactionParts", &[]), Vec::new())),
                        Err(why) => push(&mut checks, &id, not_evaluated("C.3.5", 1.0, why, Vec::new())),
                    }
                }
            }
            Err(why) => push(&mut checks, &id, not_evaluated("C.3.4.1", b.pu.abs(), why, st.0)),
        }
    }

    // ── C.5 combined axial force and bending ──
    let part = |v: f64, cap: f64| crate::check::ratio_if_loaded(beyond_round_off(v), cap).value().unwrap_or(f64::NAN);
    let bending = |x: &Cirsoc303Demand| part(x.mx, if x.mx >= 0.0 { mdx_pos } else { mdx_neg }) + part(x.my, if x.my >= 0.0 { mdy_pos } else { mdy_neg });
    let any_m = mx_pos.max(mx_neg).max(my_pos).max(my_neg) > TINY;
    if any_m && (nu_c > AXIAL_LOADED || nu_t > AXIAL_LOADED) {
        let mut worst = 0.0f64;
        let mut at = String::new();
        let mut held = false;
        let tn = m.code.factors().tension_combined * c.gross.a * m.fy / 1000.0;
        let yield_moment = |s: f64| PHI_B_LTB * s * m.fy * 1e-6;
        for x in d {
            let v = if x.n > AXIAL_LOADED {
                x.n / pd + bending(x)
            } else if x.n < -AXIAL_LOADED && m.code == ColdFormedCode::Nbr14762 {
                let rupture = m.fu.map_or(f64::INFINITY, |fu| m.code.factors().rupture * m.an_cm2.map_or(c.gross.a, |a| a * 100.0) * fu / 1000.0);
                -x.n / tn.min(rupture) + bending(x)
            } else if x.n < -AXIAL_LOADED {
                let sy_t = if x.my >= 0.0 { c.gross.sy_tips } else { c.gross.sy_web };
                let tension_side = x.mx.abs() / yield_moment(c.gross.sx) + x.my.abs() / yield_moment(sy_t) + (-x.n) / tn;
                tension_side.max(bending(x) - (-x.n) / tn)
            } else {
                bending(x)
            };
            if v.is_nan() {
                held = true;
            }
            if v > worst {
                worst = v;
                at = x.label.clone().unwrap_or_default();
            }
        }
        let clause = if nu_c > AXIAL_LOADED { "C.5.2.1" } else { "C.5.1" };
        let st = vec![msg("c5", &[("value", n(worst, 3)), ("at", s(at))])];
        let o = if held || !worst.is_finite() {
            not_evaluated(clause, 1.0, msg("refuse.interactionParts", &[]), st)
        } else if nu_c > AXIAL_LOADED && !m.second_order {
            not_evaluated(clause, worst, msg("refuse.secondOrder", &[]), st)
        } else {
            outcome(clause, worst, 1.0, st, &[])
        };
        push(&mut checks, "interaction", o);
    } else if my_pos.max(my_neg) > TINY && mx_pos.max(mx_neg) > TINY {
        let mut worst = 0.0f64;
        let mut at = String::new();
        for x in d {
            let v = bending(x);
            if v > worst || v.is_nan() {
                worst = v;
                at = x.label.clone().unwrap_or_default();
            }
        }
        let st = vec![msg("c5", &[("value", n(worst, 3)), ("at", s(at))])];
        let o = if worst.is_finite() { outcome("C.5.2.1", worst, 1.0, st, &[]) } else { not_evaluated("C.5.2.1", 1.0, msg("refuse.interactionParts", &[]), st) };
        push(&mut checks, "biaxial", o);
    }

    let unevaluated: Vec<String> = checks.iter().filter(|c| c.outcome.not_evaluated.is_some() && c.outcome.ratio.is_infinite()).map(|c| c.id.clone()).collect();
    let (unity_ratio, governing) = checks.iter().fold((0.0f64, String::new()), |(r, id), c| if c.outcome.ratio > r { (c.outcome.ratio, c.id.clone()) } else { (r, id) });
    let pass = unevaluated.is_empty() && checks.iter().all(|c| c.outcome.pass);
    Cirsoc303CheckResult { element_id: m.element_id, checks, unity_ratio, governing_check: governing, pass, unevaluated, notes, refused: None }
}

/// B.2.1(b) Procedure I: the strong-axis effective second moment at a service moment, mm⁴.
pub fn service_inertia(g: &CfGeometry, ms_knm: f64, e: f64) -> Option<f64> {
    service_inertia_by(super::effective::LipRule::Uniform, g, ms_knm, e)
}

pub fn service_inertia_by(rule: super::effective::LipRule, g: &CfGeometry, ms_knm: f64, e: f64) -> Option<f64> {
    let outline = g.outline().ok()?;
    if ms_knm.abs() <= TINY {
        return Some(outline.gross(g).ix);
    }
    effective_in_bending_by(rule, g, &outline, Bending::Strong, Level::Moment(ms_knm.abs() * 1e6), e).ok().map(|s| s.i)
}
