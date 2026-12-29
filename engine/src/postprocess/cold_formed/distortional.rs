//! Elastic distortional buckling of a lipped C or Z and the strengths it leads to: C3.1.4(a) and
//! C4.2(a) of NCh 427/2:2019, F.4.3.3.1.4(b) and F.4.3.4.2(b) of the NSR-10.
//!
//! The rotational restraint of the sheeting is not counted (kφ = 0), the moment gradient neither
//! (β = 1), and the half-wave is the critical one: each choice gives the lower stress.

use super::effective::MU;
use super::section::CfGeometry;

/// Compressed flange with its lip, on square corners at the centreline, about its own centroid:
/// x away from the web, y towards the lip.
#[derive(Debug, Clone, Copy)]
pub struct FlangeProps {
    pub a: f64,
    pub ix: f64,
    pub iy: f64,
    pub ixy: f64,
    pub j: f64,
    /// Centroid to the shear centre, which is the flange-lip corner.
    pub x_o: f64,
    pub y_o: f64,
    /// Centroid to the web-flange junction.
    pub h_x: f64,
}

impl FlangeProps {
    pub fn of(g: &CfGeometry) -> Self {
        let t = g.t;
        let (b, d) = (g.b - t, g.d - t / 2.0);
        let l = b + d;
        Self {
            a: l * t,
            ix: t * (t * t * b * b + 4.0 * b * d.powi(3) + t * t * b * d + d.powi(4)) / (12.0 * l),
            iy: t * (b.powi(4) + 4.0 * d * b.powi(3)) / (12.0 * l),
            ixy: t * b * b * d * d / (4.0 * l),
            j: l * t.powi(3) / 3.0,
            x_o: b * b / (2.0 * l),
            y_o: -d * d / (2.0 * l),
            h_x: -(b * b + 2.0 * d * b) / (2.0 * l),
        }
    }

    fn warping_term(&self) -> f64 {
        let arm = self.x_o - self.h_x;
        (self.ix - self.ixy * self.ixy / self.iy) * arm * arm
    }

    fn elastic(&self, l: f64, e: f64, gm: f64) -> f64 {
        let q = std::f64::consts::PI / l;
        q.powi(4) * e * self.warping_term() + q * q * gm * self.j
    }

    fn geometric(&self, l: f64) -> f64 {
        let q = std::f64::consts::PI / l;
        let arm = self.x_o - self.h_x;
        let r = self.ixy / self.iy;
        q * q * (self.a * ((arm * r).powi(2) - 2.0 * self.y_o * arm * r + self.h_x * self.h_x + self.y_o * self.y_o) + self.ix + self.iy)
    }
}

#[derive(Debug, Clone, Copy)]
pub struct Distortional {
    /// Critical half-wavelength, mm.
    pub l_cr: f64,
    /// Rotational stiffness of flange and web, N·mm/mm, and their geometric counterparts, mm².
    pub k_fe: f64,
    pub k_we: f64,
    pub k_fg: f64,
    pub k_wg: f64,
    /// MPa.
    pub f_d: f64,
}

fn assembled(l_cr: f64, k_fe: f64, k_we: f64, k_fg: f64, k_wg: f64) -> Distortional {
    Distortional { l_cr, k_fe, k_we, k_fg, k_wg, f_d: (k_fe + k_we) / (k_fg + k_wg) }
}

/// Strong-axis bending of a section with equal flanges: the web gradient is ξ = 2.
pub fn in_bending(g: &CfGeometry, e: f64, gm: f64) -> Distortional {
    let f = FlangeProps::of(g);
    let (h, t, pi) = (g.h, g.t, std::f64::consts::PI);
    let xi = 2.0;
    let l = (4.0 * pi.powi(4) * h * (1.0 - MU * MU) / t.powi(3) * f.warping_term() + pi.powi(4) * h.powi(4) / 720.0).powf(0.25);
    let q = pi / l;
    let k_we = e * t.powi(3) / (12.0 * (1.0 - MU * MU)) * (3.0 / h + q * q * 19.0 * h / 60.0 + q.powi(4) * h.powi(3) / 240.0);
    let r2 = (l / h).powi(2);
    let k_wg = h * t * pi * pi / 13440.0 * ((45360.0 * (1.0 - xi) + 62160.0) * r2 + 448.0 * pi * pi + (53.0 + 3.0 * (1.0 - xi)) * pi.powi(4) / r2)
        / (pi.powi(4) + 28.0 * pi * pi * r2 + 420.0 * r2 * r2);
    assembled(l, f.elastic(l, e, gm), k_we, f.geometric(l), k_wg)
}

pub fn in_compression(g: &CfGeometry, e: f64, gm: f64) -> Distortional {
    let f = FlangeProps::of(g);
    let (h, t, pi) = (g.h, g.t, std::f64::consts::PI);
    let l = (6.0 * pi.powi(4) * h * (1.0 - MU * MU) / t.powi(3) * f.warping_term()).powf(0.25);
    let k_we = e * t.powi(3) / (6.0 * h * (1.0 - MU * MU));
    let k_wg = (pi / l).powi(2) * t * h.powi(3) / 60.0;
    assembled(l, f.elastic(l, e, gm), k_we, f.geometric(l), k_wg)
}

/// (λd, Mn/My) from My = Sf·Fy and Mcrd = Sf·Fd.
pub fn flexure_factor(fy: f64, f_d: f64) -> (f64, f64) {
    let lambda = (fy / f_d).sqrt();
    let r = 1.0 / lambda;
    (lambda, if lambda <= 0.673 { 1.0 } else { (1.0 - 0.22 * r) * r })
}

/// (λd, Pn/Py) from Py = Ag·Fy and Pcrd = Ag·Fd.
pub fn compression_factor(fy: f64, f_d: f64) -> (f64, f64) {
    let lambda = (fy / f_d).sqrt();
    let r = (f_d / fy).powf(0.6);
    (lambda, if lambda <= 0.561 { 1.0 } else { (1.0 - 0.25 * r) * r })
}
