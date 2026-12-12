use serde::{Deserialize, Serialize};

use super::{finite_positive, PointState, Update};
use crate::fem::tensor::{add, apply, isotropic_stiffness, Tangent, Voigt};

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Elastic {
    pub e: f64,
    pub nu: f64,
}

impl Elastic {
    pub fn validate(&self) -> Result<(), String> {
        finite_positive(self.e, "Young's modulus")?;
        if !(self.nu.is_finite() && self.nu > -1.0 && self.nu < 0.5) {
            return Err(format!("Poisson's ratio must lie in (-1, 0.5), got {}", self.nu));
        }
        Ok(())
    }

    pub fn tangent(&self) -> Tangent {
        isotropic_stiffness(self.e, self.nu)
    }

    pub fn shear_modulus(&self) -> f64 {
        crate::fem::tensor::shear_modulus(self.e, self.nu)
    }

    pub fn bulk_modulus(&self) -> f64 {
        crate::fem::tensor::bulk_modulus(self.e, self.nu)
    }

    pub fn lame(&self) -> f64 {
        self.e * self.nu / ((1.0 + self.nu) * (1.0 - 2.0 * self.nu))
    }

    pub fn update(&self, committed: &PointState, strain_increment: &Voigt) -> Update {
        let tangent = self.tangent();
        let stress = add(&committed.stress, &apply(&tangent, strain_increment));
        Update { state: PointState { stress, ..*committed }, tangent }
    }
}
