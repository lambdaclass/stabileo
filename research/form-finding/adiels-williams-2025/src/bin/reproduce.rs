use form_finding_adiels_williams_2025::{
    cases::{build, Kind, Params},
    export,
    net::Relaxation,
};
use serde_json::json;

fn main() {
    let output = std::env::args().nth(1).expect("output path");
    let params = Params { step_size: 1, ..Params::paper(Kind::Principal) };
    let model = build(&params).unwrap();
    let mut relax = Relaxation::new(&model.net, model.initial(), model.relax_options()).unwrap();
    let round = |v: f64| (v * 10.).round() / 10.;
    let frame = |r: &Relaxation| {
        json!({
            "iteration": r.iterations,
            "residual": if r.residual.is_finite() { json!(r.residual) } else { json!(null) },
            "positions": export::display(&model, &r.x).iter().flatten().map(|v| round(*v)).collect::<Vec<_>>(),
        })
    };
    let mut frames = vec![frame(&relax)];
    let mut next = 4usize;
    loop {
        let done = relax.step(next - relax.iterations);
        frames.push(frame(&relax));
        if done {
            break;
        }
        next = ((next as f64) * 1.45).ceil() as usize;
    }
    assert!(relax.converged());
    let defaults: serde_json::Map<String, serde_json::Value> = [Kind::Principal, Kind::Asymptotic, Kind::Rhombi, Kind::CableNet, Kind::HangingShell]
        .iter()
        .map(|k| {
            let v = serde_json::to_value(Params::paper(*k)).unwrap();
            (v["kind"].as_str().unwrap().to_string(), v)
        })
        .collect();
    let result = json!({
        "replay": {
            "params": params,
            "springs": model.net.springs.iter().flatten().collect::<Vec<_>>(),
            "cables": model.net.cables.iter().flatten().collect::<Vec<_>>(),
            "gridLine": model.net.springs.iter().map(|&[a, b]| export::on_grid_line(&model, a, b)).collect::<Vec<_>>(),
            "frames": frames,
            "history": relax.history,
        },
        "defaults": defaults,
    });
    std::fs::write(output, serde_json::to_string(&result).unwrap() + "\n").unwrap();
}
