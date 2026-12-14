use num_traits::{One, Zero};

use crate::geometry::{rat, rat_int, rational_unit_normal, AssemblySpec, BlockSpec, JointSpec, Rat};

/// Canonical 2-block buttressed pier (`PierPhaseTransition.lean` exact match!).
/// - Block 0: `[0, 1] × [0, 3]`, weight 3, live horizontal force `1` at centroid `(1/2, 3/2)`.
/// - Block 1: `[1, 3] × [0, 3/2]`, weight 3, no live load.
/// - All 3 joints carry friction coefficient `mu`.
pub fn buttressed_pier(mu: Rat, label: &str) -> AssemblySpec {
    let z = Rat::zero();
    let one = Rat::one();
    AssemblySpec {
        name: format!("pier_mu_{}", label),
        blocks: vec![
            BlockSpec {
                cx: rat(1, 2),
                cy: rat(3, 2),
                f0x: z.clone(),
                f0y: rat_int(-3),
                m0: z.clone(),
                f1x: one.clone(),
                f1y: z.clone(),
                m1: z.clone(),
            },
            BlockSpec {
                cx: rat_int(2),
                cy: rat(3, 4),
                f0x: z.clone(),
                f0y: rat_int(-3),
                m0: z.clone(),
                f1x: z.clone(),
                f1y: z.clone(),
                m1: z.clone(),
            },
        ],
        joints: vec![
            // Joint 0: floor -> B0
            JointSpec {
                blk_a: None,
                blk_b: 0,
                jx: rat(1, 2),
                jy: z.clone(),
                nx: z.clone(),
                ny: one.clone(),
                half_len: rat(1, 2),
                mu: mu.clone(),
            },
            // Joint 1: floor -> B1
            JointSpec {
                blk_a: None,
                blk_b: 1,
                jx: rat_int(2),
                jy: z.clone(),
                nx: z.clone(),
                ny: one.clone(),
                half_len: one.clone(),
                mu: mu.clone(),
            },
            // Joint 2: B0 -> B1
            JointSpec {
                blk_a: Some(0),
                blk_b: 1,
                jx: one.clone(),
                jy: rat(3, 4),
                nx: one.clone(),
                ny: z.clone(),
                half_len: rat(3, 4),
                mu,
            },
        ],
    }
}

