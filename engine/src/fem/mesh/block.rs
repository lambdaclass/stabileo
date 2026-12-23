use crate::fem::element::solid::hex_shape;

/// A box of hexahedra of order 1 or 2, aligned with three orthonormal axes. `stations[a]` are the
/// element boundaries along axis `a`, measured from `origin`, rising; elements of order 2 get a
/// node half way between two stations.
#[derive(Debug, Clone)]
pub struct BlockMesh {
    pub order: usize,
    pub origin: [f64; 3],
    pub axes: [[f64; 3]; 3],
    pub stations: [Vec<f64>; 3],
    pub nodes: Vec<[f64; 3]>,
    /// Node lists of the elements, in the order `SolidElement` takes them.
    pub elements: Vec<Vec<u32>>,
}

/// Where a point lies in a block: its element and the coordinates in it, each from −1 to 1.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Located {
    pub element: usize,
    pub xi: [f64; 3],
}

const INSIDE: f64 = 1e-9;

impl BlockMesh {
    pub fn new(order: usize, origin: [f64; 3], axes: [[f64; 3]; 3], stations: [Vec<f64>; 3]) -> Result<Self, String> {
        if order != 1 && order != 2 {
            return Err("A block is meshed with hexahedra of order 1 or 2".into());
        }
        for s in &stations {
            if s.len() < 2 || s.windows(2).any(|w| !(w[1] > w[0])) || s.iter().any(|v| !v.is_finite()) {
                return Err("The stations of a block must be at least two along each axis, finite and rising".into());
            }
        }
        let lines: [Vec<f64>; 3] = std::array::from_fn(|a| {
            let s = &stations[a];
            let mut out = vec![s[0]];
            for w in s.windows(2) {
                if order == 2 {
                    out.push(0.5 * (w[0] + w[1]));
                }
                out.push(w[1]);
            }
            out
        });
        let count = [lines[0].len(), lines[1].len(), lines[2].len()];
        let mut nodes = Vec::with_capacity(count[0] * count[1] * count[2]);
        for k in 0..count[2] {
            for j in 0..count[1] {
                for i in 0..count[0] {
                    let local = [lines[0][i], lines[1][j], lines[2][k]];
                    nodes.push(std::array::from_fn(|c| origin[c] + (0..3).map(|a| local[a] * axes[a][c]).sum::<f64>()));
                }
            }
        }
        let index = |i: usize, j: usize, k: usize| (i + count[0] * (j + count[1] * k)) as u32;
        let cells = [stations[0].len() - 1, stations[1].len() - 1, stations[2].len() - 1];
        let m = order + 1;
        let mut elements = Vec::with_capacity(cells[0] * cells[1] * cells[2]);
        for ck in 0..cells[2] {
            for cj in 0..cells[1] {
                for ci in 0..cells[0] {
                    let mut list = Vec::with_capacity(m * m * m);
                    for k in 0..m {
                        for j in 0..m {
                            for i in 0..m {
                                list.push(index(order * ci + i, order * cj + j, order * ck + k));
                            }
                        }
                    }
                    elements.push(list);
                }
            }
        }
        Ok(BlockMesh { order, origin, axes, stations, nodes, elements })
    }

    pub fn cells(&self) -> [usize; 3] {
        std::array::from_fn(|a| self.stations[a].len() - 1)
    }

    /// The point's coordinates along the block's axes, from its origin.
    pub fn local(&self, p: &[f64; 3]) -> [f64; 3] {
        let d = [p[0] - self.origin[0], p[1] - self.origin[1], p[2] - self.origin[2]];
        std::array::from_fn(|a| (0..3).map(|c| d[c] * self.axes[a][c]).sum())
    }

    /// The element a point lies in and where in it, or `None` when it lies outside the block.
    pub fn locate(&self, p: &[f64; 3]) -> Option<Located> {
        let x = self.local(p);
        let cells = self.cells();
        let mut cell = [0; 3];
        let mut xi = [0.0; 3];
        for a in 0..3 {
            let s = &self.stations[a];
            let span = s[s.len() - 1] - s[0];
            if x[a] < s[0] - INSIDE * span || x[a] > s[s.len() - 1] + INSIDE * span {
                return None;
            }
            let c = s.windows(2).position(|w| x[a] <= w[1]).unwrap_or(cells[a] - 1);
            cell[a] = c;
            xi[a] = (2.0 * (x[a] - s[c]) / (s[c + 1] - s[c]) - 1.0).clamp(-1.0, 1.0);
        }
        Some(Located { element: cell[0] + cells[0] * (cell[1] + cells[1] * cell[2]), xi })
    }

    /// The nodes that carry a point of the block and the weight of each: its element's shape
    /// functions there.
    pub fn carriers(&self, p: &[f64; 3]) -> Option<Vec<(u32, f64)>> {
        let at = self.locate(p)?;
        let (n, _) = hex_shape(self.order, at.xi);
        Some(self.elements[at.element].iter().zip(n).filter(|(_, w)| w.abs() > 1e-14).map(|(&node, w)| (node, w)).collect())
    }

    /// The nodes on the face where the coordinate along `axis` is least (`high` false) or most.
    pub fn face_nodes(&self, axis: usize, high: bool) -> Vec<u32> {
        let s = &self.stations[axis];
        let at = if high { s[s.len() - 1] } else { s[0] };
        let tolerance = 1e-9 * (s[s.len() - 1] - s[0]);
        (0..self.nodes.len() as u32).filter(|&n| (self.local(&self.nodes[n as usize])[axis] - at).abs() <= tolerance).collect()
    }

