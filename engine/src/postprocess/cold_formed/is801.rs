//! IS 801:1975 member checks for cold-formed C and Z sections, by working stresses: service
//! forces against 0,60 Fy and its reductions, on the effective widths of 5.2.1.
//!
//! The code's constants are in kgf/cm²; stresses enter and leave this module in MPa. The one-third
//! increase of 6.1.2 is the caller's, as 0,75 of the forces of a combination with wind or
//! earthquake, which is also how 5.2.1.1 states it for the effective width.
//!
//! Conventions of axes, signs and units as in `cirsoc303.rs`.

use super::cirsoc303::{effective_error, msg, n, not_evaluated, outcome, s, Bearing, BearingPosition, Cirsoc303CheckInput, Cirsoc303CheckResult, Cirsoc303Demand, FlangeRestraint, NamedCheck, P};
use super::effective::{effective_area_of, effective_in_bending_by, Bending, EffectiveSection, ElementResult, Level, LipRule, Rule};
use super::section::{CfGeometry, CfShape, GrossProps, Outline, Part};
use crate::postprocess::cirsoc301_check::{CheckOutcome, Msg};

/// kgf/cm² in MPa.
const KGF: f64 = 0.0980665;
/// E and G of the code, kgf/cm² (6.3, 6.6.1.2).
const E_K: f64 = 2_074_000.0;
const G_K: f64 = 795_000.0;
const PI2: f64 = std::f64::consts::PI * std::f64::consts::PI;
const TINY: f64 = 1e-6;
const AXIAL_LOADED: f64 = 1e-3;
/// Least thickness, mm, for 6.6.1.1(b).
const THICK: f64 = 2.29;

fn own(key: &str, params: &[(&str, P)]) -> Msg {
    Msg { key: format!("is801.{key}"), ..msg(key, params) }
}

fn on_clause(key: &str, clause: &str) -> Msg {
    Msg { key: format!("s100.{key}"), ..msg(key, &[("cl", s(clause))]) }
}

/// Effective width over thickness of a stiffened element at `f` MPa (5.2.1.1).
pub fn stiffened_width(wt: f64, f: f64, deflection: bool) -> f64 {
    if !(f > 0.0) {
        return wt;
    }
    let root = (f / KGF).sqrt();
    let (limit, a, b) = if deflection { (1850.0, 2710.0, 600.0) } else { (1435.0, 2120.0, 465.0) };
    if wt <= limit / root {
        return wt;
    }
    (a / root * (1.0 - b / (wt * root))).min(wt)
}

/// Allowable compression on an unstiffened element, MPa (6.2); None beyond w/t = 60.
pub fn unstiffened_stress(wt: f64, fy: f64) -> Option<f64> {
    let y = fy / KGF;
    let root = y.sqrt();
    let k = if wt <= 530.0 / root {
        0.6 * y
    } else if y < 2320.0 && wt <= 25.0 {
        0.6 * y - (wt - 530.0 / root) * (0.6 * y - 900.0) / (25.0 * (1.0 - 21.2 / root))
    } else if wt <= 25.0 && wt <= 1210.0 / root {
        y * (0.767 - 3.15e-4 * wt * root)
    } else if wt <= 25.0 {
        562_000.0 / (wt * wt)
    } else if wt <= 60.0 {
        1390.0 - 20.0 * wt
    } else {
        return None;
    };
    Some(k * KGF)
}

/// Overall depth of the simple lip that stiffens a flange of flat ratio `wt`, over t (5.2.2.1).
pub fn least_lip(wt: f64, fy: f64) -> f64 {
    let under = wt * wt - 281_200.0 / (fy / KGF);
    if under > 0.0 { (2.8 * under.powf(1.0 / 6.0)).max(4.8) } else { 4.8 }
}

pub fn lip_stiffens(g: &CfGeometry, fy: f64) -> bool {
    g.lipped() && g.d / g.t >= least_lip(g.flat_flange() / g.t, fy)
}

/// Allowable average shear stress of a web, MPa (6.4.1), and without the 0,40 Fy cap (6.4.3).
pub fn shear_stress(ht: f64, fy: f64) -> (f64, f64) {
    let y = fy / KGF;
    let f = if ht <= 4590.0 / y.sqrt() { 1275.0 * y.sqrt() / ht } else { 5_850_000.0 / (ht * ht) };
    (f.min(0.4 * y) * KGF, f * KGF)
}

