use std::collections::HashMap;
use std::future::Future;
use std::sync::{Arc, Mutex};

use russh::client;
use russh::keys::PublicKeyOrCertificate;
use russh_sftp::client::SftpSession;

use super::helpers::sftperr;
use super::system_ssh::{self, SystemSsh};
use crate::models::FmError;

// ── State ────────────────────────────────────────────────────────────────────

pub struct SftpState(pub Mutex<HashMap<String, SftpConnection>>);

impl Default for SftpState {
    fn default() -> Self {
        SftpState(Mutex::new(HashMap::new()))
    }
}

pub struct SftpConnection {
    pub session: Arc<SftpSession>,
    pub ssh: Arc<SshLink>,
    pub host: String,
    pub port: u16,
    pub username: String,
    pub home_dir: String,
    pub operation_timeout_secs: u64,
}

/// The SSH connection an SFTP session runs on.
pub enum SshLink {
    Native(client::Handle<SshHandler>),
    System {
        host: String,
        keepalive_secs: u64,
        _ssh: SystemSsh,
    },
}

// ── SSH Handler ──────────────────────────────────────────────────────────────

/// SSH client handler that verifies server keys against ~/.ssh/known_hosts.
pub struct SshHandler {
    host: String,
    port: u16,
}

impl client::Handler for SshHandler {
    type Error = russh::Error;

    fn check_server_key(
        &mut self,
        server_identity: &PublicKeyOrCertificate,
    ) -> impl Future<Output = Result<bool, Self::Error>> + Send {
        let result = match server_identity {
            PublicKeyOrCertificate::PublicKey { key, .. } => {
                russh::keys::known_hosts::known_host_keys(&self.host, self.port)
                    .map_err(russh::Error::from)
                    .and_then(|known_keys| {
                        if known_keys.iter().any(|(_, known_key)| known_key == key) {
                            Ok(true)
                        } else if let Some((line, _)) = known_keys.first() {
                            Err(russh::Error::KeyChanged { line: *line })
                        } else {
                            Ok(false)
                        }
                    })
            }
            // Certificate trust requires CA, principal, and validity checks.
            PublicKeyOrCertificate::Certificate(_) => Ok(false),
        };

        std::future::ready(result)
    }
}

// ── Client Builder ──────────────────────────────────────────────────────────

/// Connect through the system `ssh`. Port, user and keys come from its config.
async fn build_system_client(
    host: &str,
    port: u16,
    username: &str,
    keepalive_interval: Option<u64>,
    operation_timeout: Option<u64>,
) -> Result<SftpConnection, FmError> {
    let keepalive_secs = keepalive_interval.unwrap_or(30);
    let (ssh, stream) = system_ssh::connect(host, keepalive_secs)?;
    let defaults = russh_sftp::client::Config::default();
    let request_timeout_secs = defaults.request_timeout_secs;
    let handshake = russh_sftp::client::Config {
        request_timeout_secs: system_ssh::HANDSHAKE_TIMEOUT_SECS,
        ..defaults
    };
    let sftp = match SftpSession::new_with_config(stream, handshake).await {
        Ok(sftp) => sftp,
        Err(e) => return Err(ssh.error(e).await),
    };
    sftp.set_timeout(request_timeout_secs);
    let home_dir = sftp
        .canonicalize(".")
        .await
        .map_err(|e| sftperr(format!("Failed to resolve home dir: {e}")))?;

    Ok(SftpConnection {
        session: Arc::new(sftp),
        ssh: Arc::new(SshLink::System {
            host: host.to_string(),
            keepalive_secs,
            _ssh: ssh,
        }),
        host: host.to_string(),
        port,
        username: username.to_string(),
        home_dir,
        operation_timeout_secs: operation_timeout.unwrap_or(60),
    })
}

