//! Four-node plate element with plasticity through its thickness. Its kinematics are those of
//! `element::quad` (MITC4 shear, seven enhanced membrane strains, drilling stabilization, warping
//! correction), so with an elastic material the two have the same stiffness. In-plane stresses
//! are integrated over Gauss-Lobatto layers; transverse shear and drilling stay elastic. The
//! enhanced strains are solved inside each evaluation, which keeps the element free of history
//! between iterations.

use std::rc::Rc;

use super::{Context, TangentKind};
use crate::element::quad::{gauss_2x2, invert_small_matrix, jacobian_2d, project_to_2d, quad_local_axes, shape_derivatives, shape_functions, shear_b_nat, warp_offsets};
use crate::fem::dof::{Dof, DofMap};
use crate::fem::material::plane_stress::{elastic_plane_stress, LayerState};
use crate::fem::material::Material;
use crate::fem::quadrature::gauss_lobatto;

const EAS: usize = 7;
const DRILLING_RATIO: f64 = 1e-3;
const SHEAR_CORRECTION: f64 = 5.0 / 6.0;
const MEMBRANE_BENDING: [usize; 4] = [0, 1, 3, 4];
const SHEAR_DOFS: [usize; 3] = [2, 3, 4];
const DRILL_DOFS: [usize; 3] = [0, 1, 5];

#[derive(Debug, Clone, Copy)]
struct Point {
    dn_dx: [f64; 4],
    dn_dy: [f64; 4],
    n: [f64; 4],
    dv: f64,
    eas: [[f64; EAS]; 3],
}

#[derive(Debug, Clone)]
struct Geometry {
    /// The corners as given, and each in the local axes from their centroid.
    coords: [[f64; 3]; 4],
    initial: [[f64; 3]; 4],
    /// Rows are the local axes in global components.
    frame: [[f64; 3]; 3],
    warp: [f64; 4],
    points: [Point; 4],
    /// ∫ BsᵀBs over (w, θx, θy) of each node, lower triangle by rows.
    shear: [f64; 78],
    /// ∫ bd·bdᵀ over (u, v, θz) of each node, lower triangle by rows.
    drill: [f64; 78],
}

fn packed(i: usize, j: usize) -> usize {
    if i >= j { i * (i + 1) / 2 + j } else { j * (j + 1) / 2 + i }
}

impl Geometry {
    fn new(coords: &[[f64; 3]; 4]) -> Result<Self, String> {
        let (ex, ey, ez) = quad_local_axes(coords);
        let pts = project_to_2d(coords, &ex, &ey);
        let (_, inv_j0, det_j0) = jacobian_2d(&pts, 0.0, 0.0);
        let (p, q, r, s) = (inv_j0[0][0], inv_j0[1][0], inv_j0[0][1], inv_j0[1][1]);
        let t0 = [[p * p, r * r, 2.0 * p * r], [q * q, s * s, 2.0 * q * s], [p * q, r * s, p * s + q * r]];
        let tied = [shear_b_nat(&pts, 0.0, -1.0), shear_b_nat(&pts, 0.0, 1.0), shear_b_nat(&pts, -1.0, 0.0), shear_b_nat(&pts, 1.0, 0.0)];
        let mut shear = [0.0; 78];
        let mut drill = [0.0; 78];
        let empty = Point { dn_dx: [0.0; 4], dn_dy: [0.0; 4], n: [0.0; 4], dv: 0.0, eas: [[0.0; EAS]; 3] };
        let mut points = [empty; 4];
        for (g, &((xi, eta), weight)) in gauss_2x2().iter().enumerate() {
            let (_, inv_j, det_j) = jacobian_2d(&pts, xi, eta);
            if !(det_j > 0.0) || !det_j.is_finite() {
                return Err("A plate element is inverted, folded or has no area: its nodes must run counter-clockwise without crossing".into());
            }
            let (dn_dxi, dn_deta) = shape_derivatives(xi, eta);
            let point = &mut points[g];
            point.n = shape_functions(xi, eta);
            point.dv = det_j * weight;
            for i in 0..4 {
                point.dn_dx[i] = inv_j[0][0] * dn_dxi[i] + inv_j[0][1] * dn_deta[i];
                point.dn_dy[i] = inv_j[1][0] * dn_dxi[i] + inv_j[1][1] * dn_deta[i];
            }
            let scale = det_j0 / det_j;
            let modes = [(scale * xi, 0), (scale * eta, 1), (scale * xi, 2), (scale * eta, 2), (scale * xi * eta, 0), (scale * xi * eta, 1), (scale * xi * eta, 2)];
            for (k, &(factor, column)) in modes.iter().enumerate() {
                for row in 0..3 {
                    point.eas[row][k] = factor * t0[column][row];
                }
            }

            let (wa, wb, wc, wd) = (0.5 * (1.0 - eta), 0.5 * (1.0 + eta), 0.5 * (1.0 - xi), 0.5 * (1.0 + xi));
            let mut b = [[0.0; 12]; 2];
            for node in 0..4 {
                for (c, &dof) in SHEAR_DOFS.iter().enumerate() {
                    let col = node * 6 + dof;
                    let natural = [wa * tied[0][0][col] + wb * tied[1][0][col], wc * tied[2][1][col] + wd * tied[3][1][col]];
                    b[0][node * 3 + c] = inv_j[0][0] * natural[0] + inv_j[0][1] * natural[1];
                    b[1][node * 3 + c] = inv_j[1][0] * natural[0] + inv_j[1][1] * natural[1];
                }
            }
            let mut bd = [0.0; 12];
            for node in 0..4 {
                bd[node * 3] = 0.5 * point.dn_dy[node];
                bd[node * 3 + 1] = -0.5 * point.dn_dx[node];
                bd[node * 3 + 2] = point.n[node];
            }
            for i in 0..12 {
                for j in 0..=i {
                    shear[packed(i, j)] += point.dv * (b[0][i] * b[0][j] + b[1][i] * b[1][j]);
                    drill[packed(i, j)] += point.dv * bd[i] * bd[j];
                }
            }
        }
        let centre: [f64; 3] = std::array::from_fn(|k| 0.25 * coords.iter().map(|c| c[k]).sum::<f64>());
        let initial = std::array::from_fn(|a| std::array::from_fn(|r| [ex, ey, ez][r].iter().zip(&coords[a]).zip(&centre).map(|((e, x), c)| e * (x - c)).sum()));
        Ok(Geometry { coords: *coords, initial, frame: [ex, ey, ez], warp: warp_offsets(coords), points, shear, drill })
    }
}

