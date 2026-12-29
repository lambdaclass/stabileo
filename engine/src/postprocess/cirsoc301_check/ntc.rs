//! Mexico City's NTC-Acero 2023 where it does not read as AISC 360: the χ curve and its exponent n
//! (6.3), effective widths (2.2.5), flexure of I, channel and box sections (7.3 to 7.7), web shear
//! on the clear height (8.2) and combined forces (9.1 to 9.3). The rest runs on the AISC branch.

use super::*;

const FR: f64 = 0.9;
/// 7.13.1.2.3: the largest h/ta of a web without stiffeners.
const WEB_MAX: f64 = 260.0;
/// n of 6.3.1(b), 6.3.2.2 and 6.3.4.
const N_OTHER: f64 = 1.4;

type Flexure<T> = Result<FlexureCap<T>, (Refusal, &'static str)>;

pub(crate) fn applies(m: &Cirsoc301MemberData) -> bool {
    m.spec == Spec::NtcAcero
}

fn text(key: &str, params: &[(&str, P)]) -> Msg {
    Msg { key: format!("steelSheet.ntcAcero.{key}"), ..msg(key, params) }
}

fn line(st: &mut Steps, key: &str, params: &[(&str, P)]) {
    if st.on {
        st.list.push(text(key, params));
    }
}

pub(super) fn refusal(key: &str, params: &[(&str, P)]) -> Refusal {
    text(&format!("refuse.{key}"), params)
}

pub(super) fn slenderness_line(klr: f64, limit: f64) -> Msg {
    text("slenderness", &[("klr", n(klr, 1)), ("limit", n(limit, 0))])
}

fn root(m: &Cirsoc301MemberData) -> f64 {
    (m.e / m.fy).sqrt()
}

/// kc of the notes to tables 2.2.1.2.6.a and b.
fn kc(m: &Cirsoc301MemberData) -> f64 {
    (4.0 / (web_clear_height_mm(m) / (m.tw * 1000.0)).sqrt()).clamp(0.39, 0.76)
}

/// n of table 6.3.1 about the major and the minor axis. What the member does not say takes the lower
/// curve: tubes as cold-formed without heat treatment.
fn exponents(m: &Cirsoc301MemberData, shape: Shape) -> (f64, f64) {
    let grade = [249.0, 345.0, 346.0, 621.0].iter().filter(|limit| m.fy >= **limit).count();
    let heavy = m.tf >= 0.051;
    let table: ([f64; 5], [f64; 5]) = match (shape, built_up(m), heavy) {
        (Shape::I, false, false) => ([1.4, 1.4, 2.0, 2.0, 2.0], [1.4, 1.4, 1.4, 2.0, 2.0]),
        (Shape::I, false, true) => ([1.0, 1.4, 1.4, 1.4, 1.4], [1.0, 1.0, 1.4, 1.4, 1.4]),
        (Shape::I, true, false) => ([1.4, 1.4, 1.4, 2.0, 2.0], [1.4, 1.4, 1.4, 1.4, 2.0]),
        (Shape::I, true, true) => ([1.0, 1.0, 1.4, 1.4, 1.4], [1.0, 1.0, 1.0, 1.4, 1.4]),
        (Shape::Box, _, _) => ([1.4, 1.4, 1.4, 2.0, 2.0], [1.4, 1.4, 1.4, 2.0, 2.0]),
        _ => return (N_OTHER, N_OTHER),
    };
    (table.0[grade], table.1[grade])
}

/// Fn = χ·Fy, χ = [1 + (Fy/Fe)^n]^(−1/n) (6.3.1.a.2).
fn stress<T: Real>(fy: f64, fe: T, exponent: f64) -> T {
    let en: T = lit(exponent);
    ex::<T>(fy) * (ex::<T>(1.0) + q(ex::<T>(fy), fe).powf(en)).powf(-q(ex(1.0), en))
}

fn traced<T: Real>(fy: f64, fe: T, exponent: f64, mode: &str, st: &mut Steps) -> T {
    let v = stress(fy, fe, exponent);
    line(st, "chi", &[("mode", s(mode)), ("Fe", n(fe.mid(), 1)), ("lam", n((fy / fe.mid()).sqrt(), 3)), ("n", n(exponent, 1)), ("chi", n(v.mid() / fy, 3)), ("Fn", n(v.mid(), 1))]);
    v
}

/// Fn of the shapes of 6.3.1(b) and of the buckling modes of 6.3.2, for the angles.
pub(super) fn other_stress<T: Real>(m: &Cirsoc301MemberData, fe: T, mode: &str, st: &mut Steps) -> T {
    traced(m.fy, fe, N_OTHER, mode, st)
}

pub(super) fn compression<T: Real>(m: &Cirsoc301MemberData, shape: Shape, st: &mut Steps) -> Result<CompressionCap<T>, Refusal> {
    let radius = |i: f64| -> T { q(ex::<T>(i), ex(m.a)).sqrt() };
    let (rx, ry) = (radius(m.i_strong), radius(m.i_weak));
    let klrx = q(ex::<T>(m.kx.unwrap_or(1.0)) * ex(m.l), rx);
    let klry = q(ex::<T>(m.ky.unwrap_or(1.0)) * ex(m.l), ry);
    st.push("e.title", &[]);
    st.push("e.slenderness", &[
        ("rx", n(rx.mid() * 1000.0, 1)), ("ry", n(ry.mid() * 1000.0, 1)), ("KLrx", n(klrx.mid(), 1)), ("KLry", n(klry.mid(), 1)),
        ("KLr", n(klrx.max(klry).mid(), 1)), ("axis", s(if klrx.mid() >= klry.mid() { "x" } else { "y" })),
    ]);
    let euler = |klr: T| q(pi2::<T>() * ex(m.e), klr * klr);
    let (fex, fey) = (euler(klrx), euler(klry));
    let (nx, ny) = exponents(m, shape);
    let (fx, fy) = (traced(m.fy, fex, nx, "x", st), traced(m.fy, fey, ny, "y", st));
    let flexural = fx.min(fy);
    let (fcr, clause) = match torsional_buckling::<T>(m, shape, true, st)? {
        Torsional::Fe(fe) => {
            let ft = traced(m.fy, fe, N_OTHER, "z", st);
            (flexural.min(ft), if ft.mid() < flexural.mid() { "E.4" } else { "E.3" })
        }
        _ => (flexural, "E.3"),
    };
    let fe = if fx.mid() <= fy.mid() { fex } else { fey };
    pn_from_fcr(m, shape, m.a, fcr, fe, klrx.max(klry), ex(1.0), clause, st)
}

/// 2.2.5: the area left by Winter's effective widths under f = Fn, of the elements past table 2.2.1.2.6.a.
pub(super) fn effective_area<T: Real>(m: &Cirsoc301MemberData, elements: &[CompressionElement], stress: T, area: f64, st: &mut Steps) -> Result<T, Refusal> {
    let r = root(m);
    let mut lost: T = ex(0.0);
    for elm in elements {
        if !(elm.b > 0.0 && elm.t > 0.0 && elm.count.is_finite() && elm.count >= 0.0) {
            return Err(refuse("elementInvalid", &[("kind", s(elm.kind.clone()))]));
        }
        let (limit, k) = match elm.kind.as_str() {
            "unstiffenedRolled" => (0.56 * r, 0.43),
            "unstiffenedWelded" => (0.64 * kc(m).sqrt() * r, 0.43),
            "angle" => (0.45 * r, 0.43),
            "teeStem" => (0.75 * r, 0.43),
            "stiffened" => (1.49 * r, 4.0),
            "tubeWall" => (1.40 * r, 4.0),
            other => return Err(refuse("elementInvalid", &[("kind", s(other))])),
        };
        let slenderness = elm.b / elm.t;
        if slenderness <= limit {
            continue;
        }
        let lam = lit::<T>(1.052 / f64::sqrt(k) * slenderness) * q(stress, ex(m.e)).sqrt();
        let rho = branch(lam.le(lit(0.673)), || ex(1.0), || q(ex::<T>(1.0) - q(lit::<T>(0.22), lam), lam).min(ex(1.0)));
        lost = lost + ex::<T>(elm.count * elm.b * elm.t) * (ex::<T>(1.0) - rho);
        line(st, "width", &[("bt", n(slenderness, 1)), ("lamR", n(limit, 1)), ("lam", n(lam.mid(), 3)), ("rho", n(rho.mid(), 3)), ("be", n(rho.mid() * elm.b * 1000.0, 1)), ("b", n(elm.b * 1000.0, 1))]);
    }
    let ae = ex::<T>(area) - lost;
    if ex::<T>(0.0).lt(ae) != Tri::True {
        return Err(refuse("qNonPositive", &[("Qa", n(ae.mid() / area, 3)), ("lost", n(lost.mid() * 1e6, 0)), ("A", n(area * 1e6, 0))]));
    }
    Ok(ae)
}

#[derive(Clone, Copy, PartialEq, PartialOrd)]
enum Class {
    Compact,
    Noncompact,
    Slender,
}

struct Plate {
    lam: f64,
    lp: f64,
    lr: f64,
}

impl Plate {
    fn class(&self) -> Class {
        if self.lam <= self.lp { Class::Compact } else if self.lam <= self.lr { Class::Noncompact } else { Class::Slender }
    }
    fn params(&self) -> [(&'static str, P); 3] {
        [("lam", n(self.lam, 2)), ("lamP", n(self.lp, 2)), ("lamR", n(self.lr, 2))]
    }
}

fn flange(m: &Cirsoc301MemberData, channel: bool) -> Plate {
    let lr = if built_up(m) { 0.95 * (kc(m) * m.e / (0.7 * m.fy)).sqrt() } else { root(m) };
    Plate { lam: if channel { m.b / m.tf } else { m.b / (2.0 * m.tf) }, lp: 0.38 * root(m), lr }
}

/// The web of an I or a channel, whose limits fall with the compression that acts with the moment.
fn web(m: &Cirsoc301MemberData) -> Plate {
    let (r, p) = (root(m), m.web_axial.min(1.0));
    let (lp, lr) = if p > 0.0 { (3.75 * (1.0 - 0.6 * p), 5.6 * (1.0 - 0.74 * p)) } else { (3.76, 5.70) };
    Plate { lam: web_clear_height_mm(m) / (m.tw * 1000.0), lp: lp * r, lr: lr * r }
}

/// The class of the section in flexure about its major axis (table 2.2.1.2.6.b), for chapter 9.
fn section_class(m: &Cirsoc301MemberData, shape: Shape) -> Class {
    let r = root(m);
    let worst = |a: Plate, b: Plate| if a.class() >= b.class() { a.class() } else { b.class() };
    match shape {
        Shape::I | Shape::U => worst(flange(m, shape == Shape::U), web(m)),
        Shape::Rhs | Shape::Box => {
            let (tb, th) = if shape == Shape::Rhs { (m.tw, m.tw) } else { (m.tf, m.tw) };
            let (b, h) = if shape == Shape::Rhs { (m.b - 3.0 * tb, m.h - 3.0 * th) } else { (m.b - 2.0 * th, m.h - 2.0 * tb) };
            worst(Plate { lam: b / tb, lp: 1.12 * r, lr: 1.40 * r }, Plate { lam: h / th, lp: 2.42 * r, lr: 5.70 * r })
        }
        Shape::T => worst(Plate { lam: m.b / (2.0 * m.tf), lp: 0.38 * r, lr: r }, Plate { lam: m.h / m.tw, lp: 0.84 * r, lr: 1.52 * r }),
        Shape::Chs => Plate { lam: m.h / m.tw, lp: 0.07 * r * r, lr: 0.31 * r * r }.class(),
        Shape::SingleAngle | Shape::DoubleAngle => m.angle.as_ref().map_or(Class::Slender, |a| Plate { lam: a.leg_long / a.t, lp: 0.54 * r, lr: 0.91 * r }.class()),
        Shape::Solid | Shape::Rod => Class::Compact,
    }
}

/// Cb with the load height the AISC branch reads: a load on the top flange, or not declared, over 1.4.
fn load_cb(m: &Cirsoc301MemberData, st: &mut Steps) -> Result<f64, Refusal> {
    let top = match m.load_position.as_deref() {
        None | Some("topFlange") => true,
        Some("web") => false,
        Some(other) => return Err(refuse("loadPositionUnknown", &[("pos", s(other))])),
    };
    match m.cb {
        Some(c) => st.push("f.cbComputed", &[("Cb", n(c, 3))]),
        None => st.push("f.cbDefault", &[]),
    }
    let cb = m.cb.unwrap_or(1.0) / if top { 1.4 } else { 1.0 };
    st.push(if top { "f.aiscLoadTop" } else { "f.aiscLoadWeb" }, &[("Cb", n(cb, 3))]);
    Ok(cb)
}

/// 7.3.2 and 7.4.3: Mn under the plateau `mr` (Mp or My), and the lengths Lu and Lr in m.
/// `j` in mm⁴ and `ca` in mm⁶.
fn lateral<T: Real>(m: &Cirsoc301MemberData, mr: T, cb: f64, j: f64, ca: f64, st: &mut Steps) -> (T, f64, f64) {
    let pi: T = T::pi();
    let (e, iy): (T, T) = (ex(m.e), ex(m.i_weak * 1e12));
    let uniform = e * iy * ex(m.g.unwrap_or(G_CIRSOC)) * ex(j);
    let warping = pi2::<T>() * e * e * iy * ex(ca);
    let length = |ratio: f64| {
        let k = (ratio * mr.mid() * 1e6 / (cb * std::f64::consts::PI)).powi(2);
        let (a, b) = (uniform.mid(), warping.mid());
        let x = if b > 0.0 { 2.0 * k / (a + (a * a + 4.0 * b * k).sqrt()) } else { k / a };
        1.0 / x.sqrt() / 1000.0
    };
    let (lu, lr) = (length(0.28 / (1.0 - 1.0 / 1.15)), length(2.0 / 3.0));
    if m.lb <= 0.0 {
        return (mr, lu, lr);
    }
    let l: T = ex(m.lb * 1000.0);
    let me = (q(ex::<T>(cb) * pi, l) * (uniform + q(warping, l * l)).sqrt()).dv(lit(1e6));
    let mn = branch(
        q(ex::<T>(2.0) * mr, ex(3.0)).lt(me),
        || (lit::<T>(1.15) * mr * (ex::<T>(1.0) - q(lit::<T>(0.28) * mr, me))).min(mr),
        || me.min(mr),
    );
    line(st, "ltb", &[("Lb", n(m.lb * 1000.0, 0)), ("Lu", n(lu * 1000.0, 0)), ("Lr", n(lr * 1000.0, 0)), ("Me", n(me.mid(), 2)), ("M", n(mr.mid(), 2)), ("Mn", n(mn.mid(), 2))]);
    (mn, lu, lr)
}

/// J and Ca of an I or a channel: the given ones, else those of its plates.
fn torsion(m: &Cirsoc301MemberData, channel: bool) -> (f64, f64) {
    let (b, tf, tw, ho) = (m.b * 1000.0, m.tf * 1000.0, m.tw * 1000.0, (m.h - m.tf) * 1000.0);
    let j = m.j.filter(|j| *j > 0.0).map_or((2.0 * b * tf.powi(3) + ho * tw.powi(3)) / 3.0, |j| j * 1e12);
    let plates = || if channel {
        let c = b - tw / 2.0;
        tf * c.powi(3) * ho * ho / 12.0 * (3.0 * c * tf + 2.0 * ho * tw) / (6.0 * c * tf + ho * tw)
    } else {
        m.i_weak * 1e12 * ho * ho / 4.0
    };
    (j, m.cw.filter(|c| *c > 0.0).map_or_else(plates, |c| c * 1e18))
}

pub(super) fn flexure<T: Real>(m: &Cirsoc301MemberData, strong: bool, st: &mut Steps) -> Option<Flexure<T>> {
    if !applies(m) || !strong {
        return None;
    }
    match shape_of(m.shape.as_deref())? {
        Shape::I => Some(strong_axis(m, false, st)),
        Shape::U => Some(strong_axis(m, true, st)),
        _ => None,
    }
}

fn strong_axis<T: Real>(m: &Cirsoc301MemberData, channel: bool, st: &mut Steps) -> Flexure<T> {
    let (sx, zx) = (sx_of(m) * 1e9, zx_of(m) * 1e9);
    let my = ex::<T>(m.fy) * ex::<T>(sx).dv(lit(1e6));
    let mp = ex::<T>(m.fy) * ex::<T>(zx).dv(lit(1e6));
    st.push("f.moduli", &[("Zx", n(zx, 0)), ("Sx", n(sx, 0))]);
    let (f, w) = (flange(m, channel), web(m));
    line(st, "flange", &f.params());
    line(st, "web", &w.params());
    let compact = f.class() == Class::Compact && w.class() == Class::Compact;
    let slender_web = w.class() == Class::Slender;
    let clause = if compact { "7.3" } else if slender_web { "7.5" } else { "7.4" };
    if channel && !compact {
        return Err((refusal("channel", &[]), clause));
    }
    let hw = web_clear_height_mm(m);
    let unstiffened = WEB_MAX.min(0.48 * m.e / (m.fy * (m.fy + 114.0)).sqrt());
    if slender_web && w.lam > unstiffened {
        return Err((refusal("web", &[("htw", n(w.lam, 1)), ("lim", n(unstiffened, 1))]), clause));
    }
    let cb = load_cb(m, st).map_err(|r| (r, clause))?;
    let (j, ca) = torsion(m, channel);
    let (ltb, lu, lr) = lateral(m, if compact { mp } else { my }, cb, j, ca, st);
    let mut states = vec![LimitState { name: if compact { "plasticLtb" } else { "ltb" }, mn: ltb }];
    if f.class() == Class::Slender {
        states.push(LimitState { name: "flbSlender", mn: (ex::<T>(FR * m.e * kc(m) / (f.lam * f.lam)) * ex::<T>(sx).dv(lit(1e6))).min(my) });
    }
    let (mut mn, name) = govern(&states, st);
    if slender_web {
        let ar = hw * m.tw / (m.b * m.tf * 1000.0);
        let rpg = (1.0 - ar / (1200.0 + 300.0 * ar) * (w.lam - 5.60 * root(m))).min(1.0);
        line(st, "girder", &[("ar", n(ar, 3)), ("htw", n(w.lam, 1)), ("Rpg", n(rpg, 3))]);
        mn = lit::<T>(rpg) * mn;
    }
    st.push("f.governs", &[("clause", s(clause)), ("name", s(name)), ("Mn", n(mn.mid(), 2))]);
    Ok(FlexureCap { phi_mn: lit::<T>(PHI_B) * mn, mp, mn, lp: lu, lr, clause })
}

/// 7.3.2.4: a box of four plates, with Ca = 0.
pub(super) fn box_lateral<T: Real>(m: &Cirsoc301MemberData, mp: T, j: f64, st: &mut Steps) -> (T, f64, f64) {
    lateral(m, mp, m.cb.unwrap_or(1.0), j, 0.0, st)
}

/// 8.2: the web of an I or a channel, on Aa = h·ta.
pub(super) fn shear<T: Real>(m: &Cirsoc301MemberData, shape: Option<Shape>, st: &mut Steps) -> Option<ShearCap<T>> {
    if !applies(m) || !matches!(shape?, Shape::I | Shape::U) {
        return None;
    }
    let (h, tw) = (web_clear_height_mm(m), m.tw * 1000.0);
    let htw = h / tw;
    if htw > WEB_MAX {
        st.push_msg(&refusal("web", &[("htw", n(htw, 1)), ("lim", n(WEB_MAX, 1))]));
        return Some(ShearCap { phi_vn: ex(0.0), cv: ex(0.0), clause: "8.2" });
    }
    let aw = h * tw;
    line(st, "shear", &[("h", n(h, 1)), ("tw", n(tw, 1)), ("Aw", n(aw, 0)), ("htw", n(htw, 1))]);
    let stocky = 2.24 * root(m);
    if shape == Some(Shape::I) && !built_up(m) && htw <= stocky {
        line(st, "rolledWeb", &[("htw", n(htw, 1)), ("lim", n(stocky, 1))]);
        return Some(web_shear(m.fy, aw, ex(1.0), 1.0, "8.2", st));
    }
    let (cv, key) = cv_three::<T>(ex(htw), 5.0, m.e, m.fy);
    st.push(key, &[("htw", n(htw, 1)), ("lim", n(1.10 * (5.0 * m.e / m.fy).sqrt(), 1)), ("Cv", n(cv.mid(), 3))]);
    Some(web_shear(m.fy, aw, cv, PHI_V, "8.2", st))
}

/// What chapter 9 combines: Pu/Rc or Pu/Rt, Pu/(FR·Py), the moments over their strengths and the
/// major one over FR·Mpx, and Vu/VR.
pub(crate) struct Combined<T> {
    pub compression: Tri,
    pub axial: T,
    pub squash: T,
    pub mx: T,
    pub mx_plastic: T,
    pub my: T,
    pub shear: T,
}

/// 9.3.1 is written for beams with a web.
fn has_web(shape: Shape) -> bool {
    matches!(shape, Shape::I | Shape::U | Shape::T | Shape::Rhs | Shape::Box)
}

/// Whether chapter 9 asks for a check: two of the axial force and the moments, or a moment with the shear of its web.
pub(crate) fn combines(m: &Cirsoc301MemberData, two: Tri, mx: Tri, shear: Tri) -> Tri {
    let web = shape_of(m.shape.as_deref()).is_some_and(has_web);
    match (two, if web { mx.and(shear) } else { Tri::False }) {
        (Tri::True, _) | (_, Tri::True) => Tri::True,
        (Tri::False, Tri::False) => Tri::False,
        _ => Tri::Unknown,
    }
}

fn raised<T: Real>(x: T, exponent: T) -> T {
    x.max(ex(1e-300)).powf(exponent)
}

/// 9.1.6.1: the end sections of a member of type 1 or 2.
fn section<T: Real>(m: &Cirsoc301MemberData, shape: Shape, c: &Combined<T>, st: &mut Steps) -> T {
    let sum = c.squash + c.mx_plastic + c.my;
    let boxed = matches!(shape, Shape::Rhs | Shape::Box);
    if !(shape == Shape::I || boxed) {
        line(st, "sectionSum", &[("p", n(c.squash.mid(), 3)), ("mx", n(c.mx_plastic.mid(), 3)), ("my", n(c.my.mid(), 3)), ("value", n(sum.mid(), 3))]);
        return sum;
    }
    let one: T = ex(1.0);
    branch(one.le(c.squash), || sum, || {
        let p = c.squash.max(ex(1e-12));
        let left = one - p;
        let (kx, ky) = ((lit::<T>(1.18) * left).min(one), (lit::<T>(if boxed { 1.18 } else { 1.67 }) * left).min(one));
        let drop = q(p, p.ln());
        let alpha = if boxed { lit::<T>(1.70) - drop } else if m.b / m.h < 0.5 { one } else { lit::<T>(1.60) - q(drop, ex(2.0)) };
        let value = raised(q(c.mx_plastic, kx), alpha) + raised(q(c.my, ky), alpha);
        line(st, "section", &[("p", n(c.squash.mid(), 3)), ("kx", n(kx.mid(), 3)), ("ky", n(ky.mid(), 3)), ("alpha", n(alpha.mid(), 3)), ("mx", n(c.mx_plastic.mid(), 3)), ("my", n(c.my.mid(), 3)), ("value", n(value.mid(), 3))]);
        value
    })
}

/// 9.1.6.2: the whole member of type 1 or 2 under compression. Pu/Pe is the squash ratio times FR·Fy/Fe.
fn whole<T: Real>(m: &Cirsoc301MemberData, shape: Shape, c: &Combined<T>, st: &mut Steps) -> T {
    let one: T = ex(1.0);
    let sum = c.axial + c.mx + c.my;
    branch(one.le(c.axial), || sum, || {
        let slenderness = |k: Option<f64>, i: f64| (k.unwrap_or(1.0) * m.l).powi(2) * m.a / i;
        let (lx, ly) = (slenderness(m.kx, m.i_strong), slenderness(m.ky, m.i_weak));
        let left = |l2: f64| (one - c.axial) * (one - q(c.squash * lit(FR) * ex(m.fy) * ex(l2), pi2::<T>() * ex(m.e)));
        let (fx, fy) = (left(lx), left(ly));
        let ratio = m.b / m.h;
        let beta: T = match shape {
            Shape::I if ratio >= 0.3 => (lit::<T>(0.4 + ratio.min(1.0)) + c.squash).max(one),
            Shape::Rhs | Shape::Box => (lit::<T>(1.3) + q(ex::<T>(1000.0) * c.squash, ex(lx.max(ly)))).max(lit(1.4)),
            _ => one,
        };
        let value = raised(q(c.mx, fx), beta) + raised(q(c.my, fy), beta);
        line(st, "member", &[("ar", n(c.axial.mid(), 3)), ("fx", n(fx.mid(), 3)), ("fy", n(fy.mid(), 3)), ("beta", n(beta.mid(), 3)), ("mx", n(c.mx.mid(), 3)), ("my", n(c.my.mid(), 3)), ("value", n(value.mid(), 3))]);
        value.max(c.axial)
    })
}

/// The largest of the expressions of 9.1, 9.2 and 9.3.1 that apply, with its clause.
pub(crate) fn combined<T: Real>(m: &Cirsoc301MemberData, shape: Shape, c: &Combined<T>, st: &mut Steps) -> (T, &'static str) {
    let sum = c.axial + c.mx + c.my;
    let mut states: Vec<(T, &'static str)> = Vec::new();
    let linear = |st: &mut Steps, clause: &'static str| {
        line(st, "linear", &[("ar", n(c.axial.mid(), 3)), ("mx", n(c.mx.mid(), 3)), ("my", n(c.my.mid(), 3)), ("value", n(sum.mid(), 3)), ("clause", s(clause))]);
        (sum, clause)
    };
    if section_class(m, shape) == Class::Compact {
        states.push((section(m, shape, c, st), "9.1.6.1"));
        if c.compression == Tri::False {
            states.push(linear(st, "9.2.2"));
        } else {
            let value = whole(m, shape, c, st);
            states.push((if c.compression == Tri::True { value } else { value.hull(sum) }, "9.1.6.2"));
        }
    } else {
        states.push(linear(st, if c.compression == Tri::False { "9.2.2" } else { "9.1.6.2" }));
    }
    if has_web(shape) {
        let value = c.mx + c.shear.sq();
        line(st, "momentShear", &[("mx", n(c.mx.mid(), 3)), ("v", n(c.shear.mid(), 3)), ("value", n(value.mid(), 3))]);
        states.push((value, "9.3.1"));
    }
    states[1..].iter().fold(states[0], |a, b| (a.0.max(b.0), if b.0.mid() > a.0.mid() { b.1 } else { a.1 }))
}

/// Chapter 9 for the forces of one section.
pub(super) fn check_combined(m: &Cirsoc301MemberData, nu: f64, mux: f64, muy: f64, vu: f64, trace: bool) -> Option<CheckOutcome> {
    let (has_n, has_x, has_y, has_v) = (nu.abs() > TINY, mux.abs() > TINY, muy.abs() > TINY, vu.abs() > TINY);
    let two = Tri::of_bool((has_n && (has_x || has_y)) || (has_x && has_y));
    if combines(m, two, Tri::of_bool(has_x), Tri::of_bool(has_v)) != Tri::True {
        return None;
    }
    let axial = if nu >= 0.0 { check_compression_t(m, nu, false) } else { check_tension_t(m, nu, false) };
    let (fx, fy, v) = (check_flexure_t(m, mux, true, false), check_flexure_t(m, muy, false, false), check_shear_t(m, vu, false));
    let mut st = Steps::new(trace);
    let refused = [(&axial, nu), (&fx, mux), (&fy, muy)].iter().find_map(|(o, d)| if *d != 0.0 { o.not_evaluated.clone() } else { None });
    if let Some(reason) = refused {
        let mut o = refused_outcome(1.0, 0.0, "9", reason, st.list);
        o.demand = 0.0;
        return Some(o);
    }
    let shape = shape_of(m.shape.as_deref())?;
    let mp = fx.values.get("Mp").and_then(Value::as_f64).unwrap_or(f64::NAN);
    let c = Combined {
        compression: Tri::of_bool(nu >= 0.0),
        axial: ratio_of(nu.abs(), axial.capacity),
        squash: nu.abs() / (FR * m.a * m.fy * 1000.0),
        mx: ratio_of(mux.abs(), fx.capacity),
        mx_plastic: if mux == 0.0 { 0.0 } else { mux.abs() / (FR * mp) },
        my: ratio_of(muy.abs(), fy.capacity),
        shear: v.ratio,
    };
    let (value, clause) = combined(m, shape, &c, &mut st);
    let mut o = outcome(value, 1.0, clause, vals(&[("value", value), ("axialRatio", c.axial)]), st.list);
    o.demand = value;
    Some(o)
}

/// The clause of the NTC for one the shared working writes in CIRSOC's or AISC's numbering.
fn clause_of(c: &str) -> &str {
    match c {
        "D.2" | "D2" | "D.2(a)" | "D2(a)" | "D.2(b)" | "D2(b)" => "5.3",
        "E" | "E.3" | "E3" | "E.5" | "E5" => "6.3.1",
        "E.4" | "E4" => "6.3.2",
        "E.6" | "E6" => "6.4.2",
        "E.7" | "E7" => "6.3.3",
        "E.2" | "E2" => "3.3.2",
        "F" => "7.1",
        "F.6" | "F6" => "7.6",
        "F.7" | "F7" => "7.7",
        "F.8" | "F8" => "7.8",
        "F.9" | "F9" => "7.9",
        "F.10" | "F10" => "7.10",
        "F.11" | "F11" => "7.11",
        "F.12" | "F12" => "7.12",
        "G3" => "8.5",
        "G4" => "8.6",
        "G5" => "8.7",
        "G (approx.)" => "8.1",
        "H.1" => "9.1",
        "H.2" | "H2" => "9.1.6.2",
        other => other,
    }
}

/// The shared working under AISC's keys, the clause of the check under the NTC's.
pub(super) fn to_ntc(o: &mut CheckOutcome) {
    let clause = clause_of(&o.clause).to_string();
    for step in &mut o.steps {
        if step.key == "c301.f.governs" {
            if let Some(Value::String(c)) = step.params.get_mut("clause") {
                *c = clause_of(c).into();
            }
        }
    }
    to_aisc(o);
    o.clause = clause;
}