/// Establish an SSH connection and start the SFTP subsystem.
///
/// With `auth_method` "config", `host` is a name from `~/.ssh/config`, and the
/// port, username and keys come from there instead of from the arguments.
pub async fn build_sftp_client(
    host: &str,
    port: u16,
    username: &str,
    auth_method: &str,
    password: Option<&str>,
    key_path: Option<&str>,
    key_passphrase: Option<&str>,
    agent_socket: Option<&str>,
    inactivity_timeout: Option<u64>,
    keepalive_interval: Option<u64>,
    operation_timeout: Option<u64>,
) -> Result<SftpConnection, FmError> {
    if auth_method == "config" {
        return build_system_client(host, port, username, keepalive_interval, operation_timeout)
            .await;
    }

    // russh 0.67 made Config non-exhaustive, so start from the default.
    let mut config = client::Config::default();
    config.inactivity_timeout = Some(std::time::Duration::from_secs(inactivity_timeout.unwrap_or(300)));
    config.keepalive_interval = Some(std::time::Duration::from_secs(keepalive_interval.unwrap_or(30)));
    config.keepalive_max = 3;

    let handler = SshHandler {
        host: host.to_owned(),
        port,
    };
    let mut handle = client::connect(Arc::new(config), (host, port), handler)
        .await
        .map_err(|e| sftperr(format!("SSH connect failed: {e}")))?;

    // Authenticate
    use russh::client::AuthResult;
    let auth_result = match auth_method {
        "password" => {
            let pw = password.ok_or_else(|| sftperr("Password required"))?;
            handle
                .authenticate_password(username, pw)
                .await
                .map_err(|e| sftperr(format!("Password auth failed: {e}")))?
        }
        "key" => {
            let path = key_path.ok_or_else(|| sftperr("Key path required"))?;
            let key = if let Some(pp) = key_passphrase {
                russh::keys::load_secret_key(path, Some(pp))
                    .map_err(|e| sftperr(format!("Failed to load key: {e}")))?
            } else {
                russh::keys::load_secret_key(path, None)
                    .map_err(|e| sftperr(format!("Failed to load key: {e}")))?
            };

            let key_with_alg = russh::keys::key::PrivateKeyWithHashAlg::new(
                Arc::new(key),
                Some(russh::keys::HashAlg::Sha256),
            );

            handle
                .authenticate_publickey(username, key_with_alg)
                .await
                .map_err(|e| sftperr(format!("Key auth failed: {e}")))?
        }
        "agent" => {
            let mut agent = if let Some(sock) = agent_socket {
                russh::keys::agent::client::AgentClient::connect_uds(sock)
                    .await
                    .map_err(|e| sftperr(format!("SSH agent connect failed: {e}")))?
            } else {
                russh::keys::agent::client::AgentClient::connect_env()
                    .await
                    .map_err(|e| sftperr(format!("SSH agent connect failed: {e}")))?
            };
            let identities = agent
                .request_identities()
                .await
                .map_err(|e| sftperr(format!("SSH agent identities failed: {e}")))?;
            if identities.is_empty() {
                return Err(sftperr("No keys found in SSH agent"));
            }
            let mut result = AuthResult::Failure {
                remaining_methods: russh::MethodSet::empty(),
                partial_success: false,
            };
            for identity in identities {
                let public_key = match identity {
                    russh::keys::agent::AgentIdentity::PublicKey { key, .. } => key,
                    russh::keys::agent::AgentIdentity::Certificate { .. } => continue,
                };
                match handle
                    .authenticate_publickey_with(username, public_key, None, &mut agent)
                    .await
                {
                    Ok(r @ AuthResult::Success) => {
                        result = r;
                        break;
                    }
                    _ => continue,
                }
            }
            result
        }
        _ => return Err(sftperr(format!("Unknown auth method: {auth_method}"))),
    };

    if !matches!(auth_result, AuthResult::Success) {
        return Err(sftperr("Authentication failed"));
    }

    // Open a session channel and request the SFTP subsystem
    let channel = handle
        .channel_open_session()
        .await
        .map_err(|e| sftperr(format!("Channel open failed: {e}")))?;

    channel
        .request_subsystem(true, "sftp")
        .await
        .map_err(|e| sftperr(format!("SFTP subsystem request failed: {e}")))?;

    let sftp = SftpSession::new(channel.into_stream())
        .await
        .map_err(|e| sftperr(format!("SFTP session init failed: {e}")))?;

    // Get the home directory
    let home_dir = sftp
        .canonicalize(".")
        .await
        .map_err(|e| sftperr(format!("Failed to resolve home dir: {e}")))?;

    Ok(SftpConnection {
        session: Arc::new(sftp),
        ssh: Arc::new(SshLink::Native(handle)),
        host: host.to_string(),
        port,
        username: username.to_string(),
        home_dir,
        operation_timeout_secs: operation_timeout.unwrap_or(60),
    })
}