#[derive(Debug, Clone)]
pub struct ShellElement {
    pub nodes: [u32; 4],
    pub material: u32,
    pub thickness: f64,
    geometry: Rc<Geometry>,
    /// (height over the mid-surface, weight) of each layer.
    layers: Vec<(f64, f64)>,
    committed_enhanced: [f64; EAS],
    trial_enhanced: [f64; EAS],
    committed: Vec<LayerState>,
    trial: Vec<LayerState>,
    /// The membrane strains take the rotation of the plate out of its plane, ½·w,x², ½·w,y² and
    /// w,x·w,y (von Kármán): a plate in compression buckles and its post-buckling is followed.
    pub geometric: bool,
    /// The element is followed in its own frame as it moves (corotational): the rigid motion of
    /// its corners is taken out before its strains are read, so a plate turned through any angle
    /// is unstrained and its forces balance in moment as well as in force.
    pub corotational: bool,
}

/// Membrane forces and moments of a section with their tangent, in the order
/// (Nxx, Nyy, Nxy, Mxx, Myy, Mxy) conjugate to (εxx, εyy, γxy, κxx, κyy, κxy), where the in-plane
/// strain at height z is ε − z·κ.
type Section = ([f64; 6], [[f64; 6]; 6]);

/// A section with the through-thickness integral of the size of each in-plane stress, which
/// stays positive in bending where the membrane forces cancel.
type Sized = (Section, [f64; 3]);

struct Pass {
    residual: [f64; EAS],
    tangent: [f64; EAS * EAS],
    scale: f64,
    sections: [Section; 4],
}

impl ShellElement {
    pub fn new(nodes: [u32; 4], coords: &[[f64; 3]; 4], material: u32, thickness: f64, layers: usize) -> Result<Self, String> {
        if !(thickness > 0.0) || !thickness.is_finite() {
            return Err(format!("A plate thickness must be positive, got {thickness}"));
        }
        if !(3..=7).contains(&layers) {
            return Err(format!("A plate takes 3 to 7 layers through its thickness, got {layers}"));
        }
        let geometry = Rc::new(Geometry::new(coords)?);
        let layers: Vec<(f64, f64)> = gauss_lobatto(layers).iter().map(|&(zeta, weight)| (0.5 * thickness * zeta, 0.5 * thickness * weight)).collect();
        let n = 4 * layers.len();
        Ok(ShellElement { nodes, material, thickness, geometry, layers, committed_enhanced: [0.0; EAS], trial_enhanced: [0.0; EAS], committed: vec![LayerState::default(); n], trial: vec![LayerState::default(); n], geometric: false, corotational: false })
    }

    /// The element on other corners, before it has been loaded: an initial imperfection.
    pub fn reshape(&mut self, coords: &[[f64; 3]; 4]) -> Result<(), String> {
        self.geometry = Rc::new(Geometry::new(coords)?);
        Ok(())
    }

    pub fn activate(&self, dofs: &mut DofMap) {
        for &node in &self.nodes {
            for dof in Dof::SHELL {
                dofs.activate(node as usize, dof);
            }
        }
    }

    pub fn dofs(&self, dofs: &DofMap) -> Vec<u32> {
        self.nodes.iter().flat_map(|&node| Dof::SHELL.map(|d| dofs.get(node as usize, d).expect("an active element has its degrees of freedom"))).collect()
    }

    pub fn layer_count(&self) -> usize {
        self.layers.len()
    }

    /// Height over the mid-surface of each layer, bottom to top.
    pub fn layer_heights(&self) -> Vec<f64> {
        self.layers.iter().map(|&(z, _)| z).collect()
    }

    /// States by integration point, then by layer from bottom to top.
    pub fn states(&self) -> &[LayerState] {
        &self.committed
    }

    pub fn trial_states(&self) -> &[LayerState] {
        &self.trial
    }

    /// Rows are the local axes of the element in global components.
    pub fn frame(&self) -> &[[f64; 3]; 3] {
        &self.geometry.frame
    }

    pub fn area(&self) -> f64 {
        self.geometry.points.iter().map(|p| p.dv).sum()
    }

    /// Shape functions at each integration point.
    pub fn point_weights(&self) -> [[f64; 4]; 4] {
        std::array::from_fn(|g| self.geometry.points[g].n)
    }

    fn section(&mut self, material: &Material, point: usize, strain: &[f64; 6]) -> Sized {
        let mut s = [0.0; 6];
        let mut size = [0.0; 3];
        let mut d = [[0.0; 6]; 6];
        let n = self.layers.len();
        for (k, &(z, weight)) in self.layers.iter().enumerate() {
            let increment = [strain[0] - z * strain[3], strain[1] - z * strain[4], strain[2] - z * strain[5]];
            let update = material.layer_update(&self.committed[point * n + k], &increment);
            self.trial[point * n + k] = update.state;
            let c = update.tangent;
            for i in 0..3 {
                s[i] += weight * update.state.stress[i];
                s[i + 3] -= weight * z * update.state.stress[i];
                size[i] += weight * update.state.stress[i].abs();
                for j in 0..3 {
                    let v = weight * c[i][j];
                    d[i][j] += v;
                    d[i][j + 3] -= z * v;
                    d[i + 3][j] -= z * v;
                    d[i + 3][j + 3] += z * z * v;
                }
            }
        }
        ((s, d), size)
    }

    /// Section forces at each integration point at the committed state.
    pub fn section_forces(&self) -> [[f64; 6]; 4] {
        let n = self.layers.len();
        std::array::from_fn(|g| {
            let mut s = [0.0; 6];
            for (k, &(z, weight)) in self.layers.iter().enumerate() {
                for i in 0..3 {
                    s[i] += weight * self.committed[g * n + k].stress[i];
                    s[i + 3] -= weight * z * self.committed[g * n + k].stress[i];
                }
            }
            s
        })
    }

    fn generalized_strain(point: &Point, v: &[f64; 24]) -> [f64; 6] {
        let mut e = [0.0; 6];
        for a in 0..4 {
            let (u, w, tx, ty) = (v[6 * a], v[6 * a + 1], v[6 * a + 3], v[6 * a + 4]);
            e[0] += point.dn_dx[a] * u;
            e[1] += point.dn_dy[a] * w;
            e[2] += point.dn_dy[a] * u + point.dn_dx[a] * w;
            e[3] -= point.dn_dx[a] * ty;
            e[4] += point.dn_dy[a] * tx;
            e[5] += point.dn_dx[a] * tx - point.dn_dy[a] * ty;
        }
        e
    }

    /// Column of the strain-displacement operator for one of (u, v, θx, θy) of a node.
    fn strain_column(point: &Point, node: usize, component: usize) -> [f64; 6] {
        let (dx, dy) = (point.dn_dx[node], point.dn_dy[node]);
        match component {
            0 => [dx, 0.0, dy, 0.0, 0.0, 0.0],
            1 => [0.0, dy, dx, 0.0, 0.0, 0.0],
            2 => [0.0, 0.0, 0.0, 0.0, dy, dx],
            _ => [0.0, 0.0, 0.0, -dx, 0.0, -dy],
        }
    }

