//! CIRSOC 302-2005, the regulation CIRSOC 301-2018 (A.1) sends every rectangular tube and every
//! seamed round one to: resistance factors by making, the wall limits of Tabla 2.2.1, the
//! effective widths of 4.2 and 5.1.3, the shear stress of 5.2, torsion (6.1) and its interaction (7.2).

use super::*;

/// 7.2: below this share of the torsional strength the torsion is left out.
const TORSION_SHARE: f64 = 0.2;
/// 5.2 and 6.1: the largest h/t the shear expressions reach.
const WALL_MAX: f64 = 260.0;

#[derive(Debug, Clone, Copy)]
pub(crate) struct Tube {
    pub(super) round: bool,
    pub(super) seamed: bool,
}

/// The tube CIRSOC 302 governs. A rectangular one is seamed unless declared seamless (`builtUp`
/// false); a round one only when declared seamed, CIRSOC 301 keeping the seamless.
pub(crate) fn tube(m: &Cirsoc301MemberData) -> Option<Tube> {
    if m.spec != Spec::Cirsoc301 {
        return None;
    }
    match shape_of(m.shape.as_deref())? {
        Shape::Rhs => Some(Tube { round: false, seamed: m.built_up != Some(false) }),
        Shape::Chs if m.built_up == Some(true) => Some(Tube { round: true, seamed: true }),
        _ => None,
    }
}

impl Tube {
    fn reduced(self) -> bool {
        self.seamed && !self.round
    }
    pub(super) fn phi_yield(self) -> f64 {
        if self.reduced() { 0.85 } else { 0.90 }
    }
    pub(super) fn phi_rupture(self) -> f64 {
        if self.reduced() { 0.70 } else { 0.75 }
    }
    pub(super) fn phi_c(self) -> f64 {
        if self.reduced() { 0.80 } else { 0.85 }
    }
    /// φb, φv and φT take the same value (5.1, 5.2, 6.1).
    pub(super) fn phi_b(self) -> f64 {
        if self.reduced() { 0.85 } else { 0.90 }
    }
    /// λr of a wall in uniform compression over √(E/Fy) (Tabla 2.2.1, cases 2a and 2b).
    pub(super) fn wall_r(self) -> f64 {
        if self.seamed { 1.30 } else { 1.40 }
    }
    pub(super) fn wall_p(self) -> f64 {
        if self.seamed { 1.05 } else { 1.12 }
    }
    /// The constant of the effective width (4.2.7, 5.1.16).
    pub(super) fn width(self) -> f64 {
        if self.seamed { 0.415 } else { 0.381 }
    }
    /// λp and λr over √(E/Fy) of a web in flexure under the compression ratio `p` (cases 3 and 4).
    pub(super) fn web(self, p: f64) -> (f64, f64) {
        let (l0, k, c, a, floor, r) = if self.seamed { (2.26, 2.75, 0.89, 1.79, 1.30, 5.30) } else { (2.42, 2.75, 0.92, 1.86, 1.40, 5.70) };
        let line = |p: f64| l0 * (1.0 - k * p);
        let lp = if p <= 0.125 { line(p) } else { (c * (a - p)).max(floor).min(line(0.125)) };
        let lr = r * (1.0 - 0.74 * p);
        (lp.min(lr), lr)
    }
}

/// The shear stress of a round tube, in shear (5.2.2a) and in torsion (6.1.2).
fn round_stress<T: Real>(m: &Cirsoc301MemberData, length: f64) -> T {
    let (d, dt) = (m.h, m.h / m.tw);
    let f1: T = q(lit::<T>(1.23) * ex(m.e), ex::<T>(length / d).sqrt() * ex::<T>(dt).powf(lit(1.25)));
    let f2: T = q(lit::<T>(0.60) * ex(m.e), ex::<T>(dt).powf(lit(1.5)));
    f1.max(f2).min(lit::<T>(0.6) * ex(m.fy))
}

