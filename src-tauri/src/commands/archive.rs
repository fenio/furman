use crate::commands::file::FileOpState;
use crate::local::{self, OpFlags};
use crate::models::{DirListing, FileEntry, FmError, ProgressEvent};
use std::collections::HashSet;
use std::io::{Read, Write};
use std::path::Path;
use std::process::{Child, Command, ExitStatus, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::ipc::Channel;

/// Represents a raw entry parsed from 7z output.
struct RawEntry {
    full_path: String,
    size: u64,
    is_dir: bool,
    modified: i64, // epoch ms
    encrypted: bool,
}

/// The frontend asks for a password when it sees this text.
const PASSWORD_ERROR: &str = "Archive password is missing or wrong";

/// Answer 7z's password question. Passing it as an argument would show it to every
/// process on the computer. It is sent twice because 7z may ask to repeat it, and
/// an empty answer keeps 7z from waiting when there is no password.
fn send_password(child: &mut Child, password: Option<&str>) {
    if let Some(mut stdin) = child.stdin.take() {
        let password = password.unwrap_or_default();
        // 7z may finish without reading it.
        let _ = stdin.write_all(format!("{password}\n{password}\n").as_bytes());
    }
}

fn run_7z(args: &[&str], password: Option<&str>) -> Result<std::process::Output, FmError> {
    let mut child = Command::new("7z")
        .args(args)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| seven_zip_error(&e))?;
    send_password(&mut child, password);
    let output = child.wait_with_output()?;
    if output.status.success() {
        return Ok(output);
    }
    let stderr = String::from_utf8_lossy(&output.stderr);
    Err(FmError::Other(if stderr.contains("Wrong password") {
        PASSWORD_ERROR.into()
    } else {
        format!("7z failed: {stderr}")
    }))
}

/// Check that `password` opens the selected entries. Must run before extracting over
/// existing files, because 7z empties them when the password is wrong.
#[tauri::command(async)]
pub fn check_archive_password(
    archive_path: String,
    internal_paths: Vec<String>,
    password: Option<String>,
) -> Result<(), FmError> {
    let password = password.as_deref();
    let entries = list_7z_cli(&archive_path, password)?;
    let selected = |path: &str| {
        internal_paths.iter().any(|selected| {
            path.strip_prefix(selected.trim_end_matches('/'))
                .is_some_and(|rest| rest.is_empty() || rest.starts_with('/'))
        })
    };
    // shortcut: tests one file, test all of them if archives with several passwords matter
    let Some(entry) = entries
        .iter()
        .filter(|entry| entry.encrypted && entry.size > 0 && selected(&entry.full_path))
        .min_by_key(|entry| entry.size)
    else {
        return Ok(());
    };
    if password.is_none() {
        return Err(FmError::Other(PASSWORD_ERROR.into()));
    }
    run_7z(&["t", "-spd", "--", &archive_path, &entry.full_path], password).map(|_| ())
}

/// List the contents of an archive at a given internal path.
///
/// Uses the `7z` CLI tool to list archive contents.
/// Supports ZIP, 7Z, RAR, TAR, GZ, and any other format 7z supports.
#[tauri::command(async)]
pub fn list_archive(
    archive_path: String,
    internal_path: String,
    password: Option<String>,
) -> Result<DirListing, FmError> {
    let fs_path = Path::new(&archive_path);
    if !fs_path.exists() {
        return Err(FmError::NotFound(archive_path.clone()));
    }

    let raw_entries = list_7z_cli(&archive_path, password.as_deref())?;

    let prefix = internal_path.trim_matches('/').to_string();

    build_listing(&archive_path, &prefix, &raw_entries)
}

/// Explain why `7z` could not be started.
fn seven_zip_error(e: &std::io::Error) -> FmError {
    if e.kind() != std::io::ErrorKind::NotFound {
        return FmError::Other(format!("Failed to run 7z: {e}"));
    }
    #[cfg(target_os = "macos")]
    let hint = "brew install 7zip";
    #[cfg(not(target_os = "macos"))]
    let hint = "sudo apt install p7zip-full (or your distro's equivalent)";
    FmError::Other(format!("7z not found. Install with: {hint}"))
}

