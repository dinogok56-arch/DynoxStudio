# Dynox Luau Runtime

The `dynox-runtime` crate embeds the Luau VM through `mlua` and runs each
chunk in a fresh VM.

## Current host API

```rust
use dynox_runtime::{execute, RuntimeConfig};

let result = execute(
    "print('Hello from Dynox')",
    RuntimeConfig::default(),
)?;

for line in result.output {
    println!("{line}");
}
# Ok::<(), String>(())
```

## Initial restrictions

- Source input is limited to 256 KiB.
- Captured output is limited to 200 lines and 16 KiB.
- A Luau interrupt enforces a configurable budget of loop iterations and calls.
- VM memory is limited to 64 MiB.
- Filesystem, process, package, debug and dynamic code-loading globals are removed.
- Each call creates a fresh VM; script state is not shared between executions.

## Not implemented yet

This is a minimal Luau execution layer, not Roblox Studio compatibility.
There is no `game`, `workspace`, `Instance`, `script`, Roblox service,
networking, physics, asset loading, replication, or Roblox permission model.
The `Dynox` global currently exposes only engine/version metadata.

Do not treat this initial runtime as a hardened hostile-code security boundary.
Before executing untrusted projects in a public service, add process-level
isolation, memory limits, cancellation, concurrency limits and security review.
