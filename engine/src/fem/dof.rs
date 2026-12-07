pub const KINDS: usize = 7;
const ABSENT: u32 = u32::MAX;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Dof {
    Ux = 0,
    Uy = 1,
    Uz = 2,
    Rx = 3,
    Ry = 4,
    Rz = 5,
    /// Excess pore pressure.
    P = 6,
}

/// Unknowns whose residuals share a unit, so their norms can be compared.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Group {
    Force = 0,
    Moment = 1,
    Flow = 2,
}

pub const GROUPS: usize = 3;

impl Dof {
    pub const TRANSLATIONS: [Dof; 3] = [Dof::Ux, Dof::Uy, Dof::Uz];
    pub const ROTATIONS: [Dof; 3] = [Dof::Rx, Dof::Ry, Dof::Rz];
    pub const SHELL: [Dof; 6] = [Dof::Ux, Dof::Uy, Dof::Uz, Dof::Rx, Dof::Ry, Dof::Rz];

    pub fn describe(self) -> &'static str {
        match self {
            Dof::Ux => "its displacement along x",
            Dof::Uy => "its displacement along y",
            Dof::Uz => "its displacement along z",
            Dof::Rx => "its rotation about x",
            Dof::Ry => "its rotation about y",
            Dof::Rz => "its rotation about z",
            Dof::P => "its pore pressure",
        }
    }

    pub fn group(self) -> Group {
        match self {
            Dof::Ux | Dof::Uy | Dof::Uz => Group::Force,
            Dof::Rx | Dof::Ry | Dof::Rz => Group::Moment,
            Dof::P => Group::Flow,
        }
    }
}

#[derive(Debug, Clone)]
pub struct DofMap {
    index: Vec<[u32; KINDS]>,
    kinds: Vec<Dof>,
    nodes: Vec<u32>,
}

impl DofMap {
    pub fn new(n_nodes: usize) -> Self {
        DofMap { index: vec![[ABSENT; KINDS]; n_nodes], kinds: Vec::new(), nodes: Vec::new() }
    }

    pub fn push_node(&mut self) {
        self.index.push([ABSENT; KINDS]);
    }

    pub fn n_nodes(&self) -> usize {
        self.index.len()
    }

    pub fn len(&self) -> usize {
        self.kinds.len()
    }

    pub fn is_empty(&self) -> bool {
        self.kinds.is_empty()
    }

    pub fn activate(&mut self, node: usize, dof: Dof) -> u32 {
        let slot = &mut self.index[node][dof as usize];
        if *slot == ABSENT {
            *slot = self.kinds.len() as u32;
            self.kinds.push(dof);
            self.nodes.push(node as u32);
        }
        *slot
    }

    pub fn get(&self, node: usize, dof: Dof) -> Option<u32> {
        let v = self.index[node][dof as usize];
        (v != ABSENT).then_some(v)
    }

    pub fn kind(&self, dof: u32) -> Dof {
        self.kinds[dof as usize]
    }

    pub fn node(&self, dof: u32) -> usize {
        self.nodes[dof as usize] as usize
    }
}

/// `dof = Σ coefficient · master`.
#[derive(Debug, Clone, PartialEq)]
pub struct Tie {
    pub dof: u32,
    pub terms: Vec<(u32, f64)>,
}

/// The unknowns of the system: every degree of freedom is free (one equation), prescribed (its
/// motion is given) or tied to others.
#[derive(Debug, Clone)]
pub struct Reduction {
    pub n_eq: usize,
    equation: Vec<u32>,
    ptr: Vec<u32>,
    terms: Vec<(u32, f64)>,
    tie_slaves: Vec<u32>,
    tie_ptr: Vec<u32>,
    tie_terms: Vec<(u32, f64)>,
    prescribed: Vec<u32>,
    groups: Vec<Group>,
}

#[derive(Clone, Copy, PartialEq)]
enum Visit {
    Untouched,
    Open,
    Done,
}

