use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Default)]
pub struct Vec3 { pub x: f32, pub y: f32, pub z: f32 }

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum NodeKind { Part, Folder, Camera, Light }

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SceneNode { pub id: Uuid, pub name: String, pub kind: NodeKind, pub position: Vec3 }

impl SceneNode { pub fn part(name: impl Into<String>, position: Vec3) -> Self { Self { id: Uuid::new_v4(), name: name.into(), kind: NodeKind::Part, position } } }

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Project { pub format_version: u32, pub name: String, pub nodes: Vec<SceneNode> }
impl Project {
    pub fn new(name: impl Into<String>) -> Self { Self { format_version: 1, name: name.into(), nodes: Vec::new() } }
    pub fn add_node(&mut self, node: SceneNode) { self.nodes.push(node); }
    pub fn to_json(&self) -> Result<String, serde_json::Error> { serde_json::to_string_pretty(self) }
    pub fn from_json(json: &str) -> Result<Self, serde_json::Error> { serde_json::from_str(json) }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn project_round_trip_json() { let mut p = Project::new("Test World"); p.add_node(SceneNode::part("Spawn", Vec3::default())); let json = p.to_json().unwrap(); let loaded = Project::from_json(&json).unwrap(); assert_eq!(p, loaded); }
}
