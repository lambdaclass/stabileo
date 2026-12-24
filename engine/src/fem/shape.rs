/// Lagrange basis of order `order` on a triangle: corners first, then the interior nodes of
/// edge 0-1, 1-2 and 2-0 in that direction, then the nodes inside. Three nodes at order 1, six
/// at order 2, fifteen at order 4.
#[derive(Debug, Clone)]
pub struct TriangleBasis {
    pub order: usize,
    indices: Vec<[usize; 3]>,
}

fn silvester(order: usize, m: usize, l: f64) -> (f64, f64) {
    let p = order as f64;
    let mut value = 1.0;
    let mut derivative = 0.0;
    for s in 0..m {
        let factor = (p * l - s as f64) / (s as f64 + 1.0);
        let slope = p / (s as f64 + 1.0);
        derivative = derivative * factor + value * slope;
        value *= factor;
    }
    (value, derivative)
}

impl TriangleBasis {
    pub fn new(order: usize) -> Self {
        assert!(order >= 1);
        let p = order;
        let mut indices = vec![[p, 0, 0], [0, p, 0], [0, 0, p]];
        for m in 1..p {
            indices.push([p - m, m, 0]);
        }
        for m in 1..p {
            indices.push([0, p - m, m]);
        }
        for m in 1..p {
            indices.push([m, 0, p - m]);
        }
        for i in (1..p).rev() {
            for j in (1..p - i).rev() {
                indices.push([i, j, p - i - j]);
            }
        }
        TriangleBasis { order, indices }
    }

    pub fn len(&self) -> usize {
        self.indices.len()
    }

    pub fn is_empty(&self) -> bool {
        self.indices.is_empty()
    }

    /// Barycentric coordinates of node `i`.
    pub fn node(&self, i: usize) -> [f64; 3] {
        let p = self.order as f64;
        std::array::from_fn(|a| self.indices[i][a] as f64 / p)
    }

    /// Local nodes of an edge from its first corner to its second, interior nodes in between.
    pub fn edge_nodes(&self, edge: usize) -> Vec<usize> {
        let per_edge = self.order - 1;
        let mut out = vec![edge];
        out.extend((0..per_edge).map(|m| 3 + edge * per_edge + m));
        out.push((edge + 1) % 3);
        out
    }

    /// Values and derivatives with respect to (ξ, η), where L = (1 − ξ − η, ξ, η).
    pub fn evaluate(&self, l: &[f64; 3], n: &mut [f64], dn_dxi: &mut [f64], dn_deta: &mut [f64]) {
        for (k, idx) in self.indices.iter().enumerate() {
            let (a, da) = silvester(self.order, idx[0], l[0]);
            let (b, db) = silvester(self.order, idx[1], l[1]);
            let (c, dc) = silvester(self.order, idx[2], l[2]);
            n[k] = a * b * c;
            let d1 = da * b * c;
            dn_dxi[k] = a * db * c - d1;
            dn_deta[k] = a * b * dc - d1;
        }
    }
}