/// Fn (5.2.5 to 5.2.7) and Fcr (6.1.3 to 6.1.5) of a flat wall, over 0,6·Fy.
fn wall_share<T: Real>(m: &Cirsoc301MemberData, ht: f64) -> T {
    let root: T = q(ex::<T>(m.e), ex(m.fy)).sqrt();
    let (x, first, second) = (ex::<T>(ht), lit::<T>(2.45) * root, lit::<T>(3.07) * root);
    branch(
        x.le(first),
        || ex(1.0),
        || branch(x.le(second), || q(first, x), || q(lit::<T>(4.52) * ex(m.e), x * x * lit::<T>(0.6) * ex(m.fy))),
    )
}

/// 5.2: φv·Vn on the two walls along the depth, or on half a round tube.
pub(super) fn shear<T: Real>(m: &Cirsoc301MemberData, st: &mut Steps) -> Option<ShearCap<T>> {
    let t = tube(m)?;
    let clause = "5.2";
    let phi = t.phi_b();
    let fy06 = lit::<T>(0.6) * ex(m.fy);
    if t.round {
        let l = m.lv.filter(|v| *v > 0.0).unwrap_or(m.l);
        let f: T = round_stress(m, l);
        let vn = lit::<T>(0.5) * f * ex::<T>(m.a * 1e6).dv(lit(1000.0));
        let phi_vn = lit::<T>(phi) * vn;
        st.push("t302.roundShear", &[("Dt", n(m.h / m.tw, 1)), ("L", n(l, 2)), ("F", n(f.mid(), 1)), ("Vn", n(vn.mid(), 2)), ("phi", n(phi, 2)), ("phiVn", n(phi_vn.mid(), 2))]);
        return Some(ShearCap { phi_vn, cv: q(f, fy06), clause });
    }
    let (d, tw) = (m.h * 1000.0, m.tw * 1000.0);
    let h = d - 3.0 * tw;
    if h / tw > WALL_MAX {
        st.push("t302.wallLimit", &[("ht", n(h / tw, 1)), ("lim", n(WALL_MAX, 0))]);
        return Some(ShearCap { phi_vn: ex(0.0), cv: ex(0.0), clause });
    }
    let aw = 2.0 * d * tw;
    let cv: T = wall_share(m, h / tw);
    st.push("t302.wallShear", &[("Aw", P::Operand(aw)), ("ht", n(h / tw, 1)), ("lim", n(2.45 * (m.e / m.fy).sqrt(), 1)), ("Cv", n(cv.mid(), 3))]);
    Some(web_shear(m.fy, aw, cv, phi, clause, st))
}

/// 6.1: φT·Tn, kN·m, with C of Anexo II (R = 2·t for a rectangular tube).
pub(crate) fn torsion<T: Real>(m: &Cirsoc301MemberData, st: &mut Steps) -> Option<T> {
    let t = tube(m)?;
    let (d, w, th) = (m.h * 1000.0, m.b * 1000.0, m.tw * 1000.0);
    let (c, fcr): (f64, T) = if t.round {
        (std::f64::consts::PI / 16.0 * (d.powi(4) - (d - 2.0 * th).powi(4)) / d, round_stress(m, m.l))
    } else {
        let h = d.max(w) - 3.0 * th;
        if h / th > WALL_MAX {
            return Some(ex(0.0));
        }
        let cv: T = wall_share(m, h / th);
        (2.0 * th * ((w - th) * (d - th) - 1.932 * th * th), lit::<T>(0.6) * ex(m.fy) * cv)
    };
    let cap = lit::<T>(t.phi_b()) * fcr * ex::<T>(c).dv(lit(1e6));
    st.push("t302.torsion", &[("C", n(c / 1000.0, 1)), ("Fcr", n(fcr.mid(), 1)), ("phi", n(t.phi_b(), 2)), ("phiTn", n(cap.mid(), 2))]);
    Some(cap)
}

/// Whether the torsion is significant, Tu/(φT·Tn) > 0,2 (7.2).
pub(crate) fn significant<T: Real>(rt: T) -> Tri {
    lit::<T>(TORSION_SHARE).lt(rt)
}