/// Running-bond rectangular masonry wall builder (Ferris & Tin-Loi 2001; Gilbert, Casapulla & Ahmed 2006).
/// - `n_courses` horizontal courses of height `bh`, total wall width `n_cols * bw`.
/// - Even courses: `n_cols` full blocks of width `bw`.
/// - Odd courses: half-block `[0, bw/2]`, `(n_cols - 1)` full blocks, half-block `[total - bw/2, total]`.
/// - Unit density `1` (`weight = width * height`), horizontal seismic live load `lam * weight` (+x)
///   at every block centroid!
pub fn running_bond_wall(
    name: &str,
    n_courses: usize,
    n_cols: usize,
    bw: Rat,
    bh: Rat,
    mu: Rat,
) -> AssemblySpec {
    let z = Rat::zero();
    let one = Rat::one();
    let half_bw = &bw / rat_int(2);

    // Track intervals `(blk_idx, x0, x1)` per course
    let mut blocks: Vec<BlockSpec> = Vec::new();
    let mut courses: Vec<Vec<(usize, Rat, Rat)>> = Vec::new();

    for c in 0..n_courses {
        let y0 = &bh * rat_int(c as i64);
        let cy = &y0 + &bh / rat_int(2);
        let mut row = Vec::new();
        if c % 2 == 0 {
            for j in 0..n_cols {
                let x0 = &bw * rat_int(j as i64);
                let x1 = &x0 + &bw;
                let w = &bw * &bh;
                let idx = blocks.len();
                blocks.push(BlockSpec {
                    cx: (&x0 + &x1) / rat_int(2),
                    cy: cy.clone(),
                    f0x: z.clone(),
                    f0y: -&w,
                    m0: z.clone(),
                    f1x: w,
                    f1y: z.clone(),
                    m1: z.clone(),
                });
                row.push((idx, x0, x1));
            }
        } else {
            // Left half-block
            let mut x_cur = z.clone();
            let mut widths = vec![half_bw.clone()];
            for _ in 0..(n_cols - 1) {
                widths.push(bw.clone());
            }
            widths.push(half_bw.clone());
            for width in widths {
                let x0 = x_cur.clone();
                let x1 = &x0 + &width;
                let w = &width * &bh;
                let idx = blocks.len();
                blocks.push(BlockSpec {
                    cx: (&x0 + &x1) / rat_int(2),
                    cy: cy.clone(),
                    f0x: z.clone(),
                    f0y: -&w,
                    m0: z.clone(),
                    f1x: w,
                    f1y: z.clone(),
                    m1: z.clone(),
                });
                row.push((idx, x0, x1.clone()));
                x_cur = x1;
            }
        }
        courses.push(row);
    }

    let mut joints: Vec<JointSpec> = Vec::new();

    // Floor bed joints under course 0
    for (idx, x0, x1) in &courses[0] {
        joints.push(JointSpec {
            blk_a: None,
            blk_b: *idx,
            jx: (x0 + x1) / rat_int(2),
            jy: z.clone(),
            nx: z.clone(),
            ny: one.clone(),
            half_len: (x1 - x0) / rat_int(2),
            mu: mu.clone(),
        });
    }

    // Horizontal bed joints between course c and c+1
    for c in 0..(n_courses - 1) {
        let y_bed = &bh * rat_int((c + 1) as i64);
        for (idx_a, xa0, xa1) in &courses[c] {
            for (idx_b, xb0, xb1) in &courses[c + 1] {
                let lo = xa0.max(xb0);
                let hi = xa1.min(xb1);
                if hi > lo {
                    joints.push(JointSpec {
                        blk_a: Some(*idx_a),
                        blk_b: *idx_b,
                        jx: (lo + hi) / rat_int(2),
                        jy: y_bed.clone(),
                        nx: z.clone(),
                        ny: one.clone(),
                        half_len: (hi - lo) / rat_int(2),
                        mu: mu.clone(),
                    });
                }
            }
        }
    }

    // Vertical head joints within each course
    for c in 0..n_courses {
        let y_mid = &bh * rat_int(c as i64) + &bh / rat_int(2);
        let half_h = &bh / rat_int(2);
        for i in 0..(courses[c].len() - 1) {
            let (idx_l, _, ref xl1) = courses[c][i];
            let (idx_r, _, _) = courses[c][i + 1];
            joints.push(JointSpec {
                blk_a: Some(idx_l),
                blk_b: idx_r,
                jx: xl1.clone(),
                jy: y_mid.clone(),
                nx: one.clone(),
                ny: z.clone(),
                half_len: half_h.clone(),
                mu: mu.clone(),
            });
        }
    }

    AssemblySpec {
        name: name.to_string(),
        blocks,
        joints,
    }
}

/// 5-Block Running-Bond Masonry Pier/Wall (2 courses, `bw = 1, bh = 3/2`, aspect ratio `H/B = 3/2`,
/// seismic horizontal body force `lam * W`). At `mu >= 0.65`, stepped sliding-rocking competes with
/// overturning, producing genuine non-associative gaps!
pub fn wall_5block(mu: Rat, label: &str) -> AssemblySpec {
    running_bond_wall(
        &format!("wall_5block_mu_{}", label),
        2,
        2,
        rat_int(1),
        rat(3, 2),
        mu,
    )
}

/// Ferris & Tin-Loi (2001) Example 2 / Gilbert, Casapulla & Ahmed (2006) 4×2 Running-Bond Wall:
/// 10 blocks, 20 joints, `bw = 2`, `bh = 7/4` (total width `4`, height `7`, `H/B = 7/4`),
/// `mu = 0.65` (`13/20`), horizontal seismic body force `lam * W`!
/// Because `B/H = 4/7 = 0.571 < mu = 0.65`, pure base sliding is impossible and collapse involves
/// diagonal stepped sliding + rocking with strict non-associative weakening!
pub fn ferris_tin_loi_wall_4x2(mu: Rat, label: &str) -> AssemblySpec {
    running_bond_wall(
        &format!("ferris_tin_loi_4x2_mu_{}", label),
        4,
        2,
        rat_int(2),
        rat(7, 4),
        mu,
    )
}

