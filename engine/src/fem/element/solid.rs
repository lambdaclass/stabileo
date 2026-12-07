use std::rc::Rc;

use super::{Context, TangentKind};
use crate::fem::dof::{Dof, DofMap};
use crate::fem::material::PointState;
use crate::fem::quadrature;
use crate::fem::shape::line_lagrange;

/// Shape functions of a Lagrange hexahedron of order 1 (8 nodes) or 2 (27 nodes) at the points of
/// the Gauss rule of one point more than its order along each axis. Node `i + m·(j + m·k)` sits
/// at the `i`-th of the `m` evenly spaced stations along ξ, the `j`-th along η and the `k`-th
/// along ζ, from −1 to 1.
#[derive(Debug)]
pub struct HexRule {
    pub order: usize,
    pub points: Vec<HexPoint>,
}

#[derive(Debug)]
pub struct HexPoint {
    pub n: Vec<f64>,
    pub dn: Vec<[f64; 3]>,
    pub weight: f64,
}

pub fn hex_shape(order: usize, xi: [f64; 3]) -> (Vec<f64>, Vec<[f64; 3]>) {
    let m = order + 1;
    let mut line = [[0.0; 3]; 3];
    let mut slope = [[0.0; 3]; 3];
    for a in 0..3 {
        line_lagrange(m, xi[a], &mut line[a][..m], &mut slope[a][..m]);
    }
    let count = m * m * m;
    let (mut n, mut dn) = (vec![0.0; count], vec![[0.0; 3]; count]);
    for k in 0..m {
        for j in 0..m {
            for i in 0..m {
                let at = i + m * (j + m * k);
                n[at] = line[0][i] * line[1][j] * line[2][k];
                dn[at] = [slope[0][i] * line[1][j] * line[2][k], line[0][i] * slope[1][j] * line[2][k], line[0][i] * line[1][j] * slope[2][k]];
            }
        }
    }
    (n, dn)
}

impl HexRule {
    pub fn new(order: usize) -> Rc<Self> {
        assert!(order == 1 || order == 2, "hexahedra of order 1 or 2");
        let gauss = quadrature::gauss_legendre(order + 1);
        let mut points = Vec::with_capacity(gauss.len().pow(3));
        for &(z, wz) in &gauss {
            for &(y, wy) in &gauss {
                for &(x, wx) in &gauss {
                    let (n, dn) = hex_shape(order, [x, y, z]);
                    points.push(HexPoint { n, dn, weight: wx * wy * wz });
                }
            }
        }
        Rc::new(HexRule { order, points })
    }

    pub fn nodes(&self) -> usize {
        (self.order + 1).pow(3)
    }
}

const MAX_NODES: usize = 27;

struct PointGeometry {
    dn: [[f64; 3]; MAX_NODES],
    volume: f64,
}

#[derive(Debug, Clone)]
pub struct SolidElement {
    pub nodes: Vec<u32>,
    pub material: u32,
    rule: Rc<HexRule>,
    committed: Vec<PointState>,
    trial: Vec<PointState>,
}

impl SolidElement {
    pub fn new(nodes: Vec<u32>, material: u32, rule: &Rc<HexRule>) -> Self {
        assert_eq!(nodes.len(), rule.nodes(), "the element has as many nodes as its basis");
        let n = rule.points.len();
        SolidElement { nodes, material, rule: Rc::clone(rule), committed: vec![PointState::default(); n], trial: vec![PointState::default(); n] }
    }

    pub fn rule(&self) -> &HexRule {
        &self.rule
    }

    pub fn states(&self) -> &[PointState] {
        &self.committed
    }

    pub fn trial_states(&self) -> &[PointState] {
        &self.trial
    }

    pub fn set_states(&mut self, states: &[PointState]) {
        self.committed.copy_from_slice(states);
        self.trial.copy_from_slice(states);
    }