/// Run `7z l -slt <archive>` and parse the technical listing output.
///
/// The -slt flag produces a machine-readable format with key = value pairs per entry.
fn list_7z_cli(archive_path: &str, password: Option<&str>) -> Result<Vec<RawEntry>, FmError> {
    let output = run_7z(&["l", "-slt", archive_path], password)?;
    let stdout = String::from_utf8_lossy(&output.stdout);
    parse_7z_slt(&stdout)
}

/// Parse 7z -slt output format.
///
/// Each entry is a block of "Key = Value" lines separated by blank lines.
/// Key fields we care about: Path, Size, Folder, Modified
fn parse_7z_slt(output: &str) -> Result<Vec<RawEntry>, FmError> {
    let mut entries = Vec::new();
    let mut current_path: Option<String> = None;
    let mut current_size: u64 = 0;
    let mut current_is_dir = false;
    let mut current_modified: i64 = 0;
    let mut current_encrypted = false;
    let mut in_entry = false;

    for line in output.lines() {
        let line = line.trim();

        if line.is_empty() {
            // End of a block — save if we have an entry
            if in_entry {
                if let Some(path) = current_path.take() {
                    if !path.is_empty() {
                        entries.push(RawEntry {
                            full_path: path,
                            size: current_size,
                            is_dir: current_is_dir,
                            modified: current_modified,
                            encrypted: current_encrypted,
                        });
                    }
                }
                in_entry = false;
                current_size = 0;
                current_is_dir = false;
                current_modified = 0;
                current_encrypted = false;
            }
            continue;
        }

        if let Some((key, value)) = line.split_once(" = ") {
            let key = key.trim();
            let value = value.trim();
            match key {
                "Path" => {
                    // Skip the first "Path" which is the archive itself (appears before entries)
                    in_entry = true;
                    current_path = Some(value.replace('\\', "/"));
                }
                "Size" => {
                    current_size = value.parse().unwrap_or(0);
                }
                "Folder" => {
                    current_is_dir = value == "+";
                }
                "Modified" => {
                    current_modified = parse_7z_datetime(value);
                }
                "Encrypted" => {
                    current_encrypted = value == "+";
                }
                _ => {}
            }
        }
    }

    // Don't forget the last entry
    if in_entry {
        if let Some(path) = current_path.take() {
            if !path.is_empty() {
                entries.push(RawEntry {
                    full_path: path,
                    size: current_size,
                    is_dir: current_is_dir,
                    modified: current_modified,
                    encrypted: current_encrypted,
                });
            }
        }
    }

    // The first entry from 7z -slt is the archive itself; remove it
    if !entries.is_empty() {
        entries.remove(0);
    }

    Ok(entries)
}

/// Parse a 7z datetime string like "2024-01-15 10:30:22" into epoch milliseconds.
fn parse_7z_datetime(s: &str) -> i64 {
    // Try parsing "YYYY-MM-DD HH:MM:SS" format
    chrono::NaiveDateTime::parse_from_str(s, "%Y-%m-%d %H:%M:%S")
        .or_else(|_| chrono::NaiveDateTime::parse_from_str(s, "%Y-%m-%d %H:%M:%S%.f"))
        .map(|dt| dt.and_utc().timestamp_millis())
        .unwrap_or(0)
}

