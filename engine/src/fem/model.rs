use super::dof::{Dof, DofMap};
use super::element::Element;
use super::material::Material;

/// Nodes, materials and elements with the displacements they have reached. `u` is the state
/// being iterated; `committed_u` the last converged one, which the elements' states belong to.
#[derive(Debug, Clone)]
pub struct Model {
    pub nodes: Vec<[f64; 3]>,
    pub materials: Vec<Material>,
    pub dofs: DofMap,
    pub elements: Vec<Element>,
    pub u: Vec<f64>,
    pub committed_u: Vec<f64>,
    /// Internal force on every degree of freedom at the last assembly.
    pub internal_force: Vec<f64>,
}

impl Model {
    pub fn new(nodes: Vec<[f64; 3]>, materials: Vec<Material>) -> Result<Self, String> {
        for (i, material) in materials.iter().enumerate() {
            material.validate().map_err(|e| format!("Material {i}: {e}"))?;
        }
        if let Some(i) = nodes.iter().position(|x| x.iter().any(|v| !v.is_finite())) {
            return Err(format!("Node {i} has a coordinate that is not finite"));
        }
        let dofs = DofMap::new(nodes.len());
        Ok(Model { nodes, materials, dofs, elements: Vec::new(), u: Vec::new(), committed_u: Vec::new(), internal_force: Vec::new() })
    }

    pub fn add(&mut self, element: Element) -> usize {
        element.activate(&mut self.dofs);
        self.elements.push(element);
        let n = self.dofs.len();
        self.u.resize(n, 0.0);
        self.committed_u.resize(n, 0.0);
        self.internal_force.resize(n, 0.0);
        self.elements.len() - 1
    }

    /// Give a node degrees of freedom of its own, as a reference node that carries others needs.
    pub fn activate(&mut self, node: usize, kinds: &[Dof]) {
        for &kind in kinds {
            self.dofs.activate(node, kind);
        }
        let n = self.dofs.len();
        self.u.resize(n, 0.0);
        self.committed_u.resize(n, 0.0);
        self.internal_force.resize(n, 0.0);
    }

    pub fn add_node(&mut self, position: [f64; 3]) -> usize {
        self.nodes.push(position);
        self.dofs.push_node();
        self.nodes.len() - 1
    }

    pub fn dof(&self, node: usize, dof: Dof) -> Option<u32> {
        self.dofs.get(node, dof)
    }

    pub fn displacement(&self, node: usize, dof: Dof) -> f64 {
        self.dofs.get(node, dof).map_or(0.0, |d| self.u[d as usize])
    }

    /// Whether the tangent is symmetric at every state the model can reach.
    pub fn symmetric(&self) -> bool {
        self.elements.iter().all(|e| e.symmetric_tangent(&self.materials))
    }

    /// Whether the tangent is symmetric at the state last evaluated.
    pub fn symmetric_now(&self) -> bool {
        self.elements.iter().all(|e| e.symmetric_now(&self.materials))
    }
}
