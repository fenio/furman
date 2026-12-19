//! SFTP over the system `ssh`, so everything in `~/.ssh/config` applies:
//! aliases, ProxyJump, ProxyCommand, IdentityFile, agents and known hosts.

use std::process::Stdio;
use std::time::Duration;

use tokio::io::{AsyncRead, AsyncReadExt, AsyncWrite};
use tokio::process::{Child, Command};
use tokio::task::JoinHandle;

use super::helpers::sftperr;
use crate::models::FmError;

/// Covers the SSH login too, which may wait for a key to be approved.
pub const HANDSHAKE_TIMEOUT_SECS: u64 = 60;

/// A running `ssh`. Dropping it ends the connection.
pub struct SystemSsh {
    _child: Child,
    stderr: JoinHandle<Vec<u8>>,
}

impl SystemSsh {
    /// Explain a failed handshake with what `ssh` itself reported.
    pub async fn error(self, fallback: impl std::fmt::Display) -> FmError {
        let stderr = tokio::time::timeout(Duration::from_secs(2), self.stderr).await;
        let text = match &stderr {
            Ok(Ok(bytes)) => String::from_utf8_lossy(bytes).trim().to_string(),
            _ => String::new(),
        };
        if text.is_empty() {
            sftperr(format!("ssh connect failed: {fallback}"))
        } else {
            sftperr(format!("ssh: {text}"))
        }
    }
}

/// Start the SFTP subsystem on `host`, a name `ssh` understands.
pub fn connect(
    host: &str,
    keepalive_secs: u64,
) -> Result<(SystemSsh, impl AsyncRead + AsyncWrite + Unpin + Send + 'static), FmError> {
    // A slash would break the sftp:// paths built from this name.
    if host.is_empty() || host.starts_with('-') || host.contains('/') {
        return Err(sftperr(format!("Invalid SSH host: {host}")));
    }

    let mut child = Command::new("ssh")
        // There is no terminal to answer prompts on.
        .args(["-o", "BatchMode=yes"])
        // Config meant for interactive logins, as sftp(1) also turns off.
        .args(["-o", "ForwardAgent=no", "-o", "ForwardX11=no"])
        .args(["-o", "ClearAllForwardings=yes", "-o", "PermitLocalCommand=no"])
        .args(["-o", "RemoteCommand=none", "-o", "RequestTTY=no"])
        .args(["-o", &format!("ServerAliveInterval={keepalive_secs}")])
        .args(["-s", "--", host, "sftp"])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true)
        .spawn()
        .map_err(|e| sftperr(format!("Could not start ssh: {e}")))?;

    let (Some(stdin), Some(stdout), Some(mut stderr)) =
        (child.stdin.take(), child.stdout.take(), child.stderr.take())
    else {
        return Err(sftperr("Could not open pipes to ssh"));
    };
    let stderr = tokio::spawn(async move {
        let mut text = Vec::new();
        let _ = stderr.read_to_end(&mut text).await;
        text
    });

    let ssh = SystemSsh {
        _child: child,
        stderr,
    };
    Ok((ssh, tokio::io::join(stdout, stdin)))
}

#[cfg(test)]
mod tests {
    use super::connect;

    #[tokio::test]
    async fn rejects_hosts_that_are_options_or_paths() {
        for host in ["", "-oProxyCommand=touch /tmp/x", "ssh://example.com", "a/b"] {
            assert!(connect(host, 30).is_err(), "{host:?} was accepted");
        }
    }
}
