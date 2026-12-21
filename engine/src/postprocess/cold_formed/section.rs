//! Thin-walled geometry of cold-formed C and Z sections bent from one sheet: centreline with
//! the bends as arcs of radius R + t/2 (the linear method of the AISI Manual), so the gross
//! properties are those the IRAM-IAS U 500-206 tables and the mill catalogues print.
//!
//! Frame: x along the flanges, 0 at the outer face of the web; y along the web, 0 at mid-depth.
//! A C opens towards +x. A Z has its top flange towards +x and its bottom flange towards −x.
//! Lengths mm.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum CfShape {
    C,
    Z,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CfGeometry {
    pub shape: CfShape,
    /// Out-to-out depth.
    pub h: f64,
    /// Flange width, from the outer face of the web to the outer face of the lip.
    pub b: f64,
    /// Lip depth, from the outer face of the flange; 0 for an unlipped channel or zed.
    pub d: f64,
    /// Base-steel thickness (without coating).
    pub t: f64,
    /// Inside bend radius.
    pub r: f64,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Pt {
    pub x: f64,
    pub y: f64,
}

/// A straight piece of the centreline, all of one thickness.
#[derive(Debug, Clone, Copy)]
pub struct Seg {
    pub a: Pt,
    pub b: Pt,
}

impl Seg {
    pub fn len(&self) -> f64 {
        (self.b.x - self.a.x).hypot(self.b.y - self.a.y)
    }
}

/// The plane elements a code reduces, with the centreline coordinates of their flat part.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Part {
    TopLip,
    TopFlange,
    Web,
    BottomFlange,
    BottomLip,
}

#[derive(Debug, Clone, Copy)]
pub struct Flat {
    pub part: Part,
    /// End nearer the web (for a flange), nearer the flange (for a lip), top (for the web).
    pub from: Pt,
    pub to: Pt,
}

impl Flat {
    pub fn width(&self) -> f64 {
        (self.to.x - self.from.x).hypot(self.to.y - self.from.y)
    }
    pub fn at(&self, s: f64) -> Pt {
        let w = self.width();
        let u = if w > 0.0 { s / w } else { 0.0 };
        Pt { x: self.from.x + u * (self.to.x - self.from.x), y: self.from.y + u * (self.to.y - self.from.y) }
    }
}

const ARC_SEGMENTS: usize = 32;

fn push_corner(pts: &[Pt], corners: &mut Vec<Seg>) {
    for w in pts.windows(2) {
        corners.push(Seg { a: w[0], b: w[1] });
    }
}

#[derive(Debug, Clone)]
pub struct Outline {
    pub t: f64,
    /// The bends, each as chords of its centreline arc; always fully effective.
    pub corners: Vec<Seg>,
    pub flats: Vec<Flat>,
    /// The whole centreline, lip tip to lip tip, in order (for torsion and warping).
    pub path: Vec<Pt>,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum GeometryError {
    NonPositive,
    RadiusTooLarge,
    LipTooLong,
}

fn arc(cx: f64, cy: f64, rc: f64, a0: f64, a1: f64, out: &mut Vec<Pt>) {
    for i in 0..=ARC_SEGMENTS {
        let a = a0 + (a1 - a0) * i as f64 / ARC_SEGMENTS as f64;
        out.push(Pt { x: cx + rc * a.cos(), y: cy + rc * a.sin() });
    }
}

impl CfGeometry {
    pub fn validate(&self) -> Result<(), GeometryError> {
        let CfGeometry { h, b, d, t, r, .. } = *self;
        if ![h, b, t].iter().all(|v| v.is_finite() && *v > 0.0) || !(d >= 0.0) || !(r >= 0.0) {
            return Err(GeometryError::NonPositive);
        }
        let lip = d > 0.0;
        if b - (r + t) * if lip { 2.0 } else { 1.0 } <= 0.0 || h - 2.0 * (r + t) <= 0.0 {
            return Err(GeometryError::RadiusTooLarge);
        }
        if lip && (d - (r + t) <= 0.0 || d > h / 2.0) {
            return Err(GeometryError::LipTooLong);
        }
        Ok(())
    }

    pub fn lipped(&self) -> bool {
        self.d > 0.0
    }

    /// Flat widths (B.1, Fig. B.1-3/4): web h − 2(R+t), flange b − 2(R+t) (b − (R+t) unlipped),
    /// lip d − (R+t).
    pub fn flat_web(&self) -> f64 {
        self.h - 2.0 * (self.r + self.t)
    }
    pub fn flat_flange(&self) -> f64 {
        self.b - (self.r + self.t) * if self.lipped() { 2.0 } else { 1.0 }
    }
    pub fn flat_lip(&self) -> f64 {
        if self.lipped() { self.d - (self.r + self.t) } else { 0.0 }
    }