/// Lagrange basis on a line with `n` equally spaced nodes, end nodes first and last, at
/// ξ ∈ [-1, 1]: values and derivatives.
pub fn line_lagrange(n: usize, xi: f64, values: &mut [f64], derivatives: &mut [f64]) {
    let node = |i: usize| -1.0 + 2.0 * i as f64 / (n as f64 - 1.0);
    for i in 0..n {
        let mut value = 1.0;
        let mut derivative = 0.0;
        for j in 0..n {
            if j == i {
                continue;
            }
            let denominator = node(i) - node(j);
            derivative = derivative * (xi - node(j)) / denominator + value / denominator;
            value *= (xi - node(j)) / denominator;
        }
        values[i] = value;
        derivatives[i] = derivative;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn node_counts_and_edge_layout() {
        assert_eq!(TriangleBasis::new(1).len(), 3);
        assert_eq!(TriangleBasis::new(2).len(), 6);
        assert_eq!(TriangleBasis::new(3).len(), 10);
        assert_eq!(TriangleBasis::new(4).len(), 15);
        let t6 = TriangleBasis::new(2);
        assert_eq!(t6.edge_nodes(0), vec![0, 3, 1]);
        assert_eq!(t6.edge_nodes(1), vec![1, 4, 2]);
        assert_eq!(t6.edge_nodes(2), vec![2, 5, 0]);
        let t15 = TriangleBasis::new(4);
        assert_eq!(t15.edge_nodes(2), vec![2, 9, 10, 11, 0]);
        for edge in 0..3 {
            let nodes = t15.edge_nodes(edge);
            for (m, &k) in nodes.iter().enumerate() {
                let l = t15.node(k);
                let along = m as f64 / 4.0;
                assert!((l[edge] - (1.0 - along)).abs() < 1e-15 && (l[(edge + 1) % 3] - along).abs() < 1e-15);
            }
        }
    }

    #[test]
    fn each_function_is_one_at_its_node_and_zero_at_the_others() {
        for order in 1..=4 {
            let basis = TriangleBasis::new(order);
            let m = basis.len();
            let (mut n, mut dx, mut de) = (vec![0.0; m], vec![0.0; m], vec![0.0; m]);
            for i in 0..m {
                basis.evaluate(&basis.node(i), &mut n, &mut dx, &mut de);
                for j in 0..m {
                    assert!((n[j] - if i == j { 1.0 } else { 0.0 }).abs() < 1e-12, "order {order}: N{j} at node {i}");
                }
            }
        }
    }

    #[test]
    fn the_basis_sums_to_one_and_reproduces_polynomials_of_its_order() {
        for order in 1..=4 {
            let basis = TriangleBasis::new(order);
            let m = basis.len();
            let (mut n, mut dx, mut de) = (vec![0.0; m], vec![0.0; m], vec![0.0; m]);
            let field = |l: &[f64; 3]| (0.3 + l[1] - 2.0 * l[2]).powi(order as i32);
            let nodal: Vec<f64> = (0..m).map(|i| field(&basis.node(i))).collect();
            for l in [[0.2, 0.3, 0.5], [0.6, 0.1, 0.3], [1.0 / 3.0; 3]] {
                basis.evaluate(&l, &mut n, &mut dx, &mut de);
                assert!((n.iter().sum::<f64>() - 1.0).abs() < 1e-13);
                assert!(dx.iter().sum::<f64>().abs() < 1e-12 && de.iter().sum::<f64>().abs() < 1e-12);
                let value: f64 = (0..m).map(|i| n[i] * nodal[i]).sum();
                assert!((value - field(&l)).abs() < 1e-12, "order {order}");
                let h = 1e-6;
                let slope_xi = (field(&[l[0] - h, l[1] + h, l[2]]) - field(&[l[0] + h, l[1] - h, l[2]])) / (2.0 * h);
                let slope_eta = (field(&[l[0] - h, l[1], l[2] + h]) - field(&[l[0] + h, l[1], l[2] - h])) / (2.0 * h);
                let got_xi: f64 = (0..m).map(|i| dx[i] * nodal[i]).sum();
                let got_eta: f64 = (0..m).map(|i| de[i] * nodal[i]).sum();
                assert!((got_xi - slope_xi).abs() < 1e-7 && (got_eta - slope_eta).abs() < 1e-7, "order {order}");
            }
        }
    }

    #[test]
    fn line_basis_interpolates_and_differentiates() {
        for n in 2..=5 {
            let (mut v, mut d) = (vec![0.0; n], vec![0.0; n]);
            let field = |x: f64| (1.0 + 0.5 * x).powi(n as i32 - 1);
            let nodal: Vec<f64> = (0..n).map(|i| field(-1.0 + 2.0 * i as f64 / (n as f64 - 1.0))).collect();
            for xi in [-0.7, 0.1, 0.9] {
                line_lagrange(n, xi, &mut v, &mut d);
                let value: f64 = (0..n).map(|i| v[i] * nodal[i]).sum();
                let slope: f64 = (0..n).map(|i| d[i] * nodal[i]).sum();
                assert!((value - field(xi)).abs() < 1e-12);
                assert!((slope - (field(xi + 1e-6) - field(xi - 1e-6)) / 2e-6).abs() < 1e-7);
            }
        }
    }
}
