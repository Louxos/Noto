#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::UNIX_EPOCH;
use tauri::{Emitter, Manager, State};
use tauri_plugin_fs::FsExt;

#[derive(Default)]
struct PendingOpenFiles(Mutex<Vec<String>>);

/// Racines de dossiers explicitement ouvertes par l’utilisateur durant la session.
/// Toutes les opérations de l’explorateur intégré sont strictement confinées à ces dossiers.
#[derive(Default)]
struct ExplorerRoots(Mutex<Vec<PathBuf>>);

#[tauri::command]
fn startup_paths() -> Vec<String> {
    std::env::args()
        .skip(1)
        .filter(|argument| Path::new(argument).is_file())
        .collect()
}

#[tauri::command]
fn take_pending_open_files(state: State<'_, PendingOpenFiles>) -> Vec<String> {
    state.0.lock().map(|mut paths| std::mem::take(&mut *paths)).unwrap_or_default()
}

const RELEASES_URL: &str = "https://github.com/Louxos/Noto/releases/latest";

#[tauri::command]
fn open_release_page() -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        std::process::Command::new("explorer.exe")
            .arg(RELEASES_URL)
            .creation_flags(0x08000000)
            .spawn()
            .map_err(|error| format!("Impossible d’ouvrir la page des versions : {error}"))?;
        Ok(())
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(RELEASES_URL)
            .spawn()
            .map_err(|error| format!("Impossible d’ouvrir la page des versions : {error}"))?;
        Ok(())
    }
    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    {
        std::process::Command::new("xdg-open")
            .arg(RELEASES_URL)
            .spawn()
            .map_err(|error| format!("Impossible d’ouvrir la page des versions : {error}"))?;
        Ok(())
    }
}

#[tauri::command]
fn open_default_apps_settings() -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        std::process::Command::new("cmd.exe")
            .args(["/C", "start", "", "ms-settings:defaultapps"])
            .creation_flags(0x08000000)
            .spawn()
            .map_err(|error| format!("Impossible d’ouvrir les paramètres Windows : {error}"))?;
        Ok(())
    }
    #[cfg(not(target_os = "windows"))]
    {
        Err("La gestion des associations est disponible dans l’application Windows.".to_string())
    }
}

/// Affiche un fichier produit dans l’explorateur système (dossier parent si le
/// fichier n’existe plus). Aucun programme n’est lancé depuis le fichier :
/// seule la sélection dans l’explorateur est demandée.
#[tauri::command]
fn reveal_path(path: String) -> Result<(), String> {
    let requested = PathBuf::from(path.trim());
    if path.trim().is_empty() {
        return Err("Aucun chemin à afficher n’a été fourni.".to_string());
    }
    if !requested.exists() {
        return Err(format!(
            "« {} » n’existe plus à cet emplacement.",
            requested.display()
        ));
    }

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        let mut command = std::process::Command::new("explorer.exe");
        if requested.is_file() {
            command.arg("/select,").arg(&requested);
        } else {
            command.arg(&requested);
        }
        command
            .creation_flags(0x08000000)
            .spawn()
            .map_err(|error| format!("Impossible d’ouvrir l’explorateur : {error}"))?;
        return Ok(());
    }

    #[cfg(target_os = "macos")]
    {
        let mut command = std::process::Command::new("open");
        if requested.is_file() {
            command.arg("-R").arg(&requested);
        } else {
            command.arg(&requested);
        }
        command
            .spawn()
            .map_err(|error| format!("Impossible d’ouvrir le Finder : {error}"))?;
        return Ok(());
    }

    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    {
        let directory = if requested.is_dir() {
            requested.clone()
        } else {
            requested
                .parent()
                .map(Path::to_path_buf)
                .unwrap_or_else(|| PathBuf::from("."))
        };
        std::process::Command::new("xdg-open")
            .arg(&directory)
            .spawn()
            .map_err(|error| format!("Impossible d’ouvrir le gestionnaire de fichiers : {error}"))?;
        return Ok(());
    }
}

