//! Peru's E.090:2006 (LRFD) where it does not read as CIRSOC 301-2018: the web limits under axial
//! compression (Tabla 2.5.1), flexure of Appendix 6.1 and Chapter 7, the elastic shear stress of
//! 8.2 and the built-up slenderness of 5.4. Constants as the code prints them, MPa.

use super::*;

const FR_ROLLED: f64 = 70.0;
const FR_WELDED: f64 = 115.0;
/// 6.2.2 and 7.1: the largest h/tw of a web without stiffeners.
const WEB_MAX: f64 = 260.0;

type Flexure<T> = Result<FlexureCap<T>, (Refusal, &'static str)>;

pub(super) fn applies(m: &Cirsoc301MemberData) -> bool {
    m.spec == Spec::E090
}

fn welded(m: &Cirsoc301MemberData) -> bool {
    built_up(m) || shape_of(m.shape.as_deref()) == Some(Shape::Box)
}

/// FL = Fy − Fr (6.1.1.2a).
pub(super) fn fl(m: &Cirsoc301MemberData) -> f64 {
    m.fy - if welded(m) { FR_WELDED } else { FR_ROLLED }
}

/// λp and λr of a web in flexure, or in flexure with the compression `web_axial` (Tabla 2.5.1).
pub(super) fn web_limits(m: &Cirsoc301MemberData) -> (f64, f64) {
    let (p, root) = (m.web_axial, m.fy.sqrt());
    let lp = if p <= 0.125 { 1680.0 * (1.0 - 2.75 * p) } else { (500.0 * (2.33 - p)).max(665.0) };
    let lr = 2550.0 * (1.0 - 0.74 * p);
    (lp.min(lr) / root, lr / root)
}

/// Qs of the Appendix 2.5.3a for a projecting flange, an angle's leg and a tee's stem; None within λr.
pub(super) fn q_flange(lam: f64, fy: f64) -> Option<f64> {
    let x = lam * fy.sqrt();
    (x > 250.0).then(|| if x < 464.0 { 1.415 - 0.00166 * x } else { 138_000.0 / (x * x) })
}

pub(super) fn q_angle(lam: f64, fy: f64) -> Option<f64> {
    let x = lam * fy.sqrt();
    (x > 200.0).then(|| (if x < 407.0 { 1.34 - 0.0017 * x } else { 107_000.0 / (x * x) }).min(1.0))
}

pub(super) fn q_stem(lam: f64, fy: f64) -> Option<f64> {
    let x = lam * fy.sqrt();
    (x > 335.0).then(|| if x < 464.0 { 1.908 - 0.00272 * x } else { 138_000.0 / (x * x) })
}

/// (Kl/r)m of a pair of angles joined by welds or pretensioned bolts (5.4-2).
pub(super) fn welded_pair_slenderness(ang: &AngleData, p: &AngleProps, gap: f64, klr_o: f64, a: f64) -> f64 {
    let long_back = ang.back_to_back.as_deref().unwrap_or("long") == "long";
    let i = if long_back { p.i_par_long } else { p.i_par_short };
    let rib = (i / p.area).sqrt();
    let h = 2.0 * centroid_from_back(ang.leg_long, ang.leg_short, ang.t, long_back) + gap;
    let alpha2 = (h / (2.0 * rib)).powi(2);
    (klr_o * klr_o + 0.82 * alpha2 / (1.0 + alpha2) * (a / rib).powi(2)).sqrt()
}

/// The shapes whose flexure E.090 writes its own way; None leaves the shared one.
pub(super) fn flexure<T: Real>(m: &Cirsoc301MemberData, strong: bool, st: &mut Steps) -> Option<Flexure<T>> {
    if !applies(m) {
        return None;
    }
    match shape_of(m.shape.as_deref())? {
        sh @ (Shape::I | Shape::U) => Some(if strong { strong_axis(m, sh == Shape::U, st) } else { Ok(weak_axis(m, sh == Shape::U, st)) }),
        Shape::Solid => Some(solid(m, strong, st)),
        Shape::SingleAngle => Some(Err((refuse("e090SingleAngle", &[]), "F.10"))),
        _ => None,
    }
}

struct Flange {
    lam: f64,
    lp: f64,
    lr: f64,
    /// Fcr of a slender flange (Tabla A-6.1.1, [f]).
    fcr: f64,
}

fn flange(m: &Cirsoc301MemberData, channel: bool) -> Flange {
    let lam = if channel { m.b / m.tf } else { m.b / (2.0 * m.tf) };
    let kc = kc_of(web_clear_height_mm(m), m.tw * 1000.0);
    let (lr, k) = if built_up(m) { (425.0 / (fl(m) / kc).sqrt(), 180_000.0 * kc) } else { (370.0 / fl(m).sqrt(), 140_000.0) };
    Flange { lam, lp: 170.0 / m.fy.sqrt(), lr, fcr: k / (lam * lam) }
}

/// Mn of local buckling between λp and λr (A-6.1-3), or on `fcr` beyond λr (A-6.1-4).
fn local<T: Real>(f: &Flange, mp: T, mr: T, s_mm3: f64) -> Option<LimitState<T>> {
    if f.lam <= f.lp {
        None
    } else if f.lam <= f.lr {
        Some(LimitState { name: "flbNoncompact", mn: mp - (mp - mr) * ex::<T>((f.lam - f.lp) / (f.lr - f.lp)) })
    } else {
        Some(LimitState { name: "flbSlender", mn: (ex::<T>(f.fcr) * ex::<T>(s_mm3).dv(lit(1e6))).min(mr) })
    }
}

fn class(lam: f64, lp: f64, lr: f64) -> &'static str {
    if lam <= lp { "compact" } else if lam <= lr { "noncompact" } else { "slender" }
}

