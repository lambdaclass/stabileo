//! Effective widths of CIRSOC 303-2009 chapter B (AISI S100-2001 with the 2004 supplement),
//! with the stress gradient of B3.2 as S100-07 and later write it when asked for (`LipRule`),
//! and the effective section they make, for a C or Z of `section.rs`.
//!
//! Stresses MPa, positive in compression; lengths mm.

use std::cell::RefCell;
use std::collections::HashMap;

use super::section::{moments, CfGeometry, CfShape, Flat, Moments, Outline, Part, Seg};

pub const MU: f64 = 0.30;

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Rule {
    /// B.2.1 stiffened, uniform compression.
    StiffenedUniform,
    /// B.2.3 stiffened with a stress gradient.
    StiffenedGradient,
    /// B.3.1 unstiffened, uniform compression.
    UnstiffenedUniform,
    /// B.3.2 unstiffened or edge stiffener with a stress gradient.
    UnstiffenedGradient,
    /// B.4.2 uniform compression with an edge stiffener (simple lip).
    EdgeStiffened,
    /// In tension, or a bend: fully effective.
    Full,
}

impl Rule {
    pub fn clause(self) -> &'static str {
        match self {
            Rule::StiffenedUniform => "B.2.1",
            Rule::StiffenedGradient => "B.2.3",
            Rule::UnstiffenedUniform => "B.3.1",
            Rule::UnstiffenedGradient => "B.3.2",
            Rule::EdgeStiffened => "B.4.2",
            Rule::Full => "—",
        }
    }
}

/// How an unstiffened element, or a lip, is reduced when its stress varies.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum LipRule {
    /// k = 0,43 at the largest stress (S100-2001).
    Uniform,
    /// k and ρ from the ratio of the edge stresses (B3.2 of S100-07 and later).
    Gradient,
    /// The k of `Gradient`, with the reduction on the compressed part alone (Tabelas 5 and 6 of NBR 14762).
    CompressedWidth,
    /// The widths of IS 801 5.2.1.1 at working stresses; unstiffened elements stay whole.
    WorkingStress { lip_stiffens: bool, deflection: bool },
}

impl LipRule {
    fn gradient(self) -> bool {
        matches!(self, LipRule::Gradient | LipRule::CompressedWidth)
    }
}

/// One plane element as reduced: its flat width, the stress and k it was reduced at, and the
/// effective pieces along the flat, measured from `Flat::from`.
#[derive(Debug, Clone)]
pub struct ElementResult {
    pub part: Part,
    pub rule: Rule,
    pub w: f64,
    pub f: f64,
    pub k: f64,
    pub lambda: f64,
    pub rho: f64,
    pub be: f64,
    /// B.4.2: RI = Is/Ia ≤ 1, Is, Ia, n and S of the flange it stiffens (on the flange row).
    pub ri: Option<f64>,
    pub is: Option<f64>,
    pub ia: Option<f64>,
    pub n: Option<f64>,
    pub s: Option<f64>,
    /// B.2.3: ψ = |f2/f1|, and be1, be2.
    pub psi: Option<f64>,
    pub be1: Option<f64>,
    pub be2: Option<f64>,
    pub pieces: Vec<(f64, f64)>,
}

impl ElementResult {
    pub(super) fn full(part: Part, w: f64, f: f64) -> Self {
        Self {
            part,
            rule: Rule::Full,
            w,
            f,
            k: 0.0,
            lambda: 0.0,
            rho: 1.0,
            be: w,
            ri: None,
            is: None,
            ia: None,
            n: None,
            s: None,
            psi: None,
            be1: None,
            be2: None,
            pieces: vec![(0.0, w)],
        }
    }
    pub fn effective_width(&self) -> f64 {
        self.pieces.iter().map(|(a, b)| b - a).sum()
    }
}

pub fn plate_fcr(k: f64, e: f64, t: f64, w: f64) -> f64 {
    k * std::f64::consts::PI.powi(2) * e / (12.0 * (1.0 - MU * MU)) * (t / w).powi(2)
}

/// B.2.1(a): (λ, ρ, be) for flat width w at stress f.
pub fn reduce(w: f64, t: f64, k: f64, f: f64, e: f64) -> (f64, f64, f64) {
    if !(w > 0.0) || !(f > 0.0) {
        return (0.0, 1.0, w.max(0.0));
    }
    let lambda = (f / plate_fcr(k, e, t, w)).sqrt();
    let rho = if lambda <= 0.673 { 1.0 } else { ((1.0 - 0.22 / lambda) / lambda).min(1.0) };
    (lambda, rho, rho * w)
}

