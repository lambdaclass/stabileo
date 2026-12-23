pub mod block;
pub mod polygons;
pub mod region;

use super::shape::TriangleBasis;

#[derive(Debug, Clone)]
pub struct TriangleMesh {
    pub order: usize,
    pub nodes: Vec<[f64; 3]>,
    /// Node numbers of each triangle in the order of [`TriangleBasis`].
    pub triangles: Vec<Vec<u32>>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Side {
    Bottom,
    Right,
    Top,
    Left,
}

/// A structured mesh of `nx` by `ny` cells, each cut in two triangles of the given order, on the
/// unit square (s, t) placed by `map`.
#[derive(Debug, Clone)]
pub struct StructuredMesh {
    pub mesh: TriangleMesh,
    nx: usize,
    ny: usize,
}

impl StructuredMesh {
    pub fn new(nx: usize, ny: usize, order: usize, map: impl Fn(f64, f64) -> [f64; 2]) -> Self {
        let p = order;
        let (wx, wy) = (nx * p + 1, ny * p + 1);
        let mut nodes = Vec::with_capacity(wx * wy);
        for j in 0..wy {
            for i in 0..wx {
                let x = map(i as f64 / (nx * p) as f64, j as f64 / (ny * p) as f64);
                nodes.push([x[0], x[1], 0.0]);
            }
        }
        let basis = TriangleBasis::new(order);
        let lattice: Vec<[usize; 3]> = (0..basis.len()).map(|k| basis.node(k).map(|l| (l * p as f64).round() as usize)).collect();
        let mut triangles = Vec::with_capacity(2 * nx * ny);
        for cy in 0..ny {
            for cx in 0..nx {
                let corner = |dx: usize, dy: usize| [(cx + dx) * p, (cy + dy) * p];
                let split = if (cx + cy) % 2 == 0 { [[corner(0, 0), corner(1, 0), corner(1, 1)], [corner(0, 0), corner(1, 1), corner(0, 1)]] } else { [[corner(0, 0), corner(1, 0), corner(0, 1)], [corner(1, 0), corner(1, 1), corner(0, 1)]] };
                for corners in split {
                    triangles.push(
                        lattice
                            .iter()
                            .map(|l| {
                                let i = (l[0] * corners[0][0] + l[1] * corners[1][0] + l[2] * corners[2][0]) / p;
                                let j = (l[0] * corners[0][1] + l[1] * corners[1][1] + l[2] * corners[2][1]) / p;
                                (j * wx + i) as u32
                            })
                            .collect(),
                    );
                }
            }
        }
        StructuredMesh { mesh: TriangleMesh { order, nodes, triangles }, nx, ny }
    }

    fn lattice(&self, i: usize, j: usize) -> u32 {
        (j * (self.nx * self.mesh.order + 1) + i) as u32
    }

    /// Nodes along a side, in the direction of increasing s or t.
    pub fn side_nodes(&self, side: Side) -> Vec<u32> {
        let p = self.mesh.order;
        match side {
            Side::Bottom => (0..=self.nx * p).map(|i| self.lattice(i, 0)).collect(),
            Side::Top => (0..=self.nx * p).map(|i| self.lattice(i, self.ny * p)).collect(),
            Side::Left => (0..=self.ny * p).map(|j| self.lattice(0, j)).collect(),
            Side::Right => (0..=self.ny * p).map(|j| self.lattice(self.nx * p, j)).collect(),
        }
    }

