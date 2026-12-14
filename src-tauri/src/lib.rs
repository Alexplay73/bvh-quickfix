use std::fs;
use std::path::{Path, PathBuf};

use serde::Serialize;

#[derive(Serialize)]
struct Opened {
    path: String,
    text: String,
}

fn recents_file(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    use tauri::Manager;
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("recent.json"))
}

/// Read a BVH file and hand the text to the frontend.
///
/// Decoded as UTF-8 with replacement, never rejected: years-old SL files carry
/// cp1254 comments and accented joint names, and refusing to open them is worse
/// than showing one odd character (which the tool never rewrites anyway).
#[tauri::command]
fn read_bvh(path: String) -> Result<Opened, String> {
    let bytes = fs::read(&path).map_err(|e| format!("{}: {}", path, e))?;
    let text = match String::from_utf8(bytes) {
        Ok(t) => t,
        Err(e) => String::from_utf8_lossy(e.as_bytes()).into_owned(),
    };
    Ok(Opened { path, text })
}

/// Write the document atomically, after refreshing `<name>.bvh.bak`.
///
/// The backup is rewritten on every save (not just the first): a `.bak` from
/// three sessions ago protects nothing. The target is written to a temp file in
/// the same directory and renamed, so a crash mid-write cannot truncate the
/// user's animation.
#[tauri::command]
fn write_bvh(path: String, text: String) -> Result<Option<String>, String> {
    let p = Path::new(&path);
    if let Some(parent) = p.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
    }
    let mut backed_up = None;
    if p.exists() {
        let bak = PathBuf::from(format!("{}.bak", path));
        fs::copy(p, &bak).map_err(|e| e.to_string())?;
        backed_up = Some(bak.to_string_lossy().to_string());
    }
    let tmp = PathBuf::from(format!("{}.tmp{}", path, std::process::id()));
    fs::write(&tmp, text.as_bytes()).map_err(|e| e.to_string())?;
    fs::rename(&tmp, p).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        e.to_string()
    })?;
    Ok(backed_up)
}

/// Path handed to the exe on the command line (`bvh-quickfix.exe clip.bvh`),
/// so a file association or a drag onto the exe just works.
#[tauri::command]
fn startup_arg() -> Option<String> {
    std::env::args()
        .skip(1)
        .find(|a| a.to_lowercase().ends_with(".bvh"))
}

#[tauri::command]
fn load_recents(app: tauri::AppHandle) -> Result<Vec<String>, String> {
    let f = recents_file(&app)?;
    if !f.exists() {
        return Ok(vec![]);
    }
    let raw = fs::read_to_string(&f).map_err(|e| e.to_string())?;
    Ok(serde_json::from_str(&raw).unwrap_or_default())
}

#[tauri::command]
fn push_recent(app: tauri::AppHandle, path: String) -> Result<Vec<String>, String> {
    let f = recents_file(&app)?;
    let mut list: Vec<String> = if f.exists() {
        serde_json::from_str(&fs::read_to_string(&f).unwrap_or_default()).unwrap_or_default()
    } else {
        vec![]
    };
    list.retain(|p| !p.eq_ignore_ascii_case(&path));
    list.insert(0, path);
    list.truncate(10);
    fs::write(&f, serde_json::to_string(&list).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    Ok(list)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            read_bvh,
            write_bvh,
            load_recents,
            push_recent,
            startup_arg
        ])
        .run(tauri::generate_context!())
        .expect("error while running bvh-quickfix");
}
