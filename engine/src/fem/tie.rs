//! Linear constraints between nodes with six degrees of freedom: a node carried rigidly by
//! another, and a node carried by a point of a four-node plate element.

use super::dof::{Dof, DofMap, Tie};
use crate::element::quad::{project_to_2d, quad_local_axes, shape_derivatives, shape_functions};

fn dof(dofs: &DofMap, node: usize, kind: Dof) -> Result<u32, String> {
    dofs.get(node, kind).ok_or_else(|| format!("Node {node} has no {kind:?} to tie"))
}

/// Ties that make `slave` follow carriers `(node, weight)` as a point at `arm` from the weighted
/// point they define: u = Σ w·(u_c + θ_c × arm), θ = Σ w·θ_c.
pub fn follow(dofs: &DofMap, slave: usize, carriers: &[(usize, f64)], arm: [f64; 3]) -> Result<Vec<Tie>, String> {
    let mut ties = Vec::with_capacity(6);
    for axis in 0..3 {
        let (next, after) = ((axis + 1) % 3, (axis + 2) % 3);
        let mut translation = Vec::with_capacity(3 * carriers.len());
        let mut rotation = Vec::with_capacity(carriers.len());
        for &(carrier, weight) in carriers {
            if weight == 0.0 {
                continue;
            }
            translation.push((dof(dofs, carrier, Dof::TRANSLATIONS[axis])?, weight));
            if arm[after] != 0.0 {
                translation.push((dof(dofs, carrier, Dof::ROTATIONS[next])?, weight * arm[after]));
            }
            if arm[next] != 0.0 {
                translation.push((dof(dofs, carrier, Dof::ROTATIONS[after])?, -weight * arm[next]));
            }
            rotation.push((dof(dofs, carrier, Dof::ROTATIONS[axis])?, weight));
        }
        ties.push(Tie { dof: dof(dofs, slave, Dof::TRANSLATIONS[axis])?, terms: translation });
        ties.push(Tie { dof: dof(dofs, slave, Dof::ROTATIONS[axis])?, terms: rotation });
    }
    Ok(ties)
}