/// Build a DirListing from raw archive entries, showing only immediate children
/// at the given prefix level (like readdir).
fn build_listing(
    archive_path: &str,
    prefix: &str,
    raw_entries: &[RawEntry],
) -> Result<DirListing, FmError> {
    let mut entries: Vec<FileEntry> = Vec::new();
    let mut total_size: u64 = 0;
    let mut seen_dirs: HashSet<String> = HashSet::new();

    // ".." entry — at archive root, points to real filesystem parent;
    // inside a subdirectory, points to parent within archive
    let parent_path = if prefix.is_empty() {
        Path::new(archive_path)
            .parent()
            .map(|p| p.to_string_lossy().into_owned())
            .unwrap_or_else(|| "/".to_string())
    } else {
        let parent_internal = match prefix.rfind('/') {
            Some(pos) => &prefix[..pos],
            None => "",
        };
        format!("archive://{archive_path}#{parent_internal}")
    };

    entries.push(FileEntry {
        name: "..".to_string(),
        path: parent_path,
        size: 0,
        is_dir: true,
        is_symlink: false,
        symlink_target: None,
        modified: 0,
        permissions: 0,
        owner: String::new(),
        group: String::new(),
        extension: None,
        git_status: None,
        storage_class: None,
    });

    let prefix_with_slash = if prefix.is_empty() {
        String::new()
    } else {
        format!("{prefix}/")
    };

    for raw in raw_entries {
        let entry_path = raw.full_path.trim_end_matches('/');

        let relative = if prefix_with_slash.is_empty() {
            entry_path.to_string()
        } else if let Some(rel) = entry_path.strip_prefix(&prefix_with_slash) {
            rel.to_string()
        } else {
            continue;
        };

        if relative.is_empty() {
            continue;
        }

        if let Some(slash_pos) = relative.find('/') {
            // Deeper entry — implies a subdirectory
            let dir_name = &relative[..slash_pos];
            if seen_dirs.insert(dir_name.to_string()) {
                let internal = if prefix.is_empty() {
                    dir_name.to_string()
                } else {
                    format!("{prefix}/{dir_name}")
                };
                entries.push(FileEntry {
                    name: dir_name.to_string(),
                    path: format!("archive://{archive_path}#{internal}"),
                    size: 0,
                    is_dir: true,
                    is_symlink: false,
                    symlink_target: None,
                    modified: 0,
                    permissions: 0o755,
                    owner: String::new(),
                    group: String::new(),
                    extension: None,
                    git_status: None,
                    storage_class: None,
                });
            }
        } else if raw.is_dir {
            if seen_dirs.insert(relative.clone()) {
                let internal = if prefix.is_empty() {
                    relative.clone()
                } else {
                    format!("{prefix}/{relative}")
                };
                entries.push(FileEntry {
                    name: relative.clone(),
                    path: format!("archive://{archive_path}#{internal}"),
                    size: 0,
                    is_dir: true,
                    is_symlink: false,
                    symlink_target: None,
                    modified: raw.modified,
                    permissions: 0o755,
                    owner: String::new(),
                    group: String::new(),
                    extension: None,
                    git_status: None,
                    storage_class: None,
                });
            }
        } else {
            let ext = Path::new(&relative)
                .extension()
                .map(|e| e.to_string_lossy().into_owned());
            let internal = if prefix.is_empty() {
                relative.clone()
            } else {
                format!("{prefix}/{relative}")
            };
            total_size += raw.size;
            entries.push(FileEntry {
                name: relative.clone(),
                path: format!("archive://{archive_path}#{internal}"),
                size: raw.size,
                is_dir: false,
                is_symlink: false,
                symlink_target: None,
                modified: raw.modified,
                permissions: 0o644,
                owner: String::new(),
                group: String::new(),
                extension: ext,
                git_status: None,
                storage_class: None,
            });
        }
    }

    // Sort: directories first, then alphabetical case-insensitive (skip "..")
    entries[1..].sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });

    let archive_name = Path::new(archive_path)
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| archive_path.to_string());
    let display_path = if prefix.is_empty() {
        format!("[{archive_name}]")
    } else {
        format!("[{archive_name}]/{prefix}")
    };

    Ok(DirListing {
        path: display_path,
        entries,
        total_size,
        free_space: 0,
    })
}

