use crate::conic::*;
use crate::exact::*;
use num_traits::Zero;

/// 2D fixed-base portal frame (Horne-style):
/// Nodes: 0=(0,0) fixed, 1=(0,H) free, 2=(L/2,H) free, 3=(L,H) free, 4=(L,0) fixed.
/// Segments: 0: 0->1 (left col), 1: 1->2 (left half-beam), 2: 2->3 (right half-beam), 3: 3->4 (right col).
/// Loads (scaled by λ): horizontal P_h at node 1 (+x), midspan gravity P_v at node 2 (-y),
/// and column-top axial gravity P_c at nodes 1 and 3 (-y).
pub fn portal_2d_collapse(
    h: i64,
    l: i64,
    p_h: i64,
    p_v: i64,
    p_c: i64,
    mp: Q,
    np: Option<Q>,
    label: &str,
) -> ConicProblem {
    let mut prob = ConicProblem::new(label);
    let lam = prob.add_var();
    prob.obj.push((lam, qi(1)));

    let nodes: [(i64, i64); 5] = [(0, 0), (0, h), (l / 2, h), (l, h), (l, 0)];
    let segs: [(usize, usize); 4] = [(0, 1), (1, 2), (2, 3), (3, 4)];

    // Per segment: (Fx, Fy, Ma, Mb) exerted by start/end nodes on segment.
    let mut fx = Vec::new();
    let mut fy = Vec::new();
    let mut ma = Vec::new();
    let mut mb = Vec::new();
    for _ in 0..4 {
        fx.push(prob.add_var());
        fy.push(prob.add_var());
        ma.push(prob.add_var());
        mb.push(prob.add_var());
    }

    // Segment moment equilibrium: Ma + Mb - dx*Fy + dy*Fx = 0.
    for (e, &(a, b)) in segs.iter().enumerate() {
        let dx = nodes[b].0 - nodes[a].0;
        let dy = nodes[b].1 - nodes[a].1;
        let mut terms = vec![(ma[e], qi(1)), (mb[e], qi(1))];
        if dx != 0 {
            terms.push((fy[e], qi(-dx)));
        }
        if dy != 0 {
            terms.push((fx[e], qi(dy)));
        }
        prob.add_eq(terms, Q::zero());
    }

    // Free nodes 1, 2, 3 equilibrium: sum(node->seg) = λ * P_ext.
    let ext: [(usize, i64, i64); 3] = [
        (1, p_h, -p_c),
        (2, 0, -p_v),
        (3, 0, -p_c),
    ];
    for &(node, px, py) in &ext {
        let mut tx = Vec::new();
        let mut ty = Vec::new();
        let mut tm = Vec::new();
        for (e, &(a, b)) in segs.iter().enumerate() {
            if a == node {
                tx.push((fx[e], qi(1)));
                ty.push((fy[e], qi(1)));
                tm.push((ma[e], qi(1)));
            }
            if b == node {
                tx.push((fx[e], qi(-1)));
                ty.push((fy[e], qi(-1)));
                tm.push((mb[e], qi(1)));
            }
        }
        if px != 0 {
            tx.push((lam, qi(-px)));
        }
        if py != 0 {
            ty.push((lam, qi(-py)));
        }
        prob.add_eq(tx, Q::zero());
        prob.add_eq(ty, Q::zero());
        prob.add_eq(tm, Q::zero());
    }

    // Yield at both ends of all 4 segments.
    // Axial force: vertical segments (0, 3) have |N| = |Fy|; horizontal segments (1, 2) have |N| = |Fx|.
    for e in 0..4 {
        let n_var = if e == 0 || e == 3 { fy[e] } else { fx[e] };
        for &m_var in &[ma[e], mb[e]] {
            if let Some(ref np_val) = np {
                prob.add_parabolic_nm(&[(m_var, qi(1))], &mp, &[(n_var, qi(1))], np_val);
            } else {
                prob.add_abs_le(vec![(m_var, qi(1))], Q::zero(), vec![], mp.clone(), mp.clone());
            }
        }
    }

    prob
}

