//! Which specification the cold-formed checks read. CIRSOC 303-2009 comes from AISI S100-2001;
//! NCh 427/2:2019 adopts S100-12 and chapter F.4 of the NSR-10 adopts S100-07. The three share the
//! effective width method and differ in resistance factors, in the lip under a stress gradient, in
//! distortional buckling and in the limits of the R factor.
//!
//! Where the print of NCh 427/2 departs from S100 and from the NSR-10 (φt = 0,90 at rupture beside
//! Ω = 2,00; Ch = 0,04 in the fastened ETF row of a C; 430 in Eq. C3.1.4-12), the value of the other
//! two is used: it is the lower strength in each case.

use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::cirsoc303::{PHI_B_LTB, PHI_C, PHI_T, PHI_T_COMBINED, PHI_T_RUPTURE, PHI_V};
use super::effective::LipRule;
use super::is801;
use super::section::CfGeometry;
use crate::postprocess::cirsoc301_check::Msg;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub enum ColdFormedCode {
    #[default]
    #[serde(rename = "cirsoc303-2009")]
    Cirsoc303,
    #[serde(rename = "nch427-2-2019")]
    Nch4272,
    #[serde(rename = "nsr10-f4")]
    Nsr10F4,
    /// Working stresses, on its own checker (`is801.rs`).
    #[serde(rename = "is801-1975")]
    Is801,
    /// NBR 14762:2010: the widths and buckling curves of S100 with factors, shear and combined forces of its own.
    #[serde(rename = "nbr14762-2010")]
    Nbr14762,
}

/// The factor on each strength; 1/γ for a code that divides.
#[derive(Debug, Clone, Copy)]
pub struct Factors {
    pub tension: f64,
    pub rupture: f64,
    pub compression: f64,
    pub flexure: f64,
    pub shear: f64,
    pub tension_combined: f64,
}

/// Geometric limits of the R factor, mm and MPa.
pub struct RLimits {
    pub depth: f64,
    pub depth_to_flange: f64,
    pub min_flange: Option<f64>,
    pub max_fy: Option<f64>,
    pub min_fu_to_fy: Option<f64>,
}

/// CIRSOC 303 clause, NCh 427/2 clause, NSR-10 clause, NBR 14762 clause.
const CLAUSES: [(&str, &str, &str, &str); 35] = [
    ("B.1", "B1", "F.4.2.1", "9.1.2"),
    ("B.1.1", "B1.1", "F.4.2.1.1", "Tabela 4"),
    ("B.1.2", "B1.2", "F.4.2.1.2", "Tabela 4"),
    ("B.2.1", "B2.1", "F.4.2.2.1", "9.2.2"),
    ("B.2.3", "B2.3", "F.4.2.2.3", "Tabela 5"),
    ("B.3.1", "B3.1", "F.4.2.3.1", "Tabela 6"),
    ("B.3.2", "B3.2", "F.4.2.3.2", "Tabela 6"),
    ("B.4.2", "B4", "F.4.2.4", "9.2.3"),
    ("C.2", "C2", "F.4.3.2", "9.6.2"),
    ("C.2(c)", "C2", "F.4.3.2(c)", "9.6.2"),
    ("C.3.1", "C3.1", "F.4.3.3.1", "9.8.2"),
    ("C.3.1.1", "C3.1.1", "F.4.3.3.1.1", "9.8.2.1"),
    ("C.3.1.2.1", "C3.1.2.1", "F.4.3.3.1.2.1", "9.8.2.2"),
    ("C.3.1.3", "D6.1.1", "F.4.4.6.1.1", "Anexo F"),
    ("C.3.1.4", "C3.1.2.1", "F.4.3.3.1.2.1", "9.8.2.2"),
    ("dist.flexure", "C3.1.4", "F.4.3.3.1.4", "9.8.2.3"),
    ("dist.compression", "C4.2", "F.4.3.4.2", "9.7.3"),
    ("C.3.2.1", "C3.2.1", "F.4.3.3.2.1", "9.8.3"),
    ("C.3.2.1-2", "C3.2.1-2", "F.4.3.3-45", "9.8.3"),
    ("C.3.2.1-3", "C3.2.1-3", "F.4.3.3-46", "9.8.3"),
    ("C.3.2.1-4", "C3.2.1-4b", "F.4.3.3-47b", "9.8.3"),
    ("C.3.3", "C3.3.2", "F.4.3.3.3.1", "9.8.4"),
    ("C.3.4.1", "C3.4.1", "F.4.3.3.4.1", "Anexo D"),
    ("C.3-3", "C3.4.1-2", "F.4.3.3-2", "Anexo D"),
    ("C.3-4", "C3.4.1-3", "F.4.3.3-3", "Anexo D"),
    ("C.3.5", "C3.5.2", "F.4.3.3.5.1", "Anexo D"),
    ("C.4", "C4.1", "F.4.3.4.1", "9.7.2"),
    ("C.4.2", "C4.1.2", "F.4.3.4.1.2", "9.7.2.2"),
    ("C.4.3", "C4.1.3", "F.4.3.4.1.3", "9.7.2.1"),
    ("C.5", "C5", "F.4.3.5", "9.9"),
    ("C.5.1", "C5.1.2", "F.4.3.5.1.1", "9.9"),
    ("C.5.2.1", "C5.2.2", "F.4.3.5.2.1", "9.9"),
    ("table.k", "B4-1", "F.4.2.4-1", "9.2.3"),
    ("table.r", "D6.1.1-1", "F.4.4.6-1", "Anexo F"),
    ("C.4(c)", "C4", "F.4.3.4", "9.7.4"),
];

