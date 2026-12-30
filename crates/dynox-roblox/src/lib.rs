//! Read-only import of Roblox place and model files: parts and script sources.
use rbx_dom_weak::{Instance, WeakDom};
use rbx_types::Variant;
use serde::Serialize;

pub const MAX_PARTS: usize = 5_000;
pub const MAX_SCRIPTS: usize = 500;
pub const MAX_FILE_BYTES: usize = 64 * 1024 * 1024;

#[derive(Debug, Clone, Copy, Serialize)]
pub struct Vec3 {
    pub x: f32,
    pub y: f32,
    pub z: f32,
}

#[derive(Debug, Serialize)]
pub struct Part {
    pub name: String,
    pub position: Vec3,
    /// Euler angles in degrees, XYZ order.
    pub rotation: Vec3,
    pub scale: Vec3,
    pub color: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct Script {
    pub name: String,
    pub source: String,
}

#[derive(Debug, Default, Serialize)]
pub struct Place {
    pub parts: Vec<Part>,
    pub scripts: Vec<Script>,
    /// Parts left out because of the limit.
    pub skipped: usize,
}

fn property<'a>(instance: &'a Instance, names: &[&str]) -> Option<&'a Variant> {
    instance
        .properties
        .iter()
        .find(|(key, _)| names.contains(&key.as_str()))
        .map(|(_, value)| value)
}

fn read_part(instance: &Instance) -> Option<Part> {
    let Some(Variant::CFrame(cframe)) = property(instance, &["CFrame"]) else {
        return None;
    };
    let Some(Variant::Vector3(size)) = property(instance, &["Size", "size"]) else {
        return None;
    };
    if let Some(Variant::Float32(transparency)) = property(instance, &["Transparency"]) {
        if *transparency >= 1.0 {
            return None;
        }
    }
    let m = cframe.orientation;
    let y = m.x.z.clamp(-1.0, 1.0).asin();
    let (x, z) = if m.x.z.abs() < 0.999_999 {
        ((-m.y.z).atan2(m.z.z), (-m.x.y).atan2(m.x.x))
    } else {
        (m.z.y.atan2(m.y.y), 0.0)
    };
    let color = match property(instance, &["Color", "Color3uint8"]) {
        Some(Variant::Color3uint8(c)) => Some(format!("#{:02x}{:02x}{:02x}", c.r, c.g, c.b)),
        Some(Variant::Color3(c)) => Some(format!(
            "#{:02x}{:02x}{:02x}",
            (c.r * 255.0) as u8,
            (c.g * 255.0) as u8,
            (c.b * 255.0) as u8
        )),
        _ => None,
    };
    let p = cframe.position;
    let values = [p.x, p.y, p.z, x, y, z, size.x, size.y, size.z];
    if values.iter().any(|value| !value.is_finite()) {
        return None;
    }
    Some(Part {
        name: instance.name.clone(),
        position: Vec3 { x: p.x, y: p.y, z: p.z },
        rotation: Vec3 { x: x.to_degrees(), y: y.to_degrees(), z: z.to_degrees() },
        scale: Vec3 { x: size.x, y: size.y, z: size.z },
        color,
    })
}

fn collect(dom: &WeakDom) -> Place {
    let mut place = Place::default();
    let mut pending = vec![dom.root_ref()];
    while let Some(referent) = pending.pop() {
        let Some(instance) = dom.get_by_ref(referent) else {
            continue;
        };
        pending.extend(instance.children().iter().rev().copied());
        if matches!(instance.class.as_str(), "Script" | "LocalScript" | "ModuleScript") {
            if let Some(Variant::String(source)) = property(instance, &["Source"]) {
                if place.scripts.len() < MAX_SCRIPTS {
                    place.scripts.push(Script {
                        name: instance.name.clone(),
                        source: source.clone(),
                    });
                }
            }
        } else if let Some(part) = read_part(instance) {
            if place.parts.len() < MAX_PARTS {
                place.parts.push(part);
            } else {
                place.skipped += 1;
            }
        }
    }
    place
}

/// Import a `.rbxl`, `.rbxm`, `.rbxlx` or `.rbxmx` file.
pub fn import(data: &[u8]) -> Result<Place, String> {
    if data.len() > MAX_FILE_BYTES {
        return Err("File is larger than 64 MiB".to_string());
    }
    let dom = if data.starts_with(b"<roblox!") {
        rbx_binary::from_reader(data).map_err(|error| error.to_string())?
    } else {
        rbx_xml::from_reader_default(data).map_err(|error| error.to_string())?
    };
    Ok(collect(&dom))
}

#[cfg(test)]
mod tests {
    use super::*;
    use rbx_dom_weak::InstanceBuilder;
    use rbx_types::{CFrame, Color3uint8, Matrix3, Vector3};

    #[test]
    fn imports_parts_and_scripts_from_a_binary_file() {
        let turned = Matrix3::new(
            Vector3::new(0.0, 0.0, 1.0),
            Vector3::new(0.0, 1.0, 0.0),
            Vector3::new(-1.0, 0.0, 0.0),
        );
        let dom = WeakDom::new(
            InstanceBuilder::new("Folder")
                .with_child(
                    InstanceBuilder::new("Part")
                        .with_name("Spawn")
                        .with_property("CFrame", CFrame::new(Vector3::new(1.0, 2.0, 3.0), turned))
                        .with_property("Size", Vector3::new(4.0, 1.0, 2.0))
                        .with_property("Color", Color3uint8::new(255, 0, 0)),
                )
                .with_child(
                    InstanceBuilder::new("Script")
                        .with_name("Main")
                        .with_property("Source", "print(1)"),
                ),
        );
        let mut data = Vec::new();
        rbx_binary::to_writer(&mut data, &dom, &[dom.root_ref()]).unwrap();

        let place = import(&data).unwrap();
        assert_eq!(place.parts.len(), 1);
        let part = &place.parts[0];
        assert_eq!(part.name, "Spawn");
        assert_eq!(part.scale.x, 4.0);
        assert!((part.rotation.y - 90.0).abs() < 0.01);
        assert_eq!(part.color.as_deref(), Some("#ff0000"));
        assert_eq!(place.scripts[0].source, "print(1)");
    }

    #[test]
    fn rejects_garbage() {
        assert!(import(b"not a place").is_err());
    }
}
