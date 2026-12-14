//! Structured shell meshes for the shell benchmarks of the classics chain, on the production
//! four-node (MITC4), nine-node (MITC9) and degenerated curved (MITC4 tying) shell elements.
use dedaliano_engine::types::SolverInput3D;
use serde_json::{json, Map, Value};

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Family { Mitc4, Mitc9, Curved }

#[derive(Clone, Copy)]
pub enum Load {
    /// Force per unit area along each element's normal.
    Pressure(f64),
    /// Force per unit area of mid-surface along global (gx, gy, gz).
    Weight([f64; 3]),
    None,
}

pub struct Surface {
    pub input: SolverInput3D,
    /// Node ids on the corner grid of the elements, `grid[i][j]` for i in 0..=nx, j in 0..=ny.
    pub grid: Vec<Vec<usize>>,
}

pub type Map2 = dyn Fn(f64, f64) -> ([f64; 3], [f64; 3]);
/// Restraints [ux, uy, uz, rx, ry, rz] of the lattice node (i, j) of an (mx + 1) x (my + 1) lattice.
pub type Restraints = dyn Fn(usize, usize, usize, usize) -> Option<[bool; 6]>;

pub fn surface(fam: Family, nx: usize, ny: usize, t: f64, e_mpa: f64, nu: f64, map: &Map2, bc: &Restraints, load: Load) -> Surface {
    let k = if fam == Family::Mitc9 { 2 } else { 1 };
    let (mx, my) = (k * nx, k * ny);
    let mut nodes = Map::new();
    let mut lattice = vec![vec![0usize; my + 1]; mx + 1];
    let mut id = 1;
    for (i, row) in lattice.iter_mut().enumerate() {
        for (j, slot) in row.iter_mut().enumerate() {
            let (p, _) = map(i as f64 / mx as f64, j as f64 / my as f64);
            nodes.insert(id.to_string(), json!({"id": id, "x": p[0], "y": p[1], "z": p[2]}));
            *slot = id;
            id += 1;
        }
    }
    let (mut quads, mut quad9s, mut curved) = (Map::new(), Map::new(), Map::new());
    let mut ids = vec![];
    let mut eid = 1;
    for i in 0..nx {
        for j in 0..ny {
            match fam {
                Family::Mitc4 => {
                    quads.insert(eid.to_string(), json!({"id": eid, "nodes": [lattice[i][j], lattice[i + 1][j], lattice[i + 1][j + 1], lattice[i][j + 1]], "materialId": 1, "thickness": t}));
                }
                Family::Curved => {
                    let corners = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)];
                    let normals: Vec<[f64; 3]> = corners.iter().map(|&(a, b)| map(a as f64 / nx as f64, b as f64 / ny as f64).1).collect();
                    curved.insert(eid.to_string(), json!({"id": eid, "nodes": corners.map(|(a, b)| lattice[a][b]), "materialId": 1, "thickness": t, "normals": normals}));
                }
                Family::Mitc9 => {
                    let (a, b) = (2 * i, 2 * j);
                    let at = |di: usize, dj: usize| lattice[a + di][b + dj];
                    quad9s.insert(eid.to_string(), json!({"id": eid, "nodes": [at(0, 0), at(2, 0), at(2, 2), at(0, 2), at(1, 0), at(2, 1), at(1, 2), at(0, 1), at(1, 1)], "materialId": 1, "thickness": t}));
                }
            }
            ids.push(eid);
            eid += 1;
        }
    }
    let mut supports = Map::new();
    for i in 0..=mx {
        for j in 0..=my {
            if let Some(f) = bc(i, j, mx, my) {
                let n = lattice[i][j];
                supports.insert(n.to_string(), json!({"nodeId": n, "rx": f[0], "ry": f[1], "rz": f[2], "rrx": f[3], "rry": f[4], "rrz": f[5]}));
            }
        }
    }
    let prefix = match fam { Family::Mitc4 => "quad", Family::Mitc9 => "quad9", Family::Curved => "curvedShell" };
    let loads: Vec<Value> = ids.iter().filter_map(|&e| match load {
        Load::Pressure(q) => Some(json!({"type": format!("{prefix}Pressure"), "data": {"elementId": e, "pressure": q}})),
        Load::Weight(g) => Some(json!({"type": format!("{prefix}SelfWeight"), "data": {"elementId": e, "density": 1000.0 / t, "gx": g[0], "gy": g[1], "gz": g[2]}})),
        Load::None => None,
    }).collect();
    let input = json!({"nodes": nodes, "materials": {"1": {"id": 1, "e": e_mpa, "nu": nu}}, "sections": {}, "elements": {},
        "supports": supports, "loads": loads, "quads": quads, "quad9s": quad9s, "curvedShells": curved});
    let grid = (0..=nx).map(|i| (0..=ny).map(|j| lattice[k * i][k * j]).collect()).collect();
    Surface { input: serde_json::from_value(input).unwrap(), grid }
}

