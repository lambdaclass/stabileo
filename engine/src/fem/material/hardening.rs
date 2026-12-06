use serde::{Deserialize, Serialize};

use super::{finite_non_negative, finite_positive};

/// Yield stress against accumulated equivalent plastic strain: `yield_stress + isotropic·ε̄ᵖ`, or
/// the piecewise-linear `curve` of (ε̄ᵖ, stress) points when it is given, held constant past its
/// last point. `kinematic` is the Prager modulus of the back stress.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Hardening {
    pub yield_stress: f64,
    #[serde(default)]
    pub isotropic: f64,
    #[serde(default)]
    pub kinematic: f64,
    #[serde(default)]
    pub curve: Vec<[f64; 2]>,
}

impl Hardening {
    pub fn perfect(yield_stress: f64) -> Self {
        Hardening { yield_stress, isotropic: 0.0, kinematic: 0.0, curve: Vec::new() }
    }

    pub fn linear(yield_stress: f64, isotropic: f64) -> Self {
        Hardening { yield_stress, isotropic, kinematic: 0.0, curve: Vec::new() }
    }

    pub fn validate(&self) -> Result<(), String> {
        finite_positive(self.yield_stress, "The yield stress")?;
        finite_non_negative(self.isotropic, "The isotropic hardening modulus")?;
        finite_non_negative(self.kinematic, "The kinematic hardening modulus")?;
        if let Some(first) = self.curve.first() {
            if first[0] != 0.0 {
                return Err(format!("The hardening curve must start at zero plastic strain, got {}", first[0]));
            }
        }
        for pair in self.curve.windows(2) {
            if !(pair[1][0] > pair[0][0]) || pair[1][1] < pair[0][1] {
                return Err("The hardening curve must have increasing plastic strain and non-decreasing stress".into());
            }
        }
        for point in &self.curve {
            finite_non_negative(point[0], "A plastic strain of the hardening curve")?;
            finite_positive(point[1], "A stress of the hardening curve")?;
        }
        Ok(())
    }

    /// Yield stress and its slope at an accumulated plastic strain. On a kink the slope is the
    /// one ahead.
    pub fn at(&self, alpha: f64) -> (f64, f64) {
        if self.curve.is_empty() {
            return (self.yield_stress + self.isotropic * alpha, self.isotropic);
        }
        let last = self.curve[self.curve.len() - 1];
        if alpha >= last[0] {
            return (last[1], 0.0);
        }
        let i = self.curve.partition_point(|p| p[0] <= alpha).max(1);
        let (a, b) = (self.curve[i - 1], self.curve[i]);
        let slope = (b[1] - a[1]) / (b[0] - a[0]);
        (a[1] + slope * (alpha - a[0]), slope)
    }

    /// The end of the linear piece that holds `alpha`, where the slope changes.
    pub fn next_kink(&self, alpha: f64) -> Option<f64> {
        self.curve.iter().map(|p| p[0]).find(|&x| x > alpha)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn linear_hardening_is_a_straight_line() {
        let h = Hardening::linear(250e3, 2e6);
        assert_eq!(h.at(0.0), (250e3, 2e6));
        assert_eq!(h.at(0.01), (250e3 + 2e4, 2e6));
    }

    #[test]
    fn a_curve_interpolates_and_holds_its_last_stress() {
        let h = Hardening { yield_stress: 250e3, curve: vec![[0.0, 250e3], [0.02, 300e3], [0.1, 400e3]], ..Default::default() };
        assert_eq!(h.at(0.0), (250e3, 2.5e6));
        let (k, slope) = h.at(0.01);
        assert!((k - 275e3).abs() < 1e-6 && (slope - 2.5e6).abs() < 1e-6);
        assert_eq!(h.at(0.02), (300e3, 1.25e6));
        assert_eq!(h.at(0.5), (400e3, 0.0));
        assert_eq!(h.next_kink(0.0), Some(0.02));
        assert_eq!(h.next_kink(0.02), Some(0.1));
        assert_eq!(h.next_kink(0.1), None);
    }

    #[test]
    fn invalid_curves_are_refused() {
        let softening = Hardening { yield_stress: 250e3, curve: vec![[0.0, 250e3], [0.02, 200e3]], ..Default::default() };
        assert!(softening.validate().is_err());
        let late = Hardening { yield_stress: 250e3, curve: vec![[0.01, 250e3]], ..Default::default() };
        assert!(late.validate().is_err());
        assert!(Hardening::perfect(-1.0).validate().is_err());
        assert!(Hardening::linear(250e3, 2e6).validate().is_ok());
    }
}