/// Extract a single file from an archive to a temporary directory and return
/// the path to the extracted file.  Used by the frontend viewer/editor to
/// open files inside archives without a full extraction workflow.
#[tauri::command(async)]
pub fn extract_archive_to_temp(
    archive_path: String,
    internal_path: String,
    password: Option<String>,
) -> Result<String, FmError> {
    let fs_path = Path::new(&archive_path);
    if !fs_path.exists() {
        return Err(FmError::NotFound(archive_path.clone()));
    }

    let safe_internal_path = crate::commands::temp::safe_relative_path(&internal_path)?;
    let tmp_dir = crate::commands::temp::create_temp_dir_path("archive")?;

    let target = format!("-o{}", tmp_dir.display());
    let args = ["x", &archive_path, &target, "-y", "-spd", "--", &internal_path];
    if let Err(error) = run_7z(&args, password.as_deref()) {
        let _ = std::fs::remove_dir_all(&tmp_dir);
        return Err(error);
    }

    let extracted = tmp_dir.join(safe_internal_path);
    let canonical_tmp_dir = match std::fs::canonicalize(&tmp_dir) {
        Ok(path) => path,
        Err(error) => {
            let _ = std::fs::remove_dir_all(&tmp_dir);
            return Err(FmError::Io(error));
        }
    };
    let canonical_extracted = match std::fs::canonicalize(&extracted) {
        Ok(path) => path,
        Err(error) => {
            let _ = std::fs::remove_dir_all(&tmp_dir);
            return Err(if error.kind() == std::io::ErrorKind::NotFound {
                FmError::NotFound(format!("Extracted file not found: {}", extracted.display()))
            } else {
                FmError::Io(error)
            });
        }
    };
    let is_regular_file = canonical_extracted
        .metadata()
        .map(|metadata| metadata.is_file())
        .unwrap_or(false);
    if !canonical_extracted.starts_with(&canonical_tmp_dir) || !is_regular_file {
        let _ = std::fs::remove_dir_all(&tmp_dir);
        return Err(FmError::Other(
            "Archive entry did not extract to a regular file".into(),
        ));
    }

    Ok(extracted.to_string_lossy().into_owned())
}

/// Extract specific files/directories from an archive to a destination directory.
///
/// `archive_path` — filesystem path to the archive.
/// `internal_paths` — list of paths inside the archive (the part after `#` in `archive://...#path`).
/// `destination` — filesystem directory to extract into.
#[tauri::command(async)]
pub fn extract_archive(
    id: String,
    archive_path: String,
    internal_paths: Vec<String>,
    destination: String,
    password: Option<String>,
    channel: Channel<ProgressEvent>,
    state: tauri::State<'_, FileOpState>,
) -> Result<(), FmError> {
    let fs_path = Path::new(&archive_path);
    if !fs_path.exists() {
        return Err(FmError::NotFound(archive_path.clone()));
    }

    let dest = Path::new(&destination);
    if !dest.exists() {
        return Err(FmError::NotFound(destination.clone()));
    }
    if internal_paths.is_empty() {
        return Err(FmError::Other("No archive entries selected".into()));
    }
    for path in &internal_paths {
        crate::commands::temp::safe_relative_path(path)?;
    }

    let files_total = internal_paths.len() as u32;

    let flags = Arc::new(OpFlags {
        cancel: AtomicBool::new(false),
        pause: AtomicBool::new(false),
    });

    // Use `7z x` to extract with full paths, targeting specific files.
    // -o sets output directory, -y auto-confirms overwrites, -spd treats names literally.
    let mut args = vec![
        "x".to_string(),
        archive_path.clone(),
        format!("-o{destination}"),
        "-y".to_string(),
        "-spd".to_string(),
        "--".to_string(),
    ];
    for p in &internal_paths {
        args.push(p.clone());
    }

    let mut child = Command::new("7z")
        .args(&args)
        .stdin(Stdio::piped())
        .spawn()
        .map_err(|e| seven_zip_error(&e))?;
    send_password(&mut child, password.as_deref());

    {
        let mut map = match state.0.lock() {
            Ok(map) => map,
            Err(error) => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(FmError::Other(error.to_string()));
            }
        };
        map.insert(id.clone(), flags.clone());
    }

    let result = match wait_or_cancel(&mut child, &flags) {
        Ok(status) if status.success() => Ok(()),
        Ok(status) => Err(FmError::Other(format!(
            "7z extract failed with exit code: {}",
            status.code().unwrap_or(-1)
        ))),
        Err(e) => Err(e),
    };

    // Clean up the flags from state.
    if let Ok(mut map) = state.0.lock() {
        map.remove(&id);
    }

    result?;

    // Report completion
    let _ = channel.send(ProgressEvent {
        id,
        bytes_done: 0,
        bytes_total: 0,
        current_file: String::new(),
        files_done: files_total,
        files_total,
    });

    Ok(())
}

