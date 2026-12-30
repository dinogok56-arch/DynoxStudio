# DynoxStudio roadmap

## Foundation delivered in the repository

- Editor shell with scene tree, properties and a basic Three.js viewport.
- Scene transform model and JSON project serialization in the Rust core.
- Luau source editing and lightweight source diagnostics/tokenization.
- Structural project validation in dynox-core: supported format version, non-empty bounded names, node-count limit, unique node IDs and finite transforms.
- Dedicated GitHub Actions workflow for Rust core tests.

## Next milestones

- 1.3: integrate the official Luau runtime behind a controlled execution interface; add runtime tests and documented Dynox APIs.
- 1.4: independent runtime foundations for input, audio, scheduling and physics.
- 1.5: Roblox import/export research and compatibility tests.
- 1.6: Android touch workflow and desktop packaging.
- Later: richer language services, animation, terrain, collaboration, plugins, profiling and MCP.

## Current limitations

The script panel edits and stores source text. The tokenizer and diagnostics are lightweight editor helpers, not the official Luau compiler or runtime. Scripts are not yet executed. The Rust project validator checks structural consistency; it is not a security boundary for untrusted plugins or assets.

Roblox compatibility is not yet implemented. A matching editor concept or standalone Luau runtime would not by itself provide Roblox services, physics, networking, asset pipelines or Studio file compatibility.

Milestones are targets, not claims of completed functionality. Mark a feature supported only after implementation and automated tests.