/// 3-Block Flat Masonry Arch resting on horizontal frictional abutment bearings.
/// - Exact rational Pythagorean interior voussoir joints `(12/13, ±5/13)` (`nx^2 + ny^2 = 1` in `ℚ`).
/// - Left and right haunch blocks rest on horizontal stone bearing seats at `y = 0` (`nx = 0, ny = 1`),
///   bounding lateral thrust by abutment friction (preventing artificial infinite arching lock-up).
/// - Dead weight `2` per block, live downward vertical load `lam` on central keystone (block 1)!
pub fn flat_arch_3block(mu: Rat, label: &str) -> AssemblySpec {
    let z = Rat::zero();
    let one = Rat::one();
    AssemblySpec {
        name: format!("flat_arch_3block_mu_{}", label),
        blocks: vec![
            BlockSpec {
                cx: rat_int(-2),
                cy: rat(1, 2),
                f0x: z.clone(),
                f0y: rat_int(-2),
                m0: z.clone(),
                f1x: z.clone(),
                f1y: z.clone(),
                m1: z.clone(),
            },
            BlockSpec {
                cx: z.clone(),
                cy: rat(1, 2),
                f0x: z.clone(),
                f0y: rat_int(-2),
                m0: z.clone(),
                f1x: z.clone(),
                f1y: rat_int(-1), // downward live point load at keystone!
                m1: z.clone(),
            },
            BlockSpec {
                cx: rat_int(2),
                cy: rat(1, 2),
                f0x: z.clone(),
                f0y: rat_int(-2),
                m0: z.clone(),
                f1x: z.clone(),
                f1y: z.clone(),
                m1: z.clone(),
            },
        ],
        joints: vec![
            // J0: left horizontal bearing seat under B0 (x in [-3, -1], y = 0)
            JointSpec {
                blk_a: None,
                blk_b: 0,
                jx: rat_int(-2),
                jy: z.clone(),
                nx: z.clone(),
                ny: one.clone(),
                half_len: one.clone(),
                mu: mu.clone(),
            },
            // J1: inclined voussoir joint B0 -> B1
            JointSpec {
                blk_a: Some(0),
                blk_b: 1,
                jx: rat_int(-1),
                jy: rat(1, 2),
                nx: rat(12, 13),
                ny: rat(5, 13),
                half_len: rat(13, 24),
                mu: mu.clone(),
            },
            // J2: inclined voussoir joint B1 -> B2
            JointSpec {
                blk_a: Some(1),
                blk_b: 2,
                jx: rat_int(1),
                jy: rat(1, 2),
                nx: rat(12, 13),
                ny: rat(-5, 13),
                half_len: rat(13, 24),
                mu: mu.clone(),
            },
            // J3: right horizontal bearing seat under B2 (x in [1, 3], y = 0)
            JointSpec {
                blk_a: None,
                blk_b: 2,
                jx: rat_int(2),
                jy: z.clone(),
                nx: z.clone(),
                ny: one,
                half_len: Rat::one(),
                mu,
            },
        ],
    }
}

