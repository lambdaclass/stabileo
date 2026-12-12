use dedaliano_engine::fem::dof::{Dof, Reduction, Tie};
use dedaliano_engine::fem::element::plane::{edge_traction, PlaneElement, PlaneKind, TriangleRule};
use dedaliano_engine::fem::element::Element;
use dedaliano_engine::fem::material::Material;
use dedaliano_engine::fem::mesh::{Side, StructuredMesh};
use dedaliano_engine::fem::model::Model;
use dedaliano_engine::fem::solve::Loading;

pub struct Plane {
    pub grid: StructuredMesh,
    pub model: Model,
    pub kind: PlaneKind,
}

impl Plane {
    pub fn new(grid: StructuredMesh, material: Material, kind: PlaneKind) -> Self {
        let rule = TriangleRule::new(grid.mesh.order);
        let mut model = Model::new(grid.mesh.nodes.clone(), vec![material]).unwrap();
        for triangle in &grid.mesh.triangles {
            model.add(Element::Plane(PlaneElement::new(triangle.clone(), 0, kind, 1.0, &rule)));
        }
        Plane { grid, model, kind }
    }

    pub fn dofs(&self, side: Side, dof: Dof) -> Vec<u32> {
        self.grid.side_nodes(side).iter().map(|&n| self.model.dof(n as usize, dof).unwrap()).collect()
    }

    pub fn reduction(&self, prescribed: &[u32], ties: &[Tie]) -> Reduction {
        let mut unique = prescribed.to_vec();
        unique.sort_unstable();
        unique.dedup();
        Reduction::new(&self.model.dofs, &unique, ties).unwrap()
    }

    /// Add a traction on a side to a vector of forces on every degree of freedom.
    pub fn add_traction(&self, side: Side, traction: impl Fn([f64; 2]) -> [f64; 2], forces: &mut [f64]) {
        for edge in self.grid.side_edges(side) {
            let coords: Vec<[f64; 3]> = edge.iter().map(|&n| self.model.nodes[n as usize]).collect();
            let f = edge_traction(&coords, self.kind, 1.0, &traction);
            for (i, &n) in edge.iter().enumerate() {
                forces[self.model.dof(n as usize, Dof::Ux).unwrap() as usize] += f[2 * i];
                forces[self.model.dof(n as usize, Dof::Uy).unwrap() as usize] += f[2 * i + 1];
            }
        }
    }

    pub fn loading(&self) -> Loading {
        Loading::new(self.model.dofs.len())
    }

    pub fn reaction(&self, dofs: &[u32]) -> f64 {
        dofs.iter().map(|&d| self.model.internal_force[d as usize]).sum()
    }
}
