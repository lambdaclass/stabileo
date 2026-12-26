//! Synthetic, planar, pin-jointed comparison. Units m, kN, MPa unless named.
pub mod chs;
use dedaliano_engine::{solver::linear, types::*};
use serde::{Deserialize, Serialize};

pub const PANELS: usize = 10;
pub const STRIDE: usize = PANELS + 1;
pub const MID: usize = STRIDE + PANELS / 2;
pub const SIZES: [u32; 6] = [600, 1000, 1500, 2200, 3200, 4600];
pub const E: f64 = 200_000.0;
pub const DENSITY: f64 = 7850.;
pub const GRAVITY: f64 = 0.00981;

#[derive(Debug, Clone, Copy, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Brief {
    pub span: f64,
    pub depth: f64,
    pub lift: f64,
    pub gravity: f64,
    pub uplift: f64,
}

#[derive(Clone, Serialize)]
pub struct Model {
    pub nodes: Vec<[f64; 2]>,
    pub bars: Vec<[usize; 2]>,
    pub areas: Vec<f64>,
    pub lengths: Vec<f64>,
    pub mass: f64,
}

#[derive(Debug, Serialize)]
pub struct Response {
    pub loads: Vec<f64>,
    pub reactions: [f64; 2],
    pub axial: Vec<f64>,
    pub uz: Vec<f64>,
    pub residual: f64,
    pub warnings: Vec<String>,
}

impl Brief {
    pub fn grid(self) -> Result<Vec<[f64; 2]>, String> {
        if !(20.0..=40.0).contains(&self.span)
            || !(2.5..=6.).contains(&self.depth)
            || !(0.0..=2.0).contains(&self.lift)
            || !(1.0..=50.).contains(&self.gravity)
            || !(1.0..=50.).contains(&self.uplift)
        {
            return Err("outside the synthetic study range".into());
        }
        let mut nodes = vec![];
        for roof in [false, true] {
            for i in 0..STRIDE {
                let z = if roof {
                    self.depth + 0.24 * i.min(PANELS - i) as f64
                } else if (4..=6).contains(&i) {
                    self.lift
                } else {
                    0.
                };
                nodes.push([self.span * i as f64 / PANELS as f64, z]);
            }
        }
        Ok(nodes)
    }

    // Tributary lengths of a uniform line load and asymmetric suction.
    pub fn loads(self, suction: bool) -> Vec<f64> {
        let mut loads = vec![0.; 2 * STRIDE];
        for i in 0..PANELS {
            let q = if !suction {
                -self.gravity
            } else if i < PANELS / 2 {
                self.uplift
            } else {
                0.4 * self.uplift
            };
            for end in [i, i + 1] {
                loads[STRIDE + end] += q * self.span / (2 * PANELS) as f64;
            }
        }
        loads
    }

    pub fn layout(self, mask: u8, sizes: [u32; 3]) -> Result<Model, String> {
        if mask >= 32 || !sizes.iter().all(|s| SIZES.contains(s)) {
            return Err("unknown catalogue design".into());
        }
        let mut bars = vec![];
        let mut areas = vec![];
        let mut add = |i, j, group: usize| {
            bars.push([i, j]);
            areas.push(sizes[group] as f64 * 1e-6);
        };
        for i in 0..PANELS {
            add(i + STRIDE, i + STRIDE + 1, 0);
            add(i, i + 1, 1);
            let reflected = i >= PANELS / 2;
            let flip = mask & (1 << i.min(PANELS - 1 - i)) != 0;
            if flip ^ reflected {
                add(i, i + 1 + STRIDE, 2);
            } else {
                add(i + STRIDE, i + 1, 2);
            }
        }
        for i in 0..STRIDE {
            add(i, i + STRIDE, 2);
        }
        Model::new(self.grid()?, bars, areas)
    }
}

impl Model {
    pub fn new(
        nodes: Vec<[f64; 2]>,
        bars: Vec<[usize; 2]>,
        areas: Vec<f64>,
    ) -> Result<Self, String> {
        if nodes.iter().flatten().any(|p| !p.is_finite())
            || bars.iter().flatten().any(|&i| i >= nodes.len())
        {
            return Err("invalid truss geometry".into());
        }
        if bars.len() != areas.len() || areas.iter().any(|&a| !a.is_finite() || a <= 0.) {
            return Err("invalid areas".into());
        }
        let mut mass = 0.;
        let mut lengths = vec![];
        for (&[i, j], &a) in bars.iter().zip(&areas) {
            let [x, z] = nodes[i];
            let length = (nodes[j][0] - x).hypot(nodes[j][1] - z);
            if length <= 0. {
                return Err("zero length".into());
            }
            lengths.push(length);
            mass += length * a * DENSITY;
        }
        Ok(Self {
            nodes,
            bars,
            areas,
            lengths,
            mass,
        })
    }