/// 3D fixed-base space portal (4 columns + 4 perimeter beams) under vertical gravity
/// and biaxial horizontal sway: compares bending-only `(My/Mpy)^2 + (Mz/Mpz)^2 ≤ 1`
/// against coupled 3D `(N/Np)^2 + (My/Mpy)^2 + (Mz/Mpz)^2 ≤ 1`.
pub fn space_portal_3d_collapse(
    h: i64,
    lx: i64,
    ly: i64,
    p_x: i64,
    p_y: i64,
    p_z_col: i64,
    mp_y: Q,
    mp_z: Q,
    np: Option<Q>,
    label: &str,
) -> ConicProblem {
    let mut prob = ConicProblem::new(label);
    let lam = prob.add_var();
    prob.obj.push((lam, qi(1)));

    // 4 fixed base nodes (0..4) at z=0, 4 free roof nodes (4..8) at z=h.
    let coords: [(i64, i64, i64); 8] = [
        (0, 0, 0),
        (lx, 0, 0),
        (lx, ly, 0),
        (0, ly, 0),
        (0, 0, h),
        (lx, 0, h),
        (lx, ly, h),
        (0, ly, h),
    ];
    // 4 columns (0..4) + 4 beams (4..8).
    let segs: [(usize, usize); 8] = [
        (0, 4),
        (1, 5),
        (2, 6),
        (3, 7),
        (4, 5),
        (5, 6),
        (6, 7),
        (7, 4),
    ];

    // Per segment: (Fx, Fy, Fz) at A, (MxA, MyA, MzA) at A, (MxB, MyB, MzB) at B.
    let mut f = Vec::new();
    let mut ma = Vec::new();
    let mut mb = Vec::new();
    for _ in 0..8 {
        f.push([prob.add_var(), prob.add_var(), prob.add_var()]);
        ma.push([prob.add_var(), prob.add_var(), prob.add_var()]);
        mb.push([prob.add_var(), prob.add_var(), prob.add_var()]);
    }

    // Segment moment equilibrium about A: Ma + Mb + Δ × (-F) = 0, i.e. Ma + Mb - Δ × F = 0.
    for (e, &(a, b)) in segs.iter().enumerate() {
        let dx = coords[b].0 - coords[a].0;
        let dy = coords[b].1 - coords[a].1;
        let dz = coords[b].2 - coords[a].2;
        // (Δ × F)_x = dy*Fz - dz*Fy
        let mut tx = vec![(ma[e][0], qi(1)), (mb[e][0], qi(1))];
        if dy != 0 {
            tx.push((f[e][2], qi(-dy)));
        }
        if dz != 0 {
            tx.push((f[e][1], qi(dz)));
        }
        prob.add_eq(tx, Q::zero());
        // (Δ × F)_y = dz*Fx - dx*Fz
        let mut ty = vec![(ma[e][1], qi(1)), (mb[e][1], qi(1))];
        if dz != 0 {
            ty.push((f[e][0], qi(-dz)));
        }
        if dx != 0 {
            ty.push((f[e][2], qi(dx)));
        }
        prob.add_eq(ty, Q::zero());
        // (Δ × F)_z = dx*Fy - dy*Fx
        let mut tz = vec![(ma[e][2], qi(1)), (mb[e][2], qi(1))];
        if dx != 0 {
            tz.push((f[e][1], qi(-dx)));
        }
        if dy != 0 {
            tz.push((f[e][0], qi(dy)));
        }
        prob.add_eq(tz, Q::zero());
    }

    // Free roof nodes 4..8 equilibrium: 6 equations per node.
    for node in 4..8 {
        for axis in 0..3 {
            let mut tf = Vec::new();
            let mut tm = Vec::new();
            for (e, &(a, b)) in segs.iter().enumerate() {
                if a == node {
                    tf.push((f[e][axis], qi(1)));
                    tm.push((ma[e][axis], qi(1)));
                }
                if b == node {
                    tf.push((f[e][axis], qi(-1)));
                    tm.push((mb[e][axis], qi(1)));
                }
            }
            let p_load = match axis {
                0 => p_x,
                1 => p_y,
                _ => -p_z_col,
            };
            if p_load != 0 {
                tf.push((lam, qi(-p_load)));
            }
            prob.add_eq(tf, Q::zero());
            prob.add_eq(tm, Q::zero());
        }
    }

    // Yield at both ends of all 8 members.
    // Axis-aligned members:
    // * columns (0..4, along Z): axial = Fz, bending = (Mx, My)
    // * X-beams (4, 6, along X): axial = Fx, bending = (My, Mz)
    // * Y-beams (5, 7, along Y): axial = Fy, bending = (Mx, Mz)
    let inv_mpy = mp_y.recip();
    let inv_mpz = mp_z.recip();
    for e in 0..8 {
        let (ax_i, b1_i, b2_i) = if e < 4 {
            (2, 0, 1)
        } else if e == 4 || e == 6 {
            (0, 1, 2)
        } else {
            (1, 0, 2)
        };
        for m_end in [ma[e], mb[e]] {
            let mut body = vec![
                Aff {
                    terms: vec![(m_end[b1_i], inv_mpy.clone())],
                    constant: Q::zero(),
                },
                Aff {
                    terms: vec![(m_end[b2_i], inv_mpz.clone())],
                    constant: Q::zero(),
                },
            ];
            if let Some(ref np_val) = np {
                body.push(Aff {
                    terms: vec![(f[e][ax_i], np_val.recip())],
                    constant: Q::zero(),
                });
            }
            prob.add_soc(vec![], qi(1), qi(1), body);
        }
    }

    prob
}

/// Exact elastic end moments & axial forces of the 2D fixed-base portal (H=4, L=6, uniform EI,
/// axially inextensible Euler-Bernoulli stiffness solved in exact rationals) for:
/// * unit midspan vertical load V = 1 (-y at node 2),
/// * unit horizontal sway load H = 1 (+x at node 1),
/// * unit symmetric column gravity Pc = 1 (-y at nodes 1 and 3).
struct PortalElastic {
    // [seg][0=Ma, 1=Mb, 2=N]
    v_unit: [[Q; 3]; 4],
    h_unit: [[Q; 3]; 4],
    c_unit: [[Q; 3]; 4],
}

