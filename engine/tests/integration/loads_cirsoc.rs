//! Load generation in the engine (`loads`): CIRSOC 101 combinations and INPRES-CIRSOC 103.
//! The clause-by-clause verification is in the web differential tests against the oracle that
//! #292 verified (testing/docs/LOADS.md); these pin the printed values directly.

use dedaliano_engine::loads::cirsoc101_combinations::*;
use dedaliano_engine::loads::cirsoc103_seismic::*;

fn labels(c: &[Combination]) -> Vec<(String, Vec<(LoadSymbol, f64)>)> {
    c.iter().map(|c| (c.id.clone(), c.terms.iter().map(|t| (t.symbol, t.factor)).collect())).collect()
}

#[test]
fn dead_and_live_give_combinations_1_and_2() {
    let i = CombinationInputs { present: Present { l: true, ..Default::default() }, ..Default::default() };
    let c = generate_combinations(&i);
    assert_eq!(labels(&c), vec![
        ("1".into(), vec![(LoadSymbol::D, 1.4)]),
        ("2".into(), vec![(LoadSymbol::D, 1.2), (LoadSymbol::L, 1.6)]),
    ]);
}

#[test]
fn wind_and_earthquake_are_never_together() {
    let i = CombinationInputs { present: Present { l: true, w: true, e: true, s: true, lr: true, ..Default::default() }, ..Default::default() };
    for c in generate_combinations(&i) {
        let has = |s| c.terms.iter().any(|t| t.symbol == s);
        assert!(!(has(LoadSymbol::W) && has(LoadSymbol::E)), "{}", c.id);
    }
}

#[test]
fn exception_1_halves_l_at_lo_5_but_not_above() {
    let mut i = CombinationInputs { present: Present { l: true, w: true, ..Default::default() }, max_lo_knm2: Some(5.0), ..Default::default() };
    assert_eq!(live_load_factor_in_companion(&i).0, 0.5);
    i.max_lo_knm2 = Some(5.01);
    assert_eq!(live_load_factor_in_companion(&i).0, 1.0);
    i.max_lo_knm2 = Some(3.0);
    i.has_garage_or_public_assembly = true;
    assert_eq!(live_load_factor_in_companion(&i).0, 1.0);
}

#[test]
fn seismic_companions_keep_flat_roof_and_physical_snow_separate() {
    for (lo, assembly, f1, live) in [
        (3.0, false, 0.25, 0.5),
        (5.0, false, 0.25, 0.5),
        (5.01, false, 0.25, 1.0),
        (3.0, true, 0.25, 1.0),
        (3.0, false, 0.75, 0.75),
    ] {
        for f2 in [None, Some(0.2), Some(0.7)] {
            let i = CombinationInputs {
                present: Present { l: true, s: true, e: true, ..Default::default() },
                max_lo_knm2: Some(lo),
                has_garage_or_public_assembly: assembly,
                seismic_companions: Some(SeismicCompanions { f1: Some(f1), f2 }),
                not_acting: Some(false),
                ..Default::default()
            };
            let c = generate_combinations(&i);
            let terms = |id: &str| serde_json::to_value(&c.iter().find(|c| c.id == id).unwrap().terms).unwrap();
            assert_eq!(terms("5"), serde_json::json!([
                { "symbol": "D", "factor": 1.2 },
                { "symbol": "E", "factor": 1.0 },
                { "symbol": "L", "factor": live },
                { "symbol": "S", "factor": 0.2, "snowBasis": "flatRoof" }
            ]));
            if let Some(snow) = f2 {
                assert_eq!(terms("5-seismic"), serde_json::json!([
                    { "symbol": "D", "factor": 1.2 },
                    { "symbol": "E", "factor": 1.0 },
                    { "symbol": "L", "factor": live },
                    { "symbol": "S", "factor": snow }
                ]));
            } else {
                assert!(!c.iter().any(|c| c.id == "5-seismic"));
            }
            assert_eq!(terms("7"), serde_json::json!([
                { "symbol": "D", "factor": 0.9 },
                { "symbol": "E", "factor": 1.0 }
            ]));
            let without_snow = CombinationInputs { present: Present { s: false, ..i.present }, ..i };
            let c = generate_combinations(&without_snow);
            assert!(!c.iter().any(|c| c.id == "5-seismic"));
            let five = c.iter().find(|c| c.id == "5").unwrap();
            assert_eq!(serde_json::to_value(&five.terms).unwrap(), serde_json::json!([
                { "symbol": "D", "factor": 1.2 },
                { "symbol": "E", "factor": 1.0 },
                { "symbol": "L", "factor": live }
            ]));
        }
    }
}

