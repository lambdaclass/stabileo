//! The walls of a steel section as flat plates, in the section's own axes: y across and z along
//! its depth, with the member's axis through the centroid.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(tag = "shape", rename_all = "camelCase")]
pub enum SectionInput {
    /// Doubly symmetric I or H.
    #[serde(rename_all = "camelCase")]
    I { h: f64, b: f64, tf: f64, tw: f64 },
    /// The web at the back, the flanges towards +y.
    #[serde(rename_all = "camelCase")]
    Channel { h: f64, b: f64, tf: f64, tw: f64 },
    /// A leg of height `h` along z and one of width `b` along +y, meeting at the bottom.
    #[serde(rename_all = "camelCase")]
    Angle { h: f64, b: f64, t: f64 },
    /// The flange on top, the stem down.
    #[serde(rename_all = "camelCase")]
    Tee { h: f64, b: f64, tf: f64, tw: f64 },
    /// Rectangular hollow section.
    #[serde(rename_all = "camelCase")]
    Box { h: f64, b: f64, t: f64 },
    /// A flat bar of width `b` along z.
    #[serde(rename_all = "camelCase")]
    Flat { b: f64, t: f64 },
    /// Circular hollow section of outside diameter `d`, its wall as a ring of flat facets with
    /// flats facing ±y and ±z. `turn` is where the first facet starts, in facets from +y: a
    /// half, the default, centres a flat on each axis; a joint turns the facets of a tube a plate
    /// is slotted into so that an edge lies in the plate's plane, which would otherwise cut away
    /// most of the facet it passes through.
    #[serde(rename_all = "camelCase")]
    Pipe {
        d: f64,
        t: f64,
        #[serde(default = "half_facet")]
        turn: f64,
    },
}

fn half_facet() -> f64 {
    0.5
}

/// Facets round a circular hollow section: the polygon's area falls short of the circle's by
/// 0,6 % and a plate meets a flat where it touches the tube.
pub const PIPE_FACETS: usize = 16;

const FACET_NAMES: [&str; PIPE_FACETS] = ["facet1", "facet2", "facet3", "facet4", "facet5", "facet6", "facet7", "facet8", "facet9", "facet10", "facet11", "facet12", "facet13", "facet14", "facet15", "facet16"];

/// A wall: a strip in the plane through `(y, z)` that runs across the section along `across`
/// for `width`, with the member's axis as its other direction.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Wall {
    pub name: &'static str,
    pub start: [f64; 2],
    /// Unit direction in (y, z).
    pub across: [f64; 2],
    pub width: f64,
    pub thickness: f64,
}

/// A root fillet of a rolled section: the corner where the faces of two walls meet, in (y, z), the
/// directions along those faces away from it, its radius, and the strip of each wall that takes
/// half its material.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct RootFillet {
    pub corner: [f64; 2],
    pub faces: [[f64; 2]; 2],
    pub radius: f64,
    pub strips: [FilletStrip; 2],
}

/// The strip of wall `wall` between `from` and `to` across it, `extra` thicker; `line` is where the
/// face of the other wall meets it.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct FilletStrip {
    pub wall: usize,
    pub from: f64,
    pub to: f64,
    pub extra: f64,
    pub line: f64,
}

fn wall(name: &'static str, from: [f64; 2], to: [f64; 2], thickness: f64) -> Wall {
    let d = [to[0] - from[0], to[1] - from[1]];
    let width = (d[0] * d[0] + d[1] * d[1]).sqrt();
    Wall { name, start: from, across: [d[0] / width, d[1] / width], width, thickness }
}

