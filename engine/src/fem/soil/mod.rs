//! The ground as a plane continuum that yields, analysed in stages: stresses at rest, digging
//! and filling, walls and anchors, loads, water levels, and the factor of safety by dividing
//! the strength until it fails.

pub mod input;
pub mod result;
mod site;
mod stage;
mod water;

pub use input::SoilInput;
pub use result::{MeshResult, SoilResult};

use input::{PoreInput, StageKind};
use result::Collector;
use site::Site;
use stage::{Config, State, Waters};

/// The mesh of a ground model, with its plates, anchors and fixities, for drawing it.
pub fn preview(input: &SoilInput) -> Result<MeshResult, String> {
    input.validate()?;
    Ok(result::mesh(&Site::build(input)?, input))
}

/// Analyse the stages in order. A stage that cannot be carried through is reported with the
/// fraction it reached, and the stages that start from it are not run.
pub fn analyze(input: &SoilInput) -> Result<SoilResult, String> {
    input.validate()?;
    let site = Site::build(input)?;
    let waters = Waters::of(input);
    let collector = Collector::new(input);
    let mut done: Vec<Option<(State, Config)>> = Vec::with_capacity(input.stages.len());
    let mut stages = Vec::with_capacity(input.stages.len());
    for (k, stage) in input.stages.iter().enumerate() {
        let parent = match &stage.from {
            Some(id) => input.stages[..k].iter().position(|s| &s.id == id),
            None => input.stages[..k].iter().rposition(|s| s.kind != StageKind::Safety),
        };
        if let Some(p) = parent.filter(|&p| done[p].is_none()) {
            stages.push(collector.skipped(&site, input, stage, format!("Not analysed: stage \"{}\", which it starts from, was not completed", input.stages[p].id)));
            done.push(None);
            continue;
        }
        let before = parent.and_then(|p| done[p].as_ref());
        let (state, config, run) = match stage.kind {
            StageKind::K0 => {
                let config = Config::of(input, &site, stage);
                let mut state = stage::enter(&site, input, &config, None, false)?;
                stage::at_rest(&site, input, &waters, &config, &mut state);
                let unbalance = stage::unbalance(&site, input, &waters, &stage.id, &config, &mut state)?;
                let message = (unbalance > 0.02).then(|| format!("The stresses set from the depth leave {:.0} % of the weight out of balance: the ground or its layers are not level. The next stage balances it; finding the stresses by gravity avoids it", 100.0 * unbalance));
                (state, config, stage::Run { completed: true, reached: 1.0, unbalance, message, ..Default::default() })
            }
            StageKind::Gravity => {
                let config = Config { pore: PoreInput::Drained, ..Config::of(input, &site, stage) };
                let state = stage::enter(&site, input, &config, None, false)?;
                let (mut state, run) = stage::plastic(&site, input, &waters, &stage.id, &config, state)?;
                state.u.fill(0.0);
                (state, config, run)
            }
            StageKind::Plastic => {
                let config = Config::of(input, &site, stage);
                let state = stage::enter(&site, input, &config, before.map(|(state, _)| state), stage.reset_displacements)?;
                let (state, run) = stage::plastic(&site, input, &waters, &stage.id, &config, state)?;
                (state, config, run)
            }
            StageKind::Safety => {
                let (state, config) = before.expect("a safety stage starts from one before it");
                let config = config.held();
                let (state, run) = stage::safety(&site, input, &waters, &stage.id, &config, state.clone())?;
                (state, config, run)
            }
        };
        let completed = run.completed;
        stages.push(collector.stage(&site, input, &waters, stage, &config, &state, run));
        done.push((completed && stage.kind != StageKind::Safety).then_some((state, config)));
    }
    Ok(SoilResult { mesh: result::mesh(&site, input), stages })
}
