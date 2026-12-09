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
    /// flats facing ±y and ±z.
    #[serde(rename_all = "camelCase")]
    Pipe { d: f64, t: f64 },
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
            SectionInput::Flat { b, t } | SectionInput::Pipe { d: b, t } => vec![b, t],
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
            SectionInput::Pipe { d, t } => d > 2.0 * t,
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
            SectionInput::Pipe { d, t } => {
                let r = 0.5 * (d - t);
                let at = |k: f64| {
                    let a = 2.0 * std::f64::consts::PI * (k - 0.5) / PIPE_FACETS as f64;
                    [r * a.cos(), r * a.sin()]
                };
                FACET_NAMES.iter().enumerate().map(|(k, name)| wall(name, at(k as f64), at(k as f64 + 1.0), t)).collect()
            }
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
            SectionInput::Pipe { d: 0.1683, t: 0.0071 },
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
        let walls = SectionInput::Pipe { d, t }.walls();
        assert_eq!(walls.len(), PIPE_FACETS);
        for (k, w) in walls.iter().enumerate() {
            let next = walls[(k + 1) % walls.len()];
            let end = [w.start[0] + w.width * w.across[0], w.start[1] + w.width * w.across[1]];
            assert!((end[0] - next.start[0]).abs() < 1e-12 && (end[1] - next.start[1]).abs() < 1e-12, "facet {k} meets the next");
        }
        assert!(walls[0].across[0].abs() < 1e-12 && walls[0].across[1] > 0.0, "the first facet faces +y");
        let area: f64 = walls.iter().map(|w| w.width * w.thickness).sum();
        let ring = std::f64::consts::PI * (d - t) * t;
        assert!(area < ring && area > 0.99 * ring, "{area} against the ring's {ring}");
    }

    #[test]
    fn walls_that_do_not_fit_are_refused() {
        assert!(SectionInput::Pipe { d: 0.01, t: 0.006 }.validate().is_err());
        assert!(SectionInput::I { h: 0.02, b: 0.1, tf: 0.012, tw: 0.006 }.validate().is_err());
        assert!(SectionInput::Box { h: 0.1, b: 0.01, t: 0.006 }.validate().is_err());
        assert!(SectionInput::Flat { b: 0.0, t: 0.01 }.validate().is_err());
        assert!(SectionInput::Angle { h: 0.1, b: 0.1, t: f64::NAN }.validate().is_err());
    }
}