    pub fn outline(&self) -> Result<Outline, GeometryError> {
        self.validate()?;
        let CfGeometry { shape, h, b, d, t, r } = *self;
        let rc = r + t / 2.0;
        let xw = t / 2.0;
        let yt = h / 2.0 - t / 2.0;
        let lip = d > 0.0;
        let (sgn_bot, xw_bot) = match shape {
            CfShape::C => (1.0, xw),
            CfShape::Z => (-1.0, t - xw),
        };
        let reach = if lip { b - t / 2.0 } else { b };
        let x_tip_top = reach;
        let x_tip_bot = if sgn_bot > 0.0 { reach } else { t - reach };
        let half = std::f64::consts::FRAC_PI_2;
        let pi = std::f64::consts::PI;

        let mut path: Vec<Pt> = Vec::new();
        let mut corners: Vec<Seg> = Vec::new();
        let mut flats: Vec<Flat> = Vec::new();

        let lip_tip_top = Pt { x: x_tip_top, y: yt - (d - t / 2.0) };
        let mut c1 = Vec::new();
        if lip {
            path.push(lip_tip_top);
            arc(x_tip_top - rc, yt - rc, rc, 0.0, half, &mut c1);
            flats.push(Flat { part: Part::TopLip, from: c1[0], to: lip_tip_top });
            push_corner(&c1, &mut corners);
            path.extend_from_slice(&c1);
        } else {
            path.push(Pt { x: x_tip_top, y: yt });
        }
        let top_flange_end = *path.last().unwrap();
        let mut c2 = Vec::new();
        arc(xw + rc, yt - rc, rc, half, pi, &mut c2);
        flats.push(Flat { part: Part::TopFlange, from: c2[0], to: top_flange_end });
        push_corner(&c2, &mut corners);
        path.extend_from_slice(&c2);
        let web_top = c2[ARC_SEGMENTS];

        let mut c3 = Vec::new();
        if sgn_bot > 0.0 {
            arc(xw_bot + rc, -yt + rc, rc, pi, 1.5 * pi, &mut c3);
        } else {
            arc(xw_bot - rc, -yt + rc, rc, 0.0, -half, &mut c3);
        }
        flats.push(Flat { part: Part::Web, from: web_top, to: c3[0] });
        push_corner(&c3, &mut corners);
        path.extend_from_slice(&c3);
        let bot_flange_start = c3[ARC_SEGMENTS];

        if lip {
            let mut c4 = Vec::new();
            if sgn_bot > 0.0 {
                arc(x_tip_bot - rc, -yt + rc, rc, 1.5 * pi, 2.0 * pi, &mut c4);
            } else {
                arc(x_tip_bot + rc, -yt + rc, rc, -half, -pi, &mut c4);
            }
            flats.push(Flat { part: Part::BottomFlange, from: bot_flange_start, to: c4[0] });
            push_corner(&c4, &mut corners);
            path.extend_from_slice(&c4);
            let lip_tip_bot = Pt { x: x_tip_bot, y: -yt + (d - t / 2.0) };
            flats.push(Flat { part: Part::BottomLip, from: c4[ARC_SEGMENTS], to: lip_tip_bot });
            path.push(lip_tip_bot);
        } else {
            let tip = Pt { x: x_tip_bot, y: -yt };
            flats.push(Flat { part: Part::BottomFlange, from: bot_flange_start, to: tip });
            path.push(tip);
        }
        path.dedup_by(|a, b| (a.x - b.x).hypot(a.y - b.y) < 1e-12);
        Ok(Outline { t, corners, flats, path })
    }
}

/// Area, centroid and second moments of a set of thin segments of thickness t (each segment's
/// own bending about its centreline, t³ terms, neglected as the linear method does).
#[derive(Debug, Clone, Copy, Default)]
pub struct Moments {
    pub a: f64,
    pub xc: f64,
    pub yc: f64,
    pub ix: f64,
    pub iy: f64,
    pub ixy: f64,
}

pub fn moments(segs: &[Seg], t: f64) -> Moments {
    let (mut a, mut sx, mut sy) = (0.0, 0.0, 0.0);
    for s in segs {
        let l = s.len();
        a += t * l;
        sx += t * l * (s.a.x + s.b.x) / 2.0;
        sy += t * l * (s.a.y + s.b.y) / 2.0;
    }
    if a <= 0.0 {
        return Moments::default();
    }
    let (xc, yc) = (sx / a, sy / a);
    let (mut ix, mut iy, mut ixy) = (0.0, 0.0, 0.0);
    for s in segs {
        let l = s.len();
        let (xa, ya, xb, yb) = (s.a.x - xc, s.a.y - yc, s.b.x - xc, s.b.y - yc);
        ix += t * l * (ya * ya + ya * yb + yb * yb) / 3.0;
        iy += t * l * (xa * xa + xa * xb + xb * xb) / 3.0;
        ixy += t * l * (2.0 * xa * ya + xa * yb + xb * ya + 2.0 * xb * yb) / 6.0;
    }
    Moments { a, xc, yc, ix, iy, ixy }
}

/// Gross properties. x is the centroidal axis perpendicular to the web (strong, the axis of
/// symmetry of a C), y the one parallel to it. mm, mm², mm⁴, mm⁶.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GrossProps {
    pub a: f64,
    /// Centroid from the outer face of the web, along x of the frame.
    pub x_g: f64,
    pub ix: f64,
    pub iy: f64,
    pub ixy: f64,
    pub i_max: f64,
    pub i_min: f64,
    /// Rotation of the principal axes from the geometric ones, degrees (0 for a C).
    pub principal_deg: f64,
    pub rx: f64,
    pub ry: f64,
    pub sx: f64,
    /// Weak-axis moduli to the web and to the flange tips.
    pub sy_web: f64,
    pub sy_tips: f64,
    pub j: f64,
    pub cw: f64,
    /// Shear centre from the centroid along the frame's x (negative: on the web side, away from
    /// the flanges, as C.3.1.2.1 takes xo).
    pub x_o: f64,
    /// Shear centre from the mid-plane of the web, m in D.3.2.2.
    pub m: f64,
    pub ro: f64,
    /// Mass per metre, kg/m, at 7850 kg/m³ of base steel.
    pub mass: f64,
}

