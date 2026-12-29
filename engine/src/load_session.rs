//! Load-only solve sessions: one immutable model and factorization, many RHSs.
//! Constraints retain the ordinary constrained solver rather than silently
//! entering the unconstrained prepared path; in 3D its solves share what that
//! solver builds from the structure alone.
use crate::solver::linear::{
    prepare_static_2d, prepare_static_3d, solve_2d, solve_3d, solve_3d_sharing, PreparedStatic2D, PreparedStatic3D,
};
use crate::types::*;
use wasm_bindgen::prelude::*;

enum State2D {
    Prepared(Box<PreparedStatic2D<'static>>),
    Constrained(Box<SolverInput>),
}
#[wasm_bindgen]
pub struct LoadSession2D {
    state: State2D,
}
#[wasm_bindgen]
impl LoadSession2D {
    #[wasm_bindgen(constructor)]
    pub fn new(input: JsValue) -> Result<LoadSession2D, JsValue> {
        LoadSession2D::from_input(crate::from_analysis_js(input)?).map_err(|e| JsValue::from_str(&e))
    }
    pub fn solve(&self, loads: JsValue) -> Result<JsValue, JsValue> {
        let result = self.solve_loads(&crate::from_analysis_js::<Vec<SolverLoad>>(loads)?).map_err(|e| JsValue::from_str(&e))?;
        crate::to_js_value(&result)
    }
}
impl LoadSession2D {
    pub fn from_input(mut input: SolverInput) -> Result<LoadSession2D, String> {
        crate::solver::linear::validate_input_2d(&input)?;
        input.loads.clear();
        let state = if input.constraints.is_empty() {
            State2D::Prepared(Box::new(prepare_static_2d(&input)?.into_owned()))
        } else {
            State2D::Constrained(Box::new(input))
        };
        Ok(Self { state })
    }
    pub fn solve_loads(&self, loads: &[SolverLoad]) -> Result<AnalysisResults, String> {
        match &self.state {
            State2D::Prepared(p) => p.solve_loads(loads),
            State2D::Constrained(input) => {
                let mut input = input.clone();
                input.loads = loads.to_vec();
                solve_2d(&input)
            }
        }
    }
}
enum State3D {
    Prepared(Box<PreparedStatic3D>),
    Constrained(Box<SolverInput3D>, Box<crate::solver::constraints::SharedStructure3D>),
}
#[wasm_bindgen]
pub struct LoadSession3D {
    state: State3D,
}
#[wasm_bindgen]
impl LoadSession3D {
    #[wasm_bindgen(constructor)]
    pub fn new(input: JsValue) -> Result<LoadSession3D, JsValue> {
        LoadSession3D::from_input(crate::from_analysis_js::<crate::types::units::ElasticInput3D>(input)?.into_legacy()).map_err(|e| JsValue::from_str(&e))
    }
    pub fn solve(&self, loads: JsValue) -> Result<JsValue, JsValue> {
        let result = self.solve_loads(&crate::from_analysis_js::<Vec<SolverLoad3D>>(loads)?).map_err(|e| JsValue::from_str(&e))?;
        crate::to_js_value(&result)
    }
}

impl TryFrom<SolverInput3D> for LoadSession3D {
    type Error = String;

