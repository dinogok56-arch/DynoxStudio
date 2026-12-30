# DynoxStudio project format (v1)

DynoxStudio project files use JSON with the `.dynox` extension. The Rust core currently models a project as:

- `format_version`: integer; currently must be `1`.
- `name`: non-empty project name, up to 80 Unicode characters.
- `nodes`: array of scene nodes; currently capped at 100,000 entries.

Each scene node contains:

- `id`: UUID that must be unique within the project.
- `name`: non-empty node name, up to 80 Unicode characters.
- `kind`: one of `part`, `folder`, `camera`, or `light`.
- `position`: object with finite numeric `x`, `y`, and `z` values.

Example:

```json
{
  "format_version": 1,
  "name": "My First World",
  "nodes": [
    {
      "id": "a2d84e9d-9d4a-4c5b-8e4b-62b8caa5f8e3",
      "name": "Spawn",
      "kind": "part",
      "position": { "x": 0.0, "y": 2.0, "z": 0.0 }
    }
  ]
}
```

The Rust core exposes `Project::validate()` and `Project::from_json_validated()` to reject unsupported versions and structurally invalid data before use. The current schema is a foundation, not a Roblox place-file format. It does not yet represent parent-child relationships, mesh assets, materials, scripts, physics properties, or Roblox instances.

When the schema changes incompatibly, increment `format_version` and provide a migration path rather than silently interpreting old files with new rules.
