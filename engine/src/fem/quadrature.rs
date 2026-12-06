/// A point of a triangle rule: barycentric coordinates and a weight; the weights sum to one, so
/// an integral is the area times the weighted sum.
#[derive(Debug, Clone, Copy)]
pub struct TrianglePoint {
    pub l: [f64; 3],
    pub weight: f64,
}

fn orbit3(a: f64, weight: f64, out: &mut Vec<TrianglePoint>) {
    let b = 1.0 - 2.0 * a;
    for l in [[b, a, a], [a, b, a], [a, a, b]] {
        out.push(TrianglePoint { l, weight });
    }
}

fn orbit6(a: f64, b: f64, weight: f64, out: &mut Vec<TrianglePoint>) {
    let c = 1.0 - a - b;
    for l in [[a, b, c], [b, c, a], [c, a, b], [a, c, b], [c, b, a], [b, a, c]] {
        out.push(TrianglePoint { l, weight });
    }
}

/// The smallest symmetric rule (Dunavant, 1985) exact for polynomials of `degree`, up to 6.
pub fn triangle(degree: usize) -> Vec<TrianglePoint> {
    let mut out = Vec::new();
    match degree {
        0 | 1 => out.push(TrianglePoint { l: [1.0 / 3.0; 3], weight: 1.0 }),
        2 => orbit3(1.0 / 6.0, 1.0 / 3.0, &mut out),
        3 | 4 => {
            orbit3(0.445_948_490_915_965, 0.223_381_589_678_011, &mut out);
            orbit3(0.091_576_213_509_771, 0.109_951_743_655_322, &mut out);
        }
        5 => {
            out.push(TrianglePoint { l: [1.0 / 3.0; 3], weight: 0.225 });
            orbit3(0.470_142_064_105_115, 0.132_394_152_788_506, &mut out);
            orbit3(0.101_286_507_323_456, 0.125_939_180_544_827, &mut out);
        }
        6 => {
            orbit3(0.249_286_745_170_910, 0.116_786_275_726_379, &mut out);
            orbit3(0.063_089_014_491_502, 0.050_844_906_370_207, &mut out);
            orbit6(0.053_145_049_844_817, 0.310_352_451_033_784, 0.082_851_075_618_374, &mut out);
        }
        _ => panic!("no triangle rule of degree {degree}"),
    }
    out
}

/// Gauss-Legendre points and weights on [-1, 1].
pub fn gauss_legendre(n: usize) -> Vec<(f64, f64)> {
    match n {
        1 => vec![(0.0, 2.0)],
        2 => {
            let a = 1.0 / 3.0_f64.sqrt();
            vec![(-a, 1.0), (a, 1.0)]
        }
        3 => {
            let a = 0.6_f64.sqrt();
            vec![(-a, 5.0 / 9.0), (0.0, 8.0 / 9.0), (a, 5.0 / 9.0)]
        }
        4 => {
            let r = (4.8_f64).sqrt();
            let (a, b) = (((3.0 - r) / 7.0).sqrt(), ((3.0 + r) / 7.0).sqrt());
            let (wa, wb) = ((18.0 + 30.0_f64.sqrt()) / 36.0, (18.0 - 30.0_f64.sqrt()) / 36.0);
            vec![(-b, wb), (-a, wa), (a, wa), (b, wb)]
        }
        5 => {
            let r = 2.0 * (10.0_f64 / 7.0).sqrt();
            let (a, b) = ((5.0 - r).sqrt() / 3.0, (5.0 + r).sqrt() / 3.0);
            let (wa, wb) = ((322.0 + 13.0 * 70.0_f64.sqrt()) / 900.0, (322.0 - 13.0 * 70.0_f64.sqrt()) / 900.0);
            vec![(-b, wb), (-a, wa), (0.0, 128.0 / 225.0), (a, wa), (b, wb)]
        }
        _ => panic!("no Gauss-Legendre rule with {n} points"),
    }
}