impl SectionInput {
    pub fn validate(&self) -> Result<(), String> {
        let sizes: Vec<f64> = match *self {
            SectionInput::I { h, b, tf, tw } | SectionInput::Channel { h, b, tf, tw } | SectionInput::Tee { h, b, tf, tw } => vec![h, b, tf, tw],
            SectionInput::Angle { h, b, t } | SectionInput::Box { h, b, t } => vec![h, b, t],
            SectionInput::Flat { b, t } | SectionInput::Pipe { d: b, t, .. } => vec![b, t],
        };
        if sizes.iter().any(|v| !(*v > 0.0) || !v.is_finite()) {
            return Err("A section needs positive dimensions".into());
        }
        let fits = match *self {
            SectionInput::I { h, b, tf, tw } | SectionInput::Channel { h, b, tf, tw } => h > 2.0 * tf && b > tw,
            SectionInput::Tee { h, b, tf, tw } => h > tf && b > tw,
            SectionInput::Angle { h, b, t } => h > t && b > t,
            SectionInput::Box { h, b, t } => h > 2.0 * t && b > 2.0 * t,
            SectionInput::Flat { .. } => true,
            SectionInput::Pipe { d, t, turn } => d > 2.0 * t && turn.is_finite(),
        };
        if fits { Ok(()) } else { Err("The walls of a section are thicker than the section allows".into()) }
    }

    /// The walls along their mid-lines, meeting at the mid-lines of the walls they join.
    pub fn walls(&self) -> Vec<Wall> {
        match *self {
            SectionInput::I { h, b, tf, tw } => {
                let z = 0.5 * (h - tf);
                vec![wall("topFlange", [-0.5 * b, z], [0.5 * b, z], tf), wall("bottomFlange", [-0.5 * b, -z], [0.5 * b, -z], tf), wall("web", [0.0, -z], [0.0, z], tw)]
            }
            SectionInput::Channel { h, b, tf, tw } => {
                let z = 0.5 * (h - tf);
                let reach = b - 0.5 * tw;
                let area = 2.0 * reach * tf + 2.0 * z * tw;
                let back = -(2.0 * reach * tf * 0.5 * reach) / area;
                vec![wall("topFlange", [back, z], [back + reach, z], tf), wall("bottomFlange", [back, -z], [back + reach, -z], tf), wall("web", [back, -z], [back, z], tw)]
            }
            SectionInput::Angle { h, b, t } => {
                let (up, out) = (h - 0.5 * t, b - 0.5 * t);
                let area = (up + out) * t;
                let (cy, cz) = (out * t * 0.5 * out / area, up * t * 0.5 * up / area);
                vec![wall("leg", [-cy, -cz], [-cy, up - cz], t), wall("foot", [-cy, -cz], [out - cy, -cz], t)]
            }
            SectionInput::Tee { h, b, tf, tw } => {
                let stem = h - 0.5 * tf;
                let area = b * tf + stem * tw;
                let top = stem * tw * 0.5 * stem / area;
                vec![wall("topFlange", [-0.5 * b, top], [0.5 * b, top], tf), wall("web", [0.0, top - stem], [0.0, top], tw)]
            }
            SectionInput::Box { h, b, t } => {
                let (y, z) = (0.5 * (b - t), 0.5 * (h - t));
                vec![wall("topFlange", [-y, z], [y, z], t), wall("bottomFlange", [-y, -z], [y, -z], t), wall("leftWeb", [-y, -z], [-y, z], t), wall("rightWeb", [y, -z], [y, z], t)]
            }
            SectionInput::Flat { b, t } => vec![wall("plate", [0.0, -0.5 * b], [0.0, 0.5 * b], t)],
            SectionInput::Pipe { d, t, turn } => {
                let r = 0.5 * (d - t);
                let at = |k: f64| {
                    let a = 2.0 * std::f64::consts::PI * (k - turn) / PIPE_FACETS as f64;
                    [r * a.cos(), r * a.sin()]
                };
                FACET_NAMES.iter().enumerate().map(|(k, name)| wall(name, at(k as f64), at(k as f64 + 1.0), t)).collect()
            }
        }
    }