fn strong_axis<T: Real>(m: &Cirsoc301MemberData, channel: bool, st: &mut Steps) -> Flexure<T> {
    let (sx, zx) = (sx_of(m) * 1e9, zx_of(m) * 1e9);
    let my = ex::<T>(m.fy) * ex::<T>(sx).dv(lit(1e6));
    let mp = (ex::<T>(m.fy) * ex::<T>(zx).dv(lit(1e6))).min(lit::<T>(1.5) * my);
    st.push("f.moduli", &[("Zx", n(zx, 0)), ("Sx", n(sx, 0))]);
    st.push(if zx > 1.5 * sx { "f.mpCapped" } else { "f.mpPlastic" }, &[("Mp", n(mp.mid(), 2)), ("ratio", n(zx / sx, 3))]);
    let f = flange(m, channel);
    let web = web_clear_height_mm(m) / (m.tw * 1000.0);
    let (lpw, lrw) = web_limits(m);
    let cls = class(web, lpw, lrw);
    st.push("f.flangeClass", &[("lam", n(f.lam, 2)), ("lamP", n(f.lp, 2)), ("lamR", n(f.lr, 2)), ("cls", s(class(f.lam, f.lp, f.lr))), ("case", n(if built_up(m) { 12.0 } else { 11.0 }, 0))]);
    st.push("f.webClass", &[("lam", n(web, 1)), ("lamP", n(lpw, 1)), ("lamR", n(lrw, 1)), ("cls", s(cls))]);
    if cls == "slender" {
        return plate_girder(m, channel, web, st);
    }
    let clause = if cls == "compact" && f.lam <= f.lp { "F.2" } else { "F.3" };
    let (ltb, lp, lr) = ltb_f22(m, mp, fl(m), st).map_err(|r| (r, clause))?;
    let mut states = vec![LimitState { name: if clause == "F.2" { "plasticLtb" } else { "ltb" }, mn: ltb }];
    states.extend(local(&f, mp, ex::<T>(fl(m)) * ex::<T>(sx).dv(lit(1e6)), sx));
    if cls == "noncompact" {
        states.push(LimitState { name: "wlb", mn: mp - (mp - my) * ex::<T>((web - lpw) / (lrw - lpw)) });
    }
    let (mn, name) = govern(&states, st);
    st.push("f.governs", &[("clause", s(clause)), ("name", s(name)), ("Mn", n(mn.mid(), 2))]);
    Ok(FlexureCap { phi_mn: lit::<T>(PHI_B) * mn, mp, mn, lp, lr, clause })
}