    /// Section response at the four points for given enhanced strains, with the residual of the
    /// enhanced strains and its tangent.
    fn pass(&mut self, material: &Material, geometry: &Geometry, base: &[[f64; 6]; 4], enhanced: &[f64; EAS]) -> Pass {
        let mut pass = Pass { residual: [0.0; EAS], tangent: [0.0; EAS * EAS], scale: 0.0, sections: [([0.0; 6], [[0.0; 6]; 6]); 4] };
        for g in 0..4 {
            let point = &geometry.points[g];
            let mut strain = base[g];
            for row in 0..3 {
                for k in 0..EAS {
                    strain[row] += point.eas[row][k] * (enhanced[k] - self.committed_enhanced[k]);
                }
            }
            let (section, size) = self.section(material, g, &strain);
            pass.sections[g] = section;
            let (s, d) = &pass.sections[g];
            for k in 0..EAS {
                for row in 0..3 {
                    pass.residual[k] += point.dv * point.eas[row][k] * s[row];
                    pass.scale += point.dv * point.eas[row][k].abs() * size[row];
                }
                let dm: [f64; 3] = std::array::from_fn(|row| (0..3).map(|c| d[row][c] * point.eas[c][k]).sum());
                for l in 0..EAS {
                    pass.tangent[l * EAS + k] += point.dv * (0..3).map(|row| point.eas[row][l] * dm[row]).sum::<f64>();
                }
            }
        }
        pass
    }

    fn invert_enhanced(tangent: &[f64; EAS * EAS]) -> Result<Vec<f64>, String> {
        if let Some(inverse) = invert_small_matrix(EAS, tangent) {
            if inverse.iter().all(|v| v.is_finite()) {
                return Ok(inverse);
            }
        }
        let largest = (0..EAS).map(|k| tangent[k * EAS + k].abs()).fold(0.0_f64, f64::max);
        let mut shifted = *tangent;
        for k in 0..EAS {
            shifted[k * EAS + k] += 1e-8 * largest;
        }
        invert_small_matrix(EAS, &shifted).ok_or_else(|| "A plate element has lost its membrane stiffness".to_string())
    }

    /// The enhanced strains that leave no residual for the strain increments `base`: Newton with
    /// a search along each step for the point where the residual stops doing work, which the
    /// convexity of the incremental energy makes safe however much of the element yields.
    fn settle(&mut self, material: &Material, geometry: &Geometry, base: &[[f64; 6]; 4]) -> Result<(Pass, Vec<f64>), String> {
        let mut enhanced = self.committed_enhanced;
        let mut pass = self.pass(material, geometry, base, &enhanced);
        for _ in 0..80 {
            let inverse = Self::invert_enhanced(&pass.tangent)?;
            if pass.residual.iter().all(|x| x.abs() <= 1e-10 * pass.scale) {
                self.trial_enhanced = enhanced;
                return Ok((pass, inverse));
            }
            let step: [f64; EAS] = std::array::from_fn(|k| -(0..EAS).map(|l| inverse[k * EAS + l] * pass.residual[l]).sum::<f64>());
            let work = |residual: &[f64; EAS]| (0..EAS).map(|k| residual[k] * step[k]).sum::<f64>();
            let start = work(&pass.residual);
            let at = |s: f64| -> [f64; EAS] { std::array::from_fn(|k| enhanced[k] + s * step[k]) };
            let mut taken = 1.0;
            let mut candidate = self.pass(material, geometry, base, &at(taken));
            let mut end = work(&candidate.residual);
            if start < 0.0 && end > 0.5 * start.abs() {
                let (mut lo, mut work_lo, mut hi, mut work_hi) = (0.0, start, 1.0, end);
                for _ in 0..12 {
                    let secant = lo - work_lo * (hi - lo) / (work_hi - work_lo);
                    taken = secant.clamp(lo + 0.1 * (hi - lo), hi - 0.1 * (hi - lo));
                    candidate = self.pass(material, geometry, base, &at(taken));
                    end = work(&candidate.residual);
                    if end.abs() <= 0.5 * start.abs() {
                        break;
                    }
                    if end > 0.0 {
                        (hi, work_hi) = (taken, end);
                    } else {
                        (lo, work_lo) = (taken, end);
                    }
                }
            }
            enhanced = at(taken);
            pass = candidate;
        }
        Err("The enhanced strains of a plate element did not converge".into())
    }