    /// The root fillets of the section rolled with radius `r`, each where two of its walls meet.
    /// Their material goes into a strip of each wall `r` wide along the face of the other, half
    /// into each, so the walls carry the section's tabulated area and are stiffer where they join,
    /// as the fillet makes them. A hollow section, a flat or a section with no radius has none.
    pub fn root_fillets(&self, r: f64) -> Vec<RootFillet> {
        if !(r > 0.0) {
            return Vec::new();
        }
        let share = 0.5 * (1.0 - 0.25 * std::f64::consts::PI) * r * r;
        let walls = self.walls();
        let fillet = |corner: [f64; 2], faces: [[f64; 2]; 2], on: [(usize, f64, f64); 2]| RootFillet {
            corner,
            faces,
            radius: r,
            strips: on.map(|(wall, at, way)| FilletStrip { wall, from: if way > 0.0 { at } else { at - r }, to: if way > 0.0 { at + r } else { at }, extra: share / r, line: at }),
        };
        match *self {
            SectionInput::I { h, b, tf, tw } => {
                let web = walls[2].width;
                let mut out = Vec::new();
                for (flange, z) in [(0, 0.5 * h - tf), (1, -(0.5 * h - tf))] {
                    let down = -z.signum();
                    let on_web = if z > 0.0 { web - 0.5 * tf } else { 0.5 * tf };
                    for side in [1.0, -1.0] {
                        out.push(fillet([side * 0.5 * tw, z], [[side, 0.0], [0.0, down]], [(flange, 0.5 * b + side * 0.5 * tw, side), (2, on_web, down)]));
                    }
                }
                out
            }
            SectionInput::Channel { h, tf, tw, .. } => {
                let web = walls[2].width;
                let back = walls[2].start[0];
                [(0, 0.5 * h - tf), (1, -(0.5 * h - tf))]
                    .into_iter()
                    .map(|(flange, z)| {
                        let down = -z.signum();
                        let on_web = if z > 0.0 { web - 0.5 * tf } else { 0.5 * tf };
                        fillet([back + 0.5 * tw, z], [[1.0, 0.0], [0.0, down]], [(flange, 0.5 * tw, 1.0), (2, on_web, down)])
                    })
                    .collect()
            }
            SectionInput::Tee { b, tf, tw, .. } => {
                let (top, stem) = (walls[0].start[1], walls[1].width);
                [1.0, -1.0].into_iter().map(|side| fillet([side * 0.5 * tw, top - 0.5 * tf], [[side, 0.0], [0.0, -1.0]], [(0, 0.5 * b + side * 0.5 * tw, side), (1, stem - 0.5 * tf, -1.0)])).collect()
            }
            SectionInput::Angle { t, .. } => {
                let heel = walls[0].start;
                vec![fillet([heel[0] + 0.5 * t, heel[1] + 0.5 * t], [[0.0, 1.0], [1.0, 0.0]], [(0, 0.5 * t, 1.0), (1, 0.5 * t, 1.0)])]
            }
            SectionInput::Box { .. } | SectionInput::Flat { .. } | SectionInput::Pipe { .. } => Vec::new(),
        }
    }

    /// How far past each end of its mid-line each wall reaches to close the outside of a corner
    /// with the wall it meets there square: half that wall's thickness. Walls meeting at a point
    /// along another (the web of an I in its flange), or at a slant (the facets of a tube), close
    /// on their own.
    pub fn corner_reach(&self) -> Vec<[f64; 2]> {
        let walls = self.walls();
        let ends = |w: &Wall| [w.start, [w.start[0] + w.width * w.across[0], w.start[1] + w.width * w.across[1]]];
        walls
            .iter()
            .enumerate()
            .map(|(i, w)| {
                ends(w).map(|p| {
                    walls
                        .iter()
                        .enumerate()
                        .filter(|(j, o)| *j != i && (w.across[0] * o.across[0] + w.across[1] * o.across[1]).abs() < 0.1 && ends(o).iter().any(|q| (q[0] - p[0]).hypot(q[1] - p[1]) < 1e-9))
                        .map(|(_, o)| 0.5 * o.thickness)
                        .fold(0.0, f64::max)
                })
            })
            .collect()
    }

    /// Whether a root fillet of radius `r` fits: within the flat of every wall it lies along.
    pub fn takes_fillet(&self, r: f64) -> bool {
        let walls = self.walls();
        self.root_fillets(r).iter().all(|f| f.strips.iter().all(|s| s.from >= -1e-12 && s.to <= walls[s.wall].width + 1e-12))
            && match *self {
                SectionInput::I { h, tf, .. } | SectionInput::Channel { h, tf, .. } => h - 2.0 * (tf + r) > 0.0,
                _ => true,
            }
    }

