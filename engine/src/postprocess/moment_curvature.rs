//! Moment–curvature of a concrete section under a constant axial force: plane sections, the
//! concrete laws of the fibre elements under monotonic strain, and equilibrium closed at every
//! curvature. Lengths in m, stresses in MPa, forces in kN; compression is positive here.

use serde::{Deserialize, Serialize};

use crate::element::fiber_beam::{
    mander_constants, material_response, FiberMaterial, FiberMaterialState,
};

const KN: f64 = 1000.0;
const GAUSS: [(f64, f64); 6] = [
    (-0.932469514203152, 0.171324492379170),
    (-0.661209386466265, 0.360761573048139),
    (-0.238619186083197, 0.467913934572691),
    (0.238619186083197, 0.467913934572691),
    (0.661209386466265, 0.360761573048139),
    (0.932469514203152, 0.171324492379170),
];
const LAYERS: f64 = 16.0;
const GROWTH: f64 = 1.05;
const MAX_STEPS: usize = 400;
const STRAIN_BOUND: f64 = 0.2;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "shape", rename_all = "camelCase")]
pub enum Outline {
    /// A disc about the origin.
    Circle { diameter: f64 },
    /// A simple polygon.
    Polygon { points: Vec<[f64; 2]> },
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct SectionBar {
    pub x: f64,
    pub y: f64,
    /// m²
    pub area: f64,
}

/// A bar's stress under monotonic strain, the same in tension and in compression.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "law", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum BarLaw {
    /// Elastic, then a straight line of `hardening`·E up to `eps_su`.
    Bilinear {
        e: f64,
        fy: f64,
        #[serde(default)]
        hardening: f64,
        eps_su: f64,
    },
    /// Elastic, a yield plateau up to `eps_sh`, then a parabola to `fu` at `eps_su`, level there.
    Hardening {
        e: f64,
        fy: f64,
        fu: f64,
        eps_sh: f64,
        eps_su: f64,
    },
}

impl BarLaw {
    pub fn yield_strain(&self) -> f64 {
        match *self {
            BarLaw::Bilinear { e, fy, .. } | BarLaw::Hardening { e, fy, .. } => fy / e,
        }
    }

    pub fn ultimate_strain(&self) -> f64 {
        match *self {
            BarLaw::Bilinear { eps_su, .. } | BarLaw::Hardening { eps_su, .. } => eps_su,
        }
    }

    pub fn stress(&self, strain: f64) -> f64 {
        let eps = strain.abs();
        let sigma = match *self {
            BarLaw::Bilinear { e, fy, hardening, .. } => {
                if eps * e <= fy { eps * e } else { fy + hardening * (eps * e - fy) }
            }
            BarLaw::Hardening { e, fy, fu, eps_sh, eps_su } => {
                if eps * e <= fy {
                    eps * e
                } else if eps <= eps_sh {
                    fy
                } else {
                    let left = (eps_su - eps.min(eps_su)) / (eps_su - eps_sh);
                    fu - (fu - fy) * left * left
                }
            }
        };
        sigma * strain.signum()
    }

