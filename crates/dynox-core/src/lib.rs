use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use uuid::Uuid;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Default)]
pub struct Vec3 {
    pub x: f32,
    pub y: f32,
    pub z: f32,
}

impl Vec3 {
    fn one() -> Self {
        Self { x: 1.0, y: 1.0, z: 1.0 }
    }

    fn is_finite(self) -> bool {
        self.x.is_finite() && self.y.is_finite() && self.z.is_finite()
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum NodeKind {
    Part,
    Folder,
    Camera,
    Light,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SceneNode {
    pub id: String,
    pub name: String,
    pub kind: NodeKind,
    pub position: Vec3,
    #[serde(default)]
    pub rotation: Vec3,
    #[serde(default = "Vec3::one")]
    pub scale: Vec3,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub color: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Script {
    pub id: String,
    pub name: String,
    pub source: String,
}

impl SceneNode {
    pub fn part(name: impl Into<String>, position: Vec3) -> Self {
        Self {
            id: Uuid::new_v4().to_string(),
            name: name.into(),
            kind: NodeKind::Part,
            position,
            rotation: Vec3::default(),
            scale: Vec3::one(),
            color: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Project {
    pub format: String,
    pub version: u32,
    pub name: String,
    pub nodes: Vec<SceneNode>,
    #[serde(default)]
    pub scripts: Vec<Script>,
}

impl Project {
    pub const FORMAT: &'static str = "dynox-project";
    pub const CURRENT_FORMAT_VERSION: u32 = 1;
    pub const MAX_NAME_LENGTH: usize = 80;
    pub const MAX_NODES: usize = 100_000;

    pub fn new(name: impl Into<String>) -> Self {
        Self {
            format: Self::FORMAT.to_string(),
            version: Self::CURRENT_FORMAT_VERSION,
            name: name.into(),
            nodes: Vec::new(),
            scripts: Vec::new(),
        }
    }

    pub fn add_node(&mut self, node: SceneNode) {
        self.nodes.push(node);
    }

    /// Validate project data before it is loaded into the editor or runtime.
    /// This is structural validation, not a security boundary for untrusted plugins.
    pub fn validate(&self) -> Result<(), Vec<String>> {
        let mut issues = Vec::new();

        if self.format != Self::FORMAT {
            issues.push(format!("Unknown project format: {}", self.format));
        }

        if self.version != Self::CURRENT_FORMAT_VERSION {
            issues.push(format!(
                "Unsupported project format version: {}",
                self.version
            ));
        }

        if self.name.trim().is_empty() {
            issues.push("Project name cannot be empty".to_string());
        }
        if self.name.chars().count() > Self::MAX_NAME_LENGTH {
            issues.push(format!(
                "Project name exceeds {} characters",
                Self::MAX_NAME_LENGTH
            ));
        }

        if self.nodes.len() > Self::MAX_NODES {
            issues.push(format!("Project exceeds {} scene nodes", Self::MAX_NODES));
        }

        let mut ids = HashSet::with_capacity(self.nodes.len());
        for (index, node) in self.nodes.iter().enumerate() {
            let prefix = format!("nodes[{index}]");

            if node.name.trim().is_empty() {
                issues.push(format!("{prefix}: node name cannot be empty"));
            }
            if node.name.chars().count() > Self::MAX_NAME_LENGTH {
                issues.push(format!("{prefix}: node name exceeds {} characters", Self::MAX_NAME_LENGTH));
            }
            if ![node.position, node.rotation, node.scale].iter().all(|v| v.is_finite()) {
                issues.push(format!("{prefix}: transform must contain finite numbers"));
            }
            if !ids.insert(node.id.as_str()) {
                issues.push(format!("{prefix}: duplicate node id {}", node.id));
            }
        }

        if issues.is_empty() {
            Ok(())
        } else {
            Err(issues)
        }
    }

    pub fn to_json(&self) -> Result<String, serde_json::Error> {
        serde_json::to_string_pretty(self)
    }

    pub fn from_json(json: &str) -> Result<Self, serde_json::Error> {
        serde_json::from_str(json)
    }

    /// Parse and validate a project in one operation.
    pub fn from_json_validated(json: &str) -> Result<Self, String> {
        let project: Self = Self::from_json(json).map_err(|error| error.to_string())?;
        project.validate().map_err(|issues| issues.join("; "))?;
        Ok(project)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn project_round_trip_json() {
        let mut project = Project::new("Test World");
        project.add_node(SceneNode::part("Spawn", Vec3::default()));
        let json = project.to_json().unwrap();
        let loaded = Project::from_json_validated(&json).unwrap();
        assert_eq!(project, loaded);
    }

    #[test]
    fn loads_editor_export() {
        let json = include_str!("../tests/editor-export.dynox");
        let project = Project::from_json_validated(json).unwrap();
        assert_eq!(project.nodes[0].id, "part-base");
        assert_eq!(project.scripts.len(), 1);
    }

    #[test]
    fn rejects_empty_project_name() {
        let project = Project::new("   ");
        assert!(project.validate().is_err());
    }

    #[test]
    fn rejects_non_finite_transform() {
        let mut project = Project::new("World");
        project.add_node(SceneNode::part(
            "Broken",
            Vec3 { x: f32::NAN, y: 0.0, z: 0.0 },
        ));
        assert!(project.validate().is_err());
    }

    #[test]
    fn rejects_duplicate_node_ids() {
        let mut project = Project::new("World");
        let node = SceneNode::part("One", Vec3::default());
        let duplicate = node.clone();
        project.add_node(node);
        project.add_node(duplicate);
        assert!(project.validate().is_err());
    }

    #[test]
    fn rejects_unknown_format_version() {
        let mut project = Project::new("World");
        project.version = 99;
        assert!(project.validate().is_err());
    }

    #[test]
    fn reports_multiple_validation_issues() {
        let mut project = Project::new("");
        project.add_node(SceneNode::part(
            "",
            Vec3 { x: f32::INFINITY, y: 0.0, z: 0.0 },
        ));
        let issues = project.validate().unwrap_err();
        assert!(issues.len() >= 3);
    }
}