    /// Largest dimension across the section.
    pub fn depth(&self) -> f64 {
        match *self {
            SectionInput::I { h, b, .. } | SectionInput::Channel { h, b, .. } | SectionInput::Tee { h, b, .. } | SectionInput::Angle { h, b, .. } | SectionInput::Box { h, b, .. } => h.max(b),
            SectionInput::Flat { b, .. } => b,
            SectionInput::Pipe { d, .. } => d,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn centroid(section: &SectionInput) -> ([f64; 2], f64) {
        let walls = section.walls();
        let area: f64 = walls.iter().map(|w| w.width * w.thickness).sum();
        let mut c = [0.0; 2];
        for w in &walls {
            for a in 0..2 {
                c[a] += w.width * w.thickness * (w.start[a] + 0.5 * w.width * w.across[a]) / area;
            }
        }
        (c, area)
    }

    #[test]
    fn the_walls_of_every_section_balance_about_the_member_axis() {
        let sections = [
            SectionInput::I { h: 0.3, b: 0.15, tf: 0.0107, tw: 0.0071 },
            SectionInput::Channel { h: 0.2, b: 0.075, tf: 0.0115, tw: 0.0085 },
            SectionInput::Angle { h: 0.1, b: 0.075, t: 0.008 },
            SectionInput::Tee { h: 0.15, b: 0.15, tf: 0.012, tw: 0.008 },
            SectionInput::Box { h: 0.2, b: 0.1, t: 0.006 },
            SectionInput::Flat { b: 0.12, t: 0.01 },
            SectionInput::Pipe { d: 0.1683, t: 0.0071, turn: 0.5 },
        ];
        for section in sections {
            section.validate().unwrap();
            let (c, area) = centroid(&section);
            assert!(c[0].abs() < 1e-12 && c[1].abs() < 1e-12, "{section:?}: centroid of the walls at {c:?}");
            assert!(area > 0.0);
        }
    }

    #[test]
    fn an_i_section_has_its_web_between_the_flange_mid_planes() {
        let walls = SectionInput::I { h: 0.3, b: 0.15, tf: 0.01, tw: 0.006 }.walls();
        assert_eq!(walls.len(), 3);
        assert_eq!(walls[0].start, [-0.075, 0.145]);
        assert_eq!(walls[0].across, [1.0, 0.0]);
        assert_eq!(walls[2].start, [0.0, -0.145]);
        assert!((walls[2].width - 0.29).abs() < 1e-15);
        assert_eq!(walls[2].thickness, 0.006);
    }

    #[test]
    fn a_channel_keeps_its_web_at_the_distance_of_its_centroid() {
        let (h, b, tf, tw) = (0.2, 0.075, 0.0115, 0.0085);
        let walls = SectionInput::Channel { h, b, tf, tw }.walls();
        let web = walls[2];
        assert!(web.start[0] < 0.0 && web.start[0] > -0.03, "the web mid-line lies behind the centroid: {}", web.start[0]);
        assert!((walls[0].width - (b - 0.5 * tw)).abs() < 1e-15);
    }

    #[test]
    fn a_pipe_is_a_closed_ring_of_facets_flat_to_its_axes() {
        let (d, t) = (0.1683, 0.0071);
        let walls = SectionInput::Pipe { d, t, turn: 0.5 }.walls();
        assert_eq!(walls.len(), PIPE_FACETS);
        for (k, w) in walls.iter().enumerate() {
            let next = walls[(k + 1) % walls.len()];
            let end = [w.start[0] + w.width * w.across[0], w.start[1] + w.width * w.across[1]];
            assert!((end[0] - next.start[0]).abs() < 1e-12 && (end[1] - next.start[1]).abs() < 1e-12, "facet {k} meets the next");
        }
        assert!(walls[0].across[0].abs() < 1e-12 && walls[0].across[1] > 0.0, "the first facet faces +y");
        let turned = SectionInput::Pipe { d, t, turn: 0.0 }.walls();
        assert!(turned[0].start[1].abs() < 1e-12 && turned[0].start[0] > 0.0, "turned, an edge lies on +y");
        let area_turned: f64 = turned.iter().map(|w| w.width * w.thickness).sum();
        assert!((area_turned - walls.iter().map(|w| w.width * w.thickness).sum::<f64>()).abs() < 1e-12);
        let area: f64 = walls.iter().map(|w| w.width * w.thickness).sum();
        let ring = std::f64::consts::PI * (d - t) * t;
        assert!(area < ring && area > 0.99 * ring, "{area} against the ring's {ring}");
    }

    #[test]
    fn the_root_fillets_add_the_area_the_tables_give_and_lie_where_the_walls_meet() {
        let k = 1.0 - 0.25 * std::f64::consts::PI;
        let ipe300 = SectionInput::I { h: 0.3, b: 0.15, tf: 0.0107, tw: 0.0071 };
        let r = 0.015;
        let walls = ipe300.walls();
        let fillets = ipe300.root_fillets(r);
        assert_eq!(fillets.len(), 4);
        let added: f64 = fillets.iter().flat_map(|f| f.strips).map(|s| (s.to - s.from) * s.extra).sum();
        assert!((added - 4.0 * k * r * r).abs() < 1e-15, "four fillets of (1 - pi/4) r^2: {added}");
        let mid_line: f64 = walls.iter().map(|w| w.width * w.thickness).sum();
        let overlap = 2.0 * 0.0071 * 0.5 * 0.0107;
        assert!(((mid_line - overlap + added) * 1e4 - 53.8).abs() < 0.05, "the walls, less where the web runs into the flanges, and the fillets give the tabulated 53.8 cm2 of an IPE 300: {}", (mid_line - overlap + added) * 1e4);
        for f in &fillets {
            for s in &f.strips {
                assert!(s.from >= 0.0 && s.to <= walls[s.wall].width, "{s:?} within its wall");
                assert!((s.to - s.from - r).abs() < 1e-15);
            }
            let web = f.strips[1];
            assert!(web.from.min(web.to) >= 0.5 * 0.0107 - 1e-15 && web.to.max(web.from) <= walls[2].width - 0.5 * 0.0107 + 1e-15, "the web strip starts at the inner face of the flange");
        }
        assert!(ipe300.takes_fillet(r));
        assert!(!ipe300.takes_fillet(0.08), "a radius wider than the flange's outstand is refused");
        let angle = SectionInput::Angle { h: 0.08, b: 0.08, t: 0.008 };
        let f = angle.root_fillets(0.01);
        assert_eq!(f.len(), 1);
        assert_eq!(f[0].strips.map(|s| s.wall), [0, 1]);
        assert!(SectionInput::Box { h: 0.1, b: 0.1, t: 0.005 }.root_fillets(0.01).is_empty(), "a cold-formed tube has bends, not root fillets");
        assert!(ipe300.root_fillets(0.0).is_empty());
    }

    #[test]
    fn walls_reach_past_a_square_corner_to_close_its_outside_and_no_further() {
        let angle = SectionInput::Angle { h: 0.08, b: 0.08, t: 0.008 }.corner_reach();
        assert_eq!(angle, vec![[0.004, 0.0], [0.004, 0.0]], "both legs of an angle reach back to the heel's outside");
        let i = SectionInput::I { h: 0.3, b: 0.15, tf: 0.0107, tw: 0.0071 }.corner_reach();
        assert!(i.iter().all(|r| r == &[0.0, 0.0]), "an I has no square corner: {i:?}");
        let channel = SectionInput::Channel { h: 0.12, b: 0.055, tf: 0.009, tw: 0.007 }.corner_reach();
        assert_eq!(channel[2], [0.0045, 0.0045], "the web of a channel reaches to the flanges' outside");
        assert_eq!(channel[0], [0.0035, 0.0], "a flange reaches back to the web's outside, not past its toe");
        assert!(SectionInput::Pipe { d: 0.1683, t: 0.0071, turn: 0.5 }.corner_reach().iter().all(|r| r == &[0.0, 0.0]));
    }

    #[test]
    fn walls_that_do_not_fit_are_refused() {
        assert!(SectionInput::Pipe { d: 0.01, t: 0.006, turn: 0.5 }.validate().is_err());
        assert!(SectionInput::I { h: 0.02, b: 0.1, tf: 0.012, tw: 0.006 }.validate().is_err());
        assert!(SectionInput::Box { h: 0.1, b: 0.01, t: 0.006 }.validate().is_err());
        assert!(SectionInput::Flat { b: 0.0, t: 0.01 }.validate().is_err());
        assert!(SectionInput::Angle { h: 0.1, b: 0.1, t: f64::NAN }.validate().is_err());
    }
}
