use mlua::{Error as LuaError, HookTriggers, Lua, LuaOptions, StdLib, Value, Variadic};
use std::cell::{Cell, RefCell};
use std::rc::Rc;

const MAX_SOURCE_BYTES: usize = 256 * 1024;
const MAX_OUTPUT_LINES: usize = 200;
const MAX_OUTPUT_BYTES: usize = 16 * 1024;
const HOOK_INTERVAL: u64 = 1_000;

#[derive(Debug, Clone)]
pub struct RuntimeConfig {
    pub instruction_limit: u64,
    pub script_name: String,
}

impl Default for RuntimeConfig {
    fn default() -> Self {
        Self {
            instruction_limit: 500_000,
            script_name: "Script".to_string(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ExecutionResult {
    pub output: Vec<String>,
    pub instructions_used: u64,
}

#[derive(Default)]
struct OutputBuffer {
    lines: Vec<String>,
    bytes: usize,
}

impl OutputBuffer {
    fn push(&mut self, line: String) {
        if self.lines.len() >= MAX_OUTPUT_LINES || self.bytes >= MAX_OUTPUT_BYTES {
            return;
        }

        let remaining = MAX_OUTPUT_BYTES - self.bytes;
        let bounded = if line.len() > remaining {
            let mut end = remaining;
            while !line.is_char_boundary(end) {
                end -= 1;
            }
            line[..end].to_string()
        } else {
            line
        };

        self.bytes += bounded.len();
        self.lines.push(bounded);
    }
}

/// Execute one Luau chunk in a fresh VM.
///
/// The VM receives Luau's safe standard library set, with filesystem, process,
/// package loading and dynamic code-loading globals explicitly unavailable.
/// An instruction hook bounds CPU work; source and captured output are bounded too.
/// This is a restricted script environment, not a complete Roblox runtime.
pub fn execute(source: &str, config: RuntimeConfig) -> Result<ExecutionResult, String> {
    if source.len() > MAX_SOURCE_BYTES {
        return Err(format!(
            "Script exceeds the {} byte source limit",
            MAX_SOURCE_BYTES
        ));
    }

    let lua = Lua::new_with(StdLib::ALL_SAFE, LuaOptions::default())
        .map_err(|error| error.to_string())?;

    for name in ["io", "os", "package", "debug", "require", "load", "loadstring", "dofile", "collectgarbage"] {
        lua.globals()
            .set(name, Value::Nil)
            .map_err(|error| error.to_string())?;
    }

    let output = Rc::new(RefCell::new(OutputBuffer::default()));
    let print_output = Rc::clone(&output);
    let print_fn = lua
        .create_function(move |_, args: Variadic<Value>| {
            let line = args
                .iter()
                .map(|value| match value {
                    Value::String(value) => value.to_string_lossy(),
                    Value::Nil => "nil".to_string(),
                    Value::Boolean(value) => value.to_string(),
                    Value::Integer(value) => value.to_string(),
                    Value::Number(value) => value.to_string(),
                    other => format!("{other:?}"),
                })
                .collect::<Vec<_>>()
                .join("\t");
            print_output.borrow_mut().push(line);
            Ok(())
        })
        .map_err(|error| error.to_string())?;

    lua.globals()
        .set("print", print_fn.clone())
        .map_err(|error| error.to_string())?;
    lua.globals()
        .set("warn", print_fn)
        .map_err(|error| error.to_string())?;

    let dynox = lua.create_table().map_err(|error| error.to_string())?;
    dynox
        .set("version", "0.1.0")
        .map_err(|error| error.to_string())?;
    dynox
        .set("engine", "Dynox")
        .map_err(|error| error.to_string())?;
    lua.globals()
        .set("Dynox", dynox)
        .map_err(|error| error.to_string())?;

    let instruction_counter = Rc::new(Cell::new(0_u64));
    let hook_counter = Rc::clone(&instruction_counter);
    let instruction_limit = config.instruction_limit.max(HOOK_INTERVAL);
    lua.set_hook(
        HookTriggers::new().every_nth_instruction(HOOK_INTERVAL as u32),
        move |_, _| {
            let used = hook_counter.get().saturating_add(HOOK_INTERVAL);
            hook_counter.set(used);
            if used > instruction_limit {
                return Err(LuaError::RuntimeError(
                    "Dynox instruction budget exceeded".to_string(),
                ));
            }
            Ok(())
        },
    );

    let execution = lua
        .load(source)
        .set_name(&config.script_name)
        .exec();

    // Remove the hook before reading the result so host-side work is not counted.
    lua.remove_hook();

    if let Err(error) = execution {
        return Err(error.to_string());
    }

    let captured = output.borrow().lines.clone();
    Ok(ExecutionResult {
        output: captured,
        instructions_used: instruction_counter.get(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn executes_luau_and_captures_print() {
        let result = execute(
            "local message = 'hello from Luau'\nprint(message, 42)",
            RuntimeConfig::default(),
        )
        .unwrap();

        assert_eq!(result.output, vec!["hello from Luau\t42"]);
    }

    #[test]
    fn exposes_dynox_metadata() {
        let result = execute(
            "print(Dynox.engine, Dynox.version)",
            RuntimeConfig::default(),
        )
        .unwrap();

        assert_eq!(result.output, vec!["Dynox\t0.1.0"]);
    }

    #[test]
    fn hides_filesystem_and_dynamic_loader_globals() {
        let result = execute(
            "print(type(io), type(os), type(require), type(loadstring))",
            RuntimeConfig::default(),
        )
        .unwrap();

        assert_eq!(result.output, vec!["nil\tnil\tnil\tnil"]);
    }

    #[test]
    fn rejects_oversized_source() {
        let source = "x".repeat(MAX_SOURCE_BYTES + 1);
        assert!(execute(&source, RuntimeConfig::default()).unwrap_err().contains("source limit"));
    }

    #[test]
    fn stops_infinite_loops_at_instruction_budget() {
        let config = RuntimeConfig {
            instruction_limit: 10_000,
            script_name: "InfiniteLoop".to_string(),
        };
        let error = execute("while true do end", config).unwrap_err();
        assert!(error.contains("instruction budget"));
    }

    #[test]
    fn reports_script_errors() {
        let error = execute("error('expected test error')", RuntimeConfig::default())
            .unwrap_err();
        assert!(error.contains("expected test error"));
    }
}