fn portal_2d_exact_elastic(h: i64, l: i64) -> PortalElastic {
    // Exact slope-deflection for symmetric fixed-base portal of height H, span L, uniform EI=1.
    // Free DOFs: q = [Δ_sway, θ_1, θ_3].
    // Column stiffness (length H): k_c = 1/H.
    //   M_01 = 6/H^2 Δ + 2/H θ1,  M_10 = 6/H^2 Δ + 4/H θ1  (Wait: CCW positive at ends:
    //   for rightward sway Δ of top node 1 relative to fixed base 0, chord rotates CW (-Δ/H),
    //   so end moments on column are +6EI/H^2 Δ + 4EI/H θ1 at top, +6EI/H^2 Δ + 2EI/H θ1 at base!)
    //   Horizontal shear at top exerted by node 1 on column = (M_01 + M_10)/H = 12/H^3 Δ + 6/H^2 θ1.
    // Beam (length L):
    //   M_13 = 4/L θ1 + 2/L θ3 + M_FEF_1,  M_31 = 2/L θ1 + 4/L θ3 + M_FEF_3.
    //   For midspan downward load V=1: M_FEF_1 = +L/8 (CCW by node 1 on beam), M_FEF_3 = -L/8.
    let hq = qi(h);
    let lq = qi(l);
    let h2 = &hq * &hq;
    let h3 = &h2 * &hq;

    // 3x3 exact stiffness matrix K [Δ, θ1, θ3]
    let k00 = qi(24) / &h3;
    let k01 = qi(6) / &h2;
    let k02 = qi(6) / &h2;
    let k11 = qi(4) / &hq + qi(4) / &lq;
    let k12 = qi(2) / &lq;

    let solve3 = |rhs: [Q; 3]| -> [Q; 3] {
        let rows = vec![
            (vec![(0, k00.clone()), (1, k01.clone()), (2, k02.clone())], rhs[0].clone()),
            (vec![(0, k01.clone()), (1, k11.clone()), (2, k12.clone())], rhs[1].clone()),
            (vec![(0, k02.clone()), (1, k12.clone()), (2, k11.clone())], rhs[2].clone()),
        ];
        let x = project_exact_eq(3, &rows, &[0.0, 0.0, 0.0], &[0, 0, 0], 1).unwrap();
        [x[0].clone(), x[1].clone(), x[2].clone()]
    };

    // Case 1: unit horizontal sway H_lat = +1 at node 1.
    // Nodal eq: K q = [1, 0, 0] (with M_10 = 6/H^2 Δ + 4/H θ1; let's check sign:
    // if Δ > 0 rightward, node 1 pushes column rightward -> +12/H^3 Δ + 6/H^2 θ1 = 1!
    // Wait: if θ1 > 0 CCW, top of column bends left at mid-height? Check:
    // Beam-column formula for element 0->1 along +y (local x = +y, local y = -x):
    // local v1 = -Δ_x. So v' = -Δ/H. Slope-deflection: M_0 = 2/H (θ1 - 3 v1/H) = 2/H θ1 + 6/H^2 Δ!
    // M_1 = 2/H (2 θ1 - 3 v1/H) = 4/H θ1 + 6/H^2 Δ!
    // And segment moment eq: M_0 + M_1 + H Fx = 0 => Fx (node 0 on col) = -(M_0+M_1)/H,
    // so node 1 on col has -Fx = +(M_0+M_1)/H = +12/H^3 Δ + 6/H^2 θ1! Exact!)
    let q_h = solve3([qi(1), Q::zero(), Q::zero()]);
    let m01_h = qi(6) / &h2 * &q_h[0] + qi(2) / &hq * &q_h[1];
    let m10_h = qi(6) / &h2 * &q_h[0] + qi(4) / &hq * &q_h[1];
    let m34_h = qi(6) / &h2 * &q_h[0] + qi(4) / &hq * &q_h[2];
    let m43_h = qi(6) / &h2 * &q_h[0] + qi(2) / &hq * &q_h[2];
    let m13_h = -&m10_h;
    let m31_h = -&m34_h;
    let m_mid_l_h = -(&m13_h - &m31_h) / qi(2); // linear moment at midspan (node 2 on seg 1):
    // Check: for seg 1 (1->2, dx=L/2): M_1 + M_2a - (L/2) Fy = 0, and Fy = (M_13 + M_31)/L,
    // so M_2a = (L/2)(M_13 + M_31)/L - M_13 = (M_31 - M_13)/2!
    let fy_beam_h = (&m13_h + &m31_h) / &lq; // vertical force node 1 exerts on beam
    let fx_col0_h = -(&m01_h + &m10_h) / &hq; // node 0 on col 0
    // Nodal eq at node 1: Fx_beam1 - Fx_col0 = 1 => Fx_beam1 = 1 + Fx_col0.
    let fx_beam_h = qi(1) + &fx_col0_h;
    let h_unit = [
        [m01_h.clone(), m10_h.clone(), -&fy_beam_h], // col 0: Fy_col0 = -Fy_beam (node 1: Fy_beam - Fy_col0 = 0 => Fy_col0 = Fy_beam)
        [m13_h.clone(), m_mid_l_h.clone(), fx_beam_h.clone()],
        [-m_mid_l_h.clone(), m31_h.clone(), fx_beam_h],
        [m34_h.clone(), m43_h.clone(), fy_beam_h], // col 3: Fy_col3 = -Fy_beam (node 3: Fy_col3 - Fy_beam = 0 => Fy_col3 = Fy_beam)
    ];

    // Case 2: unit midspan downward vertical load V = 1 at node 2 (symmetric: Δ = 0, θ3 = -θ1).
    // FEF on beam 1->3: M_FEF_1 = +L/8, M_FEF_3 = -L/8 (moments node exerts on beam).
    // Nodal equilibrium at node 1: M_10 + M_13 = 0 => (4/H + 4/L) θ1 + 2/L θ3 + L/8 = 0 => rhs = [0, -L/8, +L/8].
    let q_v = solve3([Q::zero(), -&lq / qi(8), &lq / qi(8)]);
    let m01_v = qi(2) / &hq * &q_v[1];
    let m10_v = qi(4) / &hq * &q_v[1];
    let m13_v = -&m10_v;
    let m34_v = qi(4) / &hq * &q_v[2];
    let m43_v = qi(2) / &hq * &q_v[2];
    let m31_v = -&m34_v;
    // Left half-beam 1->2: Fy = +1/2 (node 1 pushes up on left half-beam to balance -1 at midspan).
    // Segment eq: M_13 + M_2a - (L/2)(1/2) = 0 => M_2a = L/4 - M_13.
    let m2a_v = &lq / qi(4) - &m13_v;
    let fx_col0_v = -(&m01_v + &m10_v) / &hq; // thrust
    let v_unit = [
        [m01_v, m10_v, qf(1, 2)],
        [m13_v, m2a_v.clone(), fx_col0_v.clone()],
        [-m2a_v, m31_v, fx_col0_v],
        [m34_v, m43_v, qf(-1, 2)],
    ];

    // Case 3: unit symmetric column-top downward gravity Pc = 1 at nodes 1 and 3:
    // Pure axial compression in both columns (no bending!).
    // Segment 0 (0->1): node 1 pushes down on col 0 => -Fy = -1 => Fy = +1.
    // Segment 3 (3->4): node 3 pushes down on col 3 => Fy = -1.
    let c_unit = [
        [Q::zero(), Q::zero(), qi(1)],
        [Q::zero(), Q::zero(), Q::zero()],
        [Q::zero(), Q::zero(), Q::zero()],
        [Q::zero(), Q::zero(), qi(-1)],
    ];

    PortalElastic {
        v_unit,
        h_unit,
        c_unit,
    }
}

