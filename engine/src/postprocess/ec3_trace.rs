//! EN 1993-1-1 member checks with their working, for the steel sheets: the resistances of
//! `ec3_check` (6.2.3–6.2.6, 6.3.1, 6.3.2, 6.3.3 with Annex B) written line by line under the
//! `ec3.*` messages, and the cross-section checks that path does not make: bending with shear
//! (6.2.8), bending with axial force (6.2.9) and the shear buckling limit of 6.2.6(6).
//! Inputs in Pa, m, N, N·m; the working in MPa, mm, kN, kN·m.

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use super::cirsoc301_check::{CheckOutcome, Msg};
use super::ec3_check::{
    class_properties, ec3_capacities, ec3_cm_inputs_valid, ec3_interaction, ltb_load_height, shear_area, Ec3Capacities,
    Ec3DesignForces, Ec3Geometry, Ec3MemberData, SectionClass,
};

/// Every check of one member at one demand; a check the demand does not ask is absent.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Ec3Checks {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tension: Option<CheckOutcome>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub compression: Option<CheckOutcome>,
    pub flexure_y: CheckOutcome,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub flexure_z: Option<CheckOutcome>,
    pub shear: CheckOutcome,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub interaction: Option<CheckOutcome>,
    /// 6.2.9: the cross-section under the axial force and the moments together.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub section: Option<CheckOutcome>,
}

fn num(v: f64, d: i32) -> Value {
    if !v.is_finite() {
        return Value::String("—".into());
    }
    let k = 10f64.powi(d);
    serde_json::Number::from_f64((v * k).round() / k).map(Value::Number).unwrap_or(Value::Null)
}

struct Steps(Vec<Msg>);

impl Steps {
    fn push(&mut self, key: &str, params: &[(&str, Value)]) {
        let mut m = Map::new();
        for (k, v) in params {
            m.insert((*k).into(), v.clone());
        }
        self.0.push(Msg { key: format!("ec3.{key}"), params: m });
    }
}

fn n(v: f64, d: i32) -> Value {
    num(v, d)
}

fn s(v: &str) -> Value {
    Value::String(v.into())
}

fn vals(pairs: &[(&str, f64)]) -> Map<String, Value> {
    pairs.iter().map(|(k, v)| ((*k).to_string(), num(*v, 6))).collect()
}

const KN: f64 = 1e3;
const MPA: f64 = 1e6;

fn outcome(demand: f64, capacity: f64, clause: &str, values: Map<String, Value>, mut st: Steps) -> CheckOutcome {
    let ratio = crate::check::ratio_if_loaded(demand, capacity).value().unwrap_or(f64::INFINITY);
    st.push("demand", &[("ratio", n(ratio, 3))]);
    CheckOutcome { demand, capacity, ratio, pass: ratio <= 1.0, clause: clause.into(), not_evaluated: None, values, steps: st.0 }
}

fn refused(demand: f64, clause: &str, key: &str, params: &[(&str, Value)], mut st: Steps) -> CheckOutcome {
    let mut p = Map::new();
    for (k, v) in params {
        p.insert((*k).into(), v.clone());
    }
    let reason = Msg { key: format!("ec3.refuse.{key}"), params: p };
    let loaded = demand != 0.0;
    st.0.push(Msg { key: "ec3.notEvaluated".into(), params: [("reason".to_string(), serde_json::to_value(&reason).unwrap_or(Value::Null))].into_iter().collect() });
    CheckOutcome {
        demand,
        capacity: 0.0,
        ratio: if loaded { f64::INFINITY } else { 0.0 },
        pass: !loaded,
        clause: clause.into(),
        not_evaluated: Some(reason),
        values: Map::new(),
        steps: st.0,
    }
}

fn class_name(c: SectionClass) -> &'static str {
    match c {
        SectionClass::Class1 => "1",
        SectionClass::Class2 => "2",
        SectionClass::Class3 => "3",
        SectionClass::Class4 => "4",
    }
}

