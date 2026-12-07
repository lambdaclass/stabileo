//! Water at rest below a level, and the weight of the ground above a point.

use super::input::{Drainage, SoilInput};

#[derive(Debug, Clone)]
pub(crate) struct Level(Vec<[f64; 2]>);

impl Level {
    pub fn new(points: &[[f64; 2]]) -> Self {
        Level(points.to_vec())
    }

    pub fn at(&self, x: f64) -> f64 {
        let p = &self.0;
        if x <= p[0][0] {
            return p[0][1];
        }
        for pair in p.windows(2) {
            if x <= pair[1][0] {
                let span = pair[1][0] - pair[0][0];
                return if span > 0.0 { pair[0][1] + (x - pair[0][0]) / span * (pair[1][1] - pair[0][1]) } else { pair[1][1] };
            }
        }
        p[p.len() - 1][1]
    }

    /// Pressure of the water at a point, positive; none above the level.
    pub fn pressure(&self, weight: f64, p: [f64; 2]) -> f64 {
        (weight * (self.at(p[0]) - p[1])).max(0.0)
    }
}

/// The parts of the vertical through `x` that lie inside an outline, from the bottom up.
fn spans(outline: &[[f64; 2]], x: f64) -> Vec<[f64; 2]> {
    let n = outline.len();
    let mut crossings: Vec<f64> = (0..n)
        .filter_map(|i| {
            let (a, b) = (outline[i], outline[(i + 1) % n]);
            ((a[0] > x) != (b[0] > x)).then(|| a[1] + (x - a[0]) / (b[0] - a[0]) * (b[1] - a[1]))
        })
        .collect();
    crossings.sort_by(f64::total_cmp);
    crossings.as_chunks::<2>().0.to_vec()
}

/// Weight per unit volume of a material at a point, given the water level of its region.
pub(crate) fn unit_weight(input: &SoilInput, material: usize, level: Option<&Level>, p: [f64; 2]) -> f64 {
    let m = &input.materials[material];
    let wet = m.drainage != Drainage::NonPorous && level.is_some_and(|l| p[1] < l.at(p[0]));
    if wet { m.saturated_unit_weight.unwrap_or(m.unit_weight) } else { m.unit_weight }
}

/// Vertical pressure at a point of all that lies above it: the regions that are there, each
/// with the water level of its own, and the open water over the ground.
pub(crate) fn overburden(input: &SoilInput, material: &[usize], there: &[bool], levels: &[Option<&Level>], open: Option<&Level>, p: [f64; 2]) -> f64 {
    let mut total = 0.0;
    let mut top = f64::NEG_INFINITY;
    for (r, region) in input.regions.iter().enumerate() {
        if !there[r] {
            continue;
        }
        let m = &input.materials[material[r]];
        let level = levels[r].filter(|_| m.drainage != Drainage::NonPorous);
        for [low, high] in spans(&region.outline, p[0]) {
            top = top.max(high);
            let low = low.max(p[1]);
            if high <= low {
                continue;
            }
            let wet = level.map_or(low, |l| l.at(p[0]).clamp(low, high));
            total += (wet - low) * m.saturated_unit_weight.unwrap_or(m.unit_weight) + (high - wet) * m.unit_weight;
        }
    }
    if let Some(level) = open.filter(|_| top.is_finite()) {
        total += (input.options.water_weight * (level.at(p[0]) - top)).max(0.0);
    }
    total
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_level_is_read_between_its_points_and_flat_beyond_them() {
        let level = Level::new(&[[2.0, 5.0], [6.0, 3.0], [6.0, 1.0], [8.0, 1.0]]);
        assert_eq!(level.at(-10.0), 5.0);
        assert!((level.at(4.0) - 4.0).abs() < 1e-12);
        assert_eq!(level.at(7.0), 1.0);
        assert_eq!(level.at(50.0), 1.0);
        assert!((level.pressure(10.0, [4.0, 1.5]) - 25.0).abs() < 1e-12);
        assert_eq!(level.pressure(10.0, [4.0, 4.5]), 0.0);
    }

    #[test]
    fn the_vertical_through_a_point_is_cut_by_an_outline_with_a_notch() {
        let outline = [[0.0, 0.0], [10.0, 0.0], [10.0, 6.0], [6.0, 6.0], [6.0, 4.0], [4.0, 4.0], [4.0, 6.0], [0.0, 6.0]];
        assert_eq!(spans(&outline, 2.0), vec![[0.0, 6.0]]);
        assert_eq!(spans(&outline, 5.0), vec![[0.0, 4.0]]);
        assert!(spans(&outline, 11.0).is_empty());
        let hollow = [[0.0, 0.0], [4.0, 0.0], [4.0, 1.0], [1.0, 1.0], [1.0, 2.0], [4.0, 2.0], [4.0, 3.0], [0.0, 3.0]];
        assert_eq!(spans(&hollow, 2.0), vec![[0.0, 1.0], [2.0, 3.0]]);
    }
}