impl Reduction {
    pub fn new(dofs: &DofMap, prescribed: &[u32], ties: &[Tie]) -> Result<Self, String> {
        let n = dofs.len();
        let mut is_prescribed = vec![false; n];
        for &d in prescribed {
            if d as usize >= n {
                return Err(format!("A prescribed degree of freedom ({d}) does not exist"));
            }
            is_prescribed[d as usize] = true;
        }
        let mut tie_of = vec![ABSENT; n];
        for (t, tie) in ties.iter().enumerate() {
            let d = tie.dof as usize;
            if d >= n || tie.terms.iter().any(|&(m, _)| m as usize >= n) {
                return Err("A tie names a degree of freedom that does not exist".into());
            }
            if tie.terms.iter().any(|&(_, c)| !c.is_finite()) {
                return Err("A tie has a coefficient that is not finite".into());
            }
            if is_prescribed[d] {
                return Err(format!("Degree of freedom {d} is both prescribed and tied"));
            }
            if tie_of[d] != ABSENT {
                return Err(format!("Degree of freedom {d} is tied twice"));
            }
            tie_of[d] = t as u32;
        }

        let mut resolved: Vec<Vec<(u32, f64)>> = vec![Vec::new(); ties.len()];
        let mut visit = vec![Visit::Untouched; ties.len()];
        for start in 0..ties.len() {
            if visit[start] != Visit::Untouched {
                continue;
            }
            let mut stack = vec![(start, 0usize)];
            visit[start] = Visit::Open;
            while let Some(&mut (t, ref mut next)) = stack.last_mut() {
                if let Some(&(master, _)) = ties[t].terms.get(*next) {
                    *next += 1;
                    let inner = tie_of[master as usize];
                    if inner != ABSENT {
                        match visit[inner as usize] {
                            Visit::Open => return Err(format!("The ties of degree of freedom {} form a cycle", ties[t].dof)),
                            Visit::Untouched => {
                                visit[inner as usize] = Visit::Open;
                                stack.push((inner as usize, 0));
                            }
                            Visit::Done => {}
                        }
                    }
                    continue;
                }
                let mut flat: Vec<(u32, f64)> = Vec::new();
                for &(master, c) in &ties[t].terms {
                    let inner = tie_of[master as usize];
                    if inner == ABSENT {
                        flat.push((master, c));
                    } else {
                        flat.extend(resolved[inner as usize].iter().map(|&(m, ci)| (m, c * ci)));
                    }
                }
                flat.sort_unstable_by_key(|&(m, _)| m);
                let mut merged: Vec<(u32, f64)> = Vec::with_capacity(flat.len());
                for (m, c) in flat {
                    match merged.last_mut() {
                        Some(last) if last.0 == m => last.1 += c,
                        _ => merged.push((m, c)),
                    }
                }
                resolved[t] = merged;
                visit[t] = Visit::Done;
                stack.pop();
            }
        }

        let mut equation = vec![ABSENT; n];
        let mut groups = Vec::new();
        for d in 0..n {
            if !is_prescribed[d] && tie_of[d] == ABSENT {
                equation[d] = groups.len() as u32;
                groups.push(dofs.kind(d as u32).group());
            }
        }
        let mut ptr = Vec::with_capacity(n + 1);
        let mut terms = Vec::new();
        for d in 0..n {
            ptr.push(terms.len() as u32);
            if equation[d] != ABSENT {
                terms.push((equation[d], 1.0));
            } else if tie_of[d] != ABSENT {
                terms.extend(resolved[tie_of[d] as usize].iter().filter(|&&(m, _)| equation[m as usize] != ABSENT).map(|&(m, c)| (equation[m as usize], c)));
            }
        }
        ptr.push(terms.len() as u32);

        let mut tie_slaves = Vec::with_capacity(ties.len());
        let mut tie_ptr = Vec::with_capacity(ties.len() + 1);
        let mut tie_terms = Vec::new();
        for (t, tie) in ties.iter().enumerate() {
            tie_slaves.push(tie.dof);
            tie_ptr.push(tie_terms.len() as u32);
            tie_terms.extend_from_slice(&resolved[t]);
        }
        tie_ptr.push(tie_terms.len() as u32);

        Ok(Reduction { n_eq: groups.len(), equation, ptr, terms, tie_slaves, tie_ptr, tie_terms, prescribed: prescribed.to_vec(), groups })
    }

    pub fn n_dofs(&self) -> usize {
        self.equation.len()
    }

    pub fn equation(&self, dof: u32) -> Option<u32> {
        let e = self.equation[dof as usize];
        (e != ABSENT).then_some(e)
    }

    /// The equations a degree of freedom acts on, with coefficients.
    pub fn terms(&self, dof: u32) -> &[(u32, f64)] {
        &self.terms[self.ptr[dof as usize] as usize..self.ptr[dof as usize + 1] as usize]
    }

    pub fn group(&self, equation: usize) -> Group {
        self.groups[equation]
    }

    pub fn prescribed(&self) -> &[u32] {
        &self.prescribed
    }

    /// Set every tied degree of freedom from its masters.
    pub fn apply_ties(&self, u: &mut [f64]) {
        for (t, &slave) in self.tie_slaves.iter().enumerate() {
            let range = self.tie_ptr[t] as usize..self.tie_ptr[t + 1] as usize;
            u[slave as usize] = self.tie_terms[range].iter().map(|&(m, c)| c * u[m as usize]).sum();
        }
    }

    pub fn add_correction(&self, u: &mut [f64], delta: &[f64], scale: f64) {
        for (d, &e) in self.equation.iter().enumerate() {
            if e != ABSENT {
                u[d] += scale * delta[e as usize];
            }
        }
        self.apply_ties(u);
    }

