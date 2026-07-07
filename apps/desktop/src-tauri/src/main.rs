#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::thread;
use std::time::Duration;
use tauri::Manager;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

struct BackendState {
    child: Mutex<Option<Child>>,
}

fn backend_dir(app_handle: &tauri::AppHandle) -> PathBuf {
    if cfg!(debug_assertions) {
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("..")
            .join("..")
            .join("backend")
    } else {
        app_handle
            .path()
            .resource_dir()
            .unwrap_or_else(|_| PathBuf::from("."))
            .join("backend")
    }
}

fn python_exe(backend_dir: &PathBuf) -> PathBuf {
    let venv_python = backend_dir.join(".venv").join("Scripts").join("python.exe");
    if venv_python.exists() {
        return venv_python;
    }
    PathBuf::from("python")
}

fn backend_health_url() -> &'static str {
    "http://127.0.0.1:8765/health"
}

fn is_backend_healthy() -> bool {
    match ureq::get(backend_health_url()).timeout(Duration::from_millis(700)).call() {
        Ok(response) => response.status() == 200,
        Err(_) => false,
    }
}

fn wait_for_backend_health(timeout: Duration) -> bool {
    let started = std::time::Instant::now();
    while started.elapsed() < timeout {
        if is_backend_healthy() {
            return true;
        }
        thread::sleep(Duration::from_millis(350));
    }
    false
}

fn start_backend(app_handle: &tauri::AppHandle, state: &BackendState) -> Result<(), String> {
    let mut guard = state.child.lock().expect("backend state lock poisoned");
    if guard.is_some() {
        return Ok(());
    }

    if is_backend_healthy() {
        return Ok(());
    }

    let backend = backend_dir(app_handle);
    let python = python_exe(&backend);
    let data_dir = app_handle
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| backend.join(".desktop-data"));
    let _ = std::fs::create_dir_all(&data_dir);
    let stdout = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(data_dir.join("backend.stdout.log"))
        .map_err(|err| format!("failed to open backend stdout log: {err}"))?;
    let stderr = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(data_dir.join("backend.stderr.log"))
        .map_err(|err| format!("failed to open backend stderr log: {err}"))?;
    let mut command = Command::new(python);
    command
        .args([
            "-m",
            "uvicorn",
            "app.main:app",
            "--host",
            "127.0.0.1",
            "--port",
            "8765",
        ])
        .current_dir(backend)
        .env("APP_HOST", "127.0.0.1")
        .env("APP_PORT", "8765")
        .env("METADATA_DB_URL", format!("sqlite:///{}", data_dir.join("metadata.sqlite3").display()))
        .env("CHROMA_PERSIST_DIRECTORY", data_dir.join("chroma").display().to_string())
        .env("RAG_TELEMETRY_PERSIST_PATH", data_dir.join("rag_telemetry.jsonl").display().to_string())
        .env("DOCUMENT_CHROMA_PERSIST_DIRECTORY", data_dir.join("chroma_documents").display().to_string())
        .env("DOCUMENT_METADATA_DIRECTORY", data_dir.join("documents").display().to_string())
        .stdout(Stdio::from(stdout))
        .stderr(Stdio::from(stderr));

    #[cfg(windows)]
    command.creation_flags(CREATE_NO_WINDOW);

    let child = command
        .spawn()
        .map_err(|err| format!("failed to start Python backend: {err}"))?;

    *guard = Some(child);
    drop(guard);

    if wait_for_backend_health(Duration::from_secs(15)) {
        Ok(())
    } else {
        Err(format!(
            "Python backend did not become healthy at {}. Check logs in {}",
            backend_health_url(),
            data_dir.display()
        ))
    }
}

fn stop_backend(state: &BackendState) {
    let mut guard = state.child.lock().expect("backend state lock poisoned");
    if let Some(child) = guard.as_mut() {
        let _ = child.kill();
        let _ = child.wait();
    }
    *guard = None;
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(BackendState {
            child: Mutex::new(None),
        })
        .setup(|app| {
            let state = app.state::<BackendState>();
            start_backend(app.handle(), &state)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if matches!(event, tauri::WindowEvent::Destroyed) {
                let state = window.state::<BackendState>();
                stop_backend(&state);
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Tauri application");
}
