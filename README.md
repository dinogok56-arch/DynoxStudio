# DynoxStudio 1.0

**Multiplatform game editor for Android and desktop — early development.**

## Current source
- React 19 + TypeScript editor shell.
- Three.js viewport with a grid, lights and synchronized scene objects.
- Explorer and Properties panels with object creation, selection, rename and transform editing.\n- Luau source editor with script creation, rename, deletion, project persistence and conservative delimiter/string diagnostics (source editing only; no runtime yet).\n- Local project autosave and validated `.dynox` import.
- Zustand in-memory editor state.
- Tauri 2 native application shell.
- Rust scene-core crate with JSON project serialization and a round-trip unit test.
- GitHub Actions frontend build and downloadable web artifact.

## Important compatibility note
DynoxStudio is not a complete Roblox Studio or Rustudio replacement. Roblox compatibility is a long-term goal and must be implemented and verified incrementally, including Luau, engine APIs, data formats, physics, networking and asset workflows. The independent engine is a separate goal.

## Build the web editor
Requires Node.js 22 and npm.

```bash
npm install
npm run build
npm run dev
```

## Desktop / Android native shell
Tauri 2 is configured as the native shell. Native packaging requires the platform toolchains. Android builds require Android SDK/NDK and the Tauri Android setup; desktop builds require the corresponding Rust and system dependencies. These native builds are not yet validated by the current CI workflow.

## Project layout
- `src/`: React editor and viewport.
- `src-tauri/`: Tauri native shell.
- `crates/dynox-core/`: independent Rust scene model.
- `docs/`: architecture and roadmap.
- `.github/workflows/`: CI automation.

## Roadmap
See [docs/ROADMAP.md](docs/ROADMAP.md). Features are only marked supported after implementation and testing.