    /// The element edges along a side: each a run of `order + 1` nodes.
    pub fn side_edges(&self, side: Side) -> Vec<Vec<u32>> {
        let nodes = self.side_nodes(side);
        let p = self.mesh.order;
        (0..(nodes.len() - 1) / p).map(|e| nodes[e * p..=(e + 1) * p].to_vec()).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_lattice_node_is_used_and_triangles_run_counter_clockwise() {
        for order in [1, 2, 4] {
            let grid = StructuredMesh::new(3, 2, order, |s, t| [2.0 * s, t]);
            let mesh = &grid.mesh;
            assert_eq!(mesh.nodes.len(), (3 * order + 1) * (2 * order + 1));
            assert_eq!(mesh.triangles.len(), 12);
            let mut used = vec![false; mesh.nodes.len()];
            let mut area = 0.0;
            for t in &mesh.triangles {
                for &n in t {
                    used[n as usize] = true;
                }
                let (a, b, c) = (mesh.nodes[t[0] as usize], mesh.nodes[t[1] as usize], mesh.nodes[t[2] as usize]);
                let twice = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
                assert!(twice > 0.0);
                area += 0.5 * twice;
            }
            assert!(used.iter().all(|&u| u));
            assert!((area - 2.0).abs() < 1e-12);
        }
    }

    #[test]
    fn mid_side_nodes_of_neighbours_coincide() {
        let grid = StructuredMesh::new(2, 2, 4, |s, t| [s, t]);
        let basis = TriangleBasis::new(4);
        for t in &grid.mesh.triangles {
            for k in 0..basis.len() {
                let l = basis.node(k);
                let x: [f64; 2] = std::array::from_fn(|a| (0..3).map(|c| l[c] * grid.mesh.nodes[t[c] as usize][a]).sum());
                let node = grid.mesh.nodes[t[k] as usize];
                assert!((x[0] - node[0]).abs() < 1e-14 && (x[1] - node[1]).abs() < 1e-14);
            }
        }
    }

    #[test]
    fn sides_list_their_nodes_in_order() {
        let grid = StructuredMesh::new(3, 2, 2, |s, t| [3.0 * s, 2.0 * t]);
        let right = grid.side_nodes(Side::Right);
        assert_eq!(right.len(), 5);
        for (j, &n) in right.iter().enumerate() {
            assert_eq!(grid.mesh.nodes[n as usize], [3.0, 0.5 * j as f64, 0.0]);
        }
        let edges = grid.side_edges(Side::Top);
        assert_eq!(edges.len(), 3);
        assert_eq!(edges[1].len(), 3);
        assert_eq!(grid.mesh.nodes[edges[1][0] as usize], [1.0, 2.0, 0.0]);
        assert_eq!(grid.mesh.nodes[edges[1][2] as usize], [2.0, 2.0, 0.0]);
    }
}

/// A structured mesh of `nx` by `ny` four-node elements on the unit square (s, t) placed in
/// space by `map`.
#[derive(Debug, Clone)]
pub struct QuadGrid {
    pub nodes: Vec<[f64; 3]>,
    pub quads: Vec<[u32; 4]>,
    nx: usize,
    ny: usize,
}

impl QuadGrid {
    pub fn new(nx: usize, ny: usize, map: impl Fn(f64, f64) -> [f64; 3]) -> Self {
        let mut nodes = Vec::with_capacity((nx + 1) * (ny + 1));
        for j in 0..=ny {
            for i in 0..=nx {
                nodes.push(map(i as f64 / nx as f64, j as f64 / ny as f64));
            }
        }
        let at = |i: usize, j: usize| (j * (nx + 1) + i) as u32;
        let mut quads = Vec::with_capacity(nx * ny);
        for j in 0..ny {
            for i in 0..nx {
                quads.push([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
            }
        }
        QuadGrid { nodes, quads, nx, ny }
    }

    pub fn node(&self, i: usize, j: usize) -> u32 {
        (j * (self.nx + 1) + i) as u32
    }

    pub fn side_nodes(&self, side: Side) -> Vec<u32> {
        match side {
            Side::Bottom => (0..=self.nx).map(|i| self.node(i, 0)).collect(),
            Side::Top => (0..=self.nx).map(|i| self.node(i, self.ny)).collect(),
            Side::Left => (0..=self.ny).map(|j| self.node(0, j)).collect(),
            Side::Right => (0..=self.ny).map(|j| self.node(self.nx, j)).collect(),
        }
    }
}