    /// Force and tangent in the local axes for displacements of the nodes projected on the mean
    /// plane: `v` in total and `dv` since the committed state.
    fn local(&mut self, material: &Material, v: &[f64; 24], dv: &[f64; 24], tangent: Option<TangentKind>, force: &mut [f64; 24], stiffness: &mut [f64]) -> Result<(), String> {
        let geometry = Rc::clone(&self.geometry);
        let mut base: [[f64; 6]; 4] = std::array::from_fn(|g| Self::generalized_strain(&geometry.points[g], dv));
        let slope = |g: usize, w: &dyn Fn(usize) -> f64| -> [f64; 2] {
            let p = &geometry.points[g];
            [(0..4).map(|a| p.dn_dx[a] * w(a)).sum(), (0..4).map(|a| p.dn_dy[a] * w(a)).sum()]
        };
        let gradients: [[f64; 2]; 4] = std::array::from_fn(|g| if self.geometric { slope(g, &|a| v[6 * a + 2]) } else { [0.0; 2] });
        if self.geometric {
            for g in 0..4 {
                let [wx, wy] = gradients[g];
                let [px, py] = slope(g, &|a| v[6 * a + 2] - dv[6 * a + 2]);
                base[g][0] += 0.5 * (wx * wx - px * px);
                base[g][1] += 0.5 * (wy * wy - py * py);
                base[g][2] += wx * wy - px * py;
            }
        }
        let (pass, mut kaa_inverse) = self.settle(material, &geometry, &base)?;
        let mut sections = pass.sections;
        if tangent == Some(TangentKind::Elastic) {
            let c = elastic_plane_stress(material.elastic().e, material.elastic().nu);
            let mut d = [[0.0; 6]; 6];
            for &(z, weight) in &self.layers {
                for i in 0..3 {
                    for j in 0..3 {
                        d[i][j] += weight * c[i][j];
                        d[i + 3][j + 3] += weight * z * z * c[i][j];
                    }
                }
            }
            let mut kaa = [0.0; EAS * EAS];
            for g in 0..4 {
                sections[g].1 = d;
                let point = &geometry.points[g];
                for k in 0..EAS {
                    let dm: [f64; 3] = std::array::from_fn(|row| (0..3).map(|col| d[row][col] * point.eas[col][k]).sum());
                    for l in 0..EAS {
                        kaa[l * EAS + k] += point.dv * (0..3).map(|row| point.eas[row][l] * dm[row]).sum::<f64>();
                    }
                }
            }
            kaa_inverse = Self::invert_enhanced(&kaa)?;
        }

        let elastic = material.elastic();
        let g_t = elastic.shear_modulus() * self.thickness;
        let (shear_rigidity, drill_rigidity) = (SHEAR_CORRECTION * g_t, DRILLING_RATIO * g_t);
        let components = if self.geometric { 5 } else { 4 };
        let column = |g: usize, a: usize, c: usize| -> [f64; 6] {
            let point = &geometry.points[g];
            if c < 4 {
                return Self::strain_column(point, a, c);
            }
            let ([wx, wy], (nx, ny)) = (gradients[g], (point.dn_dx[a], point.dn_dy[a]));
            [wx * nx, wy * ny, wx * ny + wy * nx, 0.0, 0.0, 0.0]
        };
        let dof_of = |c: usize| if c < 4 { MEMBRANE_BENDING[c] } else { 2 };
        force.fill(0.0);
        for g in 0..4 {
            let point = &geometry.points[g];
            let s = &sections[g].0;
            for a in 0..4 {
                for c in 0..components {
                    let column = column(g, a, c);
                    force[6 * a + dof_of(c)] += point.dv * (0..6).map(|r| column[r] * s[r]).sum::<f64>();
                }
            }
        }
        for i in 0..12 {
            let (si, di) = (6 * (i / 3) + SHEAR_DOFS[i % 3], 6 * (i / 3) + DRILL_DOFS[i % 3]);
            for j in 0..12 {
                let (sj, dj) = (6 * (j / 3) + SHEAR_DOFS[j % 3], 6 * (j / 3) + DRILL_DOFS[j % 3]);
                force[si] += shear_rigidity * geometry.shear[packed(i, j)] * v[sj];
                force[di] += drill_rigidity * geometry.drill[packed(i, j)] * v[dj];
            }
        }
        if tangent.is_none() {
            return Ok(());
        }

        stiffness.fill(0.0);
        let n = 4 * components;
        let mut kua = [[0.0; EAS]; 20];
        for g in 0..4 {
            let point = &geometry.points[g];
            let d = &sections[g].1;
            let columns: Vec<[f64; 6]> = (0..n).map(|m| column(g, m / components, m % components)).collect();
            let db: Vec<[f64; 6]> = columns.iter().map(|col| std::array::from_fn(|r| point.dv * (0..6).map(|q| d[r][q] * col[q]).sum::<f64>())).collect();
            for m in 0..n {
                let row = 6 * (m / components) + dof_of(m % components);
                for p in 0..n {
                    let col = 6 * (p / components) + dof_of(p % components);
                    stiffness[row * 24 + col] += (0..6).map(|r| columns[m][r] * db[p][r]).sum::<f64>();
                }
                for k in 0..EAS {
                    kua[m][k] += (0..3).map(|r| db[m][r] * point.eas[r][k]).sum::<f64>();
                }
            }
        }
        for m in 0..n {
            let row = 6 * (m / components) + dof_of(m % components);
            let reduced: [f64; EAS] = std::array::from_fn(|k| (0..EAS).map(|l| kua[m][l] * kaa_inverse[l * EAS + k]).sum());
            for p in 0..n {
                let col = 6 * (p / components) + dof_of(p % components);
                stiffness[row * 24 + col] -= (0..EAS).map(|k| reduced[k] * kua[p][k]).sum::<f64>();
            }
        }
        for i in 0..12 {
            let (si, di) = (6 * (i / 3) + SHEAR_DOFS[i % 3], 6 * (i / 3) + DRILL_DOFS[i % 3]);
            for j in 0..12 {
                let (sj, dj) = (6 * (j / 3) + SHEAR_DOFS[j % 3], 6 * (j / 3) + DRILL_DOFS[j % 3]);
                stiffness[si * 24 + sj] += shear_rigidity * geometry.shear[packed(i, j)];
                stiffness[di * 24 + dj] += drill_rigidity * geometry.drill[packed(i, j)];
            }
        }
        if self.geometric {
            let membrane: [[f64; 3]; 4] = std::array::from_fn(|g| [sections[g].0[0], sections[g].0[1], sections[g].0[2]]);
            Self::add_geometric(&geometry, &membrane, stiffness);
        }
        Ok(())
    }

    /// The stiffness the membrane forces at each integration point give the plate's deflection:
    /// what makes a plate in compression buckle.
    fn add_geometric(geometry: &Geometry, membrane: &[[f64; 3]; 4], stiffness: &mut [f64]) {
        for g in 0..4 {
            let point = &geometry.points[g];
            let [nxx, nyy, nxy] = membrane[g];
            for a in 0..4 {
                for b in 0..4 {
                    let k = nxx * point.dn_dx[a] * point.dn_dx[b] + nyy * point.dn_dy[a] * point.dn_dy[b] + nxy * (point.dn_dx[a] * point.dn_dy[b] + point.dn_dy[a] * point.dn_dx[b]);
                    stiffness[(6 * a + 2) * 24 + 6 * b + 2] += point.dv * k;
                }
            }
        }
    }

    /// The geometric stiffness at the committed state, in global axes.
    pub fn geometric_stiffness(&self) -> Vec<f64> {
        let membrane: [[f64; 3]; 4] = self.section_forces().map(|s| [s[0], s[1], s[2]]);
        let mut local = [0.0; 576];
        Self::add_geometric(&self.geometry, &membrane, &mut local);
        let frame = self.geometry.frame;
        let mut k = vec![0.0; 576];
        for bi in 0..8 {
            for bj in 0..8 {
                for r in 0..3 {
                    for c in 0..3 {
                        let mut sum = 0.0;
                        for q in 0..3 {
                            for p in 0..3 {
                                sum += frame[q][r] * local[(3 * bi + q) * 24 + 3 * bj + p] * frame[p][c];
                            }
                        }
                        k[(3 * bi + r) * 24 + 3 * bj + c] = sum;
                    }
                }
            }
        }
        k
    }

    fn to_local(&self, global: &[f64]) -> [f64; 24] {
        let frame = &self.geometry.frame;
        let mut local = [0.0; 24];
        for block in 0..8 {
            for r in 0..3 {
                local[3 * block + r] = (0..3).map(|c| frame[r][c] * global[3 * block + c]).sum();
            }
        }
        for a in 0..4 {
            let h = self.geometry.warp[a];
            let (tx, ty) = (local[6 * a + 3], local[6 * a + 4]);
            local[6 * a] -= h * ty;
            local[6 * a + 1] += h * tx;
        }
        local
    }