/// Allowable reaction or concentrated load on one web, kN (6.5(a)); lengths mm.
pub fn crippling_load(g: &CfGeometry, fy: f64, bearing_mm: f64, interior: bool) -> f64 {
    let t = g.t;
    let h = g.h - 2.0 * t;
    let (ht, nt, rt, y) = (h / t, bearing_mm.min(h) / t, g.r / t, fy / KGF / 2320.0);
    let (base, bend, strength) = if interior {
        (305.0 + 2.30 * nt - 0.009 * nt * ht - 0.5 * ht, 1.06 - 0.06 * rt, 1.22 - 0.22 * y)
    } else {
        (98.0 + 4.20 * nt - 0.022 * nt * ht - 0.011 * ht, 1.15 - 0.15 * rt, 1.33 - 0.33 * y)
    };
    let radius = if rt <= 1.0 { 1.0 } else { bend };
    let kgf = 70.0 * (t / 10.0).powi(2) * base * strength * y * radius;
    kgf * 9.80665e-3
}

/// Allowable average stress of a column for flexural buckling, MPa (6.6.1.1).
pub fn column_stress(klr: f64, q: f64, t: f64, fy: f64) -> f64 {
    let y = fy / KGF;
    let cc = (2.0 * PI2 * E_K / y).sqrt();
    let k = if q >= 1.0 - 1e-9 && t >= THICK && klr < cc {
        let u = klr / cc;
        (1.0 - u * u / 2.0) * y / (5.0 / 3.0 + 3.0 / 8.0 * u - u.powi(3) / 8.0)
    } else if klr < cc / q.sqrt() {
        12.0 / 23.0 * q * y - 3.0 * (q * y).powi(2) / (23.0 * PI2 * E_K) * klr * klr
    } else {
        12.0 * PI2 * E_K / (23.0 * klr * klr)
    };
    k * KGF
}

/// Allowable stress for torsional-flexural buckling at the elastic stress `fe`, MPa (6.6.1.2, and
/// 6.6.1.3 with Q·Fy for Fy).
pub fn torsional_stress(fe: f64, q_fy: f64) -> f64 {
    if fe > 0.5 * q_fy { 0.522 * q_fy - q_fy * q_fy / (7.67 * fe) } else { 0.522 * fe }
}

/// Allowable compression of an unbraced beam, MPa (6.3); `ratio` = L²·Sxc/(d·Iyc).
pub fn lateral_stress(ratio: f64, cb: f64, zed: bool, fy: f64) -> f64 {
    let y = fy / KGF;
    let half = if zed { 0.5 } else { 1.0 };
    let base = PI2 * E_K * cb * half;
    let k = if ratio <= 0.36 * base / y {
        0.6 * y
    } else if ratio < 1.8 * base / y {
        2.0 / 3.0 * y - y * y / (5.4 * base) * ratio
    } else {
        0.6 * base / ratio
    };
    k * KGF
}

/// The flats of a section in bending as 5.2.1.1 leaves them, each at its largest compression.
pub(super) fn reduced_flats(outline: &Outline, bending: Bending, stress: &dyn Fn(super::section::Pt) -> f64, lip_stiffens: bool, deflection: bool) -> Vec<ElementResult> {
    let t = outline.t;
    outline
        .flats
        .iter()
        .map(|f| {
            let w = f.width();
            let at = stress(f.from).max(stress(f.to));
            let stiffened = match f.part {
                Part::Web => bending != Bending::Strong,
                Part::TopFlange | Part::BottomFlange => lip_stiffens,
                Part::TopLip | Part::BottomLip => false,
            };
            reduced(f.part, w, t, at, stiffened, deflection)
        })
        .collect()
}

pub(super) fn reduced(part: Part, w: f64, t: f64, f: f64, stiffened: bool, deflection: bool) -> ElementResult {
    let full = ElementResult::full(part, w, f);
    if !stiffened || !(f > 0.0) {
        return full;
    }
    let be = stiffened_width(w / t, f, deflection) * t;
    ElementResult { rule: Rule::StiffenedUniform, be, rho: be / w, pieces: vec![(0.0, be / 2.0), (w - be / 2.0, w)], ..full }
}

struct Ctx<'a> {
    input: &'a Cirsoc303CheckInput,
    g: CfGeometry,
    outline: Outline,
    gross: GrossProps,
    stiffened_flange: bool,
    fy: f64,
}

