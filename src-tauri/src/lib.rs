use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

/// Cancel flag of the most recent script run.
#[derive(Default)]
struct RunState(Mutex<Arc<AtomicBool>>);

#[tauri::command]
async fn import_place(request: tauri::ipc::Request<'_>) -> Result<dynox_roblox::Place, String> {
    // Some platforms deliver raw bytes as a JSON array.
    let data = match request.body() {
        tauri::ipc::InvokeBody::Raw(bytes) => bytes.clone(),
        tauri::ipc::InvokeBody::Json(value) => {
            serde_json::from_value(value.clone()).map_err(|error| error.to_string())?
        }
    };
    tauri::async_runtime::spawn_blocking(move || dynox_roblox::import(&data))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
fn stop_script(state: tauri::State<'_, RunState>) {
    if let Ok(flag) = state.0.lock() {
        flag.store(true, Ordering::Relaxed);
    }
}

#[tauri::command]
async fn run_script(
    state: tauri::State<'_, RunState>,
    name: String,
    source: String,
) -> Result<Vec<String>, String> {
    let cancel = Arc::new(AtomicBool::new(false));
    *state.0.lock().map_err(|error| error.to_string())? = Arc::clone(&cancel);
    tauri::async_runtime::spawn_blocking(move || {
        let config = dynox_runtime::RuntimeConfig {
            script_name: name,
            interrupt_limit: 50_000_000,
            cancel,
            ..Default::default()
        };
        dynox_runtime::execute(&source, config).map(|result| result.output)
    })
    .await
    .map_err(|error| error.to_string())?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![run_script, stop_script, import_place])
        .manage(RunState::default())
        .run(tauri::generate_context!())
        .expect("error while running DynoxStudio");
}