#[test]
fn table_3_1_spectrum_zone_4_type_1() {
    let SpectrumOutcome::Spectrum { spectrum: s } = design_spectrum(&SpectrumInputs { zone: 4, site: SiteClass::SB, na: None, nv: None }) else { panic!() };
    // Ca = 0,37·1,0, Cv = 0,51·1,2, T2 = Cv/(2,5·Ca), T1 = 0,2·T2.
    assert_eq!(s.ca, 0.37);
    assert!((s.cv - 0.51 * 1.2).abs() < 1e-15);
    assert!((s.t2 - 0.612 / (2.5 * 0.37)).abs() < 1e-15);
    assert!((s.t1 - 0.2 * s.t2).abs() < 1e-15);
    assert!(s.fault_proximity_assumed);
    assert_eq!(s.t3, 13.0);
    // Continuity at T1 and T2.
    assert!((spectral_ordinate(s.t1, &s) - 2.5 * s.ca).abs() < 1e-12);
    assert!((spectral_ordinate(s.t2 + 1e-12, &s) - 2.5 * s.ca).abs() < 1e-9);
}

#[test]
fn zone_0_and_site_sf_are_refused() {
    assert!(matches!(design_spectrum(&SpectrumInputs { zone: 0, site: SiteClass::SB, na: None, nv: None }), SpectrumOutcome::Blocked { .. }));
    assert!(matches!(design_spectrum(&SpectrumInputs { zone: 2, site: SiteClass::SF, na: None, nv: None }), SpectrumOutcome::Blocked { .. }));
}

#[test]
fn static_method_values() {
    // Ta = 0,0466·20^0,9; Cu(0,20) = 1,60 + 0,5·(1,45 − 1,60).
    let p = design_period(20.0, "concreteMomentFrame", None, 0.20).unwrap();
    assert!((p.ta - 0.0466 * 20f64.powf(0.9)).abs() < 1e-15);
    assert!((p.cu - 1.525).abs() < 1e-12);
    // [6.11]: forces proportional to W·h, summing to V0.
    let d = distribute_in_height(&[MassLevel { h: 3.0, w: 100.0 }, MassLevel { h: 6.0, w: 100.0 }], 90.0, 0.3, Some(0.5));
    assert!(!d.top_heavy);
    assert!((d.forces[0].2 - 30.0).abs() < 1e-12 && (d.forces[1].2 - 60.0).abs() < 1e-12);
    // Tabla 2.5: group A in zone 4 above 30 m needs the dynamic method.
    let regular = Regularity { plan: "regular", height: Some("regular"), reentrant_corners: false, non_orthogonal: false };
    let a = static_method_applicable(4, "A", 31.0, 10, &regular, None, None);
    assert!(!a.allowed && a.dynamic_required);
}