    fn input(&self, loads: &[f64], seats: [usize; 2]) -> SolverInput {
        let mut s = SolverInput {
            nodes: Default::default(),
            elements: Default::default(),
            materials: Default::default(),
            sections: Default::default(),
            supports: Default::default(),
            loads: vec![],
            constraints: vec![],
            connectors: Default::default(),
            masses: Default::default(),
            solver_options: None,
        };
        s.materials.insert(
            "1".into(),
            SolverMaterial {
                id: 1,
                e: E,
                nu: 0.3,
            },
        );
        for (i, &[x, z]) in self.nodes.iter().enumerate() {
            let id = i + 1;
            s.nodes.insert(id.to_string(), SolverNode { id, x, z });
            s.loads.push(SolverLoad::Nodal(SolverNodalLoad {
                node_id: id,
                fx: 0.,
                fz: loads[i],
                my: 0.,
            }));
        }
        for (i, &[u, v]) in self.bars.iter().enumerate() {
            let id = i + 1;
            s.elements.insert(
                id.to_string(),
                SolverElement {
                    id,
                    elem_type: "truss".into(),
                    node_i: u + 1,
                    node_j: v + 1,
                    material_id: 1,
                    section_id: id,
                    hinge_start: false,
                    hinge_end: false,
                },
            );
            // Iz is unused in axial-only elements.
            s.sections.insert(
                id.to_string(),
                SolverSection {
                    id,
                    a: self.areas[i],
                    iz: 1e-4,
                    as_y: None,
                },
            );
        }
        for (id, node_id, kind) in [(1, seats[0] + 1, "pinned"), (2, seats[1] + 1, "rollerX")] {
            s.supports.insert(
                id.to_string(),
                SolverSupport {
                    id,
                    node_id,
                    support_type: kind.into(),
                    kx: None,
                    ky: None,
                    kz: None,
                    dx: None,
                    dz: None,
                    dry: None,
                    angle: None,
                },
            );
        }
        s
    }

    pub fn solve(&self, loads: Vec<f64>, weight: bool) -> Result<Response, String> {
        self.solve_at(loads, weight, [0, PANELS])
            .map(|(response, _)| response)
    }

    /// Use any pin and horizontal roller pair. Return horizontal motion for shape derivatives.
    pub fn solve_at(
        &self,
        mut loads: Vec<f64>,
        weight: bool,
        seats: [usize; 2],
    ) -> Result<(Response, Vec<f64>), String> {
        if seats[0] == seats[1]
            || seats.iter().any(|&i| i >= self.nodes.len())
            || loads.iter().any(|p| !p.is_finite())
        {
            return Err("invalid supports or load".into());
        }
        if loads.len() != self.nodes.len() {
            return Err("wrong load count".into());
        }
        if weight {
            for (k, &ends) in self.bars.iter().enumerate() {
                let half = self.lengths[k] * self.areas[k] * DENSITY * GRAVITY / 2.;
                for end in ends {
                    loads[end] -= half;
                }
            }
        }
        let out = linear::solve_2d(&self.input(&loads, seats))?;
        if !out.diagnostics.is_empty() || !out.solver_diagnostics.is_empty() {
            return Err(format!(
                "review diagnostics {:?} {:?}",
                out.diagnostics, out.solver_diagnostics
            ));
        }
        let mut warnings = vec![];
        for d in out.structured_diagnostics {
            if d.severity == Severity::Info {
                continue;
            }
            // These two warnings remain visible on every linear-only comparison.
            let expected = match (d.code, d.phase.as_deref()) {
                (DiagnosticCode::InstabilityRisk, Some("pre_solve")) => d
                    .message
                    .contains("only truss connections and no rotational restraint"),
                (DiagnosticCode::KnownIssue, Some("LIN-SECOND-ORDER-UNBOUNDED")) => true,
                _ => false,
            };
            if !expected || d.severity != Severity::Warning {
                return Err(d.message);
            }
            warnings.push(d.message);
        }
        warnings.sort();
        let mut ux = vec![f64::NAN; self.nodes.len()];
        let mut uz = vec![f64::NAN; self.nodes.len()];
        let mut axial = vec![f64::NAN; self.bars.len()];
        let mut reactions = [f64::NAN; 2];
        for d in out.displacements {
            ux[d.node_id - 1] = d.ux;
            uz[d.node_id - 1] = d.uz;
        }
        for f in out.element_forces {
            axial[f.element_id - 1] = f.n_start;
        }
        for r in out.reactions {
            match r.node_id {
                id if id == seats[0] + 1 => reactions[0] = r.rz,
                id if id == seats[1] + 1 => reactions[1] = r.rz,
                _ => return Err("unexpected support".into()),
            }
        }
        if !uz
            .iter()
            .chain(&ux)
            .chain(&axial)
            .chain(&reactions)
            .all(|v| v.is_finite())
        {
            return Err("missing or nonfinite output".into());
        }
        let mut balance: Vec<_> = loads.iter().map(|&z| [0., z]).collect();
        balance[seats[0]][1] += reactions[0];
        balance[seats[1]][1] += reactions[1];
        for (k, &[i, j]) in self.bars.iter().enumerate() {
            for axis in [0, 1] {
                let force =
                    axial[k] * (self.nodes[j][axis] - self.nodes[i][axis]) / self.lengths[k];
                balance[i][axis] += force;
                balance[j][axis] -= force;
            }
        }
        let residual = balance
            .into_iter()
            .flatten()
            .map(f64::abs)
            .fold(0., f64::max);
        if residual > 1e-6 {
            return Err(format!("unbalanced joint ({residual} kN)"));
        }
        Ok((
            Response {
                loads,
                reactions,
                axial,
                uz,
                residual,
                warnings,
            },
            ux,
        ))
    }
}

