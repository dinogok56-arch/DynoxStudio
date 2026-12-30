# DynoxStudio project format (v1)

DynoxStudio project files use JSON with the `.dynox` extension. The editor and the Rust core share this model:

- `format`: must be `"dynox-project"`.
- `version`: integer; currently must be `1`.
- `name`: non-empty project name, up to 80 Unicode characters.
- `nodes`: array of scene nodes; capped at 100,000 entries by the Rust core.
- `scripts`: optional array of `{ id, name, source }`.

Each scene node contains:

- `id`: string, unique within the project.
- `name`: non-empty, up to 80 Unicode characters.
- `kind`: one of `Part`, `Folder`, `Camera`, or `Light`.
- `position`, `rotation` (degrees), `scale`: objects with finite `x`, `y`, `z`.

See `crates/dynox-core/tests/editor-export.dynox` for an example.

The Rust core exposes `Project::validate()` and `Project::from_json_validated()` to reject unsupported versions and structurally invalid data before use. The current schema is a foundation, not a Roblox place-file format. It does not yet represent parent-child relationships, mesh assets, materials, physics properties, or Roblox instances.

When the schema changes incompatibly, increment `version` and provide a migration path rather than silently interpreting old files with new rules.