    /// The deformational displacements of the corners in the frame that follows the element, and
    /// their derivative by the global displacements. Translations: the corners' places in the
    /// current frame from the current centroid, less those at the start. Rotations: the turn of
    /// each corner left once the frame's own turn is taken out, log(R·Q·R₀ᵀ). Both then go to the
    /// flat element through the warping offsets, as `to_local` does.
    fn corotated(&self, u: &[f64]) -> ([f64; 24], [[f64; 24]; 24]) {
        use crate::fem::rotation::{exp, log, mul, skew, tangent, tangent_inverse, transpose};
        let g = &self.geometry;
        let x: [[f64; 3]; 4] = std::array::from_fn(|a| std::array::from_fn(|k| g.coords[a][k] + u[6 * a + k]));
        let (ex, ey, ez) = quad_local_axes(&x);
        let r = [ex, ey, ez];
        let centre: [f64; 3] = std::array::from_fn(|k| 0.25 * x.iter().map(|p| p[k]).sum::<f64>());
        let dot = |a: &[f64; 3], b: &[f64; 3]| a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
        let cross = |a: &[f64; 3], b: &[f64; 3]| [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        let sub = |a: &[f64; 3], b: &[f64; 3]| [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
        let local: [[f64; 3]; 4] = std::array::from_fn(|a| std::array::from_fn(|i| dot(&r[i], &sub(&x[a], &centre))));
        let (d13, d24) = (sub(&x[2], &x[0]), sub(&x[3], &x[1]));
        let n = cross(&d13, &d24);
        let nn = dot(&n, &n).sqrt();
        let v01 = sub(&x[1], &x[0]);
        let lift = dot(&v01, &ez);
        let span = (dot(&v01, &v01) - lift * lift).sqrt();
        // δn·a as a row over the twelve translations: δx2 − δx0 against d24 × a, δx3 − δx1 against a × d13.
        let along_n = |a: &[f64; 3]| -> [f64; 12] {
            let (p, q) = (cross(&d24, a), cross(a, &d13));
            let mut row = [0.0; 12];
            for k in 0..3 {
                row[6 + k] += p[k];
                row[k] -= p[k];
                row[9 + k] += q[k];
                row[3 + k] -= q[k];
            }
            row
        };
        let (ny, nx) = (along_n(&ey), along_n(&ex));
        let mut omega = [[0.0; 12]; 3];
        for j in 0..12 {
            omega[0][j] = -ny[j] / nn;
            omega[1][j] = nx[j] / nn;
        }
        for j in 0..12 {
            let edge = if j < 3 { -ey[j] } else if j < 6 { ey[j - 3] } else { 0.0 };
            omega[2][j] = (edge + lift * omega[0][j]) / span;
        }
        let mut v = [0.0; 24];
        let mut jac = [[0.0; 24]; 24];
        for a in 0..4 {
            let du: [f64; 3] = std::array::from_fn(|i| local[a][i] - g.initial[a][i]);
            let psi = [u[6 * a + 3], u[6 * a + 4], u[6 * a + 5]];
            let turned = mul(&mul(&r, &exp(&psi)), &transpose(&g.frame));
            let theta = log(&turned);
            let inverse = tangent_inverse(&theta);
            let spin = mul(&inverse, &mul(&r, &tangent(&psi)));
            let arm = skew(&local[a]);
            let h = g.warp[a];
            let rows: [usize; 6] = std::array::from_fn(|k| 6 * a + k);
            let mut part = [[0.0; 24]; 6];
            for b in 0..4 {
                let weight = if a == b { 0.75 } else { -0.25 };
                for i in 0..3 {
                    for k in 0..3 {
                        part[i][6 * b + k] += weight * r[i][k];
                    }
                }
            }
            for i in 0..3 {
                for j in 0..12 {
                    let col = 6 * (j / 3) + j % 3;
                    part[i][col] += (0..3).map(|k| arm[i][k] * omega[k][j]).sum::<f64>();
                    part[3 + i][col] -= (0..3).map(|k| inverse[i][k] * omega[k][j]).sum::<f64>();
                }
                for k in 0..3 {
                    part[3 + i][6 * a + 3 + k] += spin[i][k];
                }
            }
            v[rows[0]] = du[0] - h * theta[1];
            v[rows[1]] = du[1] + h * theta[0];
            v[rows[2]] = du[2];
            v[rows[3]] = theta[0];
            v[rows[4]] = theta[1];
            v[rows[5]] = theta[2];
            for c in 0..24 {
                jac[rows[0]][c] = part[0][c] - h * part[4][c];
                jac[rows[1]][c] = part[1][c] + h * part[3][c];
                jac[rows[2]][c] = part[2][c];
                jac[rows[3]][c] = part[3][c];
                jac[rows[4]][c] = part[4][c];
                jac[rows[5]][c] = part[5][c];
            }
        }
        (v, jac)
    }

    fn evaluate_corotated(&mut self, material: &Material, u: &[f64], du: &[f64], force: &mut [f64], tangent: Option<(TangentKind, &mut [f64])>) -> Result<(), String> {
        let (v, jac) = self.corotated(u);
        let before: [f64; 24] = std::array::from_fn(|k| u[k] - du[k]);
        let (was, _) = self.corotated(&before);
        let dv: [f64; 24] = std::array::from_fn(|k| v[k] - was[k]);
        let mut local_force = [0.0; 24];
        let mut local_stiffness = [0.0; 576];
        self.local(material, &v, &dv, tangent.as_ref().map(|(kind, _)| *kind), &mut local_force, &mut local_stiffness)?;
        for c in 0..24 {
            force[c] = (0..24).map(|r| jac[r][c] * local_force[r]).sum();
        }
        if let Some((_, k)) = tangent {
            let mut half = [[0.0; 24]; 24];
            for r in 0..24 {
                for c in 0..24 {
                    half[r][c] = (0..24).map(|q| local_stiffness[r * 24 + q] * jac[q][c]).sum();
                }
            }
            for r in 0..24 {
                for c in 0..24 {
                    k[r * 24 + c] = (0..24).map(|q| jac[q][r] * half[q][c]).sum();
                }
            }
        }
        Ok(())
    }

    pub fn evaluate(&mut self, ctx: &Context, u: &[f64], du: &[f64], force: &mut [f64], tangent: Option<(TangentKind, &mut [f64])>) -> Result<(), String> {
        let material = &ctx.materials[self.material as usize];
        if !material.supports_layers() {
            return Err("A plate needs an elastic or a von Mises material".into());
        }
        if self.corotational {
            return self.evaluate_corotated(material, u, du, force, tangent);
        }
        let (v, dv) = (self.to_local(u), self.to_local(du));
        let mut local_force = [0.0; 24];
        let mut local_stiffness = [0.0; 576];
        self.local(material, &v, &dv, tangent.as_ref().map(|(kind, _)| *kind), &mut local_force, &mut local_stiffness)?;
        let frame = self.geometry.frame;
        let warp = self.geometry.warp;
        for a in 0..4 {
            local_force[6 * a + 4] -= warp[a] * local_force[6 * a];
            local_force[6 * a + 3] += warp[a] * local_force[6 * a + 1];
        }
        for block in 0..8 {
            for c in 0..3 {
                force[3 * block + c] = (0..3).map(|r| frame[r][c] * local_force[3 * block + r]).sum();
            }
        }
        if let Some((_, k)) = tangent {
            if warp.iter().any(|&h| h != 0.0) {
                for a in 0..4 {
                    for r in 0..24 {
                        local_stiffness[r * 24 + 6 * a + 4] -= warp[a] * local_stiffness[r * 24 + 6 * a];
                        local_stiffness[r * 24 + 6 * a + 3] += warp[a] * local_stiffness[r * 24 + 6 * a + 1];
                    }
                }
                for a in 0..4 {
                    for c in 0..24 {
                        local_stiffness[(6 * a + 4) * 24 + c] -= warp[a] * local_stiffness[(6 * a) * 24 + c];
                        local_stiffness[(6 * a + 3) * 24 + c] += warp[a] * local_stiffness[(6 * a + 1) * 24 + c];
                    }
                }
            }
            for bi in 0..8 {
                for bj in 0..8 {
                    let mut half = [[0.0; 3]; 3];
                    for r in 0..3 {
                        for c in 0..3 {
                            half[r][c] = (0..3).map(|q| local_stiffness[(3 * bi + r) * 24 + 3 * bj + q] * frame[q][c]).sum();
                        }
                    }
                    for r in 0..3 {
                        for c in 0..3 {
                            k[(3 * bi + r) * 24 + 3 * bj + c] = (0..3).map(|q| frame[q][r] * half[q][c]).sum();
                        }
                    }
                }
            }
        }
        Ok(())
    }

    pub fn commit(&mut self) {
        self.committed.copy_from_slice(&self.trial);
        self.committed_enhanced = self.trial_enhanced;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::element::quad::{mitc4_local_stiffness, quad_transform_3d};
    use crate::fem::material::{Elastic, Hardening, J2};
    use crate::linalg::transform_stiffness;

    const E: f64 = 210e6;
    const NU: f64 = 0.3;
    const T: f64 = 0.012;

    fn quads() -> Vec<[[f64; 3]; 4]> {
        vec![
            [[0.0, 0.0, 0.0], [0.4, 0.0, 0.0], [0.4, 0.3, 0.0], [0.0, 0.3, 0.0]],
            [[0.0, 0.0, 0.0], [0.5, 0.05, 0.0], [0.42, 0.33, 0.0], [-0.04, 0.28, 0.0]],
            [[1.0, 2.0, 0.5], [1.3, 2.1, 0.7], [1.25, 2.4, 0.95], [0.95, 2.3, 0.75]],
            [[0.0, 0.0, 0.0], [0.4, 0.0, 0.02], [0.4, 0.3, -0.015], [0.0, 0.3, 0.01]],
        ]
    }

    fn steel() -> Material {
        Material::J2(J2 { elastic: Elastic { e: E, nu: NU }, hardening: Hardening::linear(250e3, 2.1e6) })
    }

    fn evaluate(element: &mut ShellElement, coords: &[[f64; 3]; 4], material: &Material, u: &[f64; 24], kind: TangentKind) -> ([f64; 24], Vec<f64>) {
        let nodes: Vec<[f64; 3]> = coords.to_vec();
        let materials = [material.clone()];
        let mut f = [0.0; 24];
        let mut k = vec![0.0; 576];
        element.evaluate(&Context { nodes: &nodes, materials: &materials }, u, u, &mut f, Some((kind, &mut k))).unwrap();
        (f, k)
    }

    fn pattern(scale: f64) -> [f64; 24] {
        std::array::from_fn(|i| scale * ((i as f64 * 1.7 + 0.3).sin() + 0.2 * (i as f64 * 0.9).cos()) * if i % 6 < 3 { 1.0 } else { 6.0 })
    }

    #[test]
    fn with_an_elastic_material_it_has_the_stiffness_of_the_linear_plate_element() {
        let elastic = Material::Elastic(Elastic { e: E, nu: NU });
        for coords in quads() {
            for layers in [3, 5, 7] {
                let mut element = ShellElement::new([0, 1, 2, 3], &coords, 0, T, layers).unwrap();
                let u = pattern(1e-5);
                let (f, k) = evaluate(&mut element, &coords, &elastic, &u, TangentKind::Consistent);
                let reference = transform_stiffness(&mitc4_local_stiffness(&coords, E, NU, T), &quad_transform_3d(&coords), 24);
                let size = reference.iter().fold(0.0_f64, |m, v| m.max(v.abs()));
                for i in 0..576 {
                    assert!((k[i] - reference[i]).abs() <= 1e-9 * size, "{coords:?}, {layers} layers, entry {i}: {} against {}", k[i], reference[i]);
                }
                let force_size = f.iter().fold(0.0_f64, |m, v| m.max(v.abs()));
                for i in 0..24 {
                    let ku: f64 = (0..24).map(|j| reference[i * 24 + j] * u[j]).sum();
                    assert!((f[i] - ku).abs() <= 1e-9 * force_size, "force {i}");
                }
            }
        }
    }

    #[test]
    fn the_elastic_tangent_of_a_yielded_element_is_the_linear_stiffness() {
        let coords = quads()[1];
        let mut element = ShellElement::new([0, 1, 2, 3], &coords, 0, T, 5).unwrap();
        let (_, k) = evaluate(&mut element, &coords, &steel(), &pattern(2e-3), TangentKind::Elastic);
        assert!(element.trial_states().iter().any(|s| s.yielding));
        let reference = transform_stiffness(&mitc4_local_stiffness(&coords, E, NU, T), &quad_transform_3d(&coords), 24);
        let size = reference.iter().fold(0.0_f64, |m, v| m.max(v.abs()));
        for i in 0..576 {
            assert!((k[i] - reference[i]).abs() <= 1e-9 * size);
        }
    }

    #[test]
    fn the_tangent_of_a_yielding_element_matches_finite_differences() {
        for coords in quads() {
            let mut element = ShellElement::new([0, 1, 2, 3], &coords, 0, T, 5).unwrap();
            let material = steel();
            let u = pattern(6e-4);
            let (_, k) = evaluate(&mut element, &coords, &material, &u, TangentKind::Consistent);
            let yielding = element.trial_states().iter().filter(|s| s.yielding).count();
            assert!(yielding > 2 && yielding < 20, "a partly plastic state, {yielding} of 20 layer points yield");
            let size = k.iter().fold(0.0_f64, |m, v| m.max(v.abs()));
            for j in 0..24 {
                let step = 1e-9 * if j % 6 < 3 { 1.0 } else { 6.0 };
                let (mut plus, mut minus) = (u, u);
                plus[j] += step;
                minus[j] -= step;
                let fp = evaluate(&mut element, &coords, &material, &plus, TangentKind::Consistent).0;
                let fm = evaluate(&mut element, &coords, &material, &minus, TangentKind::Consistent).0;
                for i in 0..24 {
                    let numeric = (fp[i] - fm[i]) / (2.0 * step);
                    assert!((k[i * 24 + j] - numeric).abs() <= 2e-5 * size, "{coords:?} K[{i}][{j}]: {} against {numeric}", k[i * 24 + j]);
                }
            }
            for i in 0..24 {
                for j in 0..24 {
                    assert!((k[i * 24 + j] - k[j * 24 + i]).abs() <= 1e-8 * size);
                }
            }
        }
    }

    /// A plate deflected out of its plane by a bump, with membrane strains as well, for the terms
    /// the deflection adds.
    fn deflected(scale: f64, coords: &[[f64; 3]; 4]) -> [f64; 24] {
        let frame = Geometry::new(coords).unwrap().frame;
        let mut u = pattern(scale);
        for a in 0..4 {
            let bump = 40.0 * scale * (1.0 + 0.3 * a as f64);
            for k in 0..3 {
                u[6 * a + k] += bump * frame[2][k];
            }
        }
        u
    }

    #[test]
    fn followed_in_its_deflection_its_tangent_matches_finite_differences_elastic_or_yielding() {
        let elastic = Material::Elastic(Elastic { e: E, nu: NU });
        for (material, scale) in [(elastic, 2e-4), (steel(), 6e-4)] {
            for coords in quads() {
                let mut element = ShellElement::new([0, 1, 2, 3], &coords, 0, T, 5).unwrap();
                element.geometric = true;
                let u = deflected(scale, &coords);
                let (_, k) = evaluate(&mut element, &coords, &material, &u, TangentKind::Consistent);
                let size = k.iter().fold(0.0_f64, |m, v| m.max(v.abs()));
                for j in 0..24 {
                    let step = 1e-9 * if j % 6 < 3 { 1.0 } else { 6.0 };
                    let (mut plus, mut minus) = (u, u);
                    plus[j] += step;
                    minus[j] -= step;
                    let fp = evaluate(&mut element, &coords, &material, &plus, TangentKind::Consistent).0;
                    let fm = evaluate(&mut element, &coords, &material, &minus, TangentKind::Consistent).0;
                    for i in 0..24 {
                        let numeric = (fp[i] - fm[i]) / (2.0 * step);
                        assert!((k[i * 24 + j] - numeric).abs() <= 2e-5 * size, "{coords:?} K[{i}][{j}]: {} against {numeric}", k[i * 24 + j]);
                    }
                }
            }
        }
    }

    #[test]
    fn rigid_motions_produce_no_force() {
        for coords in quads() {
            let mut element = ShellElement::new([0, 1, 2, 3], &coords, 0, T, 5).unwrap();
            let rotation = [2e-7, -1e-7, 3e-7];
            let mut u = [0.0; 24];
            for a in 0..4 {
                let x = coords[a];
                let spin = [rotation[1] * x[2] - rotation[2] * x[1], rotation[2] * x[0] - rotation[0] * x[2], rotation[0] * x[1] - rotation[1] * x[0]];
                for c in 0..3 {
                    u[6 * a + c] = 1e-6 * (c as f64 + 1.0) + spin[c];
                    u[6 * a + 3 + c] = rotation[c];
                }
            }
            let (f, k) = evaluate(&mut element, &coords, &steel(), &u, TangentKind::Consistent);
            let size = k.iter().fold(0.0_f64, |m, v| m.max(v.abs()));
            assert!(f.iter().all(|v| v.abs() <= 1e-9 * size * 1e-6), "{coords:?}: {f:?}");
        }
    }

    #[test]
    fn uniform_tension_yields_at_the_yield_stress_through_the_whole_thickness() {
        let coords = quads()[0];
        let material = Material::J2(J2 { elastic: Elastic { e: E, nu: 0.0 }, hardening: Hardening::perfect(250e3) });
        let mut element = ShellElement::new([0, 1, 2, 3], &coords, 0, T, 5).unwrap();
        let mut u = [0.0; 24];
        u[6] = 0.4 * 0.004;
        u[12] = 0.4 * 0.004;
        let (f, _) = evaluate(&mut element, &coords, &material, &u, TangentKind::Consistent);
        assert!(element.trial_states().iter().all(|s| s.yielding && (crate::fem::material::plane_stress::von_mises_plane(&s.stress) - 250e3).abs() < 1e-6));
        let stress = element.trial_states()[0].stress[0];
        assert!(element.trial_states().iter().all(|s| (s.stress[0] - stress).abs() < 1e-6));
        assert!(stress > 250e3 && stress < 250e3 * 2.0 / 3.0_f64.sqrt(), "restrained sideways, the stress lies between the uniaxial and the plane-strain yield: {stress}");
        let pull = f[6] + f[12];
        assert!((pull - stress * T * 0.3).abs() < 1e-9 * pull);
        assert!((f[0] + f[18] + pull).abs() < 1e-9 * pull);
    }

    #[test]
    fn pure_bending_reaches_the_plastic_moment_of_the_layer_rule() {
        let coords = quads()[0];
        let material = Material::J2(J2 { elastic: Elastic { e: E, nu: 0.0 }, hardening: Hardening::perfect(250e3) });
        for layers in [3, 5, 7] {
            let mut element = ShellElement::new([0, 1, 2, 3], &coords, 0, T, layers).unwrap();
            let mut u = [0.0; 24];
            let rotation = 0.4 * 200.0 * (250e3 / E) / (0.5 * T);
            u[6 + 4] = rotation;
            u[12 + 4] = rotation;
            evaluate(&mut element, &coords, &material, &u, TangentKind::Consistent);
            let rule: f64 = element.layers.iter().map(|&(z, w)| w * z.abs()).sum();
            let cylindrical = 2.0 / 3.0_f64.sqrt() * 250e3 * rule;
            for forces in section_forces_of_trial(&element) {
                assert!((forces[3].abs() - cylindrical).abs() < 1e-4 * cylindrical, "{layers} layers, bent to a cylinder: {} against {cylindrical}", forces[3]);
                assert!(forces[0].abs() < 1e-6 * 250e3 * T);
            }
            let exact = 250e3 * T * T / 4.0;
            let ratio = 250e3 * rule / exact;
            assert!(ratio <= 1.0 + 1e-12 && ratio > [0.0, 0.0, 0.0, 0.66, 0.0, 0.91, 0.0, 0.95][layers], "{layers} layers integrate {ratio} of the plastic moment");
        }
    }

    fn section_forces_of_trial(element: &ShellElement) -> [[f64; 6]; 4] {
        let mut committed = element.clone();
        committed.commit();
        committed.section_forces()
    }

    #[test]
    fn bad_geometry_thickness_and_layers_are_refused() {
        let good = quads()[0];
        assert!(ShellElement::new([0, 1, 2, 3], &good, 0, 0.0, 5).is_err());
        assert!(ShellElement::new([0, 1, 2, 3], &good, 0, T, 2).is_err());
        assert!(ShellElement::new([0, 1, 2, 3], &good, 0, T, 8).is_err());
        let clockwise = [good[0], good[3], good[2], good[1]];
        assert!(ShellElement::new([0, 1, 2, 3], &clockwise, 0, T, 5).is_ok(), "a quad seen from below is the same plate with its normal reversed");
        let crossed = [good[0], good[2], good[1], good[3]];
        assert!(ShellElement::new([0, 1, 2, 3], &crossed, 0, T, 5).is_err());
    }

    #[test]
    fn a_material_without_a_plane_stress_law_is_refused() {
        let coords = quads()[0];
        let soil = Material::MohrCoulomb(crate::fem::material::MohrCoulomb { elastic: Elastic { e: 1e4, nu: 0.3 }, cohesion: 1.0, friction_angle: 30.0, dilation_angle: 0.0, tensile_strength: None });
        let mut element = ShellElement::new([0, 1, 2, 3], &coords, 0, T, 5).unwrap();
        let nodes: Vec<[f64; 3]> = coords.to_vec();
        let mut f = [0.0; 24];
        assert!(element.evaluate(&Context { nodes: &nodes, materials: &[soil] }, &[0.0; 24], &[0.0; 24], &mut f, None).is_err());
    }

    /// A rigid motion of the corners: a turn `w` about the origin and a shift, with every corner's
    /// own rotation the same turn.
    fn rigid(coords: &[[f64; 3]; 4], w: [f64; 3], shift: [f64; 3]) -> [f64; 24] {
        let q = crate::fem::rotation::exp(&w);
        let mut u = [0.0; 24];
        for a in 0..4 {
            let moved = crate::fem::rotation::apply(&q, &coords[a]);
            for k in 0..3 {
                u[6 * a + k] = moved[k] + shift[k] - coords[a][k];
                u[6 * a + 3 + k] = w[k];
            }
        }
        u
    }

    #[test]
    fn followed_in_its_own_frame_its_jacobian_matches_finite_differences() {
        for coords in quads() {
            let element = ShellElement::new([0, 1, 2, 3], &coords, 0, T, 5).unwrap();
            let base = rigid(&coords, [0.3, -0.5, 0.8], [0.01, 0.02, -0.03]);
            let wobble = pattern(2e-3);
            let u: [f64; 24] = std::array::from_fn(|k| base[k] + wobble[k]);
            let (_, jac) = element.corotated(&u);
            for c in 0..24 {
                let h = 1e-7;
                let (mut up, mut down) = (u, u);
                up[c] += h;
                down[c] -= h;
                let (vp, _) = element.corotated(&up);
                let (vd, _) = element.corotated(&down);
                for r in 0..24 {
                    let fd = (vp[r] - vd[r]) / (2.0 * h);
                    assert!((fd - jac[r][c]).abs() < 1e-6 * (1.0 + fd.abs()), "row {r} column {c}: {fd} against {}", jac[r][c]);
                }
            }
        }
    }

    #[test]
    fn followed_in_its_own_frame_a_plate_turned_through_any_angle_is_unstrained() {
        let material = steel();
        for coords in quads() {
            let mut element = ShellElement::new([0, 1, 2, 3], &coords, 0, T, 5).unwrap();
            element.geometric = true;
            element.corotational = true;
            for w in [[0.0, 0.0, 1.2], [0.9, -0.4, 0.3], [0.0, 1.5, 0.0]] {
                let u = rigid(&coords, w, [0.2, -0.1, 0.05]);
                let (v, _) = element.corotated(&u);
                assert!(v.iter().all(|x| x.abs() < 1e-12), "{w:?}: {v:?}");
                let (f, _) = evaluate(&mut element, &coords, &material, &u, TangentKind::Consistent);
                assert!(f.iter().all(|x| x.abs() < 1e-6), "{w:?}: {f:?}");
            }
        }
    }

    #[test]
    fn followed_in_its_own_frame_it_has_the_stiffness_of_the_plate_when_its_motion_is_small() {
        let material = Material::Elastic(Elastic { e: E, nu: NU });
        for coords in quads() {
            let mut plain = ShellElement::new([0, 1, 2, 3], &coords, 0, T, 5).unwrap();
            let mut followed = plain.clone();
            followed.corotational = true;
            let u = pattern(1e-9);
            let (f0, k0) = evaluate(&mut plain, &coords, &material, &u, TangentKind::Consistent);
            let (f1, k1) = evaluate(&mut followed, &coords, &material, &u, TangentKind::Consistent);
            let size = k0.iter().fold(0.0_f64, |m, v| m.max(v.abs()));
            assert!(k0.iter().zip(&k1).all(|(a, b)| (a - b).abs() < 1e-6 * size), "the tangent at rest is the plate's");
            let fsize = f0.iter().fold(0.0_f64, |m, v| m.max(v.abs()));
            assert!(f0.iter().zip(&f1).all(|(a, b)| (a - b).abs() < 1e-5 * fsize), "{f0:?} against {f1:?}");
        }
    }

    #[test]
    fn followed_in_its_own_frame_its_forces_balance_in_moment_at_any_turn() {
        use crate::fem::rotation::{apply, tangent_inverse, transpose};
        let material = steel();
        for coords in quads() {
            let mut element = ShellElement::new([0, 1, 2, 3], &coords, 0, T, 5).unwrap();
            element.geometric = true;
            element.corotational = true;
            let base = rigid(&coords, [0.4, 0.7, -0.6], [0.0, 0.0, 0.0]);
            let strain = pattern(3e-4);
            let u: [f64; 24] = std::array::from_fn(|k| base[k] + strain[k]);
            let (f, _) = evaluate(&mut element, &coords, &material, &u, TangentKind::Consistent);
            let (mut force, mut moment) = ([0.0; 3], [0.0; 3]);
            let size = f.iter().fold(0.0_f64, |m, v| m.max(v.abs()));
            for a in 0..4 {
                let x: [f64; 3] = std::array::from_fn(|k| coords[a][k] + u[6 * a + k]);
                let fa = [f[6 * a], f[6 * a + 1], f[6 * a + 2]];
                let psi = [u[6 * a + 3], u[6 * a + 4], u[6 * a + 5]];
                let m = apply(&transpose(&tangent_inverse(&psi)), &[f[6 * a + 3], f[6 * a + 4], f[6 * a + 5]]);
                let turn = [x[1] * fa[2] - x[2] * fa[1], x[2] * fa[0] - x[0] * fa[2], x[0] * fa[1] - x[1] * fa[0]];
                for k in 0..3 {
                    force[k] += fa[k];
                    moment[k] += turn[k] + m[k];
                }
            }
            assert!(size > 1.0);
            assert!(force.iter().all(|v| v.abs() < 1e-9 * size), "{force:?}");
            assert!(moment.iter().all(|v| v.abs() < 1e-9 * size), "{moment:?} of forces up to {size}");
        }
    }

}
