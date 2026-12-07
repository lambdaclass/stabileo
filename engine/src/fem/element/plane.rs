use std::rc::Rc;

use serde::{Deserialize, Serialize};

use super::{Context, TangentKind};
use crate::fem::dof::{Dof, DofMap};
use crate::fem::material::PointState;
use crate::fem::quadrature;
use crate::fem::shape::{line_lagrange, TriangleBasis};

/// The plane is x-y. In an axisymmetric model x is the radius, y the axis, and forces are per
/// radian.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum PlaneKind {
    #[default]
    PlaneStrain,
    Axisymmetric,
}

#[derive(Debug)]
pub struct RulePoint {
    pub n: Vec<f64>,
    pub dn_dxi: Vec<f64>,
    pub dn_deta: Vec<f64>,
    pub weight: f64,
}

/// Shape functions of a triangle of a given order at the points of the rule that integrates its
/// stiffness exactly when its sides are straight.
#[derive(Debug)]
pub struct TriangleRule {
    pub basis: TriangleBasis,
    pub points: Vec<RulePoint>,
}

impl TriangleRule {
    pub fn new(order: usize) -> Rc<Self> {
        let basis = TriangleBasis::new(order);
        let m = basis.len();
        let degree = (2 * (order - 1)).max(1);
        let points = quadrature::triangle(degree)
            .iter()
            .map(|p| {
                let (mut n, mut dn_dxi, mut dn_deta) = (vec![0.0; m], vec![0.0; m], vec![0.0; m]);
                basis.evaluate(&p.l, &mut n, &mut dn_dxi, &mut dn_deta);
                RulePoint { n, dn_dxi, dn_deta, weight: p.weight }
            })
            .collect();
        Rc::new(TriangleRule { basis, points })
    }
}

#[derive(Debug, Clone)]
pub struct PlaneElement {
    pub nodes: Vec<u32>,
    pub material: u32,
    pub kind: PlaneKind,
    /// Out-of-plane thickness in plane strain; unused when axisymmetric.
    pub thickness: f64,
    rule: Rc<TriangleRule>,
    committed: Vec<PointState>,
    trial: Vec<PointState>,
    pore_stiffness: f64,
    excess: Vec<f64>,
    excess_trial: Vec<f64>,
}

const MAX_NODES: usize = 15;

struct PointGeometry {
    dn_dx: [f64; MAX_NODES],
    dn_dy: [f64; MAX_NODES],
    /// Shape function over the radius when axisymmetric, zero otherwise.
    hoop: [f64; MAX_NODES],
    volume: f64,
}

impl PlaneElement {
    pub fn new(nodes: Vec<u32>, material: u32, kind: PlaneKind, thickness: f64, rule: &Rc<TriangleRule>) -> Self {
        assert_eq!(nodes.len(), rule.basis.len(), "the element has as many nodes as its basis");
        assert!(nodes.len() <= MAX_NODES, "triangles up to order 4");
        let n = rule.points.len();
        PlaneElement { nodes, material, kind, thickness, rule: Rc::clone(rule), committed: vec![PointState::default(); n], trial: vec![PointState::default(); n], pore_stiffness: 0.0, excess: vec![0.0; n], excess_trial: vec![0.0; n] }
    }

    pub fn pore_stiffness(&self) -> f64 {
        self.pore_stiffness
    }

    /// The pore fluid cannot leave: a change of volume raises its pressure by this stiffness
    /// times the volumetric strain, and the material's law then acts on the effective stress.
    /// Zero lets the fluid drain; the excess pressure already there stays.
    pub fn set_pore_stiffness(&mut self, stiffness: f64) {
        self.pore_stiffness = stiffness;
    }

    /// Excess pore pressure at each integration point, positive when it pushes.
    pub fn excess_pressures(&self) -> &[f64] {
        &self.excess
    }

    pub fn clear_excess_pressures(&mut self) {
        self.excess.fill(0.0);
        self.excess_trial.fill(0.0);
    }