/// The checks of `m` at the demand `f` (NEd positive in tension), with their working.
pub fn traced_checks(m: &Ec3MemberData, f: &Ec3DesignForces) -> Ec3Checks {
    let caps: Ec3Capacities<f64> = ec3_capacities(m);
    let props = class_properties(m);
    let (g0, g1) = (m.gamma_m0.unwrap_or(1.0), m.gamma_m1.unwrap_or(1.0));
    let fy = m.fy;
    let e = m.e.unwrap_or(210e9);
    let n_ed = f.n_ed.unwrap_or(0.0);
    let (my_ed, mz_ed, v_ed) = (f.my_ed.unwrap_or(0.0).abs(), f.mz_ed.unwrap_or(0.0).abs(), f.v_ed.unwrap_or(0.0).abs());
    let cls = class_name(m.section_class);
    let plastic = matches!(m.section_class, SectionClass::Class1 | SectionClass::Class2);

    let tension = (n_ed > 0.0).then(|| {
        let mut st = Steps(Vec::new());
        st.push("t.npl", &[("A", n(m.a * 1e6, 0)), ("fy", n(fy / MPA, 1)), ("gM0", n(g0, 2)), ("Npl", n(caps.npl_rd / KN, 2))]);
        match (m.a_net, m.fu) {
            (Some(an), Some(fu)) => {
                let g2 = m.gamma_m2.unwrap_or(1.25);
                let nu = 0.9 * an * fu / g2;
                st.push("t.nu", &[("Anet", n(an * 1e6, 0)), ("fu", n(fu / MPA, 1)), ("gM2", n(g2, 2)), ("Nu", n(nu / KN, 2))]);
                st.push("t.ntrd", &[("Nt", n(caps.nt_rd / KN, 2)), ("NEd", n(n_ed / KN, 2))]);
                outcome(n_ed / KN, caps.nt_rd / KN, "6.2.3", vals(&[("NplRd", caps.npl_rd / KN), ("NuRd", nu / KN)]), st)
            }
            _ => refused(n_ed / KN, "6.2.3", "netSection", &[], st),
        }
    });

    let compression = (n_ed < 0.0).then(|| {
        let mut st = Steps(Vec::new());
        let ned = -n_ed;
        st.push("c.class", &[("cls", s(cls)), ("A", n(props.area * 1e6, 0))]);
        if !props.area.is_finite() {
            return refused(ned / KN, "6.3.1", "class4Area", &[], st);
        }
        let pi2 = std::f64::consts::PI.powi(2);
        for (axis, i, lcr, lam, chi, curve) in [
            ("y", m.iy, m.lcr_y, caps.lambda_y, caps.chi_y, m.buckling_curve_y),
            ("z", m.iz, m.lcr_z, caps.lambda_z, caps.chi_z, m.buckling_curve_z),
        ] {
            let ncr = pi2 * e * i / (lcr * lcr);
            st.push("c.axis", &[("axis", s(axis)), ("Lcr", n(lcr * 1000.0, 0)), ("Ncr", n(ncr / KN, 1)), ("lam", n(lam, 3)), ("curve", s(&format!("{curve:?}").to_lowercase())), ("alpha", n(curve.alpha(), 2)), ("chi", n(chi, 3))]);
        }
        st.push("c.nb", &[("chi", n(caps.chi_y.min(caps.chi_z), 3)), ("fy", n(fy / MPA, 1)), ("gM1", n(g1, 2)), ("Nb", n(caps.nb_rd / KN, 2)), ("Nc", n(caps.nc_rd / KN, 2))]);
        if !(caps.chi_y.is_finite() && caps.chi_z.is_finite()) {
            return refused(ned / KN, "6.3.1", "chi", &[], st);
        }
        outcome(ned / KN, caps.nb_rd.min(caps.nc_rd) / KN, "6.3.1", vals(&[("NbRd", caps.nb_rd / KN), ("NcRd", caps.nc_rd / KN), ("chiY", caps.chi_y), ("chiZ", caps.chi_z)]), st)
    });

    // Shear: Av, Vpl,Rd (6.2.6(2)) and the web slenderness limit of 6.2.6(6).
    let av = shear_area::<f64>(m);
    let vpl = caps.vpl_rd;
    let eps = (235e6 / fy).sqrt();
    let eta = if fy <= 460e6 { 1.2 } else { 1.0 };
    let web = match m.geometry.clone() {
        Some(Ec3Geometry::I { h, tw, tf, .. }) => Some((h - 2.0 * tf, tw)),
        Some(Ec3Geometry::Rhs { h, t, .. }) => Some((h - 3.0 * t, t)),
        _ => None,
    };
    let shear = {
        let mut st = Steps(Vec::new());
        st.push("v.vpl", &[("Av", n(av * 1e6, 0)), ("fy", n(fy / MPA, 1)), ("gM0", n(g0, 2)), ("Vpl", n(vpl / KN, 2))]);
        let slender = web.is_some_and(|(hw, tw)| hw / tw > 72.0 * eps / eta);
        if let Some((hw, tw)) = web {
            st.push("v.web", &[("hwtw", n(hw / tw, 1)), ("lim", n(72.0 * eps / eta, 1)), ("eta", n(eta, 2))]);
        }
        if slender {
            refused(v_ed / KN, "6.2.6", "shearBuckling", &[], st)
        } else if !av.is_finite() {
            refused(v_ed / KN, "6.2.6", "shearArea", &[], st)
        } else {
            outcome(v_ed / KN, vpl / KN, "6.2.6", vals(&[("VplRd", vpl / KN), ("Av", av)]), st)
        }
    };

    // 6.2.8: past half Vpl,Rd the shear area carries a reduced yield strength (1 − ρ)·fy.
    let rho = if vpl > 0.0 && v_ed > 0.5 * vpl { (2.0 * v_ed / vpl - 1.0).powi(2).min(1.0) } else { 0.0 };
    let mc_y = caps.mc_y_rd;
    let my_v = if rho > 0.0 {
        match (m.geometry.clone(), plastic) {
            (Some(Ec3Geometry::I { h, tw, tf, .. }), true) => {
                let aw = (h - 2.0 * tf) * tw;
                ((props.w_y - rho * aw * aw / (4.0 * tw)) * fy / g0).min(mc_y)
            }
            (Some(Ec3Geometry::Rhs { h, t, .. }), true) => {
                let aw = 2.0 * (h - 2.0 * t) * t;
                ((props.w_y - rho * aw * aw / (8.0 * t)) * fy / g0).min(mc_y)
            }
            _ => (1.0 - rho) * mc_y,
        }
    } else {
        mc_y
    };

    let flexure_y = {
        let mut st = Steps(Vec::new());
        st.push("m.class", &[("cls", s(cls)), ("W", n(mc_y * g0 / fy * 1e9, 0)), ("Mc", n(mc_y / KN, 2))]);
        if !props.w_y.is_finite() {
            refused(my_ed / KN, "6.2.5", "class4Modulus", &[], st)
        } else {
            let mut cap = caps.mb_rd.min(mc_y);
            let mut clause = "6.2.5";
            if let Some(mcr) = caps.mcr {
                let (zg, c2) = ltb_load_height(m).unwrap_or((f64::NAN, f64::NAN));
                let lam = (props.w_y * fy / mcr).sqrt();
                st.push("m.mcr", &[("Lb", n(m.lb * 1000.0, 0)), ("C1", n(m.c1.unwrap_or(1.0), 3)), ("C2", n(c2, 3)), ("zg", n(zg * 1000.0, 0)), ("Mcr", n(mcr / KN, 2))]);
                st.push("m.ltb", &[("lam", n(lam, 3)), ("curve", s(&format!("{:?}", m.buckling_curve_lt).to_lowercase())), ("alpha", n(m.buckling_curve_lt.alpha(), 2)), ("chi", n(caps.chi_lt, 3)), ("gM1", n(g1, 2)), ("Mb", n(caps.mb_rd / KN, 2))]);
                if !caps.chi_lt.is_finite() {
                    return finish(m, tension, compression, refused(my_ed / KN, "6.3.2", "chiLt", &[], st), mz_ed, shear, n_ed, my_ed, &caps, &props, my_v);
                }
                clause = "6.3.2";
            } else if m.ltb.as_ref().is_some_and(|l| l.general_method) {
                st.push("m.general", &[]);
            } else {
                st.push("m.braced", &[]);
            }
            if rho > 0.0 {
                st.push("m.shear", &[("VEd", n(v_ed / KN, 2)), ("Vpl", n(vpl / KN, 2)), ("rho", n(rho, 3)), ("MyV", n(my_v / KN, 2))]);
                if my_v < cap {
                    cap = my_v;
                    clause = "6.2.8";
                }
            }
            outcome(my_ed / KN, cap / KN, clause, vals(&[("McRd", mc_y / KN), ("MbRd", caps.mb_rd / KN), ("chiLT", caps.chi_lt)]), st)
        }
    };
    finish(m, tension, compression, flexure_y, mz_ed, shear, n_ed, my_ed, &caps, &props, my_v)
}

