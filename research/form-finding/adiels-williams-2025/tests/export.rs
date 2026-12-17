use form_finding_adiels_williams_2025::{
    cases::{build, Kind, Params},
    export,
    net::relax,
};

#[test]
fn every_case_opens_in_stabileo_with_its_surface_load() {
    for kind in [Kind::Principal, Kind::Asymptotic, Kind::Rhombi, Kind::CableNet, Kind::HangingShell] {
        let params = Params { step_size: 1, ..Params::paper(kind) };
        let model = build(&params).unwrap();
        let mut options = model.relax_options();
        options.tolerance = 1e-6;
        let (x, _) = relax(&model.net, model.initial(), options).unwrap();
        let input = export::engine_input(&model, &x, 30., 1.);
        let loads = input["loads"].as_array().unwrap();
        let free = (0..x.len()).filter(|&i| !model.net.fixed[i]).count();
        let total: f64 = loads.iter().map(|l| -l["data"]["fz"].as_f64().unwrap()).sum();
        let unloaded = free - loads.len();
        println!("{kind:?}: {} loads on {free} free nodes, total {total:.1} kN", loads.len());
        assert!(loads.iter().all(|l| l["data"]["fz"].as_f64().unwrap() < 0.), "{kind:?}");
        assert!(total > 100., "{kind:?}: total load {total}");
        assert!(unloaded * 10 < free, "{kind:?}: {unloaded} of {free} free nodes carry no load");
    }
}