/// Gauss-Lobatto points and weights on [-1, 1]: both ends are points.
pub fn gauss_lobatto(n: usize) -> Vec<(f64, f64)> {
    match n {
        2 => vec![(-1.0, 1.0), (1.0, 1.0)],
        3 => vec![(-1.0, 1.0 / 3.0), (0.0, 4.0 / 3.0), (1.0, 1.0 / 3.0)],
        4 => {
            let a = 0.2_f64.sqrt();
            vec![(-1.0, 1.0 / 6.0), (-a, 5.0 / 6.0), (a, 5.0 / 6.0), (1.0, 1.0 / 6.0)]
        }
        5 => {
            let a = (3.0_f64 / 7.0).sqrt();
            vec![(-1.0, 0.1), (-a, 49.0 / 90.0), (0.0, 32.0 / 45.0), (a, 49.0 / 90.0), (1.0, 0.1)]
        }
        6 => {
            let r = 7.0_f64.sqrt();
            let (a, b) = (((7.0 - 2.0 * r) / 21.0).sqrt(), ((7.0 + 2.0 * r) / 21.0).sqrt());
            let (wa, wb) = ((14.0 + r) / 30.0, (14.0 - r) / 30.0);
            vec![(-1.0, 1.0 / 15.0), (-b, wb), (-a, wa), (a, wa), (b, wb), (1.0, 1.0 / 15.0)]
        }
        7 => {
            let r = (5.0_f64 / 3.0).sqrt();
            let (a, b) = ((5.0 / 11.0 - 2.0 / 11.0 * r).sqrt(), (5.0 / 11.0 + 2.0 / 11.0 * r).sqrt());
            let (wa, wb) = ((124.0 + 7.0 * 15.0_f64.sqrt()) / 350.0, (124.0 - 7.0 * 15.0_f64.sqrt()) / 350.0);
            vec![(-1.0, 1.0 / 21.0), (-b, wb), (-a, wa), (0.0, 256.0 / 525.0), (a, wa), (b, wb), (1.0, 1.0 / 21.0)]
        }
        _ => panic!("no Gauss-Lobatto rule with {n} points"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn factorial(n: usize) -> f64 {
        (1..=n).map(|v| v as f64).product()
    }

    #[test]
    fn triangle_rules_integrate_every_monomial_of_their_degree() {
        for degree in 1..=6 {
            let rule = triangle(degree);
            assert!((rule.iter().map(|p| p.weight).sum::<f64>() - 1.0).abs() < 1e-14, "degree {degree}");
            for a in 0..=degree {
                for b in 0..=degree - a {
                    for c in 0..=degree - a - b {
                        let exact = 2.0 * factorial(a) * factorial(b) * factorial(c) / factorial(a + b + c + 2);
                        let got: f64 = rule.iter().map(|p| p.weight * p.l[0].powi(a as i32) * p.l[1].powi(b as i32) * p.l[2].powi(c as i32)).sum();
                        assert!((got - exact).abs() < 2e-14, "degree {degree}, L1^{a} L2^{b} L3^{c}: {got} against {exact}");
                    }
                }
            }
        }
    }

    #[test]
    fn triangle_points_lie_inside_with_positive_weights() {
        for degree in 1..=6 {
            for p in triangle(degree) {
                assert!(p.weight > 0.0);
                assert!(p.l.iter().all(|&l| l > 0.0 && l < 1.0));
                assert!((p.l[0] + p.l[1] + p.l[2] - 1.0).abs() < 1e-15);
            }
        }
    }

    #[test]
    fn line_rules_integrate_polynomials_of_their_degree() {
        let exact = |k: usize| if k % 2 == 0 { 2.0 / (k as f64 + 1.0) } else { 0.0 };
        for n in 1..=5 {
            let rule = gauss_legendre(n);
            for k in 0..2 * n {
                let got: f64 = rule.iter().map(|(x, w)| w * x.powi(k as i32)).sum();
                assert!((got - exact(k)).abs() < 1e-14, "Gauss {n}, x^{k}");
            }
        }
        for n in 2..=7 {
            let rule = gauss_lobatto(n);
            assert_eq!(rule[0].0, -1.0);
            assert_eq!(rule[n - 1].0, 1.0);
            for k in 0..=2 * n - 3 {
                let got: f64 = rule.iter().map(|(x, w)| w * x.powi(k as i32)).sum();
                assert!((got - exact(k)).abs() < 1e-14, "Lobatto {n}, x^{k}");
            }
        }
    }
}