/// Tabla 2.5 reads Tabla 2.4 too: a weak storey (line 5b) shuts the static method in zones 3 and 4 and
/// only asks for the storey strength of §8.3.1.4 in zones 0 to 2; mass or geometry irregularity shuts it
/// everywhere; group Ao needs line 1a in height in every zone and in plan only in zones 3 and 4.
#[test]
fn static_method_reads_height_regularity() {
    let reg = |plan, height, reentrant_corners, non_orthogonal| Regularity { plan, height, reentrant_corners, non_orthogonal };
    let has = |a: &Applicability, k: &str| a.reasons.iter().any(|r| r == k);
    let weak = static_method_applicable(4, "B", 20.0, 6, &reg("regular", Some("weakStorey"), false, false), None, None);
    assert!(!weak.allowed && has(&weak, "weakStorey"));
    let weak_low = static_method_applicable(2, "B", 20.0, 6, &reg("regular", Some("weakStorey"), false, false), None, None);
    assert!(weak_low.allowed && has(&weak_low, "weakStoreyStrength"));
    for zone in [1, 4] {
        let mass = static_method_applicable(zone, "B", 20.0, 6, &reg("regular", Some("irregular"), false, false), None, None);
        assert!(!mass.allowed && has(&mass, "heightIrregular"));
        let ao = static_method_applicable(zone, "Ao", 11.0, 4, &reg("regular", Some("medium"), false, false), None, None);
        assert!(!ao.allowed && has(&ao, "aoHeightMedium"));
    }
    assert!(static_method_applicable(2, "Ao", 11.0, 4, &reg("medium", Some("regular"), false, false), None, None).allowed);
    assert!(!static_method_applicable(4, "Ao", 11.0, 4, &reg("medium", Some("regular"), false, false), None, None).allowed);
    let corners = reg("regular", Some("regular"), true, false);
    assert!(!static_method_applicable(4, "A", 20.0, 6, &corners, None, None).allowed);
    assert!(static_method_applicable(4, "B", 20.0, 6, &corners, None, None).allowed);
    assert!(static_method_applicable(2, "A", 20.0, 6, &corners, None, None).allowed);
    let skew = reg("regular", Some("regular"), false, true);
    assert!(!static_method_applicable(4, "Ao", 11.0, 4, &skew, None, None).allowed);
    assert!(static_method_applicable(4, "A", 20.0, 6, &skew, None, None).allowed);
    let unsaid = static_method_applicable(4, "B", 20.0, 6, &reg("regular", None, false, false), None, None);
    assert!(unsaid.allowed && has(&unsaid, "heightRegularAssumed"));
    assert!(static_method_applicable(4, "B", 8.5, 3, &reg("irregular", Some("irregular"), true, true), None, None).allowed);
}

/// #580: with H, the principal load not acting is a combination of its own. 1,2 D + 1,6 H is not
/// between 1,4 D and 1,2 D + 1,6 L + 1,6 H when D and H act in opposite senses, so whatever the
/// sense of H, the set reaches it; and 0,9 D + 1,6 H with the wind away.
#[test]
fn with_earth_pressure_the_principal_load_not_acting_is_generated() {
    let has = |c: &[Combination], want: &[(LoadSymbol, f64)]| {
        c.iter().any(|c| {
            let t: Vec<_> = c.terms.iter().filter(|t| t.factor != 0.0).map(|t| (t.symbol, t.factor)).collect();
            t.len() == want.len() && want.iter().all(|w| t.contains(w))
        })
    };
    for action in [EarthPressureAction::Adds, EarthPressureAction::Unknown] {
        let i = CombinationInputs {
            present: Present { l: true, w: true, h: true, ..Default::default() },
            earth_pressure_action: Some(action),
            ..Default::default()
        };
        let c = generate_combinations(&i);
        assert!(has(&c, &[(LoadSymbol::D, 1.2), (LoadSymbol::H, 1.6)]), "{action:?}: {:?}", labels(&c));
        assert!(has(&c, &[(LoadSymbol::D, 0.9), (LoadSymbol::H, 1.6)]), "{action:?}: {:?}", labels(&c));
    }
    // With H and neither wind nor earthquake: 0,9 D + 1,6 H all the same (6 and 7 with W, E not acting).
    let i = CombinationInputs {
        present: Present { l: true, h: true, ..Default::default() },
        earth_pressure_action: Some(EarthPressureAction::Adds),
        ..Default::default()
    };
    let c = generate_combinations(&i);
    assert!(has(&c, &[(LoadSymbol::D, 0.9), (LoadSymbol::H, 1.6)]), "{:?}", labels(&c));
    // Without H, nothing changes: the principal stays in every combination that prints it.
    let i = CombinationInputs { present: Present { l: true, ..Default::default() }, ..Default::default() };
    assert!(!has(&generate_combinations(&i), &[(LoadSymbol::D, 1.2)]));
}
