use crate::models::FmError;
use serde::Serialize;
use std::ffi::OsStr;
use std::os::unix::ffi::OsStrExt;
use std::path::Path;
use std::process::Command;

/// Git for repositories the user merely opened. Their own config can name
/// programs for git to run, so hooks, fsmonitor and every transport are off.
pub(super) fn browsing_git() -> Command {
    let mut cmd = Command::new("git");
    cmd.args(["-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null"])
        .env("GIT_NO_LAZY_FETCH", "1")
        .env("GIT_ALLOW_PROTOCOL", "");
    cmd
}

/// `git status --porcelain=v1` without running the repository's filter drivers.
/// Drivers from the user's own global config (such as git-lfs) keep working.
pub(super) fn browsing_git_status(dir: &Path, extra: &[&str]) -> Option<Vec<u8>> {
    let config = browsing_git()
        .arg("-C")
        .arg(dir)
        .args(["config", "--includes", "--show-scope", "--name-only", "-z"])
        .args(["--get-regexp", r"^filter\..*\.(clean|smudge|process)$"])
        .output()
        .ok()?;
    // Exit code 1 means no filter is configured.
    if !config.status.success() && config.status.code() != Some(1) {
        return None;
    }

    let mut cmd = browsing_git();
    let mut count = 0;
    let fields: Vec<&[u8]> = config.stdout.split(|b| *b == 0).collect();
    for pair in fields.chunks_exact(2) {
        let (scope, key) = (pair[0], pair[1]);
        if scope == b"global" || scope == b"system" {
            continue;
        }
        let driver = &key[..key.iter().rposition(|b| *b == b'.')?];
        for (name, value) in [("clean", ""), ("smudge", ""), ("process", ""), ("required", "false")]
        {
            // Passed through the environment because `-c` splits names at "=".
            let key = [driver, b".", name.as_bytes()].concat();
            cmd.env(format!("GIT_CONFIG_KEY_{count}"), OsStr::from_bytes(&key))
                .env(format!("GIT_CONFIG_VALUE_{count}"), value);
            count += 1;
        }
    }

    // A submodule has its own config, so don't look for changes inside one.
    let out = cmd
        .env("GIT_CONFIG_COUNT", count.to_string())
        .arg("-C")
        .arg(dir)
        .args(["status", "--porcelain=v1", "-unormal", "--ignore-submodules=dirty"])
        .args(extra)
        .output()
        .ok()?;
    out.status.success().then_some(out.stdout)
}

#[derive(Debug, Clone, Serialize)]
pub struct GitRepoInfo {
    pub branch: String,
    pub ahead: u32,
    pub behind: u32,
    pub dirty: bool,
}

#[tauri::command(async)]
pub fn git_repo_info(path: String) -> Result<Option<GitRepoInfo>, FmError> {
    // Check if inside a git work tree
    let check = browsing_git()
        .args(["-C", &path, "rev-parse", "--is-inside-work-tree"])
        .output();
    match check {
        Ok(o) if o.status.success() => {}
        _ => return Ok(None),
    }

    // Branch name
    let branch_out = browsing_git()
        .args(["-C", &path, "branch", "--show-current"])
        .output()
        .map_err(|e| FmError::Other(e.to_string()))?;
    let branch = String::from_utf8_lossy(&branch_out.stdout)
        .trim()
        .to_string();
    let branch = if branch.is_empty() {
        // Detached HEAD — show short SHA
        let head_out = browsing_git()
            .args(["-C", &path, "rev-parse", "--short", "HEAD"])
            .output()
            .map_err(|e| FmError::Other(e.to_string()))?;
        let sha = String::from_utf8_lossy(&head_out.stdout).trim().to_string();
        if sha.is_empty() {
            "HEAD".to_string()
        } else {
            sha
        }
    } else {
        branch
    };

    // Ahead / behind
    let (ahead, behind) = match browsing_git()
        .args([
            "-C",
            &path,
            "rev-list",
            "--count",
            "--left-right",
            "@{upstream}...HEAD",
        ])
        .output()
    {
        Ok(o) if o.status.success() => {
            let text = String::from_utf8_lossy(&o.stdout).trim().to_string();
            let parts: Vec<&str> = text.split_whitespace().collect();
            if parts.len() == 2 {
                (
                    parts[1].parse::<u32>().unwrap_or(0),
                    parts[0].parse::<u32>().unwrap_or(0),
                )
            } else {
                (0, 0)
            }
        }
        _ => (0, 0), // No upstream configured
    };

    // Dirty check
    let dirty = browsing_git_status(Path::new(&path), &[]).is_some_and(|out| !out.is_empty());

    Ok(Some(GitRepoInfo {
        branch,
        ahead,
        behind,
        dirty,
    }))
}

#[tauri::command(async)]
pub fn git_pull(path: String) -> Result<String, FmError> {
    let output = Command::new("git")
        .args(["-C", &path, "pull"])
        .output()
        .map_err(|e| FmError::Other(e.to_string()))?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).to_string();

    if !output.status.success() {
        return Err(FmError::Other(format!("{stdout}{stderr}")));
    }

    Ok(format!("{stdout}{stderr}"))
}

#[tauri::command(async)]
pub fn git_list_branches(path: String) -> Result<Vec<String>, FmError> {
    let output = browsing_git()
        .args(["-C", &path, "branch", "--format=%(refname:short)"])
        .output()
        .map_err(|e| FmError::Other(e.to_string()))?;

    if !output.status.success() {
        return Err(FmError::Other(
            String::from_utf8_lossy(&output.stderr).trim().to_string(),
        ));
    }

    let branches = String::from_utf8_lossy(&output.stdout)
        .lines()
        .map(|l| l.trim().to_string())
        .filter(|l| !l.is_empty())
        .collect();

    Ok(branches)
}

#[tauri::command(async)]
pub fn git_checkout(path: String, branch: String) -> Result<String, FmError> {
    let output = Command::new("git")
        .args(["-C", &path, "checkout", &branch])
        .output()
        .map_err(|e| FmError::Other(e.to_string()))?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).to_string();

    if !output.status.success() {
        return Err(FmError::Other(format!("{stdout}{stderr}")));
    }

    Ok(format!("{stdout}{stderr}").trim().to_string())
}