fn uniform_stiffened(part: Part, w: f64, t: f64, f: f64, e: f64) -> ElementResult {
    let k = 4.0;
    let (lambda, rho, be) = reduce(w, t, k, f, e);
    let pieces = if be >= w { vec![(0.0, w)] } else { vec![(0.0, be / 2.0), (w - be / 2.0, w)] };
    ElementResult { rule: Rule::StiffenedUniform, k, lambda, rho, be, f, pieces, ..ElementResult::full(part, w, f) }
}

fn uniform_unstiffened(part: Part, w: f64, t: f64, f: f64, e: f64, rule: Rule) -> ElementResult {
    let k = 0.43;
    let (lambda, rho, be) = reduce(w, t, k, f, e);
    ElementResult { rule, k, lambda, rho, be, f, pieces: vec![(0.0, be.min(w))], ..ElementResult::full(part, w, f) }
}

/// B3.2(a) of S100-07 and later: `sup` at the supported edge, where the effective width is
/// measured from, and `free` at the other.
fn gradient_unstiffened(rule: LipRule, part: Part, w: f64, t: f64, sup: f64, free: f64, e: f64) -> ElementResult {
    if sup <= 0.0 && free <= 0.0 {
        return ElementResult::full(part, w, sup.max(free));
    }
    if rule == LipRule::CompressedWidth && (sup <= 0.0 || free <= 0.0) {
        return reversed_unstiffened(part, w, t, sup, free, e);
    }
    let f1 = sup.max(free);
    let psi = if sup >= free { (free / sup).abs() } else { (sup / free).abs() };
    let slenderness = |k: f64| (f1 / plate_fcr(k, e, t, w)).sqrt();
    let (k, lambda, rho) = if sup > 0.0 && free > 0.0 {
        let k = if sup >= free { 0.578 / (psi + 0.34) } else { 0.57 - 0.21 * psi + 0.07 * psi * psi };
        let (lambda, rho, _) = reduce(w, t, k, f1, e);
        (k, lambda, rho)
    } else if free > 0.0 {
        let k = 0.57 + 0.21 * psi + 0.07 * psi * psi;
        let (lambda, m) = (slenderness(k), 1.0 + psi);
        (k, lambda, if lambda <= 0.673 * m { 1.0 } else { (m * (1.0 - 0.22 * m / lambda) / lambda).min(1.0) })
    } else {
        let k = 1.70 + 5.0 * psi + 17.1 * psi * psi;
        let lambda = slenderness(k);
        (k, lambda, if psi >= 1.0 || lambda <= 0.673 { 1.0 } else { ((1.0 - psi) * (1.0 - 0.22 / lambda) / lambda + psi).min(1.0) })
    };
    let be = rho * w;
    ElementResult { rule: Rule::UnstiffenedGradient, k, lambda, rho, be, f: f1, psi: Some(psi), pieces: vec![(0.0, be)], ..ElementResult::full(part, w, f1) }
}

/// Tabela 6 of NBR 14762 with the stress changing sign: the tensioned part is whole.
fn reversed_unstiffened(part: Part, w: f64, t: f64, sup: f64, free: f64, e: f64) -> ElementResult {
    let (f1, f2) = (sup.max(free), sup.min(free));
    let psi = (f2 / f1).abs();
    let p = psi.min(1.0);
    let k = if free > 0.0 { 0.57 + 0.21 * p + 0.07 * p * p } else { 1.70 + 5.0 * p + 17.1 * p * p };
    let (lambda, reduction, _) = reduce(w, t, k, f1, e);
    let bc = w / (1.0 + psi);
    let lost = bc * (1.0 - reduction);
    let pieces = if lost <= 0.0 {
        vec![(0.0, w)]
    } else if free > 0.0 {
        vec![(0.0, w - lost)]
    } else {
        vec![(0.0, bc - lost), (bc, w)]
    };
    ElementResult { rule: Rule::UnstiffenedGradient, k, lambda, rho: 1.0 - lost / w, be: w - lost, f: f1, psi: Some(psi), pieces, ..ElementResult::full(part, w, f1) }
}

