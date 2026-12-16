//! Properties every CIRSOC 303 answer keeps, over a grid of channels, zeds, lengths, restraints
//! and demands: a pass is a pass of every check, more load never reads better, an unreadable
//! demand never passes, and the sizing only chooses what the checker itself passes.

use dedaliano_engine::postprocess::cold_formed::cirsoc303::*;
use dedaliano_engine::postprocess::cold_formed::sizing::*;
use serde_json::{json, Value};

fn geometries() -> Vec<Value> {
    let mut out = Vec::new();
    for shape in ["C", "Z"] {
        for (h, b, d) in [(100.0, 50.0, 15.0), (160.0, 60.0, 20.0), (200.0, 80.0, 30.0), (250.0, 80.0, 25.0), (120.0, 50.0, 0.0)] {
            for t in [1.6, 2.0, 3.2] {
                out.push(json!({ "shape": shape, "h": h, "b": b, "d": d, "t": t, "r": t }));
            }
        }
    }
    out
}

fn members() -> Vec<Value> {
    let mut out = Vec::new();
    for g in geometries() {
        for (length, lb) in [(3.0, 3.0), (6.0, 6.0), (6.0, 1.5)] {
            for twist in [true, false] {
                out.push(json!({ "geometry": g, "Fy": 235.0, "length": length, "kxLx": length, "kyLy": lb, "lbTop": lb, "lbBottom": lb, "torsionRestrained": twist, "connectionsChecked": true, "secondOrder": true }));
            }
        }
    }
    out
}

const DEMANDS: [[f64; 5]; 6] = [
    [0.0, 2.0, 0.0, 3.0, 0.0],
    [0.0, -2.5, 0.0, 2.0, 0.0],
    [5.0, 1.5, 0.2, 1.0, 0.1],
    [-8.0, 1.0, -0.3, 1.0, 0.0],
    [12.0, 0.0, 0.0, 0.0, 0.0],
    [0.0, 1.2, 0.4, 0.8, 0.3],
];

fn run(member: &Value, d: [f64; 5], k: f64) -> Cirsoc303CheckResult {
    let demand = Cirsoc303Demand { n: k * d[0], mx: k * d[1], my: k * d[2], vx: k * d[3], vy: k * d[4], label: None };
    check_member(&Cirsoc303CheckInput { member: serde_json::from_value(member.clone()).unwrap(), demands: vec![demand] })
}

#[test]
fn a_pass_is_every_check_evaluated_and_holding() {
    for m in members() {
        for d in DEMANDS {
            let r = run(&m, d, 1.0);
            if r.pass {
                assert!(r.refused.is_none() && r.unevaluated.is_empty(), "{m} {d:?}");
                assert!(r.checks.iter().all(|c| c.outcome.pass && c.outcome.not_evaluated.is_none()), "{m} {d:?}: {:?}", r.checks.iter().map(|c| (&c.id, c.outcome.pass)).collect::<Vec<_>>());
                assert!(r.unity_ratio <= 1.0 + 1e-12, "{m} {d:?}");
            }
            if r.refused.is_some() {
                assert!(!r.pass && r.checks.is_empty(), "{m} {d:?}");
            }
        }
    }
}

#[test]
fn more_load_never_reads_better() {
    for m in members() {
        for d in DEMANDS {
            let (lo, hi) = (run(&m, d, 1.0), run(&m, d, 1.7));
            if hi.pass {
                assert!(lo.pass, "{m} {d:?}: passes at 1.7 times the load and not at 1");
            }
            for c in lo.checks.iter().filter(|c| c.outcome.not_evaluated.is_none() && c.outcome.ratio.is_finite()) {
                if let Some(h) = hi.checks.iter().find(|h| h.id == c.id && h.outcome.not_evaluated.is_none()) {
                    assert!(h.outcome.ratio >= c.outcome.ratio - 1e-9, "{m} {d:?} {}: {} at 1, {} at 1.7", c.id, c.outcome.ratio, h.outcome.ratio);
                }
            }
        }
    }
}

#[test]
fn an_unreadable_demand_never_passes() {
    for m in members().into_iter().step_by(7) {
        for bad in [f64::NAN, f64::INFINITY] {
            for slot in 0..5 {
                let mut d = [1.0, 2.0, 0.1, 1.0, 0.1];
                d[slot] = bad;
                assert!(!run(&m, d, 1.0).pass, "{m}: {bad} at demand slot {slot}");
            }
        }
    }
}

#[test]
fn the_sizing_chooses_only_what_the_checker_passes_on_every_member() {
    let candidates: Vec<Value> = geometries().into_iter().enumerate().map(|(i, g)| json!({ "name": format!("S{i}"), "family": "T", "geometry": g })).collect();
    let group = |mu: f64| {
        json!([1.0, 0.6, 0.8].iter().enumerate().map(|(i, f)| json!({
            "member": { "elementId": i + 1, "Fy": 235.0, "length": 6.0, "lbTop": 2.0, "lbBottom": 6.0, "torsionRestrained": true, "connectionsChecked": true },
            "demands": [{ "mx": mu * f, "vx": 0.4 * mu * f }, { "mx": -0.5 * mu * f, "vx": 0.2 * mu * f }],
        })).collect::<Vec<_>>())
    };
    for mu in [1.0, 4.0, 9.0, 20.0] {
        let input: Cirsoc303SizingInput = serde_json::from_value(json!({ "members": group(mu), "candidates": candidates, "criteria": {} })).unwrap();
        let r = size_member(&input);
        let checked = |name: &str| {
            let g = &candidates.iter().find(|c| c["name"] == name).unwrap()["geometry"];
            input.members.iter().all(|sm| {
                let mut member = sm.member.clone();
                member.insert("geometry".into(), g.clone());
                check_member(&Cirsoc303CheckInput { member: serde_json::from_value(Value::Object(member)).unwrap(), demands: sm.demands.clone() }).pass
            })
        };
        for a in &r.alternatives {
            match a.status {
                CandidateStatus::Passes => assert!(checked(&a.name) && !a.ratio_is_lower_bound, "Mu {mu}: {} listed as passing", a.name),
                CandidateStatus::Fails | CandidateStatus::Incomplete | CandidateStatus::Refused => assert!(!checked(&a.name), "Mu {mu}: {} passes every member and is listed {:?}", a.name, a.status),
                CandidateStatus::Filtered => {}
            }
            if a.ratio_is_lower_bound {
                assert_eq!(a.status, CandidateStatus::Fails, "Mu {mu}: {}", a.name);
            }
        }
        let passing: Vec<_> = r.alternatives.iter().filter(|a| a.status == CandidateStatus::Passes).collect();
        assert_eq!(r.chosen.as_deref(), passing.first().map(|a| a.name.as_str()), "Mu {mu}");
        assert!(passing.windows(2).all(|w| w[0].mass.unwrap() <= w[1].mass.unwrap() + 1e-12), "Mu {mu}: passing sections out of weight order");
    }
}