#[allow(clippy::too_many_arguments)]
fn finish(
    m: &Ec3MemberData,
    tension: Option<CheckOutcome>,
    compression: Option<CheckOutcome>,
    flexure_y: CheckOutcome,
    mz_ed: f64,
    shear: CheckOutcome,
    n_ed: f64,
    my_ed: f64,
    caps: &Ec3Capacities<f64>,
    props: &super::ec3_check::ClassProperties,
    my_v: f64,
) -> Ec3Checks {
    let fy = m.fy;
    let g0 = m.gamma_m0.unwrap_or(1.0);
    let plastic = matches!(m.section_class, SectionClass::Class1 | SectionClass::Class2);
    let flexure_z = (mz_ed > 0.0).then(|| {
        let mut st = Steps(Vec::new());
        st.push("mz", &[("W", n(caps.mc_z_rd * g0 / fy * 1e9, 0)), ("Mc", n(caps.mc_z_rd / KN, 2))]);
        if !props.w_z.is_finite() {
            refused(mz_ed / KN, "6.2.5", "class4Modulus", &[], st)
        } else {
            outcome(mz_ed / KN, caps.mc_z_rd / KN, "6.2.5", vals(&[("McZRd", caps.mc_z_rd / KN)]), st)
        }
    });
    let bending = my_ed > 0.0 || mz_ed > 0.0;
    let any_refused = [tension.as_ref(), compression.as_ref(), Some(&flexure_y), flexure_z.as_ref()]
        .into_iter()
        .flatten()
        .find_map(|o| if o.demand != 0.0 { o.not_evaluated.clone() } else { None });
    let interaction = (bending && (n_ed != 0.0 || (my_ed > 0.0 && mz_ed > 0.0))).then(|| {
        let mut st = Steps(Vec::new());
        if let Some(r) = &any_refused {
            st.0.push(Msg { key: "ec3.notEvaluated".into(), params: [("reason".to_string(), serde_json::to_value(r).unwrap_or(Value::Null))].into_iter().collect() });
            return CheckOutcome { demand: 0.0, capacity: 0.0, ratio: f64::INFINITY, pass: false, clause: "6.3.3".into(), not_evaluated: Some(r.clone()), values: Map::new(), steps: st.0 };
        }
        if n_ed < 0.0 {
            if !ec3_cm_inputs_valid(m) {
                return refused(1.0, "6.3.3", "cm", &[], st);
            }
            let (eqs, k) = ec3_interaction(m, caps, -n_ed, my_ed, mz_ed);
            let cm = m.interaction.clone().unwrap_or_default();
            st.push("i.cm", &[("Cmy", n(cm.cmy.unwrap_or(1.0), 3)), ("Cmz", n(cm.cmz.unwrap_or(1.0), 3)), ("CmLT", n(cm.cm_lt.unwrap_or(1.0), 3))]);
            st.push("i.k", &[("kyy", n(k[0], 3)), ("kyz", n(k[1], 3)), ("kzy", n(k[2], 3)), ("kzz", n(k[3], 3))]);
            st.push("i.eq61", &[("value", n(eqs[0], 3))]);
            st.push("i.eq62", &[("value", n(eqs[1], 3))]);
            let v = eqs[0].max(eqs[1]);
            st.push(if v <= 1.0 { "i.ok" } else { "i.fail" }, &[("value", n(v, 3))]);
            let mut o = outcome(v, 1.0, if eqs[0] >= eqs[1] { "6.61" } else { "6.62" }, vals(&[("eq661", eqs[0]), ("eq662", eqs[1])]), st);
            o.demand = v;
            o
        } else {
            let t = tension.as_ref().map_or(0.0, |o| o.ratio);
            let v = t + flexure_y.ratio + flexure_z.as_ref().map_or(0.0, |o| o.ratio);
            st.push("i.linear", &[("value", n(v, 3))]);
            let mut o = outcome(v, 1.0, "6.2.1(7)", vals(&[("sum", v)]), st);
            o.demand = v;
            o
        }
    });
    // 6.2.9 with an axial force: Class 1/2 by the reduced plastic moments, Class 3/4 by the stresses.
    let section = (n_ed != 0.0 && bending && any_refused.is_none()).then(|| {
        let mut st = Steps(Vec::new());
        let npl = caps.npl_rd;
        let nn = n_ed.abs() / npl;
        if plastic {
            // The strong-axis plastic moment already reduced for shear (6.2.8), then for the axial force.
            let (mply, mplz) = (my_v, caps.mc_z_rd);
            let (mny, mnz, alpha, beta) = match m.geometry.clone() {
                Some(Ec3Geometry::I { h, b, tf, .. }) => {
                    let _ = h;
                    let a = ((m.a - 2.0 * b * tf) / m.a).min(0.5);
                    let mny = (mply * (1.0 - nn) / (1.0 - 0.5 * a)).min(mply);
                    let mnz = if nn <= a { mplz } else { mplz * (1.0 - ((nn - a) / (1.0 - a)).powi(2)) };
                    (mny, mnz, 2.0, (5.0 * nn).max(1.0))
                }
                Some(Ec3Geometry::Rhs { h, b, t }) => {
                    let aw = ((m.a - 2.0 * b * t) / m.a).min(0.5);
                    let af = ((m.a - 2.0 * h * t) / m.a).min(0.5);
                    let den = 1.0 - 1.13 * nn * nn;
                    let ab = if den <= 1.66 / 6.0 { 6.0 } else { 1.66 / den };
                    ((mply * (1.0 - nn) / (1.0 - 0.5 * aw)).min(mply), (mplz * (1.0 - nn) / (1.0 - 0.5 * af)).min(mplz), ab, ab)
                }
                Some(Ec3Geometry::Chs { .. }) => (mply * (1.0 - nn.powf(1.7)), mplz * (1.0 - nn.powf(1.7)), 2.0, 2.0),
                None => return refused(1.0, "6.2.9", "geometry", &[], st),
            };
            if nn >= 1.0 || !(mny > 0.0 && mnz > 0.0) {
                st.push("s.plastic", &[("n", n(nn, 3)), ("MNy", n(0.0, 2)), ("MNz", n(0.0, 2)), ("alpha", n(alpha, 2)), ("beta", n(beta, 2)), ("value", n(f64::INFINITY, 3))]);
                return outcome(f64::INFINITY, 1.0, "6.2.9.1", Map::new(), st);
            }
            let v = (my_ed / mny).powf(alpha) + (mz_ed / mnz).powf(beta);
            st.push("s.plastic", &[("n", n(nn, 3)), ("MNy", n(mny / KN, 2)), ("MNz", n(mnz / KN, 2)), ("alpha", n(alpha, 2)), ("beta", n(beta, 2)), ("value", n(v, 3))]);
            let mut o = outcome(v, 1.0, "6.2.9.1", vals(&[("MNyRd", mny / KN), ("MNzRd", mnz / KN)]), st);
            o.demand = v;
            o
        } else {
            let v = n_ed.abs() / caps.nc_rd + (my_ed + caps.e_n_y * n_ed.abs()) / caps.mc_y_rd + (mz_ed + caps.e_n_z * n_ed.abs()) / caps.mc_z_rd;
            st.push("s.elastic", &[("value", n(v, 3))]);
            let mut o = outcome(v, 1.0, if matches!(m.section_class, SectionClass::Class3) { "6.2.9.2" } else { "6.2.9.3" }, vals(&[("value", v)]), st);
            o.demand = v;
            o
        }
    });
    Ec3Checks { tension, compression, flexure_y, flexure_z, shear, interaction, section }
}