/// B.2.3(a): f1 at the `from` end, f2 at the `to` end (f1 ≥ f2 when both compress), with h0 and
/// b0 the out-to-out dimensions of Fig. B.2-3. `hc`: compressed length from the `from` end.
fn gradient_stiffened(rule: LipRule, part: Part, w: f64, t: f64, f1: f64, f2: f64, h0: f64, b0: f64, e: f64) -> ElementResult {
    if f1 <= 0.0 && f2 <= 0.0 {
        return ElementResult::full(part, w, f1.max(f2));
    }
    let (f1, f2, flipped) = if f1 >= f2 { (f1, f2, false) } else { (f2, f1, true) };
    let psi = (f2 / f1).abs();
    let (k, be1, be2, hc, bee, lambda, rho);
    if f2 < 0.0 {
        k = 4.0 + 2.0 * (1.0 + psi).powi(3) + 2.0 * (1.0 + psi);
        let r = reduce(w, t, k, f1, e);
        lambda = r.0;
        rho = r.1;
        bee = r.2;
        hc = w * f1 / (f1 - f2);
        be1 = bee / (3.0 + psi);
        be2 = if h0 / b0 <= 4.0 || rule == LipRule::CompressedWidth { if psi > 0.236 { bee / 2.0 } else { bee - be1 } } else { bee / (1.0 + psi) - be1 };
    } else {
        k = 4.0 + 2.0 * (1.0 - psi).powi(3) + 2.0 * (1.0 - psi);
        let r = reduce(w, t, k, f1, e);
        lambda = r.0;
        rho = r.1;
        bee = r.2;
        hc = w;
        be1 = bee / (3.0 - psi);
        be2 = bee - be1;
    }
    let mut pieces = if be1 + be2 >= hc { vec![(0.0, w)] } else { vec![(0.0, be1), (hc - be2, w)] };
    if flipped {
        pieces = pieces.into_iter().map(|(a, b)| (w - b, w - a)).rev().collect();
    }
    ElementResult {
        rule: Rule::StiffenedGradient,
        k,
        lambda,
        rho,
        be: bee,
        f: f1,
        psi: Some(psi),
        be1: Some(be1),
        be2: Some(be2),
        pieces,
        ..ElementResult::full(part, w, f1)
    }
}

/// B.4.2(a): a flange of flat width w stiffened by a simple lip of flat width `dl` and overall
/// depth `dd`, at uniform stress f. Returns the flange and the lip, or None when D/w > 0,8
/// (Table B.4-1 stops there).
fn edge_stiffened(w: f64, dl: f64, dd: f64, t: f64, f: f64, (f3, f_tip): (f64, f64), rule: LipRule, e: f64, flange: Part, lip: Part) -> Option<(ElementResult, ElementResult)> {
    let s = 1.28 * (e / f).sqrt();
    let lip_eff = if rule.gradient() && f3 != f_tip {
        gradient_unstiffened(rule, lip, dl, t, f3, f_tip, e)
    } else if f3 > 0.0 { uniform_unstiffened(lip, dl, t, f3, e, Rule::UnstiffenedGradient) } else { ElementResult::full(lip, dl, f3) };
    let ds_prime = lip_eff.effective_width();
    let is = dl.powi(3) * t / 12.0;
    if w / t <= 0.328 * s {
        let (lambda, rho, be) = reduce(w, t, 4.0, f, e);
        let fl = ElementResult {
            rule: Rule::EdgeStiffened,
            k: 4.0,
            lambda,
            rho,
            be,
            f,
            s: Some(s),
            is: Some(is),
            ia: Some(0.0),
            ri: Some(1.0),
            be1: Some(be / 2.0),
            be2: Some(be / 2.0),
            pieces: if be >= w { vec![(0.0, w)] } else { vec![(0.0, be / 2.0), (w - be / 2.0, w)] },
            ..ElementResult::full(flange, w, f)
        };
        return Some((fl, lip_eff));
    }
    if dd / w > 0.8 {
        return None;
    }
    let wt = w / t;
    let ia = (399.0 * t.powi(4) * (wt / s - 0.328).powi(3)).min(t.powi(4) * (115.0 * wt / s + 5.0));
    let ri = (is / ia).min(1.0);
    let n = (0.582 - wt / (4.0 * s)).max(1.0 / 3.0);
    let k = if dd / w <= 0.25 { 3.57 * ri.powf(n) + 0.43 } else { (4.82 - 5.0 * dd / w) * ri.powf(n) + 0.43 }.min(4.0);
    let (lambda, rho, be) = reduce(w, t, k, f, e);
    let be1 = be / 2.0 * ri;
    let be2 = be - be1;
    let pieces = if be >= w { vec![(0.0, w)] } else { vec![(0.0, be2), (w - be1, w)] };
    let fl = ElementResult {
        rule: Rule::EdgeStiffened,
        k,
        lambda,
        rho,
        be,
        f,
        s: Some(s),
        is: Some(is),
        ia: Some(ia),
        ri: Some(ri),
        n: Some(n),
        be1: Some(be1),
        be2: Some(be2),
        pieces,
        ..ElementResult::full(flange, w, f)
    };
    let ds = ds_prime * ri;
    let lip_red = ElementResult { be: ds, pieces: vec![(0.0, ds.min(dl))], ri: Some(ri), ..lip_eff };
    Some((fl, lip_red))
}