/// The step texts that name a clause of CIRSOC 303, with the clause they stand on. Under the other
/// two codes the text is `s100.<key>` and carries the clause as `cl`.
const REWORDED: [(&str, &str); 38] = [
    ("b.edge", "B.4.2"),
    ("b.gradient", "B.2.3"),
    ("b1.web", "B.1.2"),
    ("b1.flangeLipped", "B.1.1"),
    ("b1.flangeFree", "B.1.1"),
    ("b1.lip", "B.1.1"),
    ("c311.title", "C.3.1.1"),
    ("c311.continuous", "C.3.1.1"),
    ("c311.weakWeb", "C.3.1.1"),
    ("c311.weakTips", "C.3.1.1"),
    ("c311.tipsCriterion", "B.4.2"),
    ("c313.title", "C.3.1.3"),
    ("c313.panel", "C.3.1.3"),
    ("c313.lip", "C.3.1.3"),
    ("c313.dt", "C.3.1.3"),
    ("c313.wt", "C.3.1.3"),
    ("c313.span", "C.3.1.3"),
    ("c313.spanRatio", "C.3.1.3"),
    ("c313.spanRatioUnknown", "C.3.1.3"),
    ("c313.r", "table.r"),
    ("ltb.title", "C.3.1.2.1"),
    ("ltb.fc", "C.3.1.2.1"),
    ("c42", "C.4.2"),
    ("c43", "C.4.3"),
    ("c4.fn", "C.4"),
    ("c2.yield", "C.2"),
    ("c2.rupture", "C.2"),
    ("c31.torsion", "C.3.1"),
    ("c33", "C.3.3"),
    ("c5", "C.5"),
    ("note.torsionRestrained", "C.3.1"),
    ("refuse.lipOutsideTable", "table.k"),
    ("refuse.cripplingFastenedUnstiffened", "C.3.4.1"),
    ("refuse.cripplingLimits", "C.3.4.1"),
    ("refuse.connection", "C.2(c)"),
    ("refuse.secondOrder", "C.5.2.1"),
    ("c35", "C.3.5"),
    ("c4.klr", "C.4(c)"),
];