/// Melan–Koiter cyclic shakedown of the 2D fixed-base portal frame under variable repeated loads:
/// * midspan gravity `V ∈ [0, λ·p_v]`,
/// * reversing sway `H_lat ∈ [-λ·p_h, +λ·p_h]`,
/// * steady/pulsating column gravity `Pc ∈ [0, λ·p_c]`.
/// Self-equilibrated residual stress field `ρ` satisfies exact homogeneous equilibrium `B* ρ = 0`
/// and every vertex of the load domain satisfies the yield cone (bending-only or coupled `N-M`).
pub fn portal_2d_shakedown(
    h: i64,
    l: i64,
    p_h: i64,
    p_v: i64,
    p_c: i64,
    mp: Q,
    np: Option<Q>,
    label: &str,
) -> ConicProblem {
    let el = portal_2d_exact_elastic(h, l);
    let mut prob = ConicProblem::new(label);
    let lam = prob.add_var();
    prob.obj.push((lam, qi(1)));

    // Self-equilibrated residual member forces ρ: same 16 variables as portal_2d_collapse with λ = 0.
    let nodes: [(i64, i64); 5] = [(0, 0), (0, h), (l / 2, h), (l, h), (l, 0)];
    let segs: [(usize, usize); 4] = [(0, 1), (1, 2), (2, 3), (3, 4)];
    let mut fx = Vec::new();
    let mut fy = Vec::new();
    let mut ma = Vec::new();
    let mut mb = Vec::new();
    for _ in 0..4 {
        fx.push(prob.add_var());
        fy.push(prob.add_var());
        ma.push(prob.add_var());
        mb.push(prob.add_var());
    }
    for (e, &(a, b)) in segs.iter().enumerate() {
        let dx = nodes[b].0 - nodes[a].0;
        let dy = nodes[b].1 - nodes[a].1;
        let mut terms = vec![(ma[e], qi(1)), (mb[e], qi(1))];
        if dx != 0 {
            terms.push((fy[e], qi(-dx)));
        }
        if dy != 0 {
            terms.push((fx[e], qi(dy)));
        }
        prob.add_eq(terms, Q::zero());
    }
    for node in [1usize, 2, 3] {
        let mut tx = Vec::new();
        let mut ty = Vec::new();
        let mut tm = Vec::new();
        for (e, &(a, b)) in segs.iter().enumerate() {
            if a == node {
                tx.push((fx[e], qi(1)));
                ty.push((fy[e], qi(1)));
                tm.push((ma[e], qi(1)));
            }
            if b == node {
                tx.push((fx[e], qi(-1)));
                ty.push((fy[e], qi(-1)));
                tm.push((mb[e], qi(1)));
            }
        }
        prob.add_eq(tx, Q::zero());
        prob.add_eq(ty, Q::zero());
        prob.add_eq(tm, Q::zero());
    }

    // Load domain vertices: (sv, sh, sc) ∈ {0,1} × {-1,+1} × {0,1} (or sc=sv if gravity moves together).
    let vertices: Vec<(i64, i64, i64)> = if p_c == 0 {
        vec![(0, 1, 0), (0, -1, 0), (1, 1, 0), (1, -1, 0)]
    } else {
        vec![
            (0, 1, 0),
            (0, -1, 0),
            (1, 1, 1),
            (1, -1, 1),
        ]
    };

    for &(sv, sh, sc) in &vertices {
        for e in 0..4 {
            let n_var = if e == 0 || e == 3 { fy[e] } else { fx[e] };
            let n_el = qi(sv * p_v) * &el.v_unit[e][2]
                + qi(sh * p_h) * &el.h_unit[e][2]
                + qi(sc * p_c) * &el.c_unit[e][2];
            for (end_idx, &m_var) in [ma[e], mb[e]].iter().enumerate() {
                let m_el = qi(sv * p_v) * &el.v_unit[e][end_idx]
                    + qi(sh * p_h) * &el.h_unit[e][end_idx]
                    + qi(sc * p_c) * &el.c_unit[e][end_idx];
                let mut m_terms = vec![(m_var, qi(1))];
                if !m_el.is_zero() {
                    m_terms.push((lam, m_el));
                }
                if let Some(ref np_val) = np {
                    let mut n_terms = vec![(n_var, qi(1))];
                    if !n_el.is_zero() {
                        n_terms.push((lam, n_el.clone()));
                    }
                    prob.add_parabolic_nm(&m_terms, &mp, &n_terms, np_val);
                } else {
                    prob.add_abs_le(m_terms, Q::zero(), vec![], mp.clone(), mp.clone());
                }
            }
        }
    }

    prob
}