/// 7.2: an I with a slender web and no stiffeners.
fn plate_girder<T: Real>(m: &Cirsoc301MemberData, channel: bool, web: f64, st: &mut Steps) -> Flexure<T> {
    if channel {
        return Err((refuse("f5Channel", &[]), "F.5"));
    }
    let fy = m.fy;
    let limit = WEB_MAX.min(96_500.0 / (fy * (fy + 115.0)).sqrt());
    if web > limit {
        return Err((refuse("e090Web", &[("htw", n(web, 1)), ("lim", n(limit, 1))]), "F.5"));
    }
    let (b, tf, tw, h) = (m.b * 1000.0, m.tf * 1000.0, m.tw * 1000.0, web_clear_height_mm(m));
    let ar = h * tw / (b * tf);
    if ar > 10.0 {
        return Err((refuse("f5Aw", &[("aw", n(ar, 2))]), "F.5"));
    }
    let sx = sx_of(m) * 1e9;
    let sxm = ex::<T>(sx).dv(lit(1e6));
    let fyt: T = ex(fy);
    let rt: T = q(ex::<T>(tf * b.powi(3) + h * tw.powi(3) / 6.0), ex(12.0 * (b * tf + h * tw / 6.0))).sqrt();
    let half: T = lit(0.5);
    let critical = |lam: T, lp: f64, lr: f64, cb: f64, cpg: f64| -> T {
        let step = || (ex::<T>(cb) * fyt * (ex::<T>(1.0) - half * q(lam - ex(lp), ex(lr - lp)))).min(fyt);
        branch(lam.le(ex(lp)), || fyt, || branch(lam.le(ex(lr)), step, || q(ex::<T>(cpg * cb), lam * lam).min(fyt)))
    };
    let root = fy.sqrt();
    let kc = kc_of(h, tw);
    let lb = m.lb * 1000.0;
    let ltb = critical(q(ex::<T>(lb), rt), 788.0 / root, 1985.0 / root, m.cb.unwrap_or(1.0), 1_970_000.0);
    let flb = critical(ex(b / (2.0 * tf)), 170.0 / root, 604.0 / (fy / kc).sqrt(), 1.0, 180_690.0 * kc);
    let fcr = ltb.min(flb);
    let rpg = (ex::<T>(1.0) - ex::<T>(ar / (1200.0 + 300.0 * ar)) * (ex::<T>(web) - q(ex::<T>(2550.0), fcr.sqrt()))).min(ex(1.0));
    let (lp, lr) = (788.0 / root * rt.mid(), 1985.0 / root * rt.mid());
    st.push("f.f5", &[("aw", n(ar, 3)), ("rt", n(rt.mid(), 1)), ("Lp", n(lp, 0)), ("Lr", n(lr, 0)), ("Lb", n(lb, 0))]);
    st.push("f.f5Fcr", &[("FcrLtb", n(ltb.mid(), 1)), ("FcrFlb", n(flb.mid(), 1)), ("Rpg", n(rpg.mid(), 3))]);
    let states = [LimitState { name: "yielding", mn: fyt * sxm }, LimitState { name: "ltb", mn: rpg * ltb * sxm }, LimitState { name: "flb", mn: rpg * flb * sxm }];
    let (mn, name) = govern(&states, st);
    st.push("f.governs", &[("clause", s("F.5")), ("name", s(name)), ("Mn", n(mn.mid(), 2))]);
    Ok(FlexureCap { phi_mn: lit::<T>(PHI_B) * mn, mp: fyt * sxm, mn, lp: lp / 1000.0, lr: lr / 1000.0, clause: "F.5" })
}