/// Where the compression is, for bending about one axis.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Bending {
    /// About x (perpendicular to the web), top flange compressed.
    Strong,
    /// About y, the web side compressed (lips in tension).
    WeakWebCompressed,
    /// About y, the flange tips and lips compressed.
    WeakTipsCompressed,
}

/// How the stress is set on the effective section.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Level {
    /// C.3.1.1 Procedure I: the first extreme fibre to reach Fy, compression or tension
    /// (B.2.1(a)(1)).
    FirstYield(f64),
    /// C.3.1.2.1: the extreme compression fibre at Fc.
    Compression(f64),
    /// B.2.1(b): service moment, N·mm; the stress follows from the effective section itself.
    Moment(f64),
}

#[derive(Debug, Clone)]
pub struct EffectiveSection {
    pub elements: Vec<ElementResult>,
    pub props: Moments,
    /// Second moment about the bending axis, mm⁴.
    pub i: f64,
    /// Distance from the neutral axis to the extreme compression and tension fibres, mm.
    pub y_c: f64,
    pub y_t: f64,
    /// Extreme compression and tension fibre stresses of the final state, MPa.
    pub f_c: f64,
    pub f_t: f64,
    /// Effective modulus to the fibre that sets the level (Se, Sc), mm³.
    pub s: f64,
    pub iterations: usize,
    pub converged: bool,
    /// Every compressed plane element is fully effective.
    pub fully_effective: bool,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum EffectiveError {
    /// A lip deeper than 0,8 of the flange it stiffens (B.4.2, Table B.4-1).
    LipOutsideTable,
    /// Z sections in weak-axis bending: principal axes, not covered here.
    ZedWeakAxis,
    /// The neutral axis of the effective section did not settle.
    NotConverged,
}

fn slice(f: &Flat, pieces: &[(f64, f64)]) -> Vec<Seg> {
    pieces.iter().filter(|(a, b)| b > a).map(|&(a, b)| Seg { a: f.at(a), b: f.at(b) }).collect()
}

fn assemble(outline: &Outline, elements: &[ElementResult]) -> Moments {
    let mut segs: Vec<Seg> = outline.corners.clone();
    for (f, el) in outline.flats.iter().zip(elements) {
        segs.extend(slice(f, &el.pieces));
    }
    moments(&segs, outline.t)
}

fn flat(outline: &Outline, part: Part) -> Option<&Flat> {
    outline.flats.iter().find(|f| f.part == part)
}

/// The coordinate across the bending axis, growing towards the compressed side.
fn coordinate(b: Bending) -> fn(super::section::Pt) -> f64 {
    match b {
        Bending::Strong => |p| p.y,
        Bending::WeakWebCompressed => |p| -p.x,
        Bending::WeakTipsCompressed => |p| p.x,
    }
}

/// The extreme fibres in that coordinate: faces of the flanges, of the web, of the lips or the
/// plate ends of an unlipped flange.
fn extremes(g: &CfGeometry, b: Bending) -> (f64, f64) {
    match b {
        Bending::Strong => (-g.h / 2.0, g.h / 2.0),
        Bending::WeakWebCompressed => (-g.b, 0.0),
        Bending::WeakTipsCompressed => (0.0, g.b),
    }
}

type GeometryKey = (u8, [u64; 5], u64);

fn geometry_key(g: &CfGeometry, e: f64) -> GeometryKey {
    let shape = match g.shape {
        CfShape::C => 0,
        CfShape::Z => 1,
    };
    (shape, [g.h, g.b, g.d, g.t, g.r].map(f64::to_bits), e.to_bits())
}

const MEMO_LIMIT: usize = 8192;

thread_local! {
    static BENDING: RefCell<HashMap<(GeometryKey, LipRule, u8, u8, u64), Result<EffectiveSection, EffectiveError>>> = RefCell::new(HashMap::new());
    static COMPRESSION: RefCell<HashMap<(GeometryKey, u64), Result<EffectiveArea, EffectiveError>>> = RefCell::new(HashMap::new());
}

fn remembered<K: std::hash::Hash + Eq, V: Clone>(memo: &RefCell<HashMap<K, V>>, key: K, compute: impl FnOnce() -> V) -> V {
    if let Some(v) = memo.borrow().get(&key) {
        return v.clone();
    }
    let v = compute();
    let mut memo = memo.borrow_mut();
    if memo.len() >= MEMO_LIMIT {
        memo.clear();
    }
    memo.insert(key, v.clone());
    v
}

/// The effective section of `g` (whose outline is `outline`) in `bending` at `level`: a pure
/// function of its arguments, remembered, since a search reads the same sections member after member.
pub fn effective_in_bending(g: &CfGeometry, outline: &Outline, bending: Bending, level: Level, e: f64) -> Result<EffectiveSection, EffectiveError> {
    effective_in_bending_by(LipRule::Uniform, g, outline, bending, level, e)
}

pub fn effective_in_bending_by(rule: LipRule, g: &CfGeometry, outline: &Outline, bending: Bending, level: Level, e: f64) -> Result<EffectiveSection, EffectiveError> {
    let (tag, value) = match level {
        Level::FirstYield(f) => (0u8, f),
        Level::Compression(f) => (1, f),
        Level::Moment(m) => (2, m),
    };
    let side = match bending {
        Bending::Strong => 0u8,
        Bending::WeakWebCompressed => 1,
        Bending::WeakTipsCompressed => 2,
    };
    BENDING.with(|memo| remembered(memo, (geometry_key(g, e), rule, side, tag, value.to_bits()), || effective_in_bending_now(rule, g, outline, bending, level, e)))
}

fn effective_in_bending_now(rule: LipRule, g: &CfGeometry, outline: &Outline, bending: Bending, level: Level, e: f64) -> Result<EffectiveSection, EffectiveError> {
    if g.shape == CfShape::Z && bending != Bending::Strong {
        return Err(EffectiveError::ZedWeakAxis);
    }
    let t = g.t;
    let u = coordinate(bending);
    let gross = moments(&outline.all_segments(), t);
    let (u_bot, u_top) = extremes(g, bending);
    let centroid_u = |m: &Moments| u(super::section::Pt { x: m.xc, y: m.yc });
    let axis_i = |m: &Moments| match bending {
        Bending::Strong => m.ix,
        _ => m.iy,
    };

    let mut na = centroid_u(&gross);
    let mut i_eff = axis_i(&gross);
    let mut elements: Vec<ElementResult> = Vec::new();
    let mut converged = false;
    let mut iterations = 0;
    let (mut fc, mut ft) = (0.0, 0.0);
    let mut last_step = f64::INFINITY;
    for it in 0..200 {
        iterations = it + 1;
        let yc = u_top - na;
        let yt = na - u_bot;
        let (c, tn) = match level {
            Level::FirstYield(fy) => {
                if yc >= yt { (fy, fy * yt / yc) } else { (fy * yc / yt, fy) }
            }
            Level::Compression(f) => (f, f * yt / yc),
            Level::Moment(m) => (m * yc / i_eff, m * yt / i_eff),
        };
        fc = c;
        ft = tn;
        let sigma = |p: super::section::Pt| fc * (u(p) - na) / yc;
        elements = reduce_elements(rule, g, outline, bending, &sigma, fc, e)?;
        let m = assemble(outline, &elements);
        let na_new = centroid_u(&m);
        i_eff = axis_i(&m);
        last_step = (na_new - na).abs();
        if last_step < 1e-10 * g.h.max(g.b) {
            na = na_new;
            converged = true;
            break;
        }
        na = 0.5 * na + 0.5 * na_new;
    }
    if !converged && !(last_step < 1e-6 * g.h.max(g.b)) {
        return Err(EffectiveError::NotConverged);
    }
    let m = assemble(outline, &elements);
    let i = axis_i(&m);
    let yc = u_top - na;
    let yt = na - u_bot;
    let s = match level {
        Level::FirstYield(_) => i / yc.max(yt),
        Level::Compression(_) | Level::Moment(_) => i / yc,
    };
    let fully_effective = elements.iter().all(|el| (el.effective_width() - el.w).abs() < 1e-9 * el.w.max(1.0));
    Ok(EffectiveSection { elements, props: m, i, y_c: yc, y_t: yt, f_c: fc, f_t: ft, s, iterations, converged, fully_effective })
}

fn reduce_elements(
    rule: LipRule,
    g: &CfGeometry,
    outline: &Outline,
    bending: Bending,
    sigma: &dyn Fn(super::section::Pt) -> f64,
    f_extreme: f64,
    e: f64,
) -> Result<Vec<ElementResult>, EffectiveError> {
    if let LipRule::WorkingStress { lip_stiffens, deflection } = rule {
        return Ok(super::is801::reduced_flats(outline, bending, sigma, lip_stiffens, deflection));
    }
    let t = g.t;
    let mut out = Vec::with_capacity(outline.flats.len());
    let lipped = g.lipped();
    let mut pending: Option<ElementResult> = None;
    for f in &outline.flats {
        let w = f.width();
        let (s_from, s_to) = (sigma(f.from), sigma(f.to));
        let el = match (bending, f.part) {
            (Bending::Strong, Part::Web) => gradient_stiffened(rule, Part::Web, w, t, s_from, s_to, g.h, g.b, e),
            (Bending::Strong, Part::TopFlange) if s_from > 0.0 => {
                if lipped {
                    let lip = flat(outline, Part::TopLip).unwrap();
                    let f3 = (sigma(lip.from), sigma(lip.to));
                    let (fl, lp) = edge_stiffened(w, lip.width(), g.d, t, f_extreme, f3, rule, e, Part::TopFlange, Part::TopLip).ok_or(EffectiveError::LipOutsideTable)?;
                    if let Some(prev) = out.iter_mut().find(|x: &&mut ElementResult| x.part == Part::TopLip) {
                        *prev = lp;
                    } else {
                        pending = Some(lp);
                    }
                    fl
                } else {
                    uniform_unstiffened(Part::TopFlange, w, t, f_extreme, e, Rule::UnstiffenedUniform)
                }
            }
            (Bending::Strong, Part::TopLip) => ElementResult::full(Part::TopLip, w, s_from),
            (Bending::Strong, _) => ElementResult::full(f.part, w, s_from.max(s_to)),

            (Bending::WeakWebCompressed, Part::Web) => uniform_stiffened(Part::Web, w, t, f_extreme, e),
            (Bending::WeakWebCompressed, Part::TopFlange | Part::BottomFlange) => {
                if lipped {
                    gradient_stiffened(rule, f.part, w, t, s_from, s_to, g.b, g.h, e)
                } else if rule.gradient() {
                    gradient_unstiffened(rule, f.part, w, t, s_from, s_to, e)
                } else if s_from.max(s_to) > 0.0 {
                    uniform_unstiffened(f.part, w, t, s_from.max(s_to), e, Rule::UnstiffenedGradient)
                } else {
                    ElementResult::full(f.part, w, s_from)
                }
            }
            (Bending::WeakWebCompressed, _) => ElementResult::full(f.part, w, s_from.max(s_to)),

            (Bending::WeakTipsCompressed, Part::TopLip | Part::BottomLip) => {
                uniform_unstiffened(f.part, w, t, s_from.max(s_to), e, Rule::UnstiffenedUniform)
            }
            (Bending::WeakTipsCompressed, Part::TopFlange | Part::BottomFlange) => {
                let f1 = s_to;
                if lipped && lip_adequate(g, w, f1, e) {
                    gradient_stiffened(rule, f.part, w, t, s_from, s_to, g.b, g.h, e)
                } else if rule.gradient() {
                    gradient_unstiffened(rule, f.part, w, t, s_from, s_to, e)
                } else if f1 > 0.0 {
                    let k = 0.43;
                    let (lambda, rho, be) = reduce(w, t, k, f1, e);
                    ElementResult {
                        rule: Rule::UnstiffenedGradient,
                        k,
                        lambda,
                        rho,
                        be,
                        f: f1,
                        pieces: vec![(0.0, be.min(w))],
                        ..ElementResult::full(f.part, w, f1)
                    }
                } else {
                    ElementResult::full(f.part, w, f1)
                }
            }
            (Bending::WeakTipsCompressed, _) => ElementResult::full(f.part, w, s_from.max(s_to)),
        };
        out.push(el);
        if let Some(lp) = pending.take() {
            if let Some(slot) = out.iter_mut().find(|x| x.part == Part::TopLip) {
                *slot = lp;
            }
        }
    }
    Ok(out)
}

/// Whether the lip makes the flange an element supported on both edges when the flange tips
/// compress (weak-axis bending): Is ≥ Ia of B.4.2 at the tip stress. Stabileo's reading; the
/// code writes B.4.2 for uniform compression only.
fn lip_adequate(g: &CfGeometry, w: f64, f: f64, e: f64) -> bool {
    if !(f > 0.0) {
        return true;
    }
    let t = g.t;
    let s = 1.28 * (e / f).sqrt();
    let wt = w / t;
    if wt <= 0.328 * s {
        return true;
    }
    let ia = (399.0 * t.powi(4) * (wt / s - 0.328).powi(3)).min(t.powi(4) * (115.0 * wt / s + 5.0));
    let is = g.flat_lip().powi(3) * t / 12.0;
    is >= ia
}

#[derive(Debug, Clone)]
pub struct EffectiveArea {
    pub elements: Vec<ElementResult>,
    pub ae: f64,
    pub ag: f64,
}

/// Area left by `reduce`, which reads each flat by its part and width.
pub(super) fn effective_area_of(outline: &Outline, reduce: &dyn Fn(Part, f64) -> ElementResult) -> f64 {
    let elements: Vec<ElementResult> = outline.flats.iter().map(|f| reduce(f.part, f.width())).collect();
    assemble(outline, &elements).a
}

/// C.4: every element at the uniform stress f = Fn.
pub fn effective_in_compression(g: &CfGeometry, outline: &Outline, f: f64, e: f64) -> Result<EffectiveArea, EffectiveError> {
    COMPRESSION.with(|memo| remembered(memo, (geometry_key(g, e), f.to_bits()), || effective_in_compression_now(g, outline, f, e)))
}

fn effective_in_compression_now(g: &CfGeometry, outline: &Outline, f: f64, e: f64) -> Result<EffectiveArea, EffectiveError> {
    let t = g.t;
    let mut els: Vec<ElementResult> = Vec::new();
    for fl in &outline.flats {
        let w = fl.width();
        let el = match fl.part {
            Part::Web => uniform_stiffened(Part::Web, w, t, f, e),
            Part::TopFlange | Part::BottomFlange if g.lipped() => {
                let (fp, lp) = edge_stiffened(w, g.flat_lip(), g.d, t, f, (f, f), LipRule::Uniform, e, fl.part, if fl.part == Part::TopFlange { Part::TopLip } else { Part::BottomLip })
                    .ok_or(EffectiveError::LipOutsideTable)?;
                let lp = ElementResult { rule: Rule::UnstiffenedUniform, ..lp };
                if let Some(slot) = els.iter_mut().find(|x| x.part == lp.part) {
                    *slot = lp;
                } else {
                    els.push(lp);
                }
                fp
            }
            Part::TopFlange | Part::BottomFlange => uniform_unstiffened(fl.part, w, t, f, e, Rule::UnstiffenedUniform),
            Part::TopLip | Part::BottomLip => {
                if els.iter().any(|x| x.part == fl.part) {
                    continue;
                }
                ElementResult::full(fl.part, w, f)
            }
        };
        if let Some(slot) = els.iter_mut().find(|x| x.part == el.part) {
            *slot = el;
        } else {
            els.push(el);
        }
    }
    let order = |p: Part| outline.flats.iter().position(|f| f.part == p).unwrap_or(usize::MAX);
    els.sort_by_key(|el| order(el.part));
    let m = assemble(outline, &els);
    let ag = moments(&outline.all_segments(), t).a;
    Ok(EffectiveArea { elements: els, ae: m.a, ag })
}