/// Allowable moments, kN·m: the member's, and with lateral buckling left out (Fb1 of 6.7).
struct Moment {
    member: f64,
    section: f64,
    clause: &'static str,
}

impl Ctx<'_> {
    fn basic(&self) -> f64 {
        0.6 * self.fy
    }
    /// h of 3.4 and 6.4: the clear distance between the flanges.
    fn web(&self) -> f64 {
        self.g.h - 2.0 * self.g.t
    }
    fn rule(&self) -> LipRule {
        LipRule::WorkingStress { lip_stiffens: self.stiffened_flange, deflection: false }
    }
    fn lengths(&self) -> (f64, f64, f64) {
        let m = &self.input.member;
        let ky = m.ky_ly.unwrap_or(m.length);
        (m.kx_lx.unwrap_or(m.length), ky, m.kt_lt.unwrap_or(ky))
    }

    /// Largest flat ratio among the unstiffened elements that compress.
    fn unstiffened_ratio(&self, bending: Option<Bending>) -> Option<f64> {
        let g = &self.g;
        let lips = g.lipped() && bending != Some(Bending::WeakWebCompressed);
        let lip = lips.then(|| g.flat_lip() / g.t);
        let flange = (!self.stiffened_flange).then(|| g.flat_flange() / g.t);
        [lip, flange].into_iter().flatten().reduce(f64::max)
    }

    /// F, or Fc of 6.2 when an unstiffened element compresses.
    fn local_stress(&self, bending: Option<Bending>, st: &mut Vec<Msg>) -> Result<f64, Msg> {
        let Some(wt) = self.unstiffened_ratio(bending) else { return Ok(self.basic()) };
        let fc = unstiffened_stress(wt, self.fy).ok_or_else(|| own("refuse.flatWidth", &[("wt", n(wt, 1))]))?;
        st.push(own("fc", &[("wt", n(wt, 2)), ("Fc", n(fc, 2))]));
        Ok(fc)
    }

    fn bending_at(&self, bending: Bending, f: f64) -> Result<EffectiveSection, Msg> {
        effective_in_bending_by(self.rule(), &self.g, &self.outline, bending, Level::Compression(f), self.input.member.e).map_err(effective_error)
    }

    /// Moment at which the compressed fibre reaches `f` or the tensioned one reaches F, kN·m.
    fn moment_at(&self, bending: Bending, f: f64, st: &mut Vec<Msg>) -> Result<f64, Msg> {
        let sec = self.bending_at(bending, f)?;
        let m = (f * sec.i / sec.y_c).min(self.basic() * sec.i / sec.y_t) * 1e-6;
        for el in sec.elements.iter().filter(|el| el.effective_width() < el.w - 1e-9) {
            st.push(own("width", &[("part", P::M(part(el.part))), ("w", n(el.w, 2)), ("wt", n(el.w / self.g.t, 2)), ("f", n(el.f, 1)), ("b", n(el.effective_width(), 2))]));
        }
        st.push(own("moment", &[("Ie", n(sec.i / 1e4, 2)), ("yc", n(sec.y_c, 2)), ("yt", n(sec.y_t, 2)), ("f", n(f, 2)), ("F", n(self.basic(), 2)), ("Ma", n(m, 3))]));
        Ok(m)
    }

    fn strong(&self, top: bool, cb: f64, st: &mut Vec<Msg>) -> Result<Moment, Msg> {
        let m = &self.input.member;
        let fc = self.local_stress(Some(Bending::Strong), st)?;
        let mut section = self.moment_at(Bending::Strong, fc, st)?;
        let ht = self.web() / self.g.t;
        let fbw = 36_560_000.0 / (ht * ht) * KGF;
        if fbw < self.basic() {
            let sec = self.bending_at(Bending::Strong, fc)?;
            let web = fbw * sec.i / (sec.y_c - self.g.t) * 1e-6;
            st.push(own("webBending", &[("ht", n(ht, 1)), ("Fbw", n(fbw, 2)), ("Ma", n(web, 3))]));
            section = section.min(web);
        }
        let held = if top { &m.top_flange } else { &m.bottom_flange };
        let lb = if top { m.lb_top } else { m.lb_bottom }.unwrap_or(self.lengths().1);
        if matches!(held, FlangeRestraint::Continuous) || lb <= TINY {
            st.push(own("held", &[]));
            return Ok(Moment { member: section, section, clause: "6.1" });
        }
        let ratio = (lb * 1000.0).powi(2) * self.gross.sx / (self.g.h * self.gross.iy / 2.0);
        let fb = lateral_stress(ratio, cb, self.g.shape == CfShape::Z, self.fy);
        st.push(own("lateral", &[("Lb", n(lb, 3)), ("Cb", n(cb, 2)), ("Sxc", n(self.gross.sx / 1000.0, 3)), ("Iyc", n(self.gross.iy / 2e4, 3)), ("ratio", n(ratio, 0)), ("Fb", n(fb, 2))]));
        if fb >= fc {
            return Ok(Moment { member: section, section, clause: "6.1" });
        }
        let member = self.moment_at(Bending::Strong, fb, st)?.min(section);
        Ok(Moment { member, section, clause: "6.3" })
    }

    fn weak(&self, web_side: bool, st: &mut Vec<Msg>) -> Result<f64, Msg> {
        let bending = if web_side { Bending::WeakWebCompressed } else { Bending::WeakTipsCompressed };
        let fc = self.local_stress(Some(bending), st)?;
        self.moment_at(bending, fc, st)
    }

    /// Fa1, Fa and Fa0 of 6.6.1 and 6.7, MPa.
    fn compression(&self, st: &mut Vec<Msg>) -> Result<(f64, f64, f64), Msg> {
        let (g, gross, fy) = (&self.g, &self.gross, self.fy);
        let fc = self.local_stress(None, st)?;
        let (qs, area) = (fc / self.basic(), effective_area_of(&self.outline, &|part, w| {
            let stiffened = part == Part::Web || (self.stiffened_flange && matches!(part, Part::TopFlange | Part::BottomFlange));
            reduced(part, w, g.t, fc, stiffened, false)
        }));
        let qa = area / gross.a;
        let q = (qs * qa).min(1.0);
        st.push(own("q", &[("Qs", n(qs, 3)), ("Aeff", n(area, 1)), ("A", n(gross.a, 1)), ("Qa", n(qa, 3)), ("Q", n(q, 3))]));
        let klr = self.slenderness();
        let fa1 = column_stress(klr, q, g.t, fy);
        st.push(own("column", &[("klr", n(klr, 1)), ("Cc", n((2.0 * PI2 * E_K / (fy / KGF)).sqrt(), 1)), ("Fa", n(fa1, 2))]));
        let (kx, _, kt) = self.lengths();
        let twist = (G_K * KGF * gross.j + PI2 * E_K * KGF * gross.cw / (kt * 1000.0).powi(2)) / (gross.a * gross.ro * gross.ro);
        let fe = if g.shape == CfShape::C {
            let sex = PI2 * E_K * KGF / (kx * 1000.0 / gross.rx).powi(2);
            let beta = 1.0 - (gross.x_o / gross.ro).powi(2);
            ((sex + twist) - ((sex + twist).powi(2) - 4.0 * beta * sex * twist).sqrt()) / (2.0 * beta)
        } else {
            twist
        };
        let fa2 = torsional_stress(fe, q * fy);
        st.push(own("torsional", &[("st", n(twist, 2)), ("fe", n(fe, 2)), ("Fa", n(fa2, 2))]));
        Ok((fa1, fa1.min(fa2), column_stress(0.0, q, g.t, fy)))
    }

    fn slenderness(&self) -> f64 {
        let (kx, ky, _) = self.lengths();
        match self.g.shape {
            CfShape::C => (kx / self.gross.rx).max(ky / self.gross.ry) * 1000.0,
            CfShape::Z => kx.max(ky) * 1000.0 / (self.gross.i_min / self.gross.a).sqrt(),
        }
    }
}