    pub fn activate(&self, dofs: &mut DofMap) {
        for &node in &self.nodes {
            for d in Dof::TRANSLATIONS {
                dofs.activate(node as usize, d);
            }
        }
    }

    pub fn dofs(&self, dofs: &DofMap) -> Vec<u32> {
        self.nodes.iter().flat_map(|&node| Dof::TRANSLATIONS.map(|d| dofs.get(node as usize, d).expect("an active element has its degrees of freedom"))).collect()
    }

    fn geometry(&self, nodes: &[[f64; 3]], point: &HexPoint) -> Result<PointGeometry, String> {
        let m = self.nodes.len();
        let mut j = [[0.0; 3]; 3];
        for i in 0..m {
            let x = nodes[self.nodes[i] as usize];
            for a in 0..3 {
                for b in 0..3 {
                    j[a][b] += point.dn[i][a] * x[b];
                }
            }
        }
        let det = j[0][0] * (j[1][1] * j[2][2] - j[1][2] * j[2][1]) - j[0][1] * (j[1][0] * j[2][2] - j[1][2] * j[2][0]) + j[0][2] * (j[1][0] * j[2][1] - j[1][1] * j[2][0]);
        if !(det > 0.0) || !det.is_finite() {
            return Err("A solid element is inverted or has no volume: its nodes must follow ξ, η and ζ as a right-handed set".into());
        }
        let inv = [
            [(j[1][1] * j[2][2] - j[1][2] * j[2][1]) / det, (j[0][2] * j[2][1] - j[0][1] * j[2][2]) / det, (j[0][1] * j[1][2] - j[0][2] * j[1][1]) / det],
            [(j[1][2] * j[2][0] - j[1][0] * j[2][2]) / det, (j[0][0] * j[2][2] - j[0][2] * j[2][0]) / det, (j[0][2] * j[1][0] - j[0][0] * j[1][2]) / det],
            [(j[1][0] * j[2][1] - j[1][1] * j[2][0]) / det, (j[0][1] * j[2][0] - j[0][0] * j[2][1]) / det, (j[0][0] * j[1][1] - j[0][1] * j[1][0]) / det],
        ];
        let mut g = PointGeometry { dn: [[0.0; 3]; MAX_NODES], volume: det * point.weight };
        for i in 0..m {
            for a in 0..3 {
                g.dn[i][a] = (0..3).map(|b| inv[a][b] * point.dn[i][b]).sum();
            }
        }
        Ok(g)
    }

    /// The six rows of the strain of a unit displacement of node `i` along each axis.
    fn columns(g: &PointGeometry, i: usize) -> [[f64; 6]; 3] {
        let [x, y, z] = g.dn[i];
        [[x, 0.0, 0.0, y, 0.0, z], [0.0, y, 0.0, x, z, 0.0], [0.0, 0.0, z, 0.0, y, x]]
    }

    pub fn evaluate(&mut self, ctx: &Context, _u: &[f64], du: &[f64], force: &mut [f64], mut tangent: Option<(TangentKind, &mut [f64])>) -> Result<(), String> {
        let m = self.nodes.len();
        let n = 3 * m;
        let material = &ctx.materials[self.material as usize];
        let rule = Rc::clone(&self.rule);
        force.fill(0.0);
        if let Some((_, k)) = tangent.as_mut() {
            k.fill(0.0);
        }
        for (ip, point) in rule.points.iter().enumerate() {
            let g = self.geometry(ctx.nodes, point)?;
            let mut strain = [0.0; 6];
            for i in 0..m {
                let b = Self::columns(&g, i);
                for a in 0..3 {
                    let v = du[3 * i + a];
                    for r in 0..6 {
                        strain[r] += b[a][r] * v;
                    }
                }
            }
            let update = material.update(&self.committed[ip], &strain);
            self.trial[ip] = update.state;
            let s = update.state.stress;
            for i in 0..m {
                let b = Self::columns(&g, i);
                for a in 0..3 {
                    force[3 * i + a] += (0..6).map(|r| b[a][r] * s[r]).sum::<f64>() * g.volume;
                }
            }
            if let Some((kind, k)) = tangent.as_mut() {
                let d = match kind {
                    TangentKind::Consistent => update.tangent,
                    TangentKind::Elastic => material.elastic_tangent(),
                };
                for j in 0..m {
                    let bj = Self::columns(&g, j);
                    for c in 0..3 {
                        let db: [f64; 6] = std::array::from_fn(|r| (0..6).map(|q| d[r][q] * bj[c][q]).sum::<f64>() * g.volume);
                        for i in 0..m {
                            let bi = Self::columns(&g, i);
                            for a in 0..3 {
                                k[(3 * i + a) * n + 3 * j + c] += (0..6).map(|r| bi[a][r] * db[r]).sum::<f64>();
                            }
                        }
                    }
                }
            }
        }
        Ok(())
    }