impl ColdFormedCode {
    /// The codes that adopt S100-07 or later: distortional buckling, B3.2, the 0,91/1,33 φ interaction.
    pub fn is_s100(self) -> bool {
        matches!(self, ColdFormedCode::Nch4272 | ColdFormedCode::Nsr10F4 | ColdFormedCode::Nbr14762)
    }

    /// φb of the effective section when the compressed flange is stiffened.
    pub fn phi_b_stiffened(self) -> f64 {
        match self {
            ColdFormedCode::Nch4272 => 0.90,
            ColdFormedCode::Nbr14762 => 1.0 / 1.10,
            _ => 0.95,
        }
    }

    pub fn factors(self) -> Factors {
        match self {
            ColdFormedCode::Nbr14762 => {
                Factors { tension: 1.0 / 1.10, rupture: 1.0 / 1.35, compression: 1.0 / 1.20, flexure: 1.0 / 1.10, shear: 1.0 / 1.10, tension_combined: 1.0 / 1.10 }
            }
            _ => Factors { tension: PHI_T, rupture: PHI_T_RUPTURE, compression: PHI_C, flexure: PHI_B_LTB, shear: PHI_V, tension_combined: PHI_T_COMBINED },
        }
    }

    pub fn lip_rule(self) -> LipRule {
        match self {
            ColdFormedCode::Nbr14762 => LipRule::CompressedWidth,
            _ if self.is_s100() => LipRule::Gradient,
            _ => LipRule::Uniform,
        }
    }

    /// The effective widths a service deflection is read on.
    pub fn deflection_rule(self, g: &CfGeometry, fy: f64) -> LipRule {
        match self {
            ColdFormedCode::Is801 => LipRule::WorkingStress { lip_stiffens: is801::lip_stiffens(g, fy), deflection: true },
            _ => self.lip_rule(),
        }
    }

    /// Least bearing length of the web crippling tables, mm.
    pub fn min_bearing(self) -> f64 {
        if self.is_s100() { 19.0 } else { 20.0 }
    }

    pub fn r_limits(self) -> RLimits {
        match self {
            ColdFormedCode::Nch4272 => RLimits { depth: 305.0, depth_to_flange: 5.5, min_flange: Some(54.0), max_fy: None, min_fu_to_fy: Some(1.08) },
            _ => RLimits { depth: 292.0, depth_to_flange: 4.5, min_flange: None, max_fy: Some(410.0), min_fu_to_fy: None },
        }
    }

    pub fn clause(self, cirsoc: &str) -> String {
        let row = CLAUSES.iter().find(|(c, ..)| *c == cirsoc);
        match (self, row) {
            (ColdFormedCode::Nch4272, Some((_, c, _, _))) | (ColdFormedCode::Nsr10F4, Some((_, _, c, _))) | (ColdFormedCode::Nbr14762, Some((_, _, _, c))) => (*c).into(),
            _ => cirsoc.into(),
        }
    }

    /// A message of the CIRSOC 303 reading in this code's own clauses.
    pub fn reword(self, m: Msg) -> Msg {
        if !self.is_s100() {
            return m;
        }
        let Msg { key, mut params } = m;
        for name in ["clause", "table", "eq"] {
            if let Some(Value::String(c)) = params.get(name) {
                let own = self.clause(c);
                params.insert(name.into(), Value::String(own));
            }
        }
        for v in params.values_mut() {
            let nested = v.get("key").is_some().then(|| serde_json::from_value::<Msg>(v.clone()).ok()).flatten();
            if let Some(inner) = nested {
                *v = serde_json::to_value(self.reword(inner)).unwrap_or(Value::Null);
            }
        }
        match REWORDED.iter().find(|(k, _)| key == format!("c303.{k}")) {
            Some((k, on)) => {
                params.insert("cl".into(), Value::String(self.clause(on)));
                Msg { key: format!("s100.{k}"), params }
            }
            None => Msg { key, params },
        }
    }
}