fn weak_axis<T: Real>(m: &Cirsoc301MemberData, channel: bool, st: &mut Steps) -> FlexureCap<T> {
    let (zy, sy) = (zy_of(m) * 1e9, sy_of(m) * 1e9);
    let my = ex::<T>(m.fy) * ex::<T>(sy).dv(lit(1e6));
    let mp = (ex::<T>(m.fy) * ex::<T>(zy).dv(lit(1e6))).min(lit::<T>(1.5) * my);
    st.push("f.weakModuli", &[("Zy", n(zy, 0)), ("Sy", n(sy, 0))]);
    st.push("f.weakMp", &[("Mp", n(mp.mid(), 2))]);
    let f = flange(m, channel);
    let mn = local(&f, mp, my, sy).map_or(mp, |x| x.mn);
    let key = match class(f.lam, f.lp, f.lr) { "compact" => "f.weakCompact", "noncompact" => "f.weakNoncompact", _ => "f.weakSlender" };
    st.push(key, &[("lam", n(f.lam, 2)), ("lamP", n(f.lp, 2)), ("lamR", n(f.lr, 2)), ("Fcr", n(f.fcr, 1)), ("Mn", n(mn.mid(), 2))]);
    FlexureCap { phi_mn: lit::<T>(PHI_B) * mn, mp, mn, lp: 0.0, lr: 0.0, clause: "F.6" }
}

/// A solid rectangular bar: 6.1-5, 6.1-10 and 6.1-14 about its strong axis.
fn solid<T: Real>(m: &Cirsoc301MemberData, strong: bool, st: &mut Steps) -> Flexure<T> {
    let (d, t) = if strong { (m.h * 1000.0, m.b * 1000.0) } else { (m.b * 1000.0, m.h * 1000.0) };
    if !(d > 0.0 && t > 0.0) {
        return Err((refuse("boxGeometry", &[]), "F.11"));
    }
    let (sx, z) = (t * d * d / 6.0, t * d * d / 4.0);
    let my = ex::<T>(m.fy) * ex::<T>(sx).dv(lit(1e6));
    let mp = lit::<T>(1.5) * my;
    st.push("f.solidModuli", &[("d", n(d, 1)), ("t", n(t, 1)), ("Z", n(z, 0)), ("S", n(sx, 0)), ("Mp", n(mp.mid(), 2))]);
    let (mut mn, mut lp, mut lr) = (mp, 0.0, 0.0);
    if strong && d > t {
        let ry = t / 12f64.sqrt();
        let j = m.j.map_or(d * t.powi(3) / 3.0 * (1.0 - 0.63 * t / d), |j| j * 1e12);
        let ja: T = (ex::<T>(j) * ex(d * t)).sqrt();
        let lb: T = ex(m.lb * 1000.0);
        let (lpt, lrt): (T, T) = (q(lit::<T>(26_000.0) * ex(ry) * ja, mp * lit(1e6)), q(lit::<T>(400_000.0) * ex(ry) * ja, my * lit(1e6)));
        let cb: T = ex(m.cb.unwrap_or(1.0));
        mn = branch(lb.le(lpt), || mp, || branch(
            lb.le(lrt),
            || (cb * (mp - (mp - my) * q(lb - lpt, lrt - lpt))).min(mp),
            || (q(lit::<T>(400_000.0) * cb * ja * ex(ry), lb)).dv(lit(1e6)).min(mp),
        ));
        (lp, lr) = (lpt.mid() / 1000.0, lrt.mid() / 1000.0);
        st.push("f.boxLtb", &[("ry", n(ry, 1)), ("J", n(j, 0)), ("Lp", n(lp * 1000.0, 0)), ("Lr", n(lr * 1000.0, 0)), ("Lb", n(m.lb * 1000.0, 0)), ("Mn", n(mn.mid(), 2)), ("load", s("web")), ("eq", s("6.1-5, 6.1-10, 6.1-14"))]);
    }
    Ok(FlexureCap { phi_mn: lit::<T>(PHI_B) * mn, mp, mn, lp, lr, clause: "F.11" })
}

/// 6.2-1 to 6.2-3 over 0,6·Fy·Aw, with the constants the code prints.
fn web_cv<T: Real>(htw: T, fy: f64) -> (T, &'static str) {
    let root = ex::<T>(fy).sqrt();
    let (yielding, inelastic) = (q(lit::<T>(1098.0), root), q(lit::<T>(1373.0), root));
    let (c1, c2) = (htw.le(yielding), htw.le(inelastic));
    let cv = branch(
        c1,
        || ex(1.0),
        || branch(c2, || q(yielding, htw), || q(lit::<T>(910000.0), lit::<T>(0.6) * ex(fy) * htw * htw)),
    );
    (cv, if c1 == Tri::True { "g.cv1" } else if c2 == Tri::True { "g.cvInelastic" } else { "g.cvElastic" })
}