    pub fn commit(&mut self) {
        self.committed.copy_from_slice(&self.trial);
    }

    /// Nodal forces of a force per unit volume, in the element's degrees of freedom.
    pub fn body_force(&self, nodes: &[[f64; 3]], density: [f64; 3], out: &mut [f64]) -> Result<(), String> {
        out.fill(0.0);
        for point in &self.rule.points {
            let g = self.geometry(nodes, point)?;
            for i in 0..self.nodes.len() {
                for a in 0..3 {
                    out[3 * i + a] += point.n[i] * density[a] * g.volume;
                }
            }
        }
        Ok(())
    }

    pub fn volume(&self, nodes: &[[f64; 3]]) -> Result<f64, String> {
        self.rule.points.iter().map(|p| self.geometry(nodes, p).map(|g| g.volume)).sum()
    }

    /// Position of each integration point.
    pub fn point_positions(&self, nodes: &[[f64; 3]]) -> Vec<[f64; 3]> {
        self.rule
            .points
            .iter()
            .map(|p| std::array::from_fn(|a| (0..self.nodes.len()).map(|i| p.n[i] * nodes[self.nodes[i] as usize][a]).sum()))
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::fem::material::{Elastic, Material};

    fn element(order: usize) -> (SolidElement, Vec<[f64; 3]>) {
        let rule = HexRule::new(order);
        let m = order + 1;
        let station = |i: usize| -1.0 + 2.0 * i as f64 / order as f64;
        let mut nodes = Vec::new();
        for k in 0..m {
            for j in 0..m {
                for i in 0..m {
                    let (x, y, z) = (station(i), station(j), station(k));
                    nodes.push([1.0 + 1.5 * x + 0.2 * y + 0.1 * x * y, 0.5 + 0.1 * x + 1.2 * y - 0.05 * z, -0.3 + 0.1 * y + 0.8 * z + 0.05 * x * z]);
                }
            }
        }
        let ids = (0..nodes.len() as u32).collect();
        (SolidElement::new(ids, 0, &rule), nodes)
    }

    fn evaluate(e: &mut SolidElement, nodes: &[[f64; 3]], materials: &[Material], du: &[f64]) -> (Vec<f64>, Vec<f64>) {
        let n = du.len();
        let (mut f, mut k) = (vec![0.0; n], vec![0.0; n * n]);
        e.evaluate(&Context { nodes, materials }, du, du, &mut f, Some((TangentKind::Consistent, &mut k))).unwrap();
        (f, k)
    }

    #[test]
    fn a_uniform_strain_gives_the_exact_stress_and_self_equilibrated_forces() {
        let materials = [Material::Elastic(Elastic { e: 200.0, nu: 0.25 })];
        let grad = [[1e-3, 2e-4, -3e-4], [5e-4, -2e-3, 1e-4], [-1e-4, 3e-4, 7e-4]];
        for order in [1, 2] {
            let (mut e, nodes) = element(order);
            let du: Vec<f64> = nodes.iter().flat_map(|x| (0..3).map(move |a| (0..3).map(|b| grad[a][b] * x[b]).sum::<f64>())).collect();
            let (f, k) = evaluate(&mut e, &nodes, &materials, &du);
            let strain = [grad[0][0], grad[1][1], grad[2][2], grad[0][1] + grad[1][0], grad[1][2] + grad[2][1], grad[2][0] + grad[0][2]];
            let expected = crate::fem::tensor::apply(&crate::fem::tensor::isotropic_stiffness(200.0, 0.25), &strain);
            for state in e.trial_states() {
                for r in 0..6 {
                    assert!((state.stress[r] - expected[r]).abs() < 1e-12, "order {order}, component {r}");
                }
            }
            let total: [f64; 3] = std::array::from_fn(|a| (0..nodes.len()).map(|i| f[3 * i + a]).sum());
            let moment: [f64; 3] = std::array::from_fn(|a| {
                let (b, c) = ((a + 1) % 3, (a + 2) % 3);
                (0..nodes.len()).map(|i| nodes[i][b] * f[3 * i + c] - nodes[i][c] * f[3 * i + b]).sum()
            });
            assert!(total.iter().chain(&moment).all(|v| v.abs() < 1e-12), "order {order}");
            let n = du.len();
            for i in 0..n {
                let kf: f64 = (0..n).map(|c| k[i * n + c] * du[c]).sum();
                assert!((kf - f[i]).abs() < 1e-11, "order {order}: K·u differs from the internal force");
                for j in 0..n {
                    assert!((k[i * n + j] - k[j * n + i]).abs() < 1e-10);
                }
            }
        }
    }

    #[test]
    fn rigid_motions_produce_no_force() {
        let materials = [Material::Elastic(Elastic { e: 200.0, nu: 0.25 })];
        for order in [1, 2] {
            let (mut e, nodes) = element(order);
            let w = [1e-3, -2e-3, 1.5e-3];
            let du: Vec<f64> = nodes.iter().flat_map(|x| [0.3 + w[1] * x[2] - w[2] * x[1], -0.2 + w[2] * x[0] - w[0] * x[2], 0.1 + w[0] * x[1] - w[1] * x[0]]).collect();
            let (f, _) = evaluate(&mut e, &nodes, &materials, &du);
            assert!(f.iter().all(|v| v.abs() < 1e-11), "order {order}");
        }
    }

    #[test]
    fn the_volume_and_the_weight_are_those_of_the_shape() {
        for order in [1, 2] {
            let rule = HexRule::new(order);
            let m = order + 1;
            let station = |i: usize| i as f64 / order as f64;
            let nodes: Vec<[f64; 3]> = (0..m * m * m).map(|at| [2.0 * station(at % m), 3.0 * station((at / m) % m), 0.5 * station(at / (m * m))]).collect();
            let e = SolidElement::new((0..nodes.len() as u32).collect(), 0, &rule);
            assert!((e.volume(&nodes).unwrap() - 3.0).abs() < 1e-13);
            let mut f = vec![0.0; 3 * nodes.len()];
            e.body_force(&nodes, [0.0, 0.0, -25.0], &mut f).unwrap();
            let total: f64 = (0..nodes.len()).map(|i| f[3 * i + 2]).sum();
            assert!((total + 75.0).abs() < 1e-12, "order {order}");
        }
    }

    #[test]
    fn an_inverted_element_is_refused() {
        let materials = [Material::Elastic(Elastic { e: 200.0, nu: 0.25 })];
        let (mut e, mut nodes) = element(1);
        for x in nodes.iter_mut() {
            x[2] = -x[2];
        }
        let mut f = vec![0.0; 24];
        assert!(e.evaluate(&Context { nodes: &nodes, materials: &materials }, &[0.0; 24], &[0.0; 24], &mut f, None).is_err());
    }
}