/// Wait for `child`, killing it if the operation is cancelled.
fn wait_or_cancel(child: &mut Child, flags: &OpFlags) -> Result<ExitStatus, FmError> {
    loop {
        match child.try_wait() {
            Ok(Some(status)) => return Ok(status),
            Ok(None) if flags.cancel.load(Ordering::Relaxed) => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(FmError::Other("Operation cancelled".into()));
            }
            Ok(None) => std::thread::sleep(std::time::Duration::from_millis(100)),
            Err(e) => return Err(FmError::Other(format!("Failed to wait on 7z: {e}"))),
        }
    }
}

/// Pack `sources`, which share one parent folder, into a new zip or 7z file.
#[tauri::command(async)]
pub fn create_archive(
    id: String,
    sources: Vec<String>,
    archive_path: String,
    level: u8,
    password: Option<String>,
    channel: Channel<ProgressEvent>,
    state: tauri::State<'_, FileOpState>,
) -> Result<(), FmError> {
    let flags = Arc::new(OpFlags {
        cancel: AtomicBool::new(false),
        pause: AtomicBool::new(false),
    });
    state
        .0
        .lock()
        .map_err(|e| FmError::Other(e.to_string()))?
        .insert(id.clone(), flags.clone());

    let bytes_total = sources.iter().map(|s| local::total_bytes(Path::new(s))).sum::<u64>();
    let files_total = sources.len() as u32;
    let progress_id = id.clone();
    let result = pack(&sources, Path::new(&archive_path), level, password.as_deref(), &flags, move |percent| {
        let _ = channel.send(ProgressEvent {
            id: progress_id.clone(),
            bytes_done: (bytes_total as f64 * f64::from(percent) / 100.0) as u64,
            bytes_total,
            current_file: String::new(),
            files_done: if percent == 100 { files_total } else { 0 },
            files_total,
        });
    });

    if let Ok(mut map) = state.0.lock() {
        map.remove(&id);
    }
    result
}