/// 6.2.2 for the web of an I or a channel, on Aw = d·tw; 8.2 for tubes and solid bars, whose
/// elastic shear stress V·Q/(I·t) stays below 0,6·Fy.
pub(super) fn shear<T: Real>(m: &Cirsoc301MemberData, shape: Option<Shape>, st: &mut Steps) -> Option<ShearCap<T>> {
    if !applies(m) {
        return None;
    }
    let (d, b, tw, tf) = (m.h * 1000.0, m.b * 1000.0, m.tw * 1000.0, m.tf * 1000.0);
    let (h, aw, clause) = match shape? {
        Shape::I | Shape::U => {
            let h = web_clear_height_mm(m);
            if h / tw > WEB_MAX {
                st.push("refuse.e090Web", &[("htw", n(h / tw, 1)), ("lim", n(WEB_MAX, 1))]);
                return Some(ShearCap { phi_vn: ex(0.0), cv: ex(0.0), clause: "G.2" });
            }
            (h, d * tw, "G.2")
        }
        sh @ (Shape::Rhs | Shape::Box) => {
            let tf = if sh == Shape::Rhs { tw } else { tf };
            let q1 = b * tf * (d - tf) / 2.0 + tw * (d / 2.0 - tf).powi(2);
            (if sh == Shape::Rhs { d - 3.0 * tw } else { d - 2.0 * tf }, 2.0 * tw * m.i_strong * 1e12 / q1, "G.5")
        }
        Shape::Solid => return Some(web_shear(m.fy, m.a * 1e6 / 1.5, ex(1.0), PHI_V, "G.5", st)),
        _ => return None,
    };
    let (cv, key) = web_cv::<T>(ex(h / tw), m.fy);
    st.push("g.web", &[("d", n(d, 1)), ("tw", n(tw, 1)), ("Aw", P::Operand(aw)), ("htw", n(h / tw, 1))]);
    st.push(key, &[("htw", n(h / tw, 1)), ("lim", n(1098.0 / m.fy.sqrt(), 1)), ("Cv", n(cv.mid(), 3))]);
    let phi = if clause == "G.5" && key != "g.cv1" { PHI_C } else { PHI_V };
    Some(web_shear(m.fy, aw, cv, phi, clause, st))
}

/// CIRSOC's clause as E.090's, for a check and for the numbers its working prints.
fn clause_of(c: &str) -> &str {
    match c {
        "D.2" => "4.1.1",
        "D.2(a)" => "4.1.1(a)",
        "D.2(b)" => "4.1.1(b)",
        "D.3.1" | "D.3.3" => "2.3",
        "E" | "E.3" => "5.2.1",
        "E.4" => "5.3",
        "E.6" => "5.4",
        "E.6.1" => "5.4-1",
        "E.6.2b" => "5.4-2",
        "E.7" => "A-2.5.3",
        "F" => "6.1",
        "F.2" => "6.1.1",
        "F.2.4a" => "6.1-13",
        "F.2.5a" => "6.1-4",
        "F.2.6a" => "6.1-6",
        "F.3" | "F.6" | "F.7" | "F.8" => "A-6.1",
        "F.5" => "7.2",
        "F.9" => "6.1.1.2c",
        "F.10" => "6",
        "F.11" => "6.1.1.2",
        "G.2" => "6.2.2",
        "G.4" | "G.5" | "G (approx.)" => "8.2",
        "H.1" => "8.1.1",
        "H.1.1a" => "8.1-1a",
        "H.1.1b" => "8.1-1b",
        other => other,
    }
}

pub(super) fn to_e090(o: &mut CheckOutcome) {
    o.clause = clause_of(&o.clause).into();
    for step in &mut o.steps {
        for (k, x) in step.params.iter_mut() {
            if let (true, Value::String(c)) = (k == "clause" || k == "eq", x) {
                *c = clause_of(c).into();
            }
        }
    }
}
