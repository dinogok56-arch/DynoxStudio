#[tauri::command]
async fn run_script(name: String, source: String) -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let config = dynox_runtime::RuntimeConfig {
            script_name: name,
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
        .invoke_handler(tauri::generate_handler![run_script])
        .run(tauri::generate_context!())
        .expect("error while running DynoxStudio");
}
