#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Opens the Google sign-in page in the user's default browser.
        .plugin(tauri_plugin_opener::init())
        // Lets the web UI call Google's token endpoint without CORS limits.
        .plugin(tauri_plugin_http::init())
        // Spawns a one-shot localhost server that receives the OAuth redirect.
        .plugin(tauri_plugin_oauth::init())
        // Auto-update from GitHub Releases (signed with the TripLog updater key).
        .plugin(tauri_plugin_updater::Builder::new().build())
        // Relaunch after an update is installed.
        .plugin(tauri_plugin_process::init())
        .run(tauri::generate_context!())
        .expect("error while running TripLog");
}