/// 2D Reinforced Concrete Deep Beam (half-span `[0, 2] × [0, 2]` by symmetry, total span `L = 4`,
/// height `H = 2`): exact piecewise-constant equilibrated continuum stress field on a cross-diagonal
/// triangular mesh (`4 × 4` cells × `4` triangles = `64` triangles), with exact Nielsen 2D concrete
/// Lorentz cones (no tension `σ_1 ≤ 0`, compression cap `σ_2 ≥ -fc` for `fc ∈ [fc_lo, fc_hi]`)
/// and orthogonal tension-only smeared steel reinforcement `0 ≤ σ_sx ≤ t_x`, `0 ≤ σ_sy ≤ t_y`.
///
/// Objective: minimize total reinforcement force-volume `∫ (t_x + t_y) dA` under factored top bearing
/// pressure `p_load` on `x ∈ [0, 0.5], y = 2`, supported on `x ∈ [1.5, 2.0], y = 0`.
pub fn rc_deep_beam_min_rebar(
    nx: usize,
    ny: usize,
    p_load: Q,
    fc_lo: Q,
    fc_hi: Q,
    label: &str,
) -> (ConicProblem, Vec<usize>, Vec<usize>) {
    let mut prob = ConicProblem::new(label);
    // Domain [0, nx/2] x [0, ny/2] divided into nx x ny equal squares of side d = 1/2 m.
    // Every cell is square, so all internal diagonals have exact integer normals (±1, ±1).
    let n_cells = nx * ny;
    let n_tri = 4 * n_cells;
    let cell_area = qf(1, 4);
    let tri_area = &cell_area / qi(4);

    // Per triangle: concrete stress (sc_xx, sc_yy, sc_xy) and steel tension (tx, ty) >= 0.
    // Total stress in triangle: sxx = sc_xx + tx, syy = sc_yy + ty, sxy = sc_xy.
    // (Setting σ_sx = t_x, σ_sy = t_y directly is exact for minimum-steel optimization because
    // at any feasible point with 0 ≤ σ_sx ≤ t_x, shrinking t_x to σ_sx improves the objective!)
    let mut sc_xx = Vec::with_capacity(n_tri);
    let mut sc_yy = Vec::with_capacity(n_tri);
    let mut sc_xy = Vec::with_capacity(n_tri);
    let mut tx = Vec::with_capacity(n_tri);
    let mut ty = Vec::with_capacity(n_tri);

    for _ in 0..n_tri {
        let a = prob.add_var();
        let b = prob.add_var();
        let c = prob.add_var();
        let rx = prob.add_var();
        let ry = prob.add_var();
        sc_xx.push(a);
        sc_yy.push(b);
        sc_xy.push(c);
        tx.push(rx);
        ty.push(ry);

        // Maximize -∑ A_tri * (tx + ty) = minimize steel force-volume.
        prob.obj.push((rx, -&tri_area));
        prob.obj.push((ry, -&tri_area));

        // Steel tension-only: tx ≥ 0, ty ≥ 0.
        prob.add_nonneg(vec![(rx, qi(1))], Q::zero(), Q::zero());
        prob.add_nonneg(vec![(ry, qi(1))], Q::zero(), Q::zero());

        // Exact 2D Nielsen concrete Lorentz cones (no tension + compression cap).
        prob.add_nielsen_concrete_2d(a, b, c, fc_lo.clone(), fc_hi.clone());
    }

    // Triangle numbering inside cell (ix, iy):
    //   0 = bottom (south edge), 1 = right (east edge), 2 = top (north edge), 3 = left (west edge).
    // Diagonal edges inside cell (ix, iy) meet at cell center:
    //   * between 0 (bottom) and 1 (right): diagonal from center to SE -> normal (+1, +1)
    //   * between 1 (right) and 2 (top):    diagonal from center to NE -> normal (-1, +1)
    //   * between 2 (top) and 3 (left):     diagonal from center to NW -> normal (+1, +1)
    //   * between 3 (left) and 0 (bottom):  diagonal from center to SW -> normal (-1, +1)
    let tid = |ix: usize, iy: usize, sub: usize| -> usize { 4 * (iy * nx + ix) + sub };

    // Helper: add traction continuity σ^A · n = σ^B · n for exact integer normal (nx_i, ny_i).
    let add_edge_cont = |prob: &mut ConicProblem, t1: usize, t2: usize, enx: i64, eny: i64| {
        // x-component: (sc_xx + tx)*enx + sc_xy*eny equal on t1 and t2
        let mut rx = Vec::new();
        if enx != 0 {
            rx.push((sc_xx[t1], qi(enx)));
            rx.push((tx[t1], qi(enx)));
            rx.push((sc_xx[t2], qi(-enx)));
            rx.push((tx[t2], qi(-enx)));
        }
        if eny != 0 {
            rx.push((sc_xy[t1], qi(eny)));
            rx.push((sc_xy[t2], qi(-eny)));
        }
        prob.add_eq(rx, Q::zero());

        // y-component: sc_xy*enx + (sc_yy + ty)*eny equal on t1 and t2
        let mut ry = Vec::new();
        if enx != 0 {
            ry.push((sc_xy[t1], qi(enx)));
            ry.push((sc_xy[t2], qi(-enx)));
        }
        if eny != 0 {
            ry.push((sc_yy[t1], qi(eny)));
            ry.push((ty[t1], qi(eny)));
            ry.push((sc_yy[t2], qi(-eny)));
            ry.push((ty[t2], qi(-eny)));
        }
        prob.add_eq(ry, Q::zero());
    };

    for iy in 0..ny {
        for ix in 0..nx {
            let t0 = tid(ix, iy, 0);
            let t1 = tid(ix, iy, 1);
            let t2 = tid(ix, iy, 2);
            let t3 = tid(ix, iy, 3);
            // 4 internal diagonals of cell (ix, iy)
            add_edge_cont(&mut prob, t0, t1, 1, 1);
            add_edge_cont(&mut prob, t1, t2, -1, 1);
            add_edge_cont(&mut prob, t2, t3, 1, 1);
            add_edge_cont(&mut prob, t3, t0, -1, 1);

            // Vertical cell interface (east edge of (ix, iy) <-> west edge of (ix+1, iy)): n = (1, 0)
            if ix + 1 < nx {
                add_edge_cont(&mut prob, t1, tid(ix + 1, iy, 3), 1, 0);
            }
            // Horizontal cell interface (north edge of (ix, iy) <-> south edge of (ix, iy+1)): n = (0, 1)
            if iy + 1 < ny {
                add_edge_cont(&mut prob, t2, tid(ix, iy + 1, 0), 0, 1);
            }
        }
    }

    // Boundary conditions on [0, 2] x [0, 2]:
    // * Left edge (x = 0, symmetry plane): τ_xy = 0 (σ_xx free!).
    for iy in 0..ny {
        let tw = tid(0, iy, 3);
        prob.add_eq(vec![(sc_xy[tw], qi(1))], Q::zero());
    }
    // * Right edge (x = 2, free vertical face): σ_xx = 0, τ_xy = 0.
    for iy in 0..ny {
        let te = tid(nx - 1, iy, 1);
        prob.add_eq(vec![(sc_xx[te], qi(1)), (tx[te], qi(1))], Q::zero());
        prob.add_eq(vec![(sc_xy[te], qi(1))], Q::zero());
    }
    // * Top edge (y = 2): bearing plate on first column ix == 0 (x ∈ [0, 0.5] when nx=4):
    //   σ_yy = -p_load, τ_xy = 0; remaining top edge traction-free (σ_yy = 0, τ_xy = 0).
    for ix in 0..nx {
        let tn = tid(ix, ny - 1, 2);
        let syy_bc = if ix == 0 { -&p_load } else { Q::zero() };
        prob.add_eq(vec![(sc_yy[tn], qi(1)), (ty[tn], qi(1))], syy_bc);
        prob.add_eq(vec![(sc_xy[tn], qi(1))], Q::zero());
    }
    // * Bottom edge (y = 0): support bearing plate on last column ix == nx - 1 (x ∈ [1.5, 2.0] when nx=4):
    //   σ_yy ≤ 0 (compression bearing reaction only, vertical stress free to carry support load), τ_xy = 0;
    //   remaining bottom soffit traction-free (σ_yy = 0, τ_xy = 0).
    for ix in 0..nx {
        let ts = tid(ix, 0, 0);
        prob.add_eq(vec![(sc_xy[ts], qi(1))], Q::zero());
        if ix == nx - 1 {
            // Upward compression support only: -(sc_yy + ty) >= 0.
            prob.add_nonneg(vec![(sc_yy[ts], qi(-1)), (ty[ts], qi(-1))], Q::zero(), Q::zero());
        } else {
            prob.add_eq(vec![(sc_yy[ts], qi(1)), (ty[ts], qi(1))], Q::zero());
        }
    }

    (prob, tx, ty)
}