fn pack(
    sources: &[String],
    archive: &Path,
    level: u8,
    password: Option<&str>,
    flags: &OpFlags,
    on_percent: impl Fn(u8) + Send + 'static,
) -> Result<(), FmError> {
    let format = match archive.extension().and_then(|e| e.to_str()) {
        Some("zip") => "-tzip",
        Some("7z") => "-t7z",
        _ => return Err(FmError::Other("Archive name must end in .zip or .7z".into())),
    };
    if level > 9 {
        return Err(FmError::Other("Invalid compression level".into()));
    }
    let protection: &[&str] = match password {
        None => &[],
        Some(p) if p.is_empty() || p.contains(['\n', '\r', '\0']) => {
            return Err(FmError::Other("Invalid archive password".into()));
        }
        Some(p) if format == "-tzip" && !p.chars().all(|c| matches!(c, ' '..='~')) => {
            return Err(FmError::Other(
                "Zip passwords can use only unaccented letters, digits and symbols".into(),
            ));
        }
        Some(_) if format == "-tzip" => &["-p", "-mem=AES256"],
        // Also hides the file names.
        Some(_) => &["-p", "-mhe=on"],
    };
    if std::fs::symlink_metadata(archive).is_ok() {
        return Err(FmError::AlreadyExists(archive.to_string_lossy().into_owned()));
    }
    let folder = archive
        .parent()
        .ok_or_else(|| FmError::Other("Invalid archive path".into()))?;
    let root = sources
        .first()
        .and_then(|s| Path::new(s).parent())
        .ok_or_else(|| FmError::Other("Nothing to archive".into()))?;

    // "./" keeps names starting with "-" or "@" from being read as options.
    let mut names = Vec::with_capacity(sources.len());
    for source in sources {
        let source = Path::new(source);
        match source.file_name() {
            Some(name) if source.parent() == Some(root) => names.push(Path::new(".").join(name)),
            _ => return Err(FmError::Other("Archived items must be in one folder".into())),
        }
    }

    // Built aside, so a failed or cancelled run leaves nothing behind.
    let work = tempfile::Builder::new().prefix(".furman-archive-").tempdir_in(folder)?;
    let partial = std::path::absolute(work.path().join("archive"))?
        .with_extension(format.trim_start_matches("-t"));
    let log = work.path().join("errors");

    let mut child = Command::new("7z")
        // -snl stores links as links, -spd takes names literally, -bsp1 prints percentages.
        .args(["a", format, "-snl", "-spd", "-y", "-bso0", "-bsp1"])
        .arg(format!("-mx={level}"))
        .args(protection)
        .arg(&partial)
        .arg("--")
        .args(&names)
        .current_dir(root)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(std::fs::File::create(&log)?)
        .spawn()
        .map_err(|e| seven_zip_error(&e))?;
    send_password(&mut child, password);

    let reader = child.stdout.take().map(|mut stdout| {
        std::thread::spawn(move || {
            let mut buffer = [0u8; 4096];
            let mut last = None;
            while let Ok(count @ 1..) = stdout.read(&mut buffer) {
                let percent = last_percent(&String::from_utf8_lossy(&buffer[..count]));
                if percent.is_some() && percent != last {
                    last = percent;
                    on_percent(percent.unwrap_or(0));
                }
            }
        })
    });
    let status = wait_or_cancel(&mut child, flags);
    if let Some(reader) = reader {
        let _ = reader.join();
    }

    // 7z also exits with an error when it had to skip a file.
    if !status?.success() {
        let errors = std::fs::read(&log).unwrap_or_default();
        return Err(FmError::Other(format!(
            "7z could not create the archive: {}",
            String::from_utf8_lossy(&errors).trim()
        )));
    }
    tempfile::TempPath::try_from_path(partial)?
        .persist_noclobber(archive)
        .map_err(|e| FmError::Io(e.error))
}