/// 5-Block Portal Arch-on-Piers (2 stone piers of width `3/2`, height `3` + 3-block flat arch lintel
/// under horizontal seismic body load `lam * W` on all 5 blocks).
pub fn portal_frame_5block(mu: Rat, label: &str) -> AssemblySpec {
    let z = Rat::zero();
    let one = Rat::one();
    AssemblySpec {
        name: format!("portal_5block_mu_{}", label),
        blocks: vec![
            BlockSpec { cx: rat(-9, 4), cy: rat(3, 2), f0x: z.clone(), f0y: rat(-9, 2), m0: z.clone(), f1x: rat(9, 2), f1y: z.clone(), m1: z.clone() },
            BlockSpec { cx: rat(-7, 4), cy: rat(7, 2), f0x: z.clone(), f0y: rat_int(-2), m0: z.clone(), f1x: rat_int(2), f1y: z.clone(), m1: z.clone() },
            BlockSpec { cx: z.clone(),  cy: rat(7, 2), f0x: z.clone(), f0y: rat_int(-2), m0: z.clone(), f1x: rat_int(2), f1y: z.clone(), m1: z.clone() },
            BlockSpec { cx: rat(7, 4),  cy: rat(7, 2), f0x: z.clone(), f0y: rat_int(-2), m0: z.clone(), f1x: rat_int(2), f1y: z.clone(), m1: z.clone() },
            BlockSpec { cx: rat(9, 4),  cy: rat(3, 2), f0x: z.clone(), f0y: rat(-9, 2), m0: z.clone(), f1x: rat(9, 2), f1y: z.clone(), m1: z.clone() },
        ],
        joints: vec![
            // J0: floor -> B0 ([-3, -3/2], y = 0)
            JointSpec { blk_a: None, blk_b: 0, jx: rat(-9, 4), jy: z.clone(), nx: z.clone(), ny: one.clone(), half_len: rat(3, 4), mu: mu.clone() },
            // J1: floor -> B4 ([3/2, 3], y = 0)
            JointSpec { blk_a: None, blk_b: 4, jx: rat(9, 4),  jy: z.clone(), nx: z.clone(), ny: one.clone(), half_len: rat(3, 4), mu: mu.clone() },
            // J2: B0 -> B1 (horizontal bed at y=3, x in [-3, -3/2])
            JointSpec { blk_a: Some(0), blk_b: 1, jx: rat(-9, 4), jy: rat_int(3), nx: z.clone(), ny: one.clone(), half_len: rat(3, 4), mu: mu.clone() },
            // J3: B4 -> B3 (horizontal bed at y=3, x in [3/2, 3])
            JointSpec { blk_a: Some(4), blk_b: 3, jx: rat(9, 4),  jy: rat_int(3), nx: z.clone(), ny: one.clone(), half_len: rat(3, 4), mu: mu.clone() },
            // J4: B1 -> B2 (inclined keystone joint at (-1, 7/2), normal (4/5, 3/5))
            JointSpec { blk_a: Some(1), blk_b: 2, jx: rat_int(-1), jy: rat(7, 2), nx: rat(4, 5), ny: rat(3, 5), half_len: rat(5, 8), mu: mu.clone() },
            // J5: B2 -> B3 (inclined keystone joint at (+1, 7/2), normal (4/5, -3/5))
            JointSpec { blk_a: Some(2), blk_b: 3, jx: rat_int(1),  jy: rat(7, 2), nx: rat(4, 5), ny: rat(-3, 5), half_len: rat(5, 8), mu },
        ],
    }
}

/// Semicircular masonry arch with `n_voussoirs` equal voussoirs, centerline radius `R = 1`,
/// radial thickness `t` (`t/R = 1/5` default), exact rational Pythagorean normals (`nx^2 + ny^2 = 1`
/// in `ℚ`!), horizontal seismic live load `lam * W` (+x)!
pub fn semicircular_arch(n_voussoirs: usize, thickness: Rat, mu: Rat, label: &str) -> AssemblySpec {
    let z = Rat::zero();
    let half_t = &thickness / rat_int(2);
    let dtheta = std::f64::consts::PI / (n_voussoirs as f64);

    // Voussoir k covers angle [pi - (k+1)*dtheta, pi - k*dtheta] from left springing (pi) to right (0)
    let mut blocks = Vec::with_capacity(n_voussoirs);
    let w_each = rat_int(1); // equal weight 1 per voussoir (proportional to arc length)
    for k in 0..n_voussoirs {
        let th_mid = std::f64::consts::PI - (k as f64 + 0.5) * dtheta;
        // Clean rational centroid coordinates
        let cx = rat((th_mid.cos() * 1000.0).round() as i64, 1000);
        let cy = rat((th_mid.sin() * 1000.0).round() as i64, 1000);
        blocks.push(BlockSpec {
            cx,
            cy,
            f0x: z.clone(),
            f0y: -&w_each,
            m0: z.clone(),
            f1x: w_each.clone(),
            f1y: z.clone(),
            m1: z.clone(),
        });
    }

    let mut joints = Vec::with_capacity(n_voussoirs + 1);
    for j in 0..=n_voussoirs {
        let th = std::f64::consts::PI - (j as f64) * dtheta;
        let jx = rat((th.cos() * 1000.0).round() as i64, 1000);
        let jy = rat((th.sin() * 1000.0).round() as i64, 1000);
        // Normal points along decreasing theta (from block j-1 into block j): (sin th, -cos th)
        // Wait: for j = 0 (left abutment at th = pi): (-1, 0), pointing INTO block 0 is (0, +1) = (sin pi, -cos pi)!
        // For j = n (right abutment at th = 0): (+1, 0), pointing FROM ground INTO block n-1 is (0, +1)!
        if j == 0 {
            joints.push(JointSpec {
                blk_a: None,
                blk_b: 0,
                jx: rat_int(-1),
                jy: z.clone(),
                nx: z.clone(),
                ny: Rat::one(),
                half_len: half_t.clone(),
                mu: mu.clone(),
            });
        } else if j == n_voussoirs {
            joints.push(JointSpec {
                blk_a: None,
                blk_b: n_voussoirs - 1,
                jx: rat_int(1),
                jy: z.clone(),
                nx: z.clone(),
                ny: Rat::one(),
                half_len: half_t.clone(),
                mu: mu.clone(),
            });
        } else {
            // Exact rational unit normal in direction (sin th, -cos th), angle = th - pi/2
            let (nx, ny) = rational_unit_normal(th - std::f64::consts::FRAC_PI_2, 100);
            joints.push(JointSpec {
                blk_a: Some(j - 1),
                blk_b: j,
                jx,
                jy,
                nx,
                ny,
                half_len: half_t.clone(),
                mu: mu.clone(),
            });
        }
    }

    AssemblySpec {
        name: format!("arch_{}v_mu_{}", n_voussoirs, label),
        blocks,
        joints,
    }
}