fn sectorial(path: &[Pt], pole: Pt) -> Vec<f64> {
    let mut w = vec![0.0];
    for s in path.windows(2) {
        let (xa, ya, xb, yb) = (s[0].x - pole.x, s[0].y - pole.y, s[1].x - pole.x, s[1].y - pole.y);
        w.push(w.last().unwrap() + (xa * yb - xb * ya));
    }
    w
}

fn integ(fa: f64, fb: f64, ga: f64, gb: f64, tl: f64) -> f64 {
    tl * (2.0 * fa * ga + fa * gb + fb * ga + 2.0 * fb * gb) / 6.0
}

impl Outline {
    pub fn all_segments(&self) -> Vec<Seg> {
        self.path.windows(2).map(|w| Seg { a: w[0], b: w[1] }).collect()
    }

    pub fn gross(&self, geometry: &CfGeometry) -> GrossProps {
        let t = self.t;
        let segs = self.all_segments();
        let m = moments(&segs, t);
        let (ix, iy, ixy) = (m.ix, m.iy, m.ixy);
        let mean = (ix + iy) / 2.0;
        let rad = (((ix - iy) / 2.0).powi(2) + ixy * ixy).sqrt();
        let principal_deg = if ixy.abs() < 1e-9 * (ix + iy) { 0.0 } else { 0.5 * (-2.0 * ixy).atan2(ix - iy).to_degrees() };
        let j: f64 = segs.iter().map(|s| s.len() * t.powi(3) / 3.0).sum();

        let centroid = Pt { x: m.xc, y: m.yc };
        let w = sectorial(&self.path, centroid);
        let (mut iwx, mut iwy) = (0.0, 0.0);
        for (i, s) in segs.iter().enumerate() {
            let tl = t * s.len();
            iwx += integ(w[i], w[i + 1], s.a.y - m.yc, s.b.y - m.yc, tl);
            iwy += integ(w[i], w[i + 1], s.a.x - m.xc, s.b.x - m.xc, tl);
        }
        let det = ix * iy - ixy * ixy;
        let xs = (iwx * iy - iwy * ixy) / det;
        let ys = -(iwy * ix - iwx * ixy) / det;
        let pole = Pt { x: m.xc + xs, y: m.yc + ys };
        let w2 = sectorial(&self.path, pole);
        let mean_w: f64 = segs.iter().enumerate().map(|(i, s)| t * s.len() * (w2[i] + w2[i + 1]) / 2.0).sum::<f64>() / m.a;
        let cw: f64 = segs
            .iter()
            .enumerate()
            .map(|(i, s)| {
                let (fa, fb) = (w2[i] - mean_w, w2[i + 1] - mean_w);
                integ(fa, fb, fa, fb, t * s.len())
            })
            .sum();

        let (x_o, ro) = match geometry.shape {
            CfShape::C => (xs, ((ix + iy) / m.a + xs * xs).sqrt()),
            CfShape::Z => (0.0, ((ix + iy) / m.a).sqrt()),
        };
        let x_min = self.path.iter().map(|p| p.x).fold(f64::INFINITY, f64::min) - t / 2.0;
        let x_max = self.path.iter().map(|p| p.x).fold(f64::NEG_INFINITY, f64::max) + t / 2.0;
        let (to_web, to_tips) = match geometry.shape {
            CfShape::C => (m.xc - x_min, x_max - m.xc),
            CfShape::Z => ((m.xc - x_min).max(x_max - m.xc), (m.xc - x_min).max(x_max - m.xc)),
        };
        GrossProps {
            a: m.a,
            x_g: m.xc,
            ix,
            iy,
            ixy,
            i_max: mean + rad,
            i_min: mean - rad,
            principal_deg,
            rx: (ix / m.a).sqrt(),
            ry: (iy / m.a).sqrt(),
            sx: ix / (geometry.h / 2.0),
            sy_web: iy / to_web,
            sy_tips: iy / to_tips,
            j,
            cw,
            x_o,
            m: (m.xc + xs - t / 2.0).abs(),
            ro,
            mass: m.a * 7850.0 * 1e-6,
        }
    }
}