    /// The faces of the elements on the outside of the block, each as its four corner nodes
    /// turning about the outward normal, and the element it belongs to.
    pub fn skin(&self) -> Vec<([u32; 4], usize)> {
        let cells = self.cells();
        let m = self.order + 1;
        let corner = |e: usize, i: usize, j: usize, k: usize| self.elements[e][(i * self.order) + m * ((j * self.order) + m * (k * self.order))];
        let mut out = Vec::new();
        for ck in 0..cells[2] {
            for cj in 0..cells[1] {
                for ci in 0..cells[0] {
                    let e = ci + cells[0] * (cj + cells[1] * ck);
                    let c = |i, j, k| corner(e, i, j, k);
                    if ci == 0 {
                        out.push(([c(0, 0, 0), c(0, 0, 1), c(0, 1, 1), c(0, 1, 0)], e));
                    }
                    if ci == cells[0] - 1 {
                        out.push(([c(1, 0, 0), c(1, 1, 0), c(1, 1, 1), c(1, 0, 1)], e));
                    }
                    if cj == 0 {
                        out.push(([c(0, 0, 0), c(1, 0, 0), c(1, 0, 1), c(0, 0, 1)], e));
                    }
                    if cj == cells[1] - 1 {
                        out.push(([c(0, 1, 0), c(0, 1, 1), c(1, 1, 1), c(1, 1, 0)], e));
                    }
                    if ck == 0 {
                        out.push(([c(0, 0, 0), c(0, 1, 0), c(1, 1, 0), c(1, 0, 0)], e));
                    }
                    if ck == cells[2] - 1 {
                        out.push(([c(0, 0, 1), c(1, 0, 1), c(1, 1, 1), c(0, 1, 1)], e));
                    }
                }
            }
        }
        out
    }
}

/// Stations from `from` to `to` no farther apart than `size`, closer near the points in `fine`
/// where they are no farther apart than `near` within `reach` of one, every point in `fine`
/// between the ends kept as a station.
pub fn stations(from: f64, to: f64, size: f64, fine: &[f64], near: f64, reach: f64) -> Vec<f64> {
    let mut breaks: Vec<f64> = std::iter::once(from).chain(fine.iter().copied().filter(|&v| v > from && v < to)).chain(std::iter::once(to)).collect();
    breaks.sort_by(f64::total_cmp);
    breaks.dedup_by(|a, b| (*a - *b).abs() < 1e-9 * (to - from));
    let spacing = |x: f64| {
        let d = fine.iter().map(|&f| (x - f).abs()).fold(f64::INFINITY, f64::min);
        if d <= reach { near } else { (near + (d - reach)).min(size) }
    };
    let mut out = vec![from];
    for w in breaks.windows(2) {
        let (a, b) = (w[0], w[1]);
        let mut x = a;
        let mut marks: Vec<f64> = Vec::new();
        while b - x > 1e-9 * (b - a) {
            x = (x + spacing(x)).min(b);
            marks.push(x);
        }
        if marks.len() > 1 {
            let n = marks.len();
            let (last, before) = (marks[n - 1] - marks[n - 2], marks[n - 2] - if n > 2 { marks[n - 3] } else { a });
            if last < 0.5 * before {
                marks.remove(n - 2);
            }
        }
        out.extend(marks);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    const AXES: [[f64; 3]; 3] = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];

    #[test]
    fn a_block_has_the_nodes_and_elements_of_its_stations() {
        let block = BlockMesh::new(2, [0.0; 3], AXES, [vec![0.0, 1.0, 3.0], vec![0.0, 2.0], vec![-1.0, 0.0]]).unwrap();
        assert_eq!(block.nodes.len(), 5 * 3 * 3);
        assert_eq!(block.elements.len(), 2);
        assert!(block.elements.iter().all(|e| e.len() == 27));
        assert_eq!(block.face_nodes(2, true).len(), 15);
        assert_eq!(block.skin().len(), 10);
    }

    #[test]
    fn a_point_is_carried_by_its_element_with_weights_that_add_to_one_and_return_it() {
        let axes = [[0.6, 0.8, 0.0], [-0.8, 0.6, 0.0], [0.0, 0.0, 1.0]];
        for order in [1, 2] {
            let block = BlockMesh::new(order, [1.0, -2.0, 0.5], axes, [vec![0.0, 0.3, 1.0], vec![-0.5, 0.5], vec![-2.0, -0.5, 0.0]]).unwrap();
            let local = [0.7, 0.1, -0.2];
            let p: [f64; 3] = std::array::from_fn(|c| block.origin[c] + (0..3).map(|a| local[a] * axes[a][c]).sum::<f64>());
            let carriers = block.carriers(&p).unwrap();
            assert!((carriers.iter().map(|c| c.1).sum::<f64>() - 1.0).abs() < 1e-12);
            for c in 0..3 {
                let back: f64 = carriers.iter().map(|&(n, w)| w * block.nodes[n as usize][c]).sum();
                assert!((back - p[c]).abs() < 1e-12, "order {order}");
            }
            assert!(block.locate(&[p[0], p[1], p[2] + 1.0]).is_none());
        }
    }

    #[test]
    fn stations_close_in_near_the_fine_points_and_keep_them() {
        let s = stations(0.0, 1.0, 0.25, &[0.4, 0.6], 0.05, 0.1);
        assert_eq!(s[0], 0.0);
        assert_eq!(*s.last().unwrap(), 1.0);
        assert!(s.contains(&0.4) && s.contains(&0.6));
        assert!(s.windows(2).all(|w| w[1] > w[0] && w[1] - w[0] <= 0.25 + 1e-12));
        assert!(s.windows(2).filter(|w| w[0] >= 0.4 && w[1] <= 0.6).all(|w| w[1] - w[0] <= 0.05 + 1e-12));
    }
}