#[tauri::command]
fn allow_file_access(app: tauri::AppHandle, path: String) -> Result<(), String> {
    let file = PathBuf::from(path);
    if !file.is_file() {
        return Err("Le fichier demandé n’existe pas ou n’est pas accessible.".to_string());
    }
    app.fs_scope()
        .allow_file(&file)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn allow_directory_access(
    app: tauri::AppHandle,
    roots: State<'_, ExplorerRoots>,
    path: String,
    recursive: Option<bool>,
) -> Result<(), String> {
    let directory = PathBuf::from(&path);
    if !directory.is_dir() {
        return Err("Le dossier choisi n’existe pas ou n’est pas accessible.".to_string());
    }
    app.fs_scope()
        .allow_directory(&directory, recursive.unwrap_or(false))
        .map_err(|error| error.to_string())?;
    if let Ok(canonical) = std::fs::canonicalize(&directory) {
        if let Ok(mut guard) = roots.0.lock() {
            if !guard.iter().any(|existing| existing == &canonical) {
                guard.push(canonical);
            }
        }
    }
    Ok(())
}

fn validate_safe_entry_name(name: &str) -> Result<String, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() || trimmed == "." || trimmed == ".." {
        return Err("Nom d’élément invalide.".to_string());
    }
    if trimmed.chars().any(|ch| matches!(ch, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|') || ch.is_control()) {
        return Err("Le nom contient des caractères interdits par le système de fichiers.".to_string());
    }
    Ok(trimmed.to_string())
}

fn is_path_inside_roots(candidate: &Path, allowed_roots: &[PathBuf]) -> bool {
    allowed_roots.iter().any(|root| candidate.starts_with(root))
}

fn resolve_authorized_existing(roots: &State<'_, ExplorerRoots>, raw_path: &str) -> Result<PathBuf, String> {
    let canonical = std::fs::canonicalize(raw_path.trim())
        .map_err(|_| "L’élément demandé est introuvable ou inaccessible.".to_string())?;
    let guard = roots.0.lock().map_err(|_| "Verrou interne indisponible.".to_string())?;
    if !is_path_inside_roots(&canonical, &guard) {
        return Err("Accès refusé : ce dossier n’a pas été ouvert par l’utilisateur dans cette session.".to_string());
    }
    Ok(canonical)
}

fn resolve_authorized_new_target(roots: &State<'_, ExplorerRoots>, raw_target: &str) -> Result<PathBuf, String> {
    let target = PathBuf::from(raw_target.trim());
    let file_name = target
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| "Nom de destination invalide.".to_string())?;
    let clean_name = validate_safe_entry_name(file_name)?;
    let parent = target
        .parent()
        .ok_or_else(|| "Dossier parent de destination introuvable.".to_string())?;
    let canonical_parent = std::fs::canonicalize(parent)
        .map_err(|_| "Le dossier de destination n’existe pas.".to_string())?;
    let guard = roots.0.lock().map_err(|_| "Verrou interne indisponible.".to_string())?;
    if !is_path_inside_roots(&canonical_parent, &guard) {
        return Err("Accès refusé : le dossier de destination n’est pas autorisé dans cette session.".to_string());
    }
    Ok(canonical_parent.join(clean_name))
}

#[tauri::command]
fn explorer_list_dir(roots: State<'_, ExplorerRoots>, path: String) -> Result<Value, String> {
    let dir = resolve_authorized_existing(&roots, &path)?;
    if !dir.is_dir() {
        return Err("Le chemin indiqué n’est pas un dossier.".to_string());
    }
    let read_dir = std::fs::read_dir(&dir)
        .map_err(|error| format!("Lecture du dossier impossible : {error}"))?;
    let mut items: Vec<Value> = Vec::new();
    for entry_res in read_dir.take(5_000) {
        let Ok(entry) = entry_res else { continue };
        let Ok(file_type) = entry.file_type() else { continue };
        if file_type.is_symlink() {
            continue;
        }
        let item_path = entry.path();
        let name = entry.file_name().to_string_lossy().into_owned();
        let (size, modified_ms) = match entry.metadata() {
            Ok(meta) => {
                let mtime = meta
                    .modified()
                    .ok()
                    .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                    .map(|d| d.as_millis() as u64)
                    .unwrap_or(0);
                (meta.len(), mtime)
            }
            Err(_) => (0, 0),
        };
        items.push(json!({
            "name": name,
            "path": item_path.to_string_lossy().into_owned(),
            "isDirectory": file_type.is_dir(),
            "size": size,
            "modifiedMs": modified_ms,
        }));
    }
    Ok(Value::Array(items))
}

#[tauri::command]
fn explorer_create_dir(
    roots: State<'_, ExplorerRoots>,
    parent_path: String,
    folder_name: String,
) -> Result<String, String> {
    let parent = resolve_authorized_existing(&roots, &parent_path)?;
    let clean_name = validate_safe_entry_name(&folder_name)?;
    let target = parent.join(clean_name);
    if target.exists() {
        return Err("Un fichier ou un dossier porte déjà ce nom.".to_string());
    }
    std::fs::create_dir(&target)
        .map_err(|error| format!("Création du dossier impossible : {error}"))?;
    Ok(target.to_string_lossy().into_owned())
}

#[tauri::command]
fn explorer_rename_or_move(
    roots: State<'_, ExplorerRoots>,
    source_path: String,
    target_path: String,
) -> Result<String, String> {
    let source = resolve_authorized_existing(&roots, &source_path)?;
    let target = resolve_authorized_new_target(&roots, &target_path)?;
    if target.exists() {
        return Err("La cible existe déjà : Noto refuse d’écraser un élément existant.".to_string());
    }
    std::fs::rename(&source, &target)
        .map_err(|error| format!("Renommage ou déplacement impossible : {error}"))?;
    Ok(target.to_string_lossy().into_owned())
}