/// Scordelis-Lo roof, one quarter: R = 25, L = 50, 40 degrees, t = 0.25, E = 4.32e8, nu = 0,
/// weight 90 per unit area. i runs along the axis from midspan (symmetry) to the diaphragm, j around
/// from the crown (symmetry) to the free edge. Returns the mesh and the node at midspan of the free edge.
pub fn scordelis_lo(fam: Family, n: usize) -> (Surface, usize) {
    let (r, half_l, th) = (25.0, 25.0, 40.0_f64.to_radians());
    let map = move |u: f64, v: f64| {
        let a = v * th;
        ([u * half_l, r * a.sin(), r * a.cos() - r], [0.0, a.sin(), a.cos()])
    };
    let bc = |i: usize, j: usize, mx: usize, _my: usize| -> Option<[bool; 6]> {
        let mut f = [false; 6];
        if i == 0 { f[0] = true; f[4] = true; f[5] = true; }
        if i == mx { f[1] = true; f[2] = true; }
        if j == 0 { f[1] = true; f[3] = true; f[5] = true; }
        f.iter().any(|&b| b).then_some(f)
    };
    let s = surface(fam, n, n, 0.25, 4.32e8 / 1000.0, 0.0, &map, &bc, Load::Weight([0.0, 0.0, -90.0]));
    let probe = s.grid[0][n];
    (s, probe)
}

/// Pinched cylinder between rigid diaphragms, one eighth: R = 300, L = 600, t = 3, E = 3e6,
/// nu = 0.3, a pair of unit loads at midspan. Returns the mesh and the loaded node.
pub fn pinched_cylinder(fam: Family, n: usize) -> (Surface, usize) {
    let (r, half_l) = (300.0, 300.0);
    let map = move |u: f64, v: f64| {
        let th = v * std::f64::consts::PI / 2.0;
        ([u * half_l, r * th.cos(), r * th.sin()], [0.0, th.cos(), th.sin()])
    };
    let bc = |i: usize, j: usize, mx: usize, my: usize| -> Option<[bool; 6]> {
        let mut f = [false; 6];
        if i == 0 { f[0] = true; f[4] = true; f[5] = true; }
        if i == mx { f[1] = true; f[2] = true; }
        if j == 0 { f[2] = true; f[3] = true; f[4] = true; }
        if j == my { f[1] = true; f[3] = true; f[5] = true; }
        f.iter().any(|&b| b).then_some(f)
    };
    let mut s = surface(fam, n, n, 3.0, 3000.0, 0.3, &map, &bc, Load::None);
    let loaded = s.grid[0][0];
    s.input.loads.push(serde_json::from_value(json!({"type": "nodal", "data": {"nodeId": loaded, "fx": 0.0, "fy": -0.25, "fz": 0.0, "mx": 0.0, "my": 0.0, "mz": 0.0}})).unwrap());
    (s, loaded)
}

/// Hemispherical shell with an 18-degree hole, one quarter: R = 10, t = 0.04, E = 6.825e7,
/// nu = 0.3, opposite radial unit loads on the equator, each half carried by the quarter.
/// Returns the mesh and the node loaded along +x.
pub fn hemisphere(fam: Family, n: usize) -> (Surface, usize) {
    let r = 10.0;
    let map = move |u: f64, v: f64| {
        let (phi, th) = (u * 72.0_f64.to_radians(), v * std::f64::consts::PI / 2.0);
        let nrm = [phi.cos() * th.cos(), phi.cos() * th.sin(), phi.sin()];
        ([r * nrm[0], r * nrm[1], r * nrm[2]], nrm)
    };
    let bc = |i: usize, j: usize, mx: usize, my: usize| -> Option<[bool; 6]> {
        let mut f = [false; 6];
        if j == 0 { f[1] = true; f[3] = true; f[5] = true; }
        if j == my { f[0] = true; f[4] = true; f[5] = true; }
        if i == mx && j == 0 { f[2] = true; }
        f.iter().any(|&b| b).then_some(f)
    };
    let mut s = surface(fam, n, n, 0.04, 68250.0, 0.3, &map, &bc, Load::None);
    let (a, b) = (s.grid[0][0], s.grid[0][n]);
    s.input.loads.push(serde_json::from_value(json!({"type": "nodal", "data": {"nodeId": a, "fx": 1.0, "fy": 0.0, "fz": 0.0, "mx": 0.0, "my": 0.0, "mz": 0.0}})).unwrap());
    s.input.loads.push(serde_json::from_value(json!({"type": "nodal", "data": {"nodeId": b, "fx": 0.0, "fy": -1.0, "fz": 0.0, "mx": 0.0, "my": 0.0, "mz": 0.0}})).unwrap());
    (s, a)
}