/// Unreinforced semicircular masonry arch (radius R = 5, thickness h = 1, N = 12 voussoirs)
/// under self-weight `w_block` per voussoir plus concentrated quarter-span vertical load `λ * p_live`.
/// Uses exact rational joint coordinates/normals so equilibrium is exact in ℚ, and tests:
/// * Heyman no-tension (`Nu = None`),
/// * Finite crushing strength (`Nu = Some(...)`, exact parabolic rotated Lorentz cone),
/// * Finite Coulomb friction `|V| ≤ μ N`.
pub fn masonry_arch_collapse(
    n_blocks: usize,
    r_arch: f64,
    h_thick: Q,
    w_block: Q,
    p_live: Q,
    live_block: usize,
    nu_lo: Option<Q>,
    mu: Q,
    label: &str,
) -> ConicProblem {
    let mut prob = ConicProblem::new(label);
    let lam = prob.add_var();
    prob.obj.push((lam, qi(1)));

    // Joint angles θ_k = k * π / N from right springing (0) to left springing (π).
    // Exact rationalized joint centers (x_k, y_k) and unit-ish tangents/normals (exact rationals).
    let scale = 10_000i64;
    let mut xj = Vec::with_capacity(n_blocks + 1);
    let mut yj = Vec::with_capacity(n_blocks + 1);
    let mut tx_j = Vec::with_capacity(n_blocks + 1); // tangent (normal to radial joint!)
    let mut ty_j = Vec::with_capacity(n_blocks + 1);
    let mut rx_j = Vec::with_capacity(n_blocks + 1); // outward radial (along joint, shear direction!)
    let mut ry_j = Vec::with_capacity(n_blocks + 1);

    for k in 0..=n_blocks {
        let th = (k as f64) * std::f64::consts::PI / (n_blocks as f64);
        let c = th.cos();
        let s = th.sin();
        xj.push(q_from_f64_rounded(r_arch * c, scale));
        yj.push(q_from_f64_rounded(r_arch * s, scale));
        // Tangent along increasing θ: (-sin θ, cos θ). Normal compressive force N_k acts along tangent!
        tx_j.push(q_from_f64_rounded(-s, scale));
        ty_j.push(q_from_f64_rounded(c, scale));
        // Radial outward: (cos θ, sin θ). Shear V_k acts along radial!
        rx_j.push(q_from_f64_rounded(c, scale));
        ry_j.push(q_from_f64_rounded(s, scale));
    }

    // Per joint k = 0..=N: (N_k compression positive, V_k radial shear, M_k moment)
    // exerted BY block k-1 (or right springing for k=0) ON block k (or left springing for k=N).
    let mut nv_j = Vec::with_capacity(n_blocks + 1);
    let mut vv_j = Vec::with_capacity(n_blocks + 1);
    let mut mv_j = Vec::with_capacity(n_blocks + 1);
    for _ in 0..=n_blocks {
        nv_j.push(prob.add_var());
        vv_j.push(prob.add_var());
        mv_j.push(prob.add_var());
    }

    // Equilibrium of each voussoir k = 0..N-1 (between joint k and joint k+1).
    for k in 0..n_blocks {
        let th_mid = ((k as f64) + 0.5) * std::f64::consts::PI / (n_blocks as f64);
        let xc = q_from_f64_rounded(r_arch * th_mid.cos(), scale);
        let yc = q_from_f64_rounded(r_arch * th_mid.sin(), scale);

        // Force at joint k ON block k: F_k = N_k * t_k + V_k * r_k
        // Force at joint k+1 ON block k: -F_{k+1} = -N_{k+1} * t_{k+1} - V_{k+1} * r_{k+1}
        // External vertical downward weight W_k (plus λ P_live if k == live_block) at (xc, yc).
        // Σ Fx = 0:
        prob.add_eq(
            vec![
                (nv_j[k], tx_j[k].clone()),
                (vv_j[k], rx_j[k].clone()),
                (nv_j[k + 1], -&tx_j[k + 1]),
                (vv_j[k + 1], -&rx_j[k + 1]),
            ],
            Q::zero(),
        );
        // Σ Fy = 0: Fy_k - Fy_{k+1} - W_k - λ P_live = 0 => Fy_k - Fy_{k+1} - λ P_live = W_k
        let mut eq_y = vec![
            (nv_j[k], ty_j[k].clone()),
            (vv_j[k], ry_j[k].clone()),
            (nv_j[k + 1], -&ty_j[k + 1]),
            (vv_j[k + 1], -&ry_j[k + 1]),
        ];
        if k == live_block {
            eq_y.push((lam, -&p_live));
        }
        prob.add_eq(eq_y, w_block.clone());

        // Σ M about block centroid (xc, yc) = 0:
        // M_k - M_{k+1} + (r_k - r_c) × F_k - (r_{k+1} - r_c) × F_{k+1} = 0
        // (external weight & live load act through centroid so zero arm about (xc, yc)!)
        let dx0 = &xj[k] - &xc;
        let dy0 = &yj[k] - &yc;
        let dx1 = &xj[k + 1] - &xc;
        let dy1 = &yj[k + 1] - &yc;
        let cross_n0 = &dx0 * &ty_j[k] - &dy0 * &tx_j[k];
        let cross_v0 = &dx0 * &ry_j[k] - &dy0 * &rx_j[k];
        let cross_n1 = &dx1 * &ty_j[k + 1] - &dy1 * &tx_j[k + 1];
        let cross_v1 = &dx1 * &ry_j[k + 1] - &dy1 * &rx_j[k + 1];

        prob.add_eq(
            vec![
                (mv_j[k], qi(1)),
                (mv_j[k + 1], qi(-1)),
                (nv_j[k], cross_n0),
                (vv_j[k], cross_v0),
                (nv_j[k + 1], -cross_n1),
                (vv_j[k + 1], -cross_v1),
            ],
            Q::zero(),
        );
    }

    // Joint yield cones at all N+1 joints.
    for k in 0..=n_blocks {
        prob.add_masonry_joint(nv_j[k], mv_j[k], vv_j[k], &h_thick, nu_lo.as_ref(), &mu);
    }

    prob
}