/// The last "42%" in 7z's progress output.
fn last_percent(text: &str) -> Option<u8> {
    let before = &text[..text.rfind('%')?];
    let digits = before.rfind(|c: char| !c.is_ascii_digit()).map_or(0, |i| i + 1);
    before[digits..].parse().ok().filter(|percent| *percent <= 100)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn flags(cancel: bool) -> OpFlags {
        OpFlags {
            cancel: AtomicBool::new(cancel),
            pause: AtomicBool::new(false),
        }
    }

    #[test]
    fn reads_the_latest_percentage() {
        assert_eq!(last_percent("  0%\u{8}\u{8}\u{8} 42% 3 + a.txt"), Some(42));
        assert_eq!(last_percent("100%"), Some(100));
        assert_eq!(last_percent("Scanning"), None);
        assert_eq!(last_percent("odd%"), None);
    }

    #[test]
    fn packs_literal_names_and_links_without_replacing_or_leaving_files() {
        if Command::new("7z").stdout(Stdio::null()).status().is_err() {
            eprintln!("7z is not installed; skipped");
            return;
        }
        let dir = tempfile::tempdir().unwrap();
        let source = dir.path().join("source");
        std::fs::create_dir_all(source.join("folder")).unwrap();
        let names = ["-dash", "@list", "a*b", "zażółć.txt"];
        for name in names {
            std::fs::write(source.join(name), name).unwrap();
        }
        std::fs::write(source.join("aXb"), "not selected").unwrap();
        std::fs::write(source.join("folder/target"), "target").unwrap();
        std::os::unix::fs::symlink("target", source.join("folder/link")).unwrap();
        let selected: Vec<String> = names
            .iter()
            .chain(&["folder"])
            .map(|name| source.join(name).to_string_lossy().into_owned())
            .collect();

        for file in ["out.zip", "out.7z"] {
            let archive = dir.path().join(file);
            pack(&selected, &archive, 5, None, &flags(false), |_| {}).unwrap();

            let unpacked = tempfile::tempdir().unwrap();
            let output = Command::new("7z")
                .args(["x", "-bso0"])
                .arg(format!("-o{}", unpacked.path().display()))
                .arg(&archive)
                .output()
                .unwrap();
            assert!(output.status.success(), "{}", String::from_utf8_lossy(&output.stderr));
            for name in names {
                let content = std::fs::read_to_string(unpacked.path().join(name));
                assert_eq!(content.unwrap(), name);
            }
            let link = std::fs::read_link(unpacked.path().join("folder/link")).unwrap();
            assert_eq!(link, Path::new("target"));
            assert_eq!(std::fs::read_dir(unpacked.path()).unwrap().count(), 5);

            let before = std::fs::read(&archive).unwrap();
            assert!(pack(&selected, &archive, 5, None, &flags(false), |_| {}).is_err());
            assert_eq!(std::fs::read(&archive).unwrap(), before);
        }

        let cancelled = dir.path().join("cancelled.zip");
        assert!(pack(&selected, &cancelled, 5, None, &flags(true), |_| {}).is_err());
        let missing = [source.join("missing").to_string_lossy().into_owned()];
        assert!(pack(&missing, &dir.path().join("missing.zip"), 5, None, &flags(false), |_| {}).is_err());
        assert!(pack(&selected, &dir.path().join("out.rar"), 5, None, &flags(false), |_| {}).is_err());
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 3);
    }

    #[test]
    fn passwords_protect_archives_and_are_checked_before_extracting() {
        if Command::new("7z").stdout(Stdio::null()).status().is_err() {
            eprintln!("7z is not installed; skipped");
            return;
        }
        let dir = tempfile::tempdir().unwrap();
        let source = dir.path().join("secret.txt");
        std::fs::write(&source, "text ".repeat(2000)).unwrap();
        let sources = [source.to_string_lossy().into_owned()];
        let file = |name: &str| dir.path().join(name);
        let text = |path: &Path| path.to_string_lossy().into_owned();
        let is_password_error = |result: Result<(), FmError>| {
            assert_eq!(result.unwrap_err().to_string(), PASSWORD_ERROR);
        };

        for (name, password) in [("a.zip", " p\"a ss "), ("a.7z", " zażółć \"x ")] {
            let archive = file(name);
            pack(&sources, &archive, 9, Some(password), &flags(false), |_| {}).unwrap();
            let check = |password: Option<&str>| {
                check_archive_password(
                    text(&archive),
                    vec!["secret.txt".into()],
                    password.map(Into::into),
                )
            };
            check(Some(password)).unwrap();
            is_password_error(check(Some("wrong")));
            is_password_error(check(Some(password.trim())));
            is_password_error(check(None));

            let open = |password: &str| {
                extract_archive_to_temp(text(&archive), "secret.txt".into(), Some(password.into()))
            };
            let opened = open(password).unwrap();
            assert_eq!(std::fs::read(&opened).unwrap(), std::fs::read(&source).unwrap());
            let _ = std::fs::remove_dir_all(Path::new(&opened).parent().unwrap());
            is_password_error(open("wrong").map(|_| ()));
        }
        // A 7z file hides names; a zip cannot.
        assert!(list_7z_cli(&text(&file("a.7z")), None).is_err());
        assert_eq!(list_7z_cli(&text(&file("a.zip")), None).unwrap().len(), 1);

        for (name, password) in [("b.zip", "zażółć"), ("b.zip", ""), ("b.7z", "two\nlines")] {
            assert!(pack(&sources, &file(name), 5, Some(password), &flags(false), |_| {}).is_err());
        }

        pack(&sources, &file("stored.zip"), 0, None, &flags(false), |_| {}).unwrap();
        pack(&sources, &file("small.zip"), 9, None, &flags(false), |_| {}).unwrap();
        let size = |name| file(name).metadata().unwrap().len();
        assert!(size("stored.zip") > 10_000 && size("small.zip") < 1_000);
        check_archive_password(text(&file("small.zip")), vec!["secret.txt".into()], None).unwrap();
    }
}