    pub fn rule(&self) -> &TriangleRule {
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
            dofs.activate(node as usize, Dof::Ux);
            dofs.activate(node as usize, Dof::Uy);
        }
    }

    pub fn dofs(&self, dofs: &DofMap) -> Vec<u32> {
        self.nodes
            .iter()
            .flat_map(|&node| [Dof::Ux, Dof::Uy].map(|d| dofs.get(node as usize, d).expect("an active element has its degrees of freedom")))
            .collect()
    }

    fn geometry(&self, nodes: &[[f64; 3]], point: &RulePoint) -> Result<PointGeometry, String> {
        let m = self.nodes.len();
        let (mut j00, mut j01, mut j10, mut j11) = (0.0, 0.0, 0.0, 0.0);
        let mut position = [0.0; 2];
        for i in 0..m {
            let x = nodes[self.nodes[i] as usize];
            j00 += point.dn_dxi[i] * x[0];
            j01 += point.dn_dxi[i] * x[1];
            j10 += point.dn_deta[i] * x[0];
            j11 += point.dn_deta[i] * x[1];
            position[0] += point.n[i] * x[0];
            position[1] += point.n[i] * x[1];
        }
        let det = j00 * j11 - j01 * j10;
        if !(det > 0.0) || !det.is_finite() {
            return Err("A plane element is inverted or has no area: its nodes must run counter-clockwise".into());
        }
        let axisymmetric = self.kind == PlaneKind::Axisymmetric;
        if axisymmetric && !(position[0] > 0.0) {
            return Err("An axisymmetric element lies at a negative radius".into());
        }
        let mut g = PointGeometry { dn_dx: [0.0; MAX_NODES], dn_dy: [0.0; MAX_NODES], hoop: [0.0; MAX_NODES], volume: 0.0 };
        for i in 0..m {
            g.dn_dx[i] = (j11 * point.dn_dxi[i] - j01 * point.dn_deta[i]) / det;
            g.dn_dy[i] = (-j10 * point.dn_dxi[i] + j00 * point.dn_deta[i]) / det;
            if axisymmetric {
                g.hoop[i] = point.n[i] / position[0];
            }
        }
        g.volume = 0.5 * det * point.weight * if axisymmetric { position[0] } else { self.thickness };
        Ok(g)
    }

    pub fn evaluate(&mut self, ctx: &Context, _u: &[f64], du: &[f64], force: &mut [f64], mut tangent: Option<(TangentKind, &mut [f64])>) -> Result<(), String> {
        let m = self.nodes.len();
        let n = 2 * m;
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
                let (ux, uy) = (du[2 * i], du[2 * i + 1]);
                strain[0] += g.dn_dx[i] * ux;
                strain[1] += g.dn_dy[i] * uy;
                strain[2] += g.hoop[i] * ux;
                strain[3] += g.dn_dy[i] * ux + g.dn_dx[i] * uy;
            }
            let update = material.update(&self.committed[ip], &strain);
            self.trial[ip] = update.state;
            let pressure = self.excess[ip] - self.pore_stiffness * (strain[0] + strain[1] + strain[2]);
            self.excess_trial[ip] = pressure;
            let mut s = update.state.stress;
            for direct in s.iter_mut().take(3) {
                *direct -= pressure;
            }
            for i in 0..m {
                force[2 * i] += (g.dn_dx[i] * s[0] + g.dn_dy[i] * s[3] + g.hoop[i] * s[2]) * g.volume;
                force[2 * i + 1] += (g.dn_dy[i] * s[1] + g.dn_dx[i] * s[3]) * g.volume;
            }
            if let Some((kind, k)) = tangent.as_mut() {
                let mut d = match kind {
                    TangentKind::Consistent => update.tangent,
                    TangentKind::Elastic => material.elastic_tangent(),
                };
                if self.pore_stiffness != 0.0 {
                    for row in d.iter_mut().take(3) {
                        for entry in row.iter_mut().take(3) {
                            *entry += self.pore_stiffness;
                        }
                    }
                }
                for j in 0..m {
                    let (bx, by, bh) = (g.dn_dx[j] * g.volume, g.dn_dy[j] * g.volume, g.hoop[j] * g.volume);
                    let mut c0 = [0.0; 4];
                    let mut c1 = [0.0; 4];
                    for r in 0..4 {
                        c0[r] = d[r][0] * bx + d[r][2] * bh + d[r][3] * by;
                        c1[r] = d[r][1] * by + d[r][3] * bx;
                    }
                    for i in 0..m {
                        let (ax, ay, ah) = (g.dn_dx[i], g.dn_dy[i], g.hoop[i]);
                        let row = 2 * i * n + 2 * j;
                        k[row] += ax * c0[0] + ah * c0[2] + ay * c0[3];
                        k[row + 1] += ax * c1[0] + ah * c1[2] + ay * c1[3];
                        k[row + n] += ay * c0[1] + ax * c0[3];
                        k[row + n + 1] += ay * c1[1] + ax * c1[3];
                    }
                }
            }
        }
        Ok(())
    }

    pub fn commit(&mut self) {
        self.committed.copy_from_slice(&self.trial);
        self.excess.copy_from_slice(&self.excess_trial);
    }

    /// Nodal forces of a force per unit volume, in the element's degrees of freedom.
    pub fn body_force(&self, nodes: &[[f64; 3]], density: [f64; 2], out: &mut [f64]) -> Result<(), String> {
        self.distributed_force(nodes, |_| density, out)
    }

    /// As `body_force`, with the force per unit volume given at each position.
    pub fn distributed_force(&self, nodes: &[[f64; 3]], density: impl Fn([f64; 2]) -> [f64; 2], out: &mut [f64]) -> Result<(), String> {
        out.fill(0.0);
        for point in &self.rule.points {
            let g = self.geometry(nodes, point)?;
            let b = density(self.position(nodes, point));
            for i in 0..self.nodes.len() {
                out[2 * i] += point.n[i] * b[0] * g.volume;
                out[2 * i + 1] += point.n[i] * b[1] * g.volume;
            }
        }
        Ok(())
    }

    /// Nodal forces with which a pressure inside the element (positive when it pushes) acts on
    /// its nodes: a pore pressure that is given, as that of water at rest, loads the skeleton
    /// with them.
    pub fn pressure_force(&self, nodes: &[[f64; 3]], pressure: impl Fn([f64; 2]) -> f64, out: &mut [f64]) -> Result<(), String> {
        out.fill(0.0);
        for point in &self.rule.points {
            let g = self.geometry(nodes, point)?;
            let p = pressure(self.position(nodes, point)) * g.volume;
            for i in 0..self.nodes.len() {
                out[2 * i] += (g.dn_dx[i] + g.hoop[i]) * p;
                out[2 * i + 1] += g.dn_dy[i] * p;
            }
        }
        Ok(())
    }

    fn position(&self, nodes: &[[f64; 3]], point: &RulePoint) -> [f64; 2] {
        let mut x = [0.0; 2];
        for i in 0..self.nodes.len() {
            x[0] += point.n[i] * nodes[self.nodes[i] as usize][0];
            x[1] += point.n[i] * nodes[self.nodes[i] as usize][1];
        }
        x
    }

    pub fn volume(&self, nodes: &[[f64; 3]]) -> Result<f64, String> {
        self.rule.points.iter().map(|p| self.geometry(nodes, p).map(|g| g.volume)).sum()
    }

    /// Position of each integration point.
    pub fn point_positions(&self, nodes: &[[f64; 3]]) -> Vec<[f64; 2]> {
        self.rule.points.iter().map(|p| self.position(nodes, p)).collect()
    }
}