fn part(p: Part) -> Msg {
    let name = match p {
        Part::TopLip => "topLip",
        Part::TopFlange => "topFlange",
        Part::Web => "web",
        Part::BottomFlange => "bottomFlange",
        Part::BottomLip => "bottomLip",
    };
    msg(&format!("part.{name}"), &[])
}

fn flat_widths(c: &Ctx, bent: bool) -> CheckOutcome {
    let t = c.g.t;
    let web_limit = if bent { 150.0 } else { 500.0 };
    let mut worst = c.web() / t / web_limit;
    let mut st = vec![own("limit.web", &[("ht", n(c.web() / t, 1)), ("limit", n(web_limit, 0))])];
    let flange = c.g.flat_flange() / t;
    st.push(own("limit.flange", &[("wt", n(flange, 1))]));
    worst = worst.max(flange / 60.0);
    if c.g.lipped() {
        st.push(own("limit.lip", &[("d", n(c.g.d, 1)), ("least", n(least_lip(flange, c.fy) * t, 1)), ("wt", n(c.g.flat_lip() / t, 1))]));
        worst = worst.max(c.g.flat_lip() / t / 60.0);
        if !c.stiffened_flange {
            st.push(own("limit.lipShort", &[]));
        }
    }
    outcome("5.2.3", worst, 1.0, st, &[])
}