    /// Forces on every degree of freedom, gathered on the ones that are not tied: each tied one
    /// hands its force to its masters, prescribed ones included.
    pub fn gather(&self, full: &[f64]) -> Vec<f64> {
        let mut out = full.to_vec();
        for (t, &slave) in self.tie_slaves.iter().enumerate() {
            let force = full[slave as usize];
            out[slave as usize] = 0.0;
            if force != 0.0 {
                for &(master, c) in &self.tie_terms[self.tie_ptr[t] as usize..self.tie_ptr[t + 1] as usize] {
                    out[master as usize] += c * force;
                }
            }
        }
        out
    }

    /// Forces on every degree of freedom, gathered on the equations.
    pub fn reduce(&self, full: &[f64], out: &mut [f64]) {
        out.fill(0.0);
        for d in 0..full.len() {
            let f = full[d];
            if f != 0.0 {
                for &(e, c) in self.terms(d as u32) {
                    out[e as usize] += c * f;
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn line(n: usize) -> DofMap {
        let mut map = DofMap::new(n);
        for node in 0..n {
            map.activate(node, Dof::Ux);
        }
        map
    }

    #[test]
    fn activation_is_idempotent_and_remembers_kind_and_node() {
        let mut map = DofMap::new(2);
        let a = map.activate(1, Dof::Rz);
        assert_eq!(map.activate(1, Dof::Rz), a);
        let b = map.activate(0, Dof::Ux);
        assert_eq!((map.kind(a), map.node(a)), (Dof::Rz, 1));
        assert_eq!((map.kind(b), map.node(b)), (Dof::Ux, 0));
        assert_eq!(map.get(0, Dof::Uy), None);
        assert_eq!(map.len(), 2);
        assert_eq!(Dof::Rz.group(), Group::Moment);
    }

    #[test]
    fn free_prescribed_and_tied_degrees_of_freedom() {
        let map = line(4);
        let r = Reduction::new(&map, &[0], &[Tie { dof: 3, terms: vec![(1, 0.5), (2, 0.5)] }]).unwrap();
        assert_eq!(r.n_eq, 2);
        assert_eq!(r.equation(0), None);
        assert_eq!(r.equation(1), Some(0));
        assert_eq!(r.terms(3), &[(0, 0.5), (1, 0.5)]);
        assert!(r.terms(0).is_empty());
        let mut u = vec![0.0, 2.0, 4.0, 99.0];
        r.apply_ties(&mut u);
        assert_eq!(u[3], 3.0);
        let mut reduced = vec![0.0; 2];
        r.reduce(&[10.0, 1.0, 2.0, 8.0], &mut reduced);
        assert_eq!(reduced, vec![5.0, 6.0]);
        r.add_correction(&mut u, &[1.0, -1.0], 2.0);
        assert_eq!(u, vec![0.0, 4.0, 2.0, 3.0]);
        assert_eq!(r.gather(&[10.0, 1.0, 2.0, 8.0]), vec![10.0, 5.0, 6.0, 0.0]);
    }

    #[test]
    fn chains_of_ties_resolve_to_untied_masters() {
        let map = line(5);
        let ties = [Tie { dof: 4, terms: vec![(3, 2.0)] }, Tie { dof: 3, terms: vec![(2, 0.5), (1, 1.0)] }, Tie { dof: 2, terms: vec![(1, 3.0), (0, 1.0)] }];
        let r = Reduction::new(&map, &[0], &ties).unwrap();
        assert_eq!(r.n_eq, 1);
        assert_eq!(r.terms(4), &[(0, 5.0)]);
        let mut u = vec![2.0, 1.0, 0.0, 0.0, 0.0];
        r.apply_ties(&mut u);
        assert_eq!(u, vec![2.0, 1.0, 5.0, 3.5, 7.0]);
    }

    #[test]
    fn invalid_ties_are_refused() {
        let map = line(3);
        assert!(Reduction::new(&map, &[], &[Tie { dof: 0, terms: vec![(1, 1.0)] }, Tie { dof: 1, terms: vec![(0, 1.0)] }]).is_err());
        assert!(Reduction::new(&map, &[1], &[Tie { dof: 1, terms: vec![(0, 1.0)] }]).is_err());
        assert!(Reduction::new(&map, &[], &[Tie { dof: 1, terms: vec![(0, 1.0)] }, Tie { dof: 1, terms: vec![(2, 1.0)] }]).is_err());
        assert!(Reduction::new(&map, &[], &[Tie { dof: 1, terms: vec![(7, 1.0)] }]).is_err());
        assert!(Reduction::new(&map, &[9], &[]).is_err());
        assert!(Reduction::new(&map, &[], &[Tie { dof: 1, terms: vec![(0, f64::NAN)] }]).is_err());
    }
}