/// Ties that carry every slave node rigidly on `master`.
pub fn rigid(dofs: &DofMap, nodes: &[[f64; 3]], master: usize, slaves: &[usize]) -> Result<Vec<Tie>, String> {
    let mut ties = Vec::with_capacity(6 * slaves.len());
    for &slave in slaves {
        if slave == master {
            continue;
        }
        let arm = std::array::from_fn(|a| nodes[slave][a] - nodes[master][a]);
        ties.extend(follow(dofs, slave, &[(master, 1.0)], arm)?);
    }
    Ok(ties)
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct SurfacePoint {
    /// Shape functions of the element's nodes at the foot of the point on its surface.
    pub weights: [f64; 4],
    /// From the foot to the point.
    pub arm: [f64; 3],
    /// How far outside the element the foot lies, in natural coordinates: zero inside.
    pub outside: f64,
}

/// The foot of `point` on the mean plane of a four-node element.
pub fn locate(coords: &[[f64; 3]; 4], point: [f64; 3]) -> Option<SurfacePoint> {
    let (ex, ey, ez) = quad_local_axes(coords);
    let corners = project_to_2d(coords, &ex, &ey);
    let centre: [f64; 3] = std::array::from_fn(|a| 0.25 * coords.iter().map(|c| c[a]).sum::<f64>());
    let relative: [f64; 3] = std::array::from_fn(|a| point[a] - coords[0][a]);
    let target = [(0..3).map(|a| relative[a] * ex[a]).sum::<f64>(), (0..3).map(|a| relative[a] * ey[a]).sum::<f64>()];
    let height: f64 = (0..3).map(|a| (point[a] - centre[a]) * ez[a]).sum();
    let (mut xi, mut eta) = (0.0, 0.0);
    for _ in 0..30 {
        let n = shape_functions(xi, eta);
        let (dxi, deta) = shape_derivatives(xi, eta);
        let mut r = [-target[0], -target[1]];
        let mut j = [[0.0; 2]; 2];
        for a in 0..4 {
            for c in 0..2 {
                r[c] += n[a] * corners[a][c];
                j[c][0] += dxi[a] * corners[a][c];
                j[c][1] += deta[a] * corners[a][c];
            }
        }
        let det = j[0][0] * j[1][1] - j[0][1] * j[1][0];
        if !(det.abs() > 0.0) {
            return None;
        }
        let (d_xi, d_eta) = ((-r[0] * j[1][1] + r[1] * j[0][1]) / det, (-r[1] * j[0][0] + r[0] * j[1][0]) / det);
        xi += d_xi;
        eta += d_eta;
        if !xi.is_finite() || !eta.is_finite() || xi.abs() > 50.0 || eta.abs() > 50.0 {
            return None;
        }
        if d_xi.abs() + d_eta.abs() < 1e-13 {
            let outside = (xi.abs() - 1.0).max(eta.abs() - 1.0).max(0.0);
            return Some(SurfacePoint { weights: shape_functions(xi, eta), arm: std::array::from_fn(|a| height * ez[a]), outside });
        }
    }
    None
}

/// Ties that carry `slave` on the element of `hosts` (node quadruples) whose surface holds its
/// foot. `None` when its foot lies further than `reach` outside every element, in natural
/// coordinates, or further than `depth` from the surface.
pub fn to_surface(dofs: &DofMap, nodes: &[[f64; 3]], slave: usize, hosts: &[[u32; 4]], reach: f64, depth: f64) -> Result<Option<Vec<Tie>>, String> {
    let mut best: Option<(f64, usize, SurfacePoint)> = None;
    for (index, host) in hosts.iter().enumerate() {
        if host.contains(&(slave as u32)) {
            continue;
        }
        let coords: [[f64; 3]; 4] = std::array::from_fn(|a| nodes[host[a] as usize]);
        if let Some(found) = locate(&coords, nodes[slave]) {
            let distance = (found.arm[0] * found.arm[0] + found.arm[1] * found.arm[1] + found.arm[2] * found.arm[2]).sqrt();
            if found.outside <= reach && distance <= depth && best.as_ref().is_none_or(|b| (found.outside, distance) < (b.0, (b.2.arm[0] * b.2.arm[0] + b.2.arm[1] * b.2.arm[1] + b.2.arm[2] * b.2.arm[2]).sqrt())) {
                best = Some((found.outside, index, found));
            }
        }
    }
    let Some((_, index, found)) = best else { return Ok(None) };
    let carriers: Vec<(usize, f64)> = (0..4).map(|a| (hosts[index][a] as usize, found.weights[a])).collect();
    follow(dofs, slave, &carriers, found.arm).map(Some)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::fem::dof::Reduction;

    fn six(dofs: &mut DofMap, node: usize) {
        for d in Dof::SHELL {
            dofs.activate(node, d);
        }
    }

    fn motion(dofs: &DofMap, u: &[f64], node: usize) -> [f64; 6] {
        std::array::from_fn(|c| u[dofs.get(node, Dof::SHELL[c]).unwrap() as usize])
    }

    #[test]
    fn a_rigidly_carried_node_moves_as_a_point_of_its_master() {
        let nodes = [[0.0, 0.0, 0.0], [0.3, -0.2, 0.5]];
        let mut dofs = DofMap::new(2);
        six(&mut dofs, 0);
        six(&mut dofs, 1);
        let ties = rigid(&dofs, &nodes, 0, &[0, 1]).unwrap();
        assert_eq!(ties.len(), 6);
        let reduction = Reduction::new(&dofs, &[], &ties).unwrap();
        assert_eq!(reduction.n_eq, 6);
        let mut u = vec![0.0; 12];
        let master = [0.01, -0.02, 0.03, 1e-3, -2e-3, 3e-3];
        for c in 0..6 {
            u[dofs.get(0, Dof::SHELL[c]).unwrap() as usize] = master[c];
        }
        reduction.apply_ties(&mut u);
        let got = motion(&dofs, &u, 1);
        let (t, r) = ([master[3], master[4], master[5]], nodes[1]);
        let spin = [t[1] * r[2] - t[2] * r[1], t[2] * r[0] - t[0] * r[2], t[0] * r[1] - t[1] * r[0]];
        for c in 0..3 {
            assert!((got[c] - (master[c] + spin[c])).abs() < 1e-15);
            assert_eq!(got[3 + c], master[3 + c]);
        }
    }

    #[test]
    fn forces_on_a_carried_node_reach_the_master_with_their_moment() {
        let nodes = [[0.0, 0.0, 0.0], [2.0, 0.0, 0.0]];
        let mut dofs = DofMap::new(2);
        six(&mut dofs, 0);
        six(&mut dofs, 1);
        let reduction = Reduction::new(&dofs, &[], &rigid(&dofs, &nodes, 0, &[1]).unwrap()).unwrap();
        let mut full = vec![0.0; 12];
        full[dofs.get(1, Dof::Uy).unwrap() as usize] = 5.0;
        let mut reduced = vec![0.0; 6];
        reduction.reduce(&full, &mut reduced);
        let at = |d: Dof| reduced[reduction.equation(dofs.get(0, d).unwrap()).unwrap() as usize];
        assert_eq!(at(Dof::Uy), 5.0);
        assert_eq!(at(Dof::Rz), 10.0);
        assert_eq!(at(Dof::Ux), 0.0);
    }

    #[test]
    fn locating_a_point_on_a_skewed_element_inverts_its_shape_functions() {
        let coords = [[0.0, 0.0, 1.0], [2.0, 0.2, 1.0], [2.3, 1.5, 1.0], [-0.1, 1.2, 1.0]];
        for (xi, eta) in [(0.0, 0.0), (0.7, -0.4), (-1.0, 1.0), (0.2, 0.95)] {
            let n = shape_functions(xi, eta);
            let foot: [f64; 3] = std::array::from_fn(|a| (0..4).map(|k| n[k] * coords[k][a]).sum());
            let point = [foot[0], foot[1], foot[2] + 0.04];
            let found = locate(&coords, point).unwrap();
            for k in 0..4 {
                assert!((found.weights[k] - n[k]).abs() < 1e-12);
            }
            assert!((found.arm[2] - 0.04).abs() < 1e-14 && found.arm[0].abs() < 1e-14);
            assert!(found.outside < 1e-12);
        }
        let far = locate(&coords, [5.0, 0.5, 1.0]).unwrap();
        assert!(far.outside > 1.0);
    }

    #[test]
    fn a_node_tied_to_a_surface_follows_the_interpolated_motion_and_its_lever() {
        let nodes = [[0.0, 0.0, 0.0], [1.0, 0.0, 0.0], [1.0, 1.0, 0.0], [0.0, 1.0, 0.0], [0.25, 0.5, 0.1], [3.0, 3.0, 0.0]];
        let mut dofs = DofMap::new(6);
        for node in 0..6 {
            six(&mut dofs, node);
        }
        let hosts = [[0u32, 1, 2, 3]];
        let ties = to_surface(&dofs, &nodes, 4, &hosts, 1e-6, 0.2).unwrap().unwrap();
        assert!(to_surface(&dofs, &nodes, 5, &hosts, 1e-6, 0.2).unwrap().is_none());
        assert!(to_surface(&dofs, &nodes, 4, &hosts, 1e-6, 0.05).unwrap().is_none());
        let reduction = Reduction::new(&dofs, &[], &ties).unwrap();
        let mut u = vec![0.0; dofs.len()];
        let rotation = [2e-3, -1e-3, 4e-3];
        let shift = [0.01, 0.02, -0.03];
        for node in 0..4 {
            let x = nodes[node];
            let spin = [rotation[1] * x[2] - rotation[2] * x[1], rotation[2] * x[0] - rotation[0] * x[2], rotation[0] * x[1] - rotation[1] * x[0]];
            for c in 0..3 {
                u[dofs.get(node, Dof::TRANSLATIONS[c]).unwrap() as usize] = shift[c] + spin[c];
                u[dofs.get(node, Dof::ROTATIONS[c]).unwrap() as usize] = rotation[c];
            }
        }
        reduction.apply_ties(&mut u);
        let got = motion(&dofs, &u, 4);
        let x = nodes[4];
        let spin = [rotation[1] * x[2] - rotation[2] * x[1], rotation[2] * x[0] - rotation[0] * x[2], rotation[0] * x[1] - rotation[1] * x[0]];
        for c in 0..3 {
            assert!((got[c] - (shift[c] + spin[c])).abs() < 1e-15, "a rigid motion of the host carries the node rigidly");
            assert!((got[3 + c] - rotation[c]).abs() < 1e-15);
        }
    }
}