/// φb·min(Fy·S, Mn) of 7.2.1 from φb·Mn, kN·m.
pub(crate) fn elastic_cap<T: Real>(m: &Cirsoc301MemberData, strong: bool, phi_mn: T) -> T {
    let sx = if strong { sx_of(m) } else { sy_of(m) };
    let phi = tube(m).map_or(PHI_B, Tube::phi_b);
    phi_mn.min(lit::<T>(phi) * ex::<T>(m.fy) * ex::<T>(sx) * lit(1000.0))
}

/// 7.2.1 with both moments added.
pub(crate) fn combined<T: Real>(axial: T, mx: T, my: T, shear: T, torsion: T) -> T {
    let sh = shear + torsion;
    axial + mx + my + sh * sh
}

/// The interaction of a tube whose torsion is significant; None leaves 7.1, which H.1 reads.
pub(super) fn check_combined(m: &Cirsoc301MemberData, f: &Cirsoc301DesignForces, trace: bool) -> Option<CheckOutcome> {
    let mut st = Steps::new(trace);
    let cap = torsion::<f64>(m, &mut st)?;
    let tu = f.tu.abs();
    let rt = ratio_of(tu, cap);
    if tu <= TINY || significant(rt) != Tri::True {
        return None;
    }
    let axial = if f.nu >= 0.0 { check_compression_t(m, f.nu, false) } else { check_tension_t(m, f.nu, false) };
    let (fx, fy) = (check_flexure_t(m, f.mu_strong, true, false), check_flexure_t(m, f.mu_weak, false, false));
    let refused = [(&axial, f.nu), (&fx, f.mu_strong), (&fy, f.mu_weak)].iter().find_map(|(o, d)| if *d != 0.0 { o.not_evaluated.clone() } else { None });
    if let Some(r) = refused {
        let mut o = refused_outcome(1.0, 0.0, "7.2.1", r, st.list);
        o.demand = 0.0;
        return Some(o);
    }
    let ra = ratio_of(f.nu.abs(), axial.capacity);
    let moment = |mu: f64, strong: bool, cap: f64| ratio_of(mu.abs(), elastic_cap(m, strong, cap));
    let (rx, ry) = (moment(f.mu_strong, true, fx.capacity), moment(f.mu_weak, false, fy.capacity));
    let rv = ratio_of(f.vu.abs(), shear::<f64>(m, &mut Steps::new(false))?.phi_vn);
    let value = combined(ra, rx, ry, rv, rt);
    st.push("t302.combined", &[("ra", n(ra, 3)), ("rx", n(rx, 3)), ("ry", n(ry, 3)), ("rv", n(rv, 3)), ("Tu", n(tu, 2)), ("rt", n(rt, 3)), ("value", n(value, 3))]);
    st.push(if value <= 1.0 { "h.ok" } else { "h.fail" }, &[("value", n(value, 3))]);
    let mut o = outcome(value, 1.0, "7.2.1", vals(&[("value", value), ("axialRatio", ra), ("torsionRatio", rt)]), st.list);
    o.demand = value;
    Some(o)
}

/// CIRSOC 301's clause as CIRSOC 302's, for a check and for the numbers its working prints.
fn clause_of(c: &str) -> &str {
    match c {
        "D.2" => "3.1",
        "D.2(a)" => "3.1(a)",
        "D.2(b)" => "3.1(b)",
        "D.3.1" | "D.3.3" => "2.1",
        "D.1" | "E.2" => "2.3",
        "E" | "E.3" | "E.7" => "4.2",
        "F" | "F.7" | "F.8" => "5.1",
        "F.7.1" => "5.1.1",
        "F.7.12" | "F.7.16" => "5.1.13",
        "F.7.13, E.7.17" => "5.1.15, 5.1.16",
        "F.7.2 – F.7.11" => "5.1.2 – 5.1.8",
        "H.1" | "H.1.1a" => "7.1.1",
        "H.1.1b" => "7.1.2",
        other => other,
    }
}

pub(super) fn to_302(o: &mut CheckOutcome) {
    o.clause = clause_of(&o.clause).into();
    for step in &mut o.steps {
        for (k, x) in step.params.iter_mut() {
            if let (true, Value::String(c)) = (k == "clause" || k == "eq", x) {
                *c = clause_of(c).into();
            }
        }
    }
}