    fn validate(&self) -> Result<(), String> {
        let positive = |v: f64| v.is_finite() && v > 0.0;
        let ok = match *self {
            BarLaw::Bilinear { e, fy, hardening, eps_su } => {
                positive(e) && positive(fy) && (0.0..1.0).contains(&hardening) && eps_su > fy / e
            }
            BarLaw::Hardening { e, fy, fu, eps_sh, eps_su } => {
                positive(e) && positive(fy) && fu >= fy && fu.is_finite() && eps_sh >= fy / e && eps_su > eps_sh
            }
        };
        if ok && self.ultimate_strain().is_finite() { Ok(()) } else { Err("the steel's law is not valid".into()) }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MomentCurvatureInput {
    pub outline: Outline,
    /// The concrete the hoops confine, inside the outline; without it, all of it is `concrete`.
    #[serde(default)]
    pub core: Option<Outline>,
    pub bars: Vec<SectionBar>,
    pub concrete: FiberMaterial,
    #[serde(default)]
    pub core_concrete: Option<FiberMaterial>,
    pub steel: BarLaw,
    /// kN, + in compression, through the centroid of the outline.
    #[serde(default)]
    pub axial: f64,
    /// Where the most compressed edge lies, rad from x.
    #[serde(default)]
    pub direction: f64,
    /// The fall from the greatest moment that ends the curve.
    #[serde(default = "default_strength_loss")]
    pub strength_loss: f64,
}

fn default_strength_loss() -> f64 {
    0.2
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CurvaturePoint {
    /// 1/m
    pub curvature: f64,
    /// kN·m about the axis across `direction`, through the centroid of the outline.
    pub moment: f64,
    /// kN·m about the other axis: not zero where the section is not symmetric about `direction`.
    pub transverse: f64,
    /// Strains, + in compression: the most compressed edge, that of the core, and the most tensioned bar.
    pub edge_strain: f64,
    pub core_strain: f64,
    pub bar_strain: f64,
    /// From the most compressed edge, m; none where the whole section is on one side.
    pub neutral_axis: Option<f64>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum UltimateCause {
    BarFracture,
    CoreCrushing,
    ConcreteCrushing,
    StrengthLoss,
    AxialLost,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Ultimate {
    pub point: CurvaturePoint,
    pub cause: UltimateCause,
}

/// Elastic to the nominal moment and level from there (Priestley, Calvi and Kowalsky, 2007).
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Bilinear {
    pub yield_curvature: f64,
    pub moment: f64,
    pub ultimate_curvature: f64,
    pub ductility: f64,
    /// kN·m²: the slope to the first yield.
    pub stiffness: f64,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum CurveStatus {
    Complete,
    /// The section does not carry the axial force with no curvature.
    AxialTooLarge,
    /// The curve did not reach an end within its steps.
    Unfinished,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MomentCurvature {
    pub status: CurveStatus,
    pub points: Vec<CurvaturePoint>,
    pub cracking: Option<CurvaturePoint>,
    /// The first bar to yield, or the edge at the strain of the concrete's peak if that comes first.
    pub first_yield: Option<CurvaturePoint>,
    /// The cover gone at the edge.
    pub spalling: Option<CurvaturePoint>,
    /// 0.004 at the edge or 0.015 in a bar, the first of the two.
    pub nominal: Option<CurvaturePoint>,
    pub peak: Option<CurvaturePoint>,
    pub ultimate: Option<Ultimate>,
    pub bilinear: Option<Bilinear>,
    /// kN·m² of the uncracked concrete alone.
    pub gross_stiffness: f64,
}

/// Compression positive.
fn concrete_stress(material: &FiberMaterial, strain: f64) -> f64 {
    -material_response(material, -strain, &mut FiberMaterialState::new()).0
}

/// The strains where a law changes its expression, + in compression.
fn breaks(material: &FiberMaterial) -> Vec<f64> {
    match *material {
        FiberMaterial::ConcreteHognestad { fc, eps_c0, eps_cu, ft } => vec![0.0, eps_c0, eps_cu, -ft * eps_c0 / (2.0 * fc)],
        FiberMaterial::ConcreteMander { fco, fcc, eps_co, ec, eps_cu, eps_sp, ft } => {
            let (ec, ..) = mander_constants(fco, fcc, eps_co, ec);
            let mut out = vec![0.0, -ft / ec];
            out.extend(eps_cu);
            if let Some(sp) = eps_sp {
                out.extend([2.0 * eps_co, sp]);
            }
            out
        }
        _ => vec![],
    }
}

fn crack_strain(material: &FiberMaterial) -> Option<f64> {
    match *material {
        FiberMaterial::ConcreteHognestad { fc, eps_c0, ft, .. } if ft > 0.0 => Some(ft * eps_c0 / (2.0 * fc)),
        FiberMaterial::ConcreteMander { fco, fcc, eps_co, ec, ft, .. } if ft > 0.0 => Some(ft / mander_constants(fco, fcc, eps_co, ec).0),
        _ => None,
    }
}

fn peak_strain(material: &FiberMaterial) -> Option<f64> {
    match *material {
        FiberMaterial::ConcreteHognestad { eps_c0, .. } => Some(eps_c0),
        FiberMaterial::ConcreteMander { fco, fcc, eps_co, ec, .. } => Some(mander_constants(fco, fcc, eps_co, ec).1),
        _ => None,
    }
}

/// Where a law ends in compression.
fn end_strain(material: &FiberMaterial) -> Option<f64> {
    match *material {
        FiberMaterial::ConcreteHognestad { eps_cu, .. } => Some(eps_cu),
        FiberMaterial::ConcreteMander { eps_cu, eps_sp, .. } => match (eps_cu, eps_sp) {
            (Some(a), Some(b)) => Some(a.min(b)),
            (a, b) => a.or(b),
        },
        _ => None,
    }
}

fn initial_modulus(material: &FiberMaterial) -> f64 {
    match *material {
        FiberMaterial::ConcreteHognestad { fc, eps_c0, .. } => 2.0 * fc / eps_c0,
        FiberMaterial::ConcreteMander { fco, fcc, eps_co, ec, .. } => mander_constants(fco, fcc, eps_co, ec).0,
        FiberMaterial::Elastic { e } | FiberMaterial::SteelBilinear { e, .. } => e,
    }
}

/// An outline in the axes of the curvature: `s` towards the compressed edge, `t` across.
enum Turned {
    Circle { radius: f64, s: f64, t: f64 },
    Polygon { points: Vec<[f64; 2]> },
}

impl Turned {
    fn levels(&self) -> Vec<f64> {
        match self {
            Turned::Circle { radius, s, .. } => vec![s - radius, s + radius],
            Turned::Polygon { points } => points.iter().map(|p| p[0]).collect(),
        }
    }

    fn range(&self) -> (f64, f64) {
        self.levels().into_iter().fold((f64::INFINITY, f64::NEG_INFINITY), |(a, b), v| (a.min(v), b.max(v)))
    }

    /// The width at a level and its first moment about t = 0.
    fn chord(&self, level: f64) -> (f64, f64) {
        match self {
            Turned::Circle { radius, s, t } => {
                let half = (radius * radius - (level - s).powi(2)).max(0.0).sqrt();
                (2.0 * half, 2.0 * half * t)
            }
            Turned::Polygon { points } => {
                let mut cuts: Vec<f64> = Vec::with_capacity(4);
                for (i, a) in points.iter().enumerate() {
                    let b = points[(i + 1) % points.len()];
                    if (a[0] > level) != (b[0] > level) {
                        cuts.push(a[1] + (b[1] - a[1]) * (level - a[0]) / (b[0] - a[0]));
                    }
                }
                cuts.sort_by(f64::total_cmp);
                cuts.chunks_exact(2).fold((0.0, 0.0), |(w, m), c| (w + c[1] - c[0], m + (c[1] * c[1] - c[0] * c[0]) / 2.0))
            }
        }
    }

    fn contains(&self, s: f64, t: f64) -> bool {
        match self {
            Turned::Circle { radius, s: cs, t: ct } => (s - cs).hypot(t - ct) <= *radius,
            Turned::Polygon { points } => {
                let mut inside = false;
                for (i, a) in points.iter().enumerate() {
                    let b = points[(i + 1) % points.len()];
                    if (a[0] > s) != (b[0] > s) && t < a[1] + (b[1] - a[1]) * (s - a[0]) / (b[0] - a[0]) {
                        inside = !inside;
                    }
                }
                inside
            }
        }
    }
}

fn centroid(o: &Outline) -> [f64; 2] {
    match o {
        Outline::Circle { .. } => [0.0, 0.0],
        Outline::Polygon { points } => {
            let (mut a, mut cx, mut cy) = (0.0, 0.0, 0.0);
            for (i, p) in points.iter().enumerate() {
                let q = points[(i + 1) % points.len()];
                let w = p[0] * q[1] - q[0] * p[1];
                a += w;
                cx += w * (p[0] + q[0]);
                cy += w * (p[1] + q[1]);
            }
            [cx / (3.0 * a), cy / (3.0 * a)]
        }
    }
}

fn area(o: &Outline) -> f64 {
    match o {
        Outline::Circle { diameter } => std::f64::consts::PI * diameter * diameter / 4.0,
        Outline::Polygon { points } => {
            points.iter().enumerate().map(|(i, p)| {
                let q = points[(i + 1) % points.len()];
                p[0] * q[1] - q[0] * p[1]
            }).sum::<f64>().abs() / 2.0
        }
    }
}

struct Model<'a> {
    input: &'a MomentCurvatureInput,
    outline: Turned,
    core: Option<Turned>,
    bars: Vec<(f64, f64, f64, bool)>,
    levels: Vec<f64>,
    breaks: Vec<f64>,
    bottom: f64,
    top: f64,
    core_top: f64,
}

#[derive(Clone, Copy)]
struct Resultant {
    n: f64,
    m: f64,
    t: f64,
}

impl<'a> Model<'a> {
    fn new(input: &'a MomentCurvatureInput) -> Self {
        let c = centroid(&input.outline);
        let (sin, cos) = input.direction.sin_cos();
        let turn = |x: f64, y: f64| [(x - c[0]) * cos + (y - c[1]) * sin, (y - c[1]) * cos - (x - c[0]) * sin];
        let place = |o: &Outline| match o {
            Outline::Circle { diameter } => {
                let [s, t] = turn(0.0, 0.0);
                Turned::Circle { radius: diameter / 2.0, s, t }
            }
            Outline::Polygon { points } => Turned::Polygon { points: points.iter().map(|p| turn(p[0], p[1])).collect() },
        };
        let outline = place(&input.outline);
        let core = input.core.as_ref().filter(|_| input.core_concrete.is_some()).map(place);
        let bars = input.bars.iter().map(|b| {
            let [s, t] = turn(b.x, b.y);
            (s, t, b.area, core.as_ref().is_some_and(|k| k.contains(s, t)))
        }).collect();
        let (bottom, top) = outline.range();
        let core_top = core.as_ref().map_or(top, |k| k.range().1);
        let mut levels = outline.levels();
        levels.extend(core.iter().flat_map(Turned::levels));
        levels.retain(|v| *v >= bottom && *v <= top);
        let mut strains = breaks(&input.concrete);
        strains.extend(input.core_concrete.iter().flat_map(breaks));
        Model { input, outline, core, bars, levels, breaks: strains, bottom, top, core_top }
    }

    fn core_concrete(&self) -> &FiberMaterial {
        self.input.core_concrete.as_ref().filter(|_| self.core.is_some()).unwrap_or(&self.input.concrete)
    }

    fn resultant(&self, eps0: f64, curvature: f64) -> Resultant {
        let mut cuts = self.levels.clone();
        if curvature > 0.0 {
            cuts.extend(self.breaks.iter().map(|e| (e - eps0) / curvature).filter(|s| *s > self.bottom && *s < self.top));
        }
        cuts.sort_by(f64::total_cmp);
        let longest = (self.top - self.bottom) / LAYERS;
        let mut r = Resultant { n: 0.0, m: 0.0, t: 0.0 };
        for w in cuts.windows(2) {
            let span = w[1] - w[0];
            if span <= 1e-12 {
                continue;
            }
            let parts = (span / longest).ceil().max(1.0) as usize;
            let half = span / (2 * parts) as f64;
            for k in 0..parts {
                let mid = w[0] + half * (2 * k + 1) as f64;
                for (g, weight) in GAUSS {
                    let s = mid + half * g;
                    let strain = eps0 + curvature * s;
                    let (width, first) = self.outline.chord(s);
                    let mut force = 0.0;
                    let mut across = 0.0;
                    let (inner, inner_first) = self.core.as_ref().map_or((0.0, 0.0), |c| c.chord(s));
                    let cover = concrete_stress(&self.input.concrete, strain);
                    force += cover * (width - inner);
                    across += cover * (first - inner_first);
                    if inner > 0.0 {
                        let sigma = concrete_stress(self.core_concrete(), strain);
                        force += sigma * inner;
                        across += sigma * inner_first;
                    }
                    let scale = weight * half * KN;
                    r.n += force * scale;
                    r.m += force * s * scale;
                    r.t += across * scale;
                }
            }
        }
        for &(s, t, a, inside) in &self.bars {
            let strain = eps0 + curvature * s;
            let concrete = if inside { self.core_concrete() } else { &self.input.concrete };
            let force = (self.input.steel.stress(strain) - concrete_stress(concrete, strain)) * a * KN;
            r.n += force;
            r.m += force * s;
            r.t += force * t;
        }
        r
    }

    /// The strain at the centroid that balances the axial force, nearest to `near`.
    fn balance(&self, curvature: f64, near: f64, reach: f64) -> Option<f64> {
        let target = self.input.axial;
        let f = |e: f64| self.resultant(e, curvature).n - target;
        let start = f(near);
        if start == 0.0 {
            return Some(near);
        }
        let mut step = reach.max(1e-7);
        let (mut low, mut high) = ((near, start), (near, start));
        let bracket = loop {
            let up = (high.0 + step, f(high.0 + step));
            if high.1 * up.1 <= 0.0 {
                break (high, up);
            }
            let down = (low.0 - step, f(low.0 - step));
            if low.1 * down.1 <= 0.0 {
                break (down, low);
            }
            (low, high) = (down, up);
            step *= 1.3;
            if (high.0 - near).abs() > STRAIN_BOUND {
                return None;
            }
        };
        let (mut a, mut b) = bracket;
        for _ in 0..200 {
            if (b.0 - a.0).abs() <= 1e-15 {
                break;
            }
            let secant = b.0 - b.1 * (b.0 - a.0) / (b.1 - a.1);
            let mid = (a.0 + b.0) / 2.0;
            let quarter = (b.0 - a.0) / 64.0;
            let x = if secant.is_finite() && secant > a.0 + quarter && secant < b.0 - quarter { secant } else { mid };
            let v = f(x);
            if v == 0.0 {
                return Some(x);
            }
            if (v > 0.0) == (b.1 > 0.0) { b = (x, v) } else { a = (x, v) }
            if v.abs() < 1e-9 * (1.0 + target.abs()) {
                return Some(x);
            }
        }
        Some((a.0 + b.0) / 2.0)
    }

    fn point(&self, eps0: f64, curvature: f64) -> CurvaturePoint {
        let r = self.resultant(eps0, curvature);
        let axis = (curvature > 0.0).then(|| self.top + eps0 / curvature).filter(|x| *x > 0.0 && *x < self.top - self.bottom);
        CurvaturePoint {
            curvature,
            moment: r.m,
            transverse: r.t,
            edge_strain: eps0 + curvature * self.top,
            core_strain: eps0 + curvature * self.core_top,
            bar_strain: self.bars.iter().map(|b| eps0 + curvature * b.0).fold(f64::INFINITY, f64::min),
            neutral_axis: axis,
        }
    }

    fn gross_stiffness(&self) -> f64 {
        let mut levels = self.outline.levels();
        levels.sort_by(f64::total_cmp);
        let mut inertia = 0.0;
        for w in levels.windows(2) {
            let half = (w[1] - w[0]) / 64.0;
            for k in 0..32 {
                let mid = w[0] + half * (2 * k + 1) as f64;
                for (g, weight) in GAUSS {
                    let s = mid + half * g;
                    inertia += self.outline.chord(s).0 * s * s * weight * half;
                }
            }
        }
        inertia * initial_modulus(&self.input.concrete) * KN
    }
}

fn validate(input: &MomentCurvatureInput) -> Result<(), String> {
    let finite = |o: &Outline| match o {
        Outline::Circle { diameter } => diameter.is_finite() && *diameter > 0.0,
        Outline::Polygon { points } => points.len() >= 3 && points.iter().flatten().all(|v| v.is_finite()) && area(o) > 0.0,
    };
    if !finite(&input.outline) || !input.core.as_ref().is_none_or(finite) {
        return Err("the outline of the section is not valid".into());
    }
    if input.bars.is_empty() || !input.bars.iter().all(|b| b.x.is_finite() && b.y.is_finite() && b.area.is_finite() && b.area > 0.0) {
        return Err("the section needs bars with their position and area".into());
    }
    if !input.axial.is_finite() || !input.direction.is_finite() || !(0.0..1.0).contains(&input.strength_loss) {
        return Err("the axial force, the direction and the strength loss must be finite numbers".into());
    }
    input.concrete.validate()?;
    if let Some(core) = &input.core_concrete {
        core.validate()?;
    }
    input.steel.validate()
}

pub fn moment_curvature(input: &MomentCurvatureInput) -> Result<MomentCurvature, String> {
    validate(input)?;
    let model = Model::new(input);
    let depth = model.top - model.bottom;
    let mut out = MomentCurvature {
        status: CurveStatus::Unfinished,
        points: vec![],
        cracking: None,
        first_yield: None,
        spalling: None,
        nominal: None,
        peak: None,
        ultimate: None,
        bilinear: None,
        gross_stiffness: model.gross_stiffness(),
    };
    let Some(mut eps0) = model.balance(0.0, 0.0, 1e-5) else {
        out.status = CurveStatus::AxialTooLarge;
        return Ok(out);
    };
    let steel = &input.steel;
    let crack = crack_strain(&input.concrete);
    let concrete_end = end_strain(&input.concrete);
    let core_end = if model.core.is_some() { end_strain(model.core_concrete()) } else { None };
    let crush = peak_strain(&input.concrete).unwrap_or(f64::INFINITY);
    let lowest = |p: &CurvaturePoint| p.edge_strain - p.curvature * depth;
    let cracked = |p: &CurvaturePoint| crack.is_some_and(|e| lowest(p) <= -e);
    let yielded = |p: &CurvaturePoint| p.bar_strain <= -steel.yield_strain() || p.edge_strain >= crush;
    let spalled = |p: &CurvaturePoint| model.core.is_some() && concrete_end.is_some_and(|e| p.edge_strain >= e);
    let nominal = |p: &CurvaturePoint| p.edge_strain >= 0.004 || p.bar_strain <= -0.015;

    let first = model.point(eps0, 0.0);
    out.points.push(first);
    let mut peak = first;
    let mut curvature = 2e-5 / depth;
    let mut strongest: f64 = 0.0;
    for _ in 0..MAX_STEPS {
        let last = *out.points.last().expect("the curve starts at zero curvature");
        let reach = (curvature - last.curvature) * depth / 4.0;
        let solve = |k: f64| model.balance(k, eps0, reach);
        let found = solve(curvature);
        let next = found.map(|e| model.point(e, curvature));
        let cross = |test: &dyn Fn(Option<&CurvaturePoint>) -> bool| -> (CurvaturePoint, f64) {
            let (mut a, mut b, mut at, mut strain) = (last.curvature, curvature, last, eps0);
            for _ in 0..40 {
                let mid = (a + b) / 2.0;
                let e = model.balance(mid, strain, reach);
                let p = e.map(|e| model.point(e, mid));
                if test(p.as_ref()) {
                    b = mid;
                } else if let (Some(p), Some(e)) = (p, e) {
                    (a, at, strain) = (mid, p, e);
                } else {
                    b = mid;
                }
            }
            (at, strain)
        };
        let event = |slot: &mut Option<CurvaturePoint>, test: &dyn Fn(&CurvaturePoint) -> bool| {
            if slot.is_none() && next.as_ref().is_some_and(test) {
                *slot = Some(if test(&last) { last } else { cross(&|p| p.is_none_or(test)).0 });
            }
        };
        event(&mut out.cracking, &cracked);
        event(&mut out.first_yield, &yielded);
        event(&mut out.nominal, &nominal);
        event(&mut out.spalling, &spalled);
        if let Some(y) = out.first_yield {
            strongest = strongest.max(y.moment);
        }
        let ended = |p: Option<&CurvaturePoint>| -> Option<UltimateCause> {
            let Some(p) = p else { return Some(UltimateCause::AxialLost) };
            if p.bar_strain <= -steel.ultimate_strain() {
                Some(UltimateCause::BarFracture)
            } else if core_end.is_some_and(|e| p.core_strain >= e) {
                Some(UltimateCause::CoreCrushing)
            } else if model.core.is_none() && concrete_end.is_some_and(|e| p.edge_strain >= e) {
                Some(UltimateCause::ConcreteCrushing)
            } else if strongest > 0.0 && p.moment < (1.0 - input.strength_loss) * strongest {
                Some(UltimateCause::StrengthLoss)
            } else {
                None
            }
        };
        if let Some(cause) = ended(next.as_ref()) {
            let (point, _) = cross(&|p| ended(p).is_some());
            if point.moment > peak.moment {
                peak = point;
            }
            if point.curvature > last.curvature {
                out.points.push(point);
            }
            for slot in [&mut out.cracking, &mut out.first_yield, &mut out.nominal, &mut out.spalling] {
                if slot.is_some_and(|p| p.curvature > point.curvature) {
                    *slot = None;
                }
            }
            out.ultimate = Some(Ultimate { point, cause: ended(model.balance(point.curvature * (1.0 + 1e-9), eps0, reach).map(|e| model.point(e, point.curvature * (1.0 + 1e-9))).as_ref()).unwrap_or(cause) });
            out.status = CurveStatus::Complete;
            break;
        }
        let (Some(p), Some(e)) = (next, found) else { break };
        if p.moment > peak.moment {
            peak = p;
        }
        if out.first_yield.is_some() {
            strongest = strongest.max(p.moment);
        }
        out.points.push(p);
        eps0 = e;
        curvature *= GROWTH;
    }
    out.peak = Some(peak);
    out.bilinear = bilinear(&out);
    Ok(out)
}

fn bilinear(c: &MomentCurvature) -> Option<Bilinear> {
    let (y, u) = (c.first_yield?, c.ultimate?.point);
    let moment = c.nominal.map_or(c.peak?.moment, |n| n.moment);
    let origin = c.points.first()?.moment;
    if y.curvature <= 0.0 || y.moment <= origin || moment <= 0.0 {
        return None;
    }
    let stiffness = (y.moment - origin) / y.curvature;
    let yield_curvature = (moment - origin) / stiffness;
    (yield_curvature > 0.0).then_some(Bilinear { yield_curvature, moment, ultimate_curvature: u.curvature, ductility: u.curvature / yield_curvature, stiffness })
}