/// Multi-story 3D frame building (`bx × by` bays, `stories` floors):
/// compares bending-only biaxial ellipses against coupled 3D `(N/Np)^2 + (My/Mpy)^2 + (Mz/Mpz)^2 ≤ 1`.
/// Gravity loads scale by tributary weight (interior 4, edge 2, corner 1) so ground-floor interior
/// columns accumulate full multi-story axial compression; lateral wind/seismic forces scale linearly
/// with story elevation `iz`.
pub fn building_3d_collapse(
    bx: usize,
    by: usize,
    stories: usize,
    lx: i64,
    ly: i64,
    h: i64,
    p_lat_base: i64,
    p_grav_unit: i64,
    mp_col: Q,
    np_col: Option<Q>,
    mp_beam: Q,
    np_beam: Option<Q>,
    label: &str,
) -> ConicProblem {
    let mut prob = ConicProblem::new(label);
    let lam = prob.add_var();
    prob.obj.push((lam, qi(1)));

    let nx = bx + 1;
    let ny = by + 1;
    let nid = |ix: usize, iy: usize, iz: usize| -> usize { (iz * ny + iy) * nx + ix };

    let mut coords = Vec::with_capacity(nx * ny * (stories + 1));
    for iz in 0..=stories {
        for iy in 0..ny {
            for ix in 0..nx {
                coords.push((ix as i64 * lx, iy as i64 * ly, iz as i64 * h));
            }
        }
    }

    // Segments: (node_a, node_b, kind: 0=col, 1=x-beam, 2=y-beam)
    let mut segs: Vec<(usize, usize, u8)> = Vec::new();
    for iz in 0..stories {
        for iy in 0..ny {
            for ix in 0..nx {
                segs.push((nid(ix, iy, iz), nid(ix, iy, iz + 1), 0));
            }
        }
    }
    for iz in 1..=stories {
        for iy in 0..ny {
            for ix in 0..bx {
                segs.push((nid(ix, iy, iz), nid(ix + 1, iy, iz), 1));
            }
        }
        for iy in 0..by {
            for ix in 0..nx {
                segs.push((nid(ix, iy, iz), nid(ix, iy + 1, iz), 2));
            }
        }
    }

    let n_segs = segs.len();
    let mut f = Vec::with_capacity(n_segs);
    let mut ma = Vec::with_capacity(n_segs);
    let mut mb = Vec::with_capacity(n_segs);
    for _ in 0..n_segs {
        f.push([prob.add_var(), prob.add_var(), prob.add_var()]);
        ma.push([prob.add_var(), prob.add_var(), prob.add_var()]);
        mb.push([prob.add_var(), prob.add_var(), prob.add_var()]);
    }

    // Per-node incident segment lists for O(M) assembly instead of O(N*M).
    let n_nodes = coords.len();
    let mut inc_start: Vec<Vec<usize>> = vec![Vec::new(); n_nodes];
    let mut inc_end: Vec<Vec<usize>> = vec![Vec::new(); n_nodes];

    for (e, &(a, b, _)) in segs.iter().enumerate() {
        inc_start[a].push(e);
        inc_end[b].push(e);

        let dx = coords[b].0 - coords[a].0;
        let dy = coords[b].1 - coords[a].1;
        let dz = coords[b].2 - coords[a].2;

        let mut tx = vec![(ma[e][0], qi(1)), (mb[e][0], qi(1))];
        if dy != 0 {
            tx.push((f[e][2], qi(-dy)));
        }
        if dz != 0 {
            tx.push((f[e][1], qi(dz)));
        }
        prob.add_eq(tx, Q::zero());

        let mut ty = vec![(ma[e][1], qi(1)), (mb[e][1], qi(1))];
        if dz != 0 {
            ty.push((f[e][0], qi(-dz)));
        }
        if dx != 0 {
            ty.push((f[e][2], qi(dx)));
        }
        prob.add_eq(ty, Q::zero());

        let mut tz = vec![(ma[e][2], qi(1)), (mb[e][2], qi(1))];
        if dx != 0 {
            tz.push((f[e][1], qi(-dx)));
        }
        if dy != 0 {
            tz.push((f[e][0], qi(dy)));
        }
        prob.add_eq(tz, Q::zero());
    }

    // Equilibrium at every free floor node (iz >= 1).
    for iz in 1..=stories {
        for iy in 0..ny {
            for ix in 0..nx {
                let node = nid(ix, iy, iz);
                let wx: i64 = if ix == 0 || ix == bx { 1 } else { 2 };
                let wy: i64 = if iy == 0 || iy == by { 1 } else { 2 };
                let trib = wx * wy;
                let pz = -p_grav_unit * trib;
                let px = if ix == 0 { p_lat_base * (iz as i64) * wy } else { 0 };
                let py = if iy == 0 { p_lat_base * (iz as i64) * wx } else { 0 };

                for axis in 0..3 {
                    let mut tf = Vec::new();
                    let mut tm = Vec::new();
                    for &e in &inc_start[node] {
                        tf.push((f[e][axis], qi(1)));
                        tm.push((ma[e][axis], qi(1)));
                    }
                    for &e in &inc_end[node] {
                        tf.push((f[e][axis], qi(-1)));
                        tm.push((mb[e][axis], qi(1)));
                    }
                    let load = match axis {
                        0 => px,
                        1 => py,
                        _ => pz,
                    };
                    if load != 0 {
                        tf.push((lam, qi(-load)));
                    }
                    prob.add_eq(tf, Q::zero());
                    prob.add_eq(tm, Q::zero());
                }
            }
        }
    }

    let inv_mp_col = mp_col.recip();
    let inv_mp_beam = mp_beam.recip();
    let inv_np_col = np_col.as_ref().map(|v| v.recip());
    let inv_np_beam = np_beam.as_ref().map(|v| v.recip());

    for (e, &(_, _, kind)) in segs.iter().enumerate() {
        let (ax_i, b1_i, b2_i, inv_mp, inv_np) = match kind {
            0 => (2, 0, 1, &inv_mp_col, inv_np_col.as_ref()),
            1 => (0, 1, 2, &inv_mp_beam, inv_np_beam.as_ref()),
            _ => (1, 0, 2, &inv_mp_beam, inv_np_beam.as_ref()),
        };
        for m_end in [ma[e], mb[e]] {
            let mut body = vec![
                Aff {
                    terms: vec![(m_end[b1_i], inv_mp.clone())],
                    constant: Q::zero(),
                },
                Aff {
                    terms: vec![(m_end[b2_i], inv_mp.clone())],
                    constant: Q::zero(),
                },
            ];
            if let Some(inv_n) = inv_np {
                body.push(Aff {
                    terms: vec![(f[e][ax_i], inv_n.clone())],
                    constant: Q::zero(),
                });
            }
            prob.add_soc(vec![], qi(1), qi(1), body);
        }
    }

    prob
}