/// Nodal forces (x and y at each node, in order) of a traction on a line of nodes, an element
/// edge from one corner to the other. `traction` gives the force per unit length of the edge,
/// times the unit thickness, at a position; in an axisymmetric model the result is per radian.
pub fn edge_traction(edge: &[[f64; 3]], kind: PlaneKind, thickness: f64, traction: impl Fn([f64; 2]) -> [f64; 2]) -> Vec<f64> {
    let m = edge.len();
    let mut out = vec![0.0; 2 * m];
    let (mut n, mut dn) = (vec![0.0; m], vec![0.0; m]);
    for (xi, weight) in quadrature::gauss_legendre((m + 1).min(5)) {
        line_lagrange(m, xi, &mut n, &mut dn);
        let (mut x, mut tangent) = ([0.0; 2], [0.0; 2]);
        for i in 0..m {
            for a in 0..2 {
                x[a] += n[i] * edge[i][a];
                tangent[a] += dn[i] * edge[i][a];
            }
        }
        let length = (tangent[0] * tangent[0] + tangent[1] * tangent[1]).sqrt();
        let depth = match kind {
            PlaneKind::PlaneStrain => thickness,
            PlaneKind::Axisymmetric => x[0],
        };
        let t = traction(x);
        for i in 0..m {
            out[2 * i] += n[i] * t[0] * weight * length * depth;
            out[2 * i + 1] += n[i] * t[1] * weight * length * depth;
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::fem::material::{Elastic, Material};

    fn element(order: usize, kind: PlaneKind) -> (PlaneElement, Vec<[f64; 3]>) {
        let rule = TriangleRule::new(order);
        let corners = [[1.0, 0.5], [3.0, 1.0], [1.5, 2.5]];
        let nodes: Vec<[f64; 3]> = (0..rule.basis.len())
            .map(|i| {
                let l = rule.basis.node(i);
                [l[0] * corners[0][0] + l[1] * corners[1][0] + l[2] * corners[2][0], l[0] * corners[0][1] + l[1] * corners[1][1] + l[2] * corners[2][1], 0.0]
            })
            .collect();
        let ids = (0..nodes.len() as u32).collect();
        (PlaneElement::new(ids, 0, kind, 0.4, &rule), nodes)
    }

    fn evaluate(e: &mut PlaneElement, nodes: &[[f64; 3]], materials: &[Material], du: &[f64]) -> (Vec<f64>, Vec<f64>) {
        let n = du.len();
        let (mut f, mut k) = (vec![0.0; n], vec![0.0; n * n]);
        e.evaluate(&Context { nodes, materials }, du, du, &mut f, Some((TangentKind::Consistent, &mut k))).unwrap();
        (f, k)
    }

    #[test]
    fn a_uniform_strain_gives_the_exact_stress_and_self_equilibrated_forces() {
        let materials = [Material::Elastic(Elastic { e: 200.0, nu: 0.25 })];
        for order in [1, 2, 4] {
            let (mut e, nodes) = element(order, PlaneKind::PlaneStrain);
            let strain = [1e-3, -2e-3, 5e-4];
            let du: Vec<f64> = nodes.iter().flat_map(|x| [strain[0] * x[0] + 0.5 * strain[2] * x[1], strain[1] * x[1] + 0.5 * strain[2] * x[0]]).collect();
            let (f, k) = evaluate(&mut e, &nodes, &materials, &du);
            let d = crate::fem::tensor::isotropic_stiffness(200.0, 0.25);
            let expected = [d[0][0] * strain[0] + d[0][1] * strain[1], d[1][0] * strain[0] + d[1][1] * strain[1], d[3][3] * strain[2]];
            for state in e.trial_states() {
                assert!((state.stress[0] - expected[0]).abs() < 1e-12 && (state.stress[1] - expected[1]).abs() < 1e-12 && (state.stress[3] - expected[2]).abs() < 1e-12);
            }
            let (fx, fy): (f64, f64) = (0..nodes.len()).fold((0.0, 0.0), |s, i| (s.0 + f[2 * i], s.1 + f[2 * i + 1]));
            let moment: f64 = (0..nodes.len()).map(|i| nodes[i][0] * f[2 * i + 1] - nodes[i][1] * f[2 * i]).sum();
            assert!(fx.abs() < 1e-12 && fy.abs() < 1e-12 && moment.abs() < 1e-12, "order {order}");
            let n = du.len();
            let kf: Vec<f64> = (0..n).map(|r| (0..n).map(|c| k[r * n + c] * du[c]).sum()).collect();
            for i in 0..n {
                assert!((kf[i] - f[i]).abs() < 1e-11, "order {order}: K·u differs from the internal force");
                for j in 0..n {
                    assert!((k[i * n + j] - k[j * n + i]).abs() < 1e-10);
                }
            }
        }
    }

    #[test]
    fn rigid_motions_produce_no_force() {
        let materials = [Material::Elastic(Elastic { e: 200.0, nu: 0.25 })];
        for order in [1, 2, 4] {
            let (mut e, nodes) = element(order, PlaneKind::PlaneStrain);
            let du: Vec<f64> = nodes.iter().flat_map(|x| [0.3 - 1e-3 * x[1], -0.2 + 1e-3 * x[0]]).collect();
            let (f, _) = evaluate(&mut e, &nodes, &materials, &du);
            assert!(f.iter().all(|v| v.abs() < 1e-11), "order {order}");
        }
    }

    #[test]
    fn the_volume_is_the_area_times_the_thickness_or_the_radius() {
        for order in [1, 2, 4] {
            let (e, nodes) = element(order, PlaneKind::PlaneStrain);
            let area = 0.5 * ((3.0 - 1.0) * (2.5 - 0.5) - (1.5 - 1.0) * (1.0 - 0.5));
            assert!((e.volume(&nodes).unwrap() - 0.4 * area).abs() < 1e-13);
            let (e, nodes) = element(order, PlaneKind::Axisymmetric);
            let centroid = (1.0 + 3.0 + 1.5) / 3.0;
            if order > 1 {
                assert!((e.volume(&nodes).unwrap() - centroid * area).abs() < 1e-13, "order {order}");
            }
        }
    }

    #[test]
    fn an_axisymmetric_radial_expansion_gives_the_hoop_strain() {
        let materials = [Material::Elastic(Elastic { e: 200.0, nu: 0.25 })];
        let (mut e, nodes) = element(2, PlaneKind::Axisymmetric);
        let a = 2e-3;
        let du: Vec<f64> = nodes.iter().flat_map(|x| [a * x[0], 0.0]).collect();
        evaluate(&mut e, &nodes, &materials, &du);
        let d = crate::fem::tensor::isotropic_stiffness(200.0, 0.25);
        for state in e.trial_states() {
            assert!((state.stress[0] - (d[0][0] + d[0][2]) * a).abs() < 1e-12);
            assert!((state.stress[2] - (d[2][0] + d[2][2]) * a).abs() < 1e-12);
            assert!((state.stress[1] - (d[1][0] + d[1][2]) * a).abs() < 1e-12);
        }
    }

    #[test]
    fn a_fluid_that_cannot_leave_takes_the_change_of_volume_and_a_given_pressure_loads_the_nodes() {
        let materials = [Material::Elastic(Elastic { e: 200.0, nu: 0.25 })];
        for order in [1, 2, 4] {
            let (mut e, nodes) = element(order, PlaneKind::PlaneStrain);
            e.set_pore_stiffness(5000.0);
            let a = -1e-3;
            let du: Vec<f64> = nodes.iter().flat_map(|x| [a * x[0], a * x[1]]).collect();
            let (f, k) = evaluate(&mut e, &nodes, &materials, &du);
            let d = crate::fem::tensor::isotropic_stiffness(200.0, 0.25);
            let n = du.len();
            for i in 0..n {
                let kf: f64 = (0..n).map(|c| k[i * n + c] * du[c]).sum();
                assert!((kf - f[i]).abs() < 1e-9, "order {order}: the tangent carries the fluid's stiffness");
            }
            e.commit();
            assert!(e.excess_pressures().iter().all(|p| (p - 5000.0 * 2e-3).abs() < 1e-12));
            assert!(e.states().iter().all(|s| (s.stress[0] - (d[0][0] + d[0][1]) * a).abs() < 1e-12), "the law sees the effective stress");
            let mut held = vec![0.0; n];
            e.pressure_force(&nodes, |_| 10.0, &mut held).unwrap();
            let mut total = vec![0.0; n];
            e.evaluate(&Context { nodes: &nodes, materials: &materials }, &du, &vec![0.0; n], &mut total, None).unwrap();
            let effective: Vec<f64> = {
                let mut drained = e.clone();
                drained.clear_excess_pressures();
                let mut out = vec![0.0; n];
                drained.evaluate(&Context { nodes: &nodes, materials: &materials }, &du, &vec![0.0; n], &mut out, None).unwrap();
                out
            };
            for i in 0..n {
                assert!((effective[i] - total[i] - held[i]).abs() < 1e-9, "order {order}: a pressure of 10 in the element is the force of a given pressure of 10");
            }
            let (fx, fy): (f64, f64) = (0..nodes.len()).fold((0.0, 0.0), |s, i| (s.0 + held[2 * i], s.1 + held[2 * i + 1]));
            assert!(fx.abs() < 1e-10 && fy.abs() < 1e-10, "a uniform pressure pushes on nothing as a whole");
        }
    }

    #[test]
    fn an_inverted_element_is_refused() {
        let materials = [Material::Elastic(Elastic { e: 200.0, nu: 0.25 })];
        let (mut e, mut nodes) = element(1, PlaneKind::PlaneStrain);
        nodes.swap(1, 2);
        let mut f = vec![0.0; 6];
        assert!(e.evaluate(&Context { nodes: &nodes, materials: &materials }, &[0.0; 6], &[0.0; 6], &mut f, None).is_err());
    }

    #[test]
    fn body_force_and_edge_traction_carry_the_total_load() {
        for order in [1, 2, 4] {
            let (e, nodes) = element(order, PlaneKind::PlaneStrain);
            let mut f = vec![0.0; 2 * nodes.len()];
            e.body_force(&nodes, [0.0, -20.0], &mut f).unwrap();
            let total: f64 = (0..nodes.len()).map(|i| f[2 * i + 1]).sum();
            assert!((total + 20.0 * e.volume(&nodes).unwrap()).abs() < 1e-12);
            let edge: Vec<[f64; 3]> = e.rule().basis.edge_nodes(0).iter().map(|&i| nodes[i]).collect();
            let length = ((3.0_f64 - 1.0).powi(2) + (1.0_f64 - 0.5).powi(2)).sqrt();
            let t = edge_traction(&edge, PlaneKind::PlaneStrain, 0.4, |_| [3.0, -7.0]);
            let (tx, ty): (f64, f64) = (0..edge.len()).fold((0.0, 0.0), |s, i| (s.0 + t[2 * i], s.1 + t[2 * i + 1]));
            assert!((tx - 3.0 * length * 0.4).abs() < 1e-12 && (ty + 7.0 * length * 0.4).abs() < 1e-12, "order {order}");
        }
    }
}