fn crippling(c: &Ctx, b: &Bearing) -> Result<(f64, Vec<Msg>), Msg> {
    let t = c.g.t;
    let ht = c.web() / t;
    if b.two_flange {
        return Err(own("refuse.twoFlange", &[]));
    }
    if ht > 150.0 || c.g.r > 4.0 * t || !(b.n_mm > 0.0) {
        return Err(own("refuse.crippling", &[("ht", n(ht, 1)), ("Rt", n(c.g.r / t, 2)), ("N", n(b.n_mm, 0))]));
    }
    let interior = b.position == BearingPosition::Interior;
    let p = crippling_load(&c.g, c.fy, b.n_mm, interior);
    if !(p > 0.0) {
        return Err(own("refuse.crippling", &[("ht", n(ht, 1)), ("Rt", n(c.g.r / t, 2)), ("N", n(b.n_mm, 0))]));
    }
    let clause = if interior { "6.5(a)(2)" } else { "6.5(a)(1)" };
    Ok((p, vec![own("crippling", &[("clause", s(clause)), ("ht", n(ht, 1)), ("N", n(b.n_mm, 0)), ("Rt", n(c.g.r / t, 2)), ("P", n(p, 3))])]))
}

pub(super) fn check(input: &Cirsoc303CheckInput) -> Cirsoc303CheckResult {
    let m = &input.member;
    let refused = |why: Msg| Cirsoc303CheckResult {
        element_id: m.element_id,
        checks: Vec::new(),
        unity_ratio: f64::INFINITY,
        governing_check: "geometry".into(),
        pass: false,
        unevaluated: vec!["geometry".into()],
        notes: vec![own("note.code", &[])],
        refused: Some(why),
    };
    let g = m.geometry;
    let outline = match g.outline() {
        Ok(o) => o,
        Err(e) => return refused(msg("refuse.geometry", &[("why", s(format!("{e:?}")))])),
    };
    if !(m.fy > 0.0) || !(m.length > 0.0) {
        return refused(msg("refuse.material", &[]));
    }
    let d = &input.demands;
    if d.is_empty() || d.iter().any(|x| ![x.n, x.mx, x.my, x.vx, x.vy].iter().all(|v| v.is_finite())) {
        return refused(msg("refuse.noDemands", &[]));
    }
    let gross = outline.gross(&g);
    let c = Ctx { input, g, outline, gross, stiffened_flange: lip_stiffens(&g, m.fy), fy: m.fy };
    let mut notes = vec![own("note.code", &[]), own("note.transient", &[]), own("note.bracing", &[])];
    let mut checks: Vec<NamedCheck> = Vec::new();
    let mut push = |id: String, o: CheckOutcome| checks.push(NamedCheck { id, outcome: o });
    let largest = |f: &dyn Fn(&Cirsoc303Demand) -> f64| d.iter().map(f).fold(0.0f64, f64::max);
    let (compressed, tensioned) = (largest(&|x| x.n), largest(&|x| -x.n));
    let bent_strong = largest(&|x| x.mx.abs());
    let bent_weak = largest(&|x| x.my.abs());
    let (vx, vy) = (largest(&|x| x.vx.abs()), largest(&|x| x.vy.abs()));

    push("elements".into(), flat_widths(&c, bent_strong > TINY));

    let mut pull = f64::NAN;
    if tensioned > AXIAL_LOADED {
        let an = m.an_cm2.map_or(c.gross.a, |a| a * 100.0);
        pull = c.basic() * an / 1000.0;
        let st = vec![own("tension", &[("An", n(an, 1)), ("F", n(c.basic(), 2)), ("Ta", n(pull, 3))])];
        push("tension".into(), if m.connections_checked { outcome("6.1", tensioned, pull, st, &[]) } else { not_evaluated("6.1", tensioned, own("refuse.connection", &[]), st) });
    }

    let mut axial: Option<(f64, f64, f64)> = None;
    if compressed > AXIAL_LOADED {
        let mut st = Vec::new();
        match c.compression(&mut st) {
            Ok(v) => {
                axial = Some(v);
                let clause = if v.1 < v.0 { "6.6.1.2" } else { "6.6.1.1" };
                push("compression".into(), outcome(clause, compressed, v.1 * c.gross.a / 1000.0, st, &[]));
            }
            Err(why) => push("compression".into(), not_evaluated("6.6", compressed, why, st)),
        }
        let klr = c.slenderness();
        push("slendernessCompression".into(), outcome("6.6.3", klr, 200.0, vec![own("klr", &[("klr", n(klr, 1))])], &[]));
    }

    let mut strong: [Option<(Moment, f64)>; 2] = [None, None];
    for (i, (top, demand, id, cb)) in [
        (true, largest(&|x| x.mx), "flexureXTop", m.cb_top),
        (false, largest(&|x| -x.mx), "flexureXBottom", m.cb_bottom),
    ]
    .into_iter()
    .enumerate()
    {
        if demand <= TINY {
            continue;
        }
        let mut st = Vec::new();
        let read = c.strong(top, cb.unwrap_or(1.0), &mut st).and_then(|v| c.strong(top, 1.0, &mut Vec::new()).map(|u| (v, u.member)));
        match read {
            Ok((v, uniform)) => {
                push(id.into(), outcome(v.clause, demand, v.member, st, &[("Ma", v.member), ("Ma1", v.section)]));
                strong[i] = Some((v, uniform));
            }
            Err(why) => push(id.into(), not_evaluated("6.3", demand, why, st)),
        }
    }

    let mut weak = [f64::NAN; 2];
    for (i, (web_side, demand, id)) in [(true, largest(&|x| x.my), "flexureYWeb"), (false, largest(&|x| -x.my), "flexureYTips")].into_iter().enumerate() {
        if demand <= TINY {
            continue;
        }
        let mut st = Vec::new();
        match c.weak(web_side, &mut st) {
            Ok(cap) => {
                weak[i] = cap;
                push(id.into(), outcome("6.1", demand, cap, st, &[]));
            }
            Err(why) => push(id.into(), not_evaluated("6.1", demand, why, st)),
        }
    }

    if g.shape == CfShape::C && bent_strong > TINY {
        match m.torsion_restrained {
            Some(true) => notes.push(on_clause("note.torsionRestrained", "8.2")),
            _ => push("torsion".into(), not_evaluated("8.2", 1.0, msg("refuse.torsion", &[]), vec![own("twist", &[])])),
        }
    }

    let ht = c.web() / g.t;
    let (fv, fv_free) = shear_stress(ht, c.fy);
    let web_area = c.web() * g.t;
    if vx > TINY {
        let cap = fv * web_area / 1000.0;
        push("shearWeb".into(), outcome("6.4.1", vx, cap, vec![own("shear", &[("ht", n(ht, 1)), ("Fv", n(fv, 2)), ("Aw", n(web_area, 1)), ("Va", n(cap, 3))])], &[]));
    }
    if vy > TINY {
        let flat = g.flat_flange();
        let (f, _) = shear_stress(flat / g.t, c.fy);
        let area = 2.0 * flat * g.t;
        let cap = f * area / 1000.0;
        push("shearFlanges".into(), outcome("6.4.1", vy, cap, vec![own("shear", &[("ht", n(flat / g.t, 1)), ("Fv", n(f, 2)), ("Aw", n(area, 1)), ("Va", n(cap, 3))])], &[]));
    }

    let side = |x: f64| usize::from(x < 0.0);
    if vx > TINY && bent_strong > TINY {
        let fbw = 36_560_000.0 / (ht * ht) * KGF;
        let edge = (g.h / 2.0 - g.t) / c.gross.ix;
        let (worst, at) = governing(d, |x| (x.mx.abs() * 1e6 * edge / fbw).hypot(x.vx.abs() * 1000.0 / (web_area * fv_free)));
        push("flexureShear".into(), outcome("6.4.3", worst, 1.0, vec![own("webCombined", &[("value", n(worst, 3)), ("at", s(at))])], &[]));
    }

    for (i, b) in m.bearings.iter().enumerate() {
        let id = format!("webCrippling{}", i + 1);
        match crippling(&c, b) {
            Ok((p, st)) => push(id, outcome("6.5", b.pu.abs(), p, st, &[])),
            Err(why) => push(id, not_evaluated("6.5", b.pu.abs(), why, Vec::new())),
        }
    }

    let part_of = |v: f64, cap: f64| if v.abs() <= TINY { 0.0 } else { v.abs() / cap };
    let strong_of = |x: &Cirsoc303Demand, pick: &dyn Fn(&(Moment, f64)) -> f64| part_of(x.mx, strong[side(x.mx)].as_ref().map_or(f64::NAN, pick));
    let weak_of = |x: &Cirsoc303Demand| part_of(x.my, weak[side(x.my)]);
    let bent = bent_strong > TINY || bent_weak > TINY;
    if bent && (compressed > AXIAL_LOADED || tensioned > AXIAL_LOADED) {
        let a = c.gross.a;
        let (kx, ky, _) = c.lengths();
        let euler = |kl: f64, r: f64| 12.0 * PI2 * E_K * KGF / (23.0 * (kl * 1000.0 / r).powi(2));
        let value = |x: &Cirsoc303Demand| {
            if x.n > AXIAL_LOADED {
                let Some((_, fa_allowed, fa0)) = axial else { return f64::NAN };
                let fa = x.n * 1000.0 / a;
                let linear = fa / fa_allowed + strong_of(x, &|v| v.1) + weak_of(x);
                let (ex, ey) = (1.0 - fa / euler(kx, c.gross.rx), 1.0 - fa / euler(ky, c.gross.ry));
                if fa / fa_allowed <= 0.15 || ex <= 0.0 || ey <= 0.0 {
                    return linear;
                }
                let amplified = fa / fa_allowed + strong_of(x, &|v| v.1) / ex + weak_of(x) / ey;
                amplified.max(fa / fa0 + strong_of(x, &|v| v.0.section) + weak_of(x))
            } else {
                let axial = if -x.n <= AXIAL_LOADED { 0.0 } else { -x.n / pull };
                axial + strong_of(x, &|v| v.0.member) + weak_of(x)
            }
        };
        let (worst, at) = governing(d, value);
        let st = vec![own("combined", &[("value", n(worst, 3)), ("at", s(at))])];
        let in_plane_of_symmetry = g.shape == CfShape::C && d.iter().any(|x| x.n > AXIAL_LOADED && x.my.abs() > TINY);
        let clause = if compressed > AXIAL_LOADED { "6.7.1" } else { "6.1" };
        push("interaction".into(), if in_plane_of_symmetry {
            not_evaluated("6.7.2", 1.0, own("refuse.symmetryPlane", &[]), st)
        } else if worst.is_finite() {
            outcome(clause, worst, 1.0, st, &[])
        } else {
            not_evaluated(clause, 1.0, msg("refuse.interactionParts", &[]), st)
        });
    } else if bent_strong > TINY && bent_weak > TINY {
        let (worst, at) = governing(d, |x| strong_of(x, &|v| v.0.member) + weak_of(x));
        let st = vec![own("combined", &[("value", n(worst, 3)), ("at", s(at))])];
        push("biaxial".into(), if worst.is_finite() { outcome("6.7.1", worst, 1.0, st, &[]) } else { not_evaluated("6.7.1", 1.0, msg("refuse.interactionParts", &[]), st) });
    }

    let unevaluated: Vec<String> = checks.iter().filter(|c| c.outcome.not_evaluated.is_some() && c.outcome.ratio.is_infinite()).map(|c| c.id.clone()).collect();
    let (unity_ratio, governing_check) = checks.iter().fold((0.0f64, String::new()), |(r, id), c| if c.outcome.ratio > r { (c.outcome.ratio, c.id.clone()) } else { (r, id) });
    let pass = unevaluated.is_empty() && checks.iter().all(|c| c.outcome.pass);
    Cirsoc303CheckResult { element_id: m.element_id, checks, unity_ratio, governing_check, pass, unevaluated, notes, refused: None }
}

fn governing(d: &[Cirsoc303Demand], value: impl Fn(&Cirsoc303Demand) -> f64) -> (f64, String) {
    let mut worst = (0.0f64, String::new());
    for x in d {
        let v = value(x);
        if v.is_nan() || v > worst.0 {
            worst = (v, x.label.clone().unwrap_or_default());
        }
        if v.is_nan() {
            break;
        }
    }
    worst
}
