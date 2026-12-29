# DynoxStudio architecture

## Direction
DynoxStudio is a multiplatform editor for Android and desktop, with two compatibility goals: an independent game runtime and incremental Roblox project compatibility.

## Current prototype
- React + TypeScript: editor interface and state.
- Three.js: initial 3D viewport.
- Zustand: in-memory scene state.
- Tauri 2 + Rust: planned native shell and core bridge.
- Rust crate `dynox-core`: serializable scene model.

## Compatibility boundary
Rendering a scene or running Luau alone does not establish Roblox compatibility. Compatibility requires matching data models, services, APIs, file formats, runtime behavior, physics, networking and asset workflows. Each feature must have tests and documented limitations.

## Platform strategy
Develop and validate the web editor on Android first, while keeping native code portable for desktop builds. CI builds are the source of reproducible artifacts.