#[tauri::command]
fn explorer_copy_file(
    roots: State<'_, ExplorerRoots>,
    source_path: String,
    target_path: String,
) -> Result<String, String> {
    let source = resolve_authorized_existing(&roots, &source_path)?;
    if !source.is_file() {
        return Err("Seuls les fichiers individuels peuvent être dupliqués par cette commande.".to_string());
    }
    let target = resolve_authorized_new_target(&roots, &target_path)?;
    if target.exists() {
        return Err("Un fichier porte déjà ce nom à l’emplacement cible.".to_string());
    }
    std::fs::copy(&source, &target)
        .map_err(|error| format!("Copie du fichier impossible : {error}"))?;
    Ok(target.to_string_lossy().into_owned())
}

#[tauri::command]
fn explorer_delete_item(roots: State<'_, ExplorerRoots>, target_path: String) -> Result<(), String> {
    let target = resolve_authorized_existing(&roots, &target_path)?;
    {
        let guard = roots.0.lock().map_err(|_| "Verrou interne indisponible.".to_string())?;
        if guard.iter().any(|root| root == &target) {
            return Err("Par sécurité, un dossier racine épinglé ne peut pas être supprimé.".to_string());
        }
    }
    if target.is_file() {
        std::fs::remove_file(&target)
            .map_err(|error| format!("Suppression du fichier impossible : {error}"))
    } else if target.is_dir() {
        std::fs::remove_dir(&target)
            .map_err(|_| "Seuls les dossiers vides peuvent être supprimés depuis Noto.".to_string())
    } else {
        Err("Type d’élément non pris en charge pour la suppression.".to_string())
    }
}

#[tauri::command]
fn adjacent_image_paths(path: String) -> Result<Vec<String>, String> {
    let image = Path::new(&path);
    if !image.is_file() || !is_supported_image(image) {
        return Err("Le fichier image n’existe pas ou n’est pas pris en charge.".to_string());
    }
    let directory = image.parent().ok_or_else(|| "Le dossier de cette image est introuvable.".to_string())?;
    let entries = std::fs::read_dir(directory).map_err(|error| error.to_string())?;
    let mut images = Vec::new();
    for entry in entries {
        let entry = entry.map_err(|error| error.to_string())?;
        if !entry.file_type().map_err(|error| error.to_string())?.is_file() {
            continue;
        }
        let sibling = entry.path();
        if is_supported_image(&sibling) {
            images.push(sibling.to_string_lossy().into_owned());
        }
    }
    Ok(images)
}

fn is_supported_image(path: &Path) -> bool {
    path.extension()
        .and_then(|extension| extension.to_str())
        .map(|extension| matches!(extension.to_ascii_lowercase().as_str(), "png" | "apng" | "jpg" | "jpeg" | "gif" | "webp" | "bmp" | "svg" | "ico" | "tif" | "tiff" | "avif"))
        .unwrap_or(false)
}

#[cfg(test)]
mod tests {
    use super::{is_path_inside_roots, is_supported_image, validate_safe_entry_name};
    use std::path::{Path, PathBuf};

    #[test]
    fn reveal_path_refuses_empty_or_missing_targets() {
        assert!(super::reveal_path(String::new()).is_err());
        assert!(super::reveal_path("   ".to_string()).is_err());
        assert!(super::reveal_path("chemin/inexistant-noto-42.txt".to_string()).is_err());
    }

    #[test]
    fn recognizes_supported_image_types_without_recursing_or_reading_contents() {
        assert!(is_supported_image(Path::new("folder/Photo.JPEG")));
        assert!(is_supported_image(Path::new("folder/page-2.tiff")));
        assert!(!is_supported_image(Path::new("folder/document.pdf")));
        assert!(!is_supported_image(Path::new("folder/photo.jpeg.txt")));
    }

    #[test]
    fn explorer_guards_reject_unsafe_names_and_unscoped_paths() {
        assert!(validate_safe_entry_name("Factures 2026").is_ok());
        assert!(validate_safe_entry_name("..").is_err());
        assert!(validate_safe_entry_name("sous/dossier").is_err());
        assert!(validate_safe_entry_name("con:test").is_err());

        let roots = vec![PathBuf::from("/tmp/autorise")];
        assert!(is_path_inside_roots(Path::new("/tmp/autorise/rapport.pdf"), &roots));
        assert!(!is_path_inside_roots(Path::new("/etc/passwd"), &roots));
    }
}

fn main() {
    tauri::Builder::default()
        .manage(PendingOpenFiles::default())
        .manage(ExplorerRoots::default())
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            let paths: Vec<String> = argv
                .into_iter()
                .skip(1)
                .filter(|argument| Path::new(argument).is_file())
                .collect();
            if let Some(queue) = app.try_state::<PendingOpenFiles>() {
                if let Ok(mut pending) = queue.0.lock() {
                    pending.extend(paths.iter().cloned());
                }
            }
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
            let _ = app.emit("noto-open-files", paths);
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            startup_paths,
            take_pending_open_files,
            open_release_page,
            open_default_apps_settings,
            allow_file_access,
            allow_directory_access,
            explorer_list_dir,
            explorer_create_dir,
            explorer_rename_or_move,
            explorer_copy_file,
            explorer_delete_item,
            adjacent_image_paths,
            reveal_path
        ])
        .run(tauri::generate_context!())
        .expect("Noto n’a pas pu démarrer.");
}
