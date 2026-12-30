use mlua::{Error as LuaError, Lua, LuaOptions, StdLib, Value, Variadic, VmState};
use std::cell::{Cell, RefCell};
use std::rc::Rc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

const MAX_SOURCE_BYTES: usize = 256 * 1024;
const MAX_OUTPUT_LINES: usize = 200;
const MAX_OUTPUT_BYTES: usize = 16 * 1024;
const MAX_MEMORY_BYTES: usize = 64 * 1024 * 1024;

#[derive(Debug, Clone)]
pub struct RuntimeConfig {
    /// Luau interrupt checkpoints (loop iterations and calls), not VM instructions.
    pub interrupt_limit: u64,
    pub script_name: String,
    /// Set to `true` from another thread to stop the script.
    pub cancel: Arc<AtomicBool>,
}

impl Default for RuntimeConfig {
    fn default() -> Self {
        Self {
            interrupt_limit: 500_000,
            script_name: "Script".to_string(),
            cancel: Arc::default(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ExecutionResult {
    pub output: Vec<String>,
    pub interrupts_used: u64,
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
/// An interrupt budget bounds loops and calls; memory, source and output are bounded too.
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
    lua.set_memory_limit(MAX_MEMORY_BYTES)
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

    let counter = Rc::new(Cell::new(0_u64));
    let interrupt_counter = Rc::clone(&counter);
    let limit = config.interrupt_limit;
    let cancel = Arc::clone(&config.cancel);
    lua.set_interrupt(move |_| {
        if cancel.load(Ordering::Relaxed) {
            return Err(LuaError::RuntimeError("Dynox script stopped".to_string()));
        }
        let used = interrupt_counter.get().saturating_add(1);
        interrupt_counter.set(used);
        if used > limit {
            return Err(LuaError::RuntimeError(
                "Dynox instruction budget exceeded".to_string(),
            ));
        }
        Ok(VmState::Continue)
    });

    let execution = lua
        .load(source)
        .set_name(&config.script_name)
        .exec();

    lua.remove_interrupt();

    if let Err(error) = execution {
        return Err(error.to_string());
    }

    let captured = output.borrow().lines.clone();
    Ok(ExecutionResult {
        output: captured,
        interrupts_used: counter.get(),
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
            interrupt_limit: 10_000,
            script_name: "InfiniteLoop".to_string(),
            ..Default::default()
        };
        let error = execute("while true do end", config).unwrap_err();
        assert!(error.contains("instruction budget"));
    }

    #[test]
    fn pcall_cannot_escape_the_budget() {
        let config = RuntimeConfig {
            interrupt_limit: 10_000,
            script_name: "PcallLoop".to_string(),
            ..Default::default()
        };
        let source = "while true do pcall(function() while true do end end) end";
        assert!(execute(source, config).unwrap_err().contains("instruction budget"));
    }

    #[test]
    fn stops_when_cancelled() {
        let config = RuntimeConfig {
            interrupt_limit: u64::MAX,
            ..Default::default()
        };
        let cancel = Arc::clone(&config.cancel);
        let stopper = std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(100));
            cancel.store(true, Ordering::Relaxed);
        });
        let error = execute("while true do end", config).unwrap_err();
        stopper.join().unwrap();
        assert!(error.contains("stopped"));
    }

    #[test]
    fn reports_script_errors() {
        let error = execute("error('expected test error')", RuntimeConfig::default())
            .unwrap_err();
        assert!(error.contains("expected test error"));
    }
}
