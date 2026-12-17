use form_finding_adiels_williams_2025::{
    cases::{build, Model, Params},
    export, metrics,
    net::{Relaxation, P3},
    newton,
};
use serde_json::json;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct Simulation {
    model: Model,
    relax: Relaxation,
    newton_threshold: f64,
    newton_done: bool,
    warm: bool,
    restarted: bool,
}

fn err(e: impl ToString) -> JsError {
    JsError::new(&e.to_string())
}

#[wasm_bindgen]
impl Simulation {
    #[wasm_bindgen(constructor)]
    pub fn new(params: &str) -> Result<Simulation, JsError> {
        let params: Params = serde_json::from_str(params).map_err(err)?;
        let model = build(&params).map_err(err)?;
        let mut options = model.relax_options();
        options.tolerance = 1e-9;
        options.max_iterations = 400_000;
        let relax = Relaxation::new(&model.net, model.initial(), options).map_err(err)?;
        Ok(Simulation { model, relax, newton_threshold: 0.1, newton_done: false, warm: false, restarted: false })
    }

    pub fn topology(&self) -> String {
        let m = &self.model;
        let grid_line: Vec<bool> = m.net.springs.iter().map(|&[a, b]| export::on_grid_line(m, a, b)).collect();
        let f = metrics::fields(m, &self.relax.x);
        json!({
            "kind": m.params.kind,
            "nodes": m.net.len(),
            "springs": m.net.springs.iter().flatten().collect::<Vec<_>>(),
            "cables": m.net.cables.iter().flatten().collect::<Vec<_>>(),
            "cells": f.cells.iter().flatten().collect::<Vec<_>>(),
            "gridLine": grid_line,
            "fixed": m.net.fixed,
            "supports": m.supports,
            "inverted": m.inverted,
            "cableTension": m.net.cable_tensions.first().copied().unwrap_or(0.),
        })
        .to_string()
    }

    pub fn positions(&self) -> Vec<f64> {
        export::display(&self.model, &self.relax.x).into_iter().flatten().collect()
    }

    pub fn set_positions(&mut self, flat: &[f64]) -> Result<(), JsError> {
        if flat.len() != 3 * self.relax.x.len() || flat.iter().any(|v| !v.is_finite()) {
            return Err(err("position count mismatch"));
        }
        let sign = if self.model.inverted { -1. } else { 1. };
        for (k, p) in self.relax.x.iter_mut().enumerate() {
            if !self.model.net.fixed[k] {
                *p = [flat[3 * k], flat[3 * k + 1], sign * flat[3 * k + 2]];
            }
        }
        self.relax.v = vec![[0.; 3]; self.relax.x.len()];
        self.warm = true;
        Ok(())
    }

    pub fn step(&mut self, iterations: usize) -> bool {
        let mut done = self.relax.step(iterations);
        if self.warm && !self.relax.converged() && (self.relax.iterations > 8000 || !(self.relax.residual < 1e6)) {
            let options = self.relax.options;
            if let Ok(fresh) = Relaxation::new(&self.model.net, self.model.initial(), options) {
                self.relax = fresh;
                self.warm = false;
                self.newton_threshold = 0.1;
                self.restarted = true;
                done = self.relax.step(iterations);
            }
        }
        let newton_applies = !self.model.net.film.active() && self.model.net.shear.is_empty();
        if done || self.newton_done || !newton_applies || !(self.relax.residual < self.newton_threshold) || (!self.warm && self.relax.iterations < 1500) {
            return done;
        }
        match newton::solve(&self.model.net, self.relax.x.clone(), self.relax.options.tolerance, 30) {
            Ok((x, outcome)) => {
                self.newton_done = true;
                self.relax.x = x;
                self.relax.v = vec![[0.; 3]; self.relax.x.len()];
                self.relax.residual = outcome.residual;
                self.relax.history.push([self.relax.iterations as f64, outcome.residual]);
                true
            }
            Err(_) => {
                self.newton_threshold = self.relax.residual / 10.;
                false
            }
        }
    }

    pub fn restarted(&self) -> bool {
        self.restarted
    }

    pub fn newton_used(&self) -> bool {
        self.newton_done
    }

    pub fn residual(&self) -> f64 {
        self.relax.residual
    }

    pub fn iterations(&self) -> usize {
        self.relax.iterations
    }

    pub fn converged(&self) -> bool {
        self.relax.converged()
    }

    pub fn history(&self) -> Vec<f64> {
        self.relax.history.iter().flatten().copied().collect()
    }

    pub fn fields(&self) -> String {
        let m = &self.model;
        let x: &[P3] = &self.relax.x;
        let f = metrics::fields(m, x);
        let s = metrics::summary(m, x, &f);
        let (springs, _) = m.net.member_forces(x);
        let (_, node_residual) = m.net.residual(x);
        let scale = m.net.force_scale(x);
        let clean = |v: &[f64]| v.iter().map(|x| if x.is_finite() { *x } else { f64::NAN }).collect::<Vec<_>>();
        json!({
            "eMinusG": clean(&f.e_minus_g),
            "fRatio": clean(&f.f_ratio),
            "minStress": clean(&f.min_stress),
            "interiorCell": f.interior_cell,
            "meanCurvature": f.mean_curvature.iter().map(|v| if v.is_finite() { json!(v) } else { json!(null) }).collect::<Vec<_>>(),
            "twist": f.twist.iter().map(|v| if v.is_finite() { json!(v) } else { json!(null) }).collect::<Vec<_>>(),
            "springForce": springs,
            "nodeResidual": node_residual.iter().map(|r| r / scale).collect::<Vec<_>>(),
            "summary": s,
        })
        .to_string()
    }

    pub fn dxf(&self) -> String {
        export::dxf(&self.model, &self.relax.x)
    }

    pub fn engine_model(&self, span_m: f64) -> String {
        export::engine_input(&self.model, &self.relax.x, span_m, 1.).to_string()
    }
}