    fn try_from(input: SolverInput3D) -> Result<Self, Self::Error> {
        Self::from_input_with_prepare(input, prepare_static_3d)
    }
}

impl LoadSession3D {
    pub fn from_input(input: SolverInput3D) -> Result<LoadSession3D, String> {
        Self::try_from(input)
    }
    fn from_input_with_prepare(mut input: SolverInput3D, mut prepare: impl FnMut(&SolverInput3D) -> Result<PreparedStatic3D, String>) -> Result<LoadSession3D, String> {
        crate::solver::linear::validate_input_3d(&input)?;
        let initial_loads = std::mem::take(&mut input.loads);
        let state = if input.constraints.is_empty() {
            let prepared = match prepare(&input) {
                Ok(prepared) => prepared,
                Err(original) => {
                    input.loads = initial_loads;
                    prepare(&input).map_err(|_| original)?
                },
            };
            State3D::Prepared(Box::new(prepared))
        } else {
            State3D::Constrained(Box::new(input), Box::default())
        };
        Ok(Self { state })
    }
    pub fn solve_loads(&self, loads: &[SolverLoad3D]) -> Result<AnalysisResults3D, String> {
        match &self.state {
            State3D::Prepared(p) => p.solve_loads(loads),
            State3D::Constrained(input, one_structure) => {
                let mut input = input.clone();
                input.loads = loads.to_vec();
                if input.curved_beams.is_empty() { solve_3d_sharing(&input, one_structure) } else { solve_3d(&input) }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn loaded_beam() -> SolverInput3D {
        serde_json::from_str(include_str!("../tests/fixtures/cantilever-3d-input.json")).unwrap()
    }

    #[test]
    fn a_tied_session_builds_its_structure_once_and_keeps_the_bits_of_each_solve() {
        let tied = |loads: serde_json::Value| -> SolverInput3D {
            serde_json::from_value(serde_json::json!({
                "nodes": {
                    "1": {"id":1,"x":0,"y":0,"z":0}, "2": {"id":2,"x":0,"y":0,"z":3},
                    "3": {"id":3,"x":4,"y":0,"z":0}, "4": {"id":4,"x":4,"y":0,"z":3}
                },
                "elements": {
                    "1": {"id":1,"type":"frame","nodeI":1,"nodeJ":2,"materialId":1,"sectionId":1},
                    "2": {"id":2,"type":"frame","nodeI":3,"nodeJ":4,"materialId":1,"sectionId":1}
                },
                "materials": {"1": {"id":1,"e":200000,"nu":0.3}},
                "sections": {"1": {"id":1,"a":0.01,"iy":0.0001,"iz":0.0002,"j":0.00001}},
                "supports": {
                    "1": {"nodeId":1,"rx":true,"ry":true,"rz":true,"rrx":true,"rry":true,"rrz":true},
                    "2": {"nodeId":3,"rx":true,"ry":true,"rz":true,"rrx":true,"rry":true,"rrz":true}
                },
                "constraints": [{"type":"rigidLink","masterNode":2,"slaveNode":4}],
                "loads": loads
            })).unwrap()
        };
        let push = |node: usize, fx: f64, fy: f64, fz: f64| serde_json::json!([{"type":"nodal","data":{"nodeId":node,"fx":fx,"fy":fy,"fz":fz,"mx":0,"my":0,"mz":0}}]);
        let sets = [push(2, 1.3, 0.2, -7.1), push(4, -0.4, 2.9, 0.6), push(2, 5.7, -1.1, -0.9)];
        let built = crate::solver::constraints::structures_built();
        let session = LoadSession3D::from_input(tied(sets[0].clone())).unwrap();
        let solved: Vec<_> = sets.iter().map(|loads| session.solve_loads(&tied(loads.clone()).loads).unwrap()).collect();
        assert_eq!(crate::solver::constraints::structures_built() - built, 1);
        for (together, loads) in solved.iter().zip(&sets) {
            let alone = solve_3d(&tied(loads.clone())).unwrap();
            assert!(alone.displacements.iter().any(|d| d.ux != 0.0));
            assert_eq!(serde_json::to_string(together).unwrap(), serde_json::to_string(&alone).unwrap());
        }
    }

    #[test]
    fn issue_1753_loaded_prepare_success_is_retained_after_unloaded_failure() {
        let input = loaded_beam();
        assert!(!input.loads.is_empty());
        let expected = prepare_static_3d(&input).unwrap().solve_loads(&input.loads).unwrap();
        let mut attempts = 0;
        let session = LoadSession3D::from_input_with_prepare(input.clone(), |candidate| {
            attempts += 1;
            if attempts == 1 {
                assert!(candidate.loads.is_empty());
                Err("unloaded preparation failed".into())
            } else {
                assert_eq!(serde_json::to_value(&candidate.loads).unwrap(), serde_json::to_value(&input.loads).unwrap());
                prepare_static_3d(candidate)
            }
        }).unwrap();
        assert_eq!(attempts, 2);
        let actual = session.solve_loads(&input.loads).unwrap();
        assert_eq!(serde_json::to_value(&actual.displacements).unwrap(), serde_json::to_value(&expected.displacements).unwrap());
        assert_eq!(serde_json::to_value(&actual.reactions).unwrap(), serde_json::to_value(&expected.reactions).unwrap());
        assert_eq!(serde_json::to_value(&actual.element_forces).unwrap(), serde_json::to_value(&expected.element_forces).unwrap());
    }

    #[test]
    fn issue_1753_failed_loaded_retry_preserves_original_error() {
        let input = loaded_beam();
        let mut attempts = 0;
        let error = LoadSession3D::from_input_with_prepare(input, |candidate| {
            attempts += 1;
            Err(if candidate.loads.is_empty() { "original failure" } else { "retry failure" }.into())
        }).err().unwrap();
        assert_eq!(attempts, 2);
        assert_eq!(error, "original failure");
    }
}
