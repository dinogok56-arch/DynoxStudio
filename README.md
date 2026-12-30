# DynoxStudio 1.0

**Multiplatform game editor for Android and desktop — early development.**

## Current source

- React 19 + TypeScript editor shell.
- Three.js viewport with a grid, lighting and synchronized scene objects.
- Explorer and Properties panels with object creation, selection, rename and transform editing.
- Luau source editor with script creation, rename, deletion, project persistence and line navigation from basic diagnostics.
- Lightweight Luau syntax highlighting for keywords, built-ins, strings, comments and numeric literals, including long-bracket strings/comments.
- Local project autosave and validated `.dynox` import/export.
- Zustand in-memory editor state.
- Tauri 2 native application shell.
- Rust scene-core crate with JSON project serialization and a round-trip unit test.
- GitHub Actions frontend build and downloadable web artifact.

## Important compatibility note

The current tokenizer and diagnostics are editor conveniences, not a complete Luau parser, type checker or runtime. The native app can run scripts in a restricted Luau runtime (the web build cannot). DynoxStudio does not currently implement Roblox APIs. Roblox compatibility is a long-term goal that must be implemented and verified incrementally, including Luau runtime integration, engine APIs, data formats, physics, networking and asset workflows. The independent engine is a separate goal.

## Build the web editor

Requires Node.js 22 and npm.

```bash
npm install
npm run build
npm run dev
```

## Desktop / Android native shell

Tauri 2 is configured as the native shell. Native packaging requires the platform toolchains. Android builds require Android SDK/NDK and Tauri Android setup; desktop builds require the corresponding Rust and system dependencies. These native builds are not yet validated by the current CI workflow.

## Project layout

- `src/`: React editor and viewport.
- `src-tauri/`: Tauri native shell.
- `crates/dynox-core/`: independent Rust scene model.
- `docs/`: architecture and roadmap.
- `.github/workflows/`: CI automation.

## Roadmap

See [docs/ROADMAP.md](docs/ROADMAP.md). Features are only marked supported after implementation and testing.

## Initial Luau runtime

A separate Rust crate, `crates/dynox-runtime`, now embeds Luau and provides a
restricted first execution API. It captures `print`/`warn` output, exposes
minimal `Dynox.version` and `Dynox.engine` metadata, limits source/output,
and enforces an instruction budget. Automated tests run in the
`Dynox Luau Runtime CI` workflow.

This is not a Roblox runtime: Roblox services, Instances, workspace, physics,
networking, assets and replication are not implemented. See
[docs/LUAU_RUNTIME.md](docs/LUAU_RUNTIME.md) for the API and limitations.