/// 2-Block Geotechnical Rock Slope Wedge Retained by a Slender Toe Block (active upper rock wedge
/// on 36.87° (3-4-5) inclined plane pushing a tall retaining block on a horizontal base; downward
/// live surcharge `lam` on upper wedge). Combines inclined Coulomb sliding with toe-block rocking,
/// producing strict non-associative weakening!
pub fn rock_slope_wedge(mu: Rat, label: &str) -> AssemblySpec {
    let z = Rat::zero();
    let one = Rat::one();
    // Exact 3-4-5 slope (tan alpha = 3/4, normal = (3/5, 4/5)):
    // Block 0 (active upper wedge): centroid (1, 3), W = 4, live downward surcharge f1 = (0, -1, 0)
    // Block 1 (retaining toe wall): [2, 3] × [0, 3], centroid (5/2, 3/2), W = 6, no live load
    // J0 (rock base -> B0): center (1, 9/4), normal (3/5, 4/5), halfLen = 5/4
    // J1 (flat base -> B1): center (5/2, 0), normal (0, 1),     halfLen = 1/2
    // J2 (B0 -> B1 vertical back face): center (2, 3/2), normal (1, 0), halfLen = 1
    AssemblySpec {
        name: format!("rock_wedge_mu_{}", label),
        blocks: vec![
            BlockSpec {
                cx: rat_int(1),
                cy: rat_int(3),
                f0x: z.clone(),
                f0y: rat_int(-4),
                m0: z.clone(),
                f1x: z.clone(),
                f1y: rat_int(-1),
                m1: z.clone(),
            },
            BlockSpec {
                cx: rat(5, 2),
                cy: rat(3, 2),
                f0x: z.clone(),
                f0y: rat_int(-6),
                m0: z.clone(),
                f1x: z.clone(),
                f1y: z.clone(),
                m1: z.clone(),
            },
        ],
        joints: vec![
            JointSpec {
                blk_a: None,
                blk_b: 0,
                jx: rat_int(1),
                jy: rat(9, 4),
                nx: rat(3, 5),
                ny: rat(4, 5),
                half_len: rat(5, 4),
                mu: mu.clone(),
            },
            JointSpec {
                blk_a: None,
                blk_b: 1,
                jx: rat(5, 2),
                jy: z.clone(),
                nx: z.clone(),
                ny: one.clone(),
                half_len: rat(1, 2),
                mu: mu.clone(),
            },
            JointSpec {
                blk_a: Some(0),
                blk_b: 1,
                jx: rat_int(2),
                jy: rat(3, 2),
                nx: one,
                ny: z,
                half_len: Rat::one(),
                mu,
            },
        ],
    }
}