impl Model {
    /// Signed change in roof-centre uz (mm) per extra kg in each member.
    pub fn gradients(&self, case: &Response) -> Result<Vec<f64>, String> {
        let mut unit = vec![0.; self.nodes.len()];
        unit[MID] = 1.;
        let adj = self.solve(unit, false)?;
        Ok(self
            .bars
            .iter()
            .enumerate()
            .map(|(k, &[i, j])| {
                let stiffness =
                    -case.axial[k] * adj.axial[k] / (E * 1000. * self.areas[k].powi(2) * DENSITY);
                let self_weight = -GRAVITY * (adj.uz[i] + adj.uz[j]) / 2.;
                1000. * (stiffness + self_weight)
            })
            .collect())
    }

    pub fn add_mass(&self, k: usize, kg: f64) -> Result<Self, String> {
        let mut areas = self.areas.clone();
        areas[k] += kg / (DENSITY * self.lengths[k]);
        Self::new(self.nodes.clone(), self.bars.clone(), areas)
    }

    pub fn changes(&self, loads: &[f64], case: &Response) -> Result<Vec<f64>, String> {
        (0..self.bars.len())
            .map(|k| {
                let edited = self.add_mass(k, 1.)?.solve(loads.to_vec(), true)?;
                Ok(1000. * (edited.uz[MID] - case.uz[MID]))
            })
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn example() -> Brief {
        Brief {
            span: 30.,
            depth: 3.5,
            lift: 0.,
            gravity: 9.,
            uplift: 12.,
        }
    }

    #[test]
    fn tributary_loads_and_weight() {
        let b = example();
        let m = b.layout(0, [1500, 1500, 1000]).unwrap();
        for (suction, total) in [(false, -270.), (true, 252.)] {
            let f = b.loads(suction);
            assert!((f.iter().sum::<f64>() - total).abs() < 1e-10);
            let r = m.solve(f, true).unwrap();
            assert!((r.loads.iter().sum::<f64>() - total + m.mass * GRAVITY).abs() < 1e-9);
        }
    }

    #[test]
    fn section_at_left_and_reversed_ends() {
        let b = example();
        let mut m = b.layout(0, [2200; 3]).unwrap();
        let mut f = vec![0.; 2 * STRIDE];
        f[MID] = -60.;
        for _ in 0..2 {
            let r = m.solve(f.clone(), false).unwrap();
            // First panel. Bottom bar has no horizontal reaction at its outer joint.
            // Top bar moment about bottom joint 1 balances 30 kN x 3 m.
            assert!((r.reactions[0] - 30.).abs() < 1e-8);
            assert!((r.axial[0] + 90. * m.lengths[0] / (3. * 3.74)).abs() < 1e-8);
            assert!(r.axial[1].abs() < 1e-8);
            for ends in &mut m.bars {
                ends.reverse();
            }
        }
    }

    #[test]
    fn gradients_include_weight() {
        for (mask, depth, lift) in [(0, 3.5, 0.), (19, 4.1, 0.93), (31, 3., 1.5)] {
            let b = Brief {
                depth,
                lift,
                ..example()
            };
            let m = b.layout(mask, [1500, 2200, 1000]).unwrap();
            for suction in [false, true] {
                let loads = b.loads(suction);
                let r = m.solve(loads.clone(), true).unwrap();
                for (k, gradient) in m.gradients(&r).unwrap().into_iter().enumerate() {
                    for step in [1e-3, 1e-4] {
                        let kg = step * m.areas[k] * m.lengths[k] * DENSITY;
                        let displaced = |delta| {
                            m.add_mass(k, delta)
                                .unwrap()
                                .solve(loads.clone(), true)
                                .unwrap()
                                .uz[MID]
                        };
                        let central = 1000. * (displaced(kg) - displaced(-kg)) / (2. * kg);
                        assert!(
                            (central - gradient).abs() <= 2e-7 + 2e-6 * gradient.abs(),
                            "{k} {central} {gradient}"
                        );
                    }
                }
            }
        }
    }

    #[test]
    fn reject_invalid_and_unstable_layouts() {
        assert!(example().layout(32, [600; 3]).is_err());
        assert!(example().layout(0, [1501; 3]).is_err());
        assert!(Brief {
            depth: 0.,
            ..example()
        }
        .grid()
        .is_err());
        let mut m = example().layout(1, [1500; 3]).unwrap();
        m.bars.remove(2);
        m.lengths.remove(2);
        m.areas.remove(2);
        assert!(m.solve(example().loads(false), true).is_err());
    }
}
