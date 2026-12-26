# Changelog

## [0.4.4] - 2026-12-26

### Fixed

- fix(deps): update dependency diff to v10
- fix(deps): update rust crate russh to 0.67.0
- fix(sftp): build russh Config from default (non-exhaustive in 0.67)

### Changed

- Update CHANGELOG.md for v0.4.3

### Other

- chore(deps): update dependency svelte to v5.63.0
- chore(deps): update rust crate tokio to v1.55.0
- chore(deps): lock file maintenance
- chore(deps): update dependency vite to v8.4.5
- chore(deps): update dependency globals to v17.15.1
- chore(deps): update dependency @sveltejs/vite-plugin-svelte to v7.4.0
- chore(deps): update dependency typescript-eslint to v8.77.0
- chore(deps): update dependency svelte-check to v4.8.2
- chore(deps): update dependency @sveltejs/adapter-static to v4.0.2
- chore(deps): update dependency @sveltejs/kit to v3.6.0
- chore(deps): update dependency @sveltejs/kit to v3.7.0
- chore(deps): update rust crate uuid to v1.30.0
- chore(deps): update rust crate rmcp to v3.17.0
- chore(deps): update aws-sdk-rust monorepo to v1.153.0
- chore(deps): update rust crate thiserror to v2.0.24
- chore(deps): update dependency vite to v8.4.6
- chore(deps): update dependency chart.js to v4.6.4
- chore(deps): update rust crate keyring-core to v1.1.1
- chore(deps): update rust crate parquet to v60.3.0
- chore(deps): update solid-js to v2

## [0.4.3] - 2026-12-20

### Added

- feat(sftp): connect to hosts from ~/.ssh/config
- feat(undo): undo local moves
- feat(palette): jump to favorites, bookmarks and often used folders
- feat(archive): create zip and 7z archives from selected files
- feat(viewer): show CSV, Parquet and SQLite files as tables
- feat(archive): choose compression and password, open protected archives

### Fixed

- fix: browse untrusted repositories safely and handle symlinks in copy and delete
- fix(sftp): make SSH config a connection option, not a login method
- fix: run slow file, archive and git commands off the main thread

### Changed

- Update CHANGELOG.md for v0.4.2

### Other

- chore(deps): lock file maintenance
- chore(deps): update dependency @codemirror/lang-yaml to v6.1.4
- chore(deps): update dependency @sveltejs/kit to v3.5.3
- chore(deps): update dependency vite to v8.4.4
- chore(deps): update rust crate tracing-subscriber to v0.3.24
- chore(deps): update dependency svelte to v5.61.1
- chore(deps): update aws-sdk-rust monorepo to v1.15.0
- chore(deps): update dependency svelte-check to v4.8.1
- chore(deps): update dependency highlight.js to v11.13.0
- chore(deps): update rust crate russh to v0.66.2
- chore(deps): update dependency typescript-eslint to v8.76.0
- chore(deps): update rust crate rmcp to v3.16.0
- chore(deps): update rust crate tauri-plugin-drag to v2.2.0
- chore(deps): update rust crate aws-sdk-cloudfront to v1.152.0
- chore(deps): update rust crate notify to v9.0.1
- chore(deps): update dependency svelte to v5.62.0
- chore(deps): move Tauri npm packages to 2.13 to match Rust
- test(archive): use a link newer 7-Zip versions agree to unpack

## [0.4.2] - 2026-12-13

### Fixed

- fix(deps): update rust crate notify to v9
- fix(deps): update rust crate russh-sftp to v4
- fix(deps): update rust crate russh to 0.66.0
- fix(deps): update dependency codemirror-lang-hcl to ^0.3.0
- fix(deps): keep npm Tauri packages on 2.12 to match the Rust crate
- fix(panels): watch and record the folder just opened

### Changed

- Update CHANGELOG.md for v0.4.1

### Other

- chore(deps): update rust crate url to v2.5.9
- chore(deps): update rust crate russh to v0.65.3
- chore(deps): update rust crate russh to v0.65.4
- chore(deps): update rust crate apple-native-keyring-store to v1.0.3
- chore(deps): lock file maintenance
- chore(deps): update rust crate anyhow to v1.0.105
- chore(deps): update dependency @sveltejs/vite-plugin-svelte to v7.3.2
- chore(deps): update aws-sdk-rust monorepo to v1.147.0
- chore(deps): update dependency chart.js to v4.6.2
- chore(deps): update dependency typescript-eslint to v8.74.0
- chore(deps): update dependency @types/node to v26.6.7
- chore(deps): update rust crate aws-smithy-runtime-api to v1.22.1
- test(sftp): adapt mock server to russh-sftp 4 SftpHandle
- chore(deps): drop the AWS SDK's unused legacy rustls 0.21 stack
- chore(deps): update dependency @types/node to v26.6.10
- chore(deps): update aws-sdk-rust monorepo to v1.13.4
- chore(deps): update dependency @sveltejs/kit to v3.4.1
- chore(deps): update dependency svelte to v5.59.2
- chore(deps): update rust crate sha2 to v0.11.2
- chore(deps): update dependency @types/node to v26.6.11
- chore(deps): update dependency vite to v8.4.0
- chore(deps): update rust crate rmcp to v3.12.0
- chore(deps): update dependency eslint to v10.16.0
- chore(deps): update dependency @codemirror/lang-markdown to v6.5.3
- chore(deps): update aws-sdk-rust monorepo to v1.163.0
- chore(deps): lock file maintenance
- chore(deps): update rust crate dbus-secret-service-keyring-store to v1.1.0
- chore(deps): update dependency globals to v17.15.0
- chore(deps): update dependency vite to v8.4.1
- chore(deps): update rust crate rmcp to v3.12.1
- chore(deps): update dependency svelte to v5.60.2
- chore(deps): update dependency @sveltejs/vite-plugin-svelte to v7.3.3
- chore(deps): update dependency @sveltejs/kit to v3.5.0
- chore(deps): update rust crate russh to v0.66.1
- chore(deps): update dependency chart.js to v4.6.3
- chore(deps): update rust crate serde_json to v1.0.156
- chore(deps): lock file maintenance
- chore(deps): update rust crate serde_json to v1.0.157
- chore(deps): update dependency @sveltejs/kit to v3.5.2
- chore(deps): update dependency typescript-eslint to v8.75.0
- chore(deps): update aws-sdk-rust monorepo to v1.14.0
- chore(deps): update dependency vite to v8.4.2
- chore(deps): update rust crate serde to v1.0.230
- chore(deps): update rust crate rand to v0.10.5
- chore(deps): update rust crate rmcp to v3.13.0
- chore(deps): update aws-sdk-rust monorepo to v1.150.0
- chore(deps): update dependency @types/node to v26.6.12
- chore(deps): update dependency @codemirror/lang-java to v6.0.3
- chore(deps): update aws-sdk-rust monorepo to v1.6.1
- chore(deps): update rust crate tokio to v1.54.2
- chore(deps): update dependency svelte-check to v4.8.0
- chore(deps): update rust crate chrono to v0.4.46
- chore(deps): update dependency eslint to v10.17.0
- chore(deps): update dependency solid-js to v1.9.21
- chore(deps): update dependency svelte to v5.61.0
- chore(deps): update rust crate trash to v5.4.2
- chore(deps): update tauri monorepo
- chore(deps): refresh Cargo.lock before release

## [0.4.1] - 2026-11-20

### Added

- feat(s3): empty a non-empty bucket before deleting it
- feat(s3): Delete bucket always empties and verifies before deleting

### Fixed

- fix(tests): avoid fork-inheritance races in AWS CLI and preset lock tests
- fix(deps): update rust crate russh to 0.65.0
- fix(deps): update rust crate nix to 0.32
- fix(presets): wait briefly for the preset storage lock
- fix(oidc): require HTTPS for issuer, endpoints and redirects

### Changed

- Update CHANGELOG.md for v0.4.0

### Other

- chore(deps): update dependency typescript-eslint to v8.72.0
- chore(deps): update aws-sdk-rust monorepo to v1.5.1
- chore(deps): update rust crate tokio to v1.54.0
- chore(deps): update rust crate rmcp to v3.6.0
- chore(deps): update aws-sdk-rust monorepo to v1.13.0
- chore(deps): update dependency vite to v8.3.5
- chore(deps): update tauri monorepo
- chore(deps): update aws-sdk-rust monorepo to v1.138.0
- chore(deps): update rust crate tokio to v1.54.1
- chore(deps): update dependency chart.js to v4.6.1
- chore(deps): update rust crate rmcp to v3.7.0
- chore(deps): update aws-sdk-rust monorepo to v1.139.0
- chore(deps): update rust crate uuid to v1.29.0
- chore(deps): update rust crate notify to v8.2.1
- chore(deps): update rust crate rmcp to v3.8.0
- chore(deps): update dependency svelte to v5.57.3
- chore(deps): update rust crate aws-sdk-kms to v1.127.0
- chore(deps): update dependency typescript-eslint to v8.72.1
- chore(deps): update aws-sdk-rust monorepo to v1.5.2
- chore(deps): update aws-sdk-rust monorepo to v1.140.0
- chore(deps): update dependency @types/node to v26.6.6
- chore(deps): update dependency @sveltejs/adapter-static to v4.0.1
- chore(deps): update dependency @sveltejs/kit to v3.1.1
- chore(deps): update dependency solid-js to v1.9.18
- chore(deps): update dependency vite-plugin-solid to v2.11.15
- chore(deps): update dependency eslint to v10.14.0
- chore(deps): update rust crate log to v0.4.35
- chore(deps): update aws-sdk-rust monorepo to v1.141.0
- chore(deps): update dependency svelte-check to v4.7.8
- chore(deps): update dependency vite to v8.3.6
- chore(deps): update rust crate crc32c to v0.6.9
- chore(deps): update rust crate notify to v8.2.2
- chore(deps): update rust crate russh to v0.65.1
- chore(deps): update rust crate uuid to v1.29.2
- chore(deps): update aws-sdk-rust monorepo to v1.20.0
- chore(deps): update rust crate rmcp to v3.9.0
- chore(deps): update dependency eslint-plugin-svelte to v3.24.1
- chore(deps): update dependency globals to v17.14.0
- chore(deps): update dependency vite to v8.3.7
- chore(deps): update rust crate trash to v5.3.0
- chore(deps): update dependency typescript-eslint to v8.72.2
- chore(deps): update aws-sdk-rust monorepo to v1.13.1
- chore(deps): update dependency @tauri-apps/plugin-log to v2.10.2
- chore(deps): update rust crate tauri-plugin-log to v2.10.2
- chore(deps): update dependency @sveltejs/kit to v3.2.0
- chore(deps): update aws-sdk-rust monorepo to v1.13.2
- chore(deps): update dependency solid-js to v1.9.19
- chore(deps): update dependency vite to v8.3.8
- chore(deps): update dependency vite-plugin-solid to v2.11.16
- chore(deps): update rust crate rmcp to v3.10.0
- chore(deps): update dependency eslint to v10.15.0
- chore(deps): update rust crate rand to v0.10.4
- chore(deps): update rust crate russh to v0.65.2
- chore(deps): update tauri monorepo
- chore(deps): update rust crate uuid to v1.29.3
- chore(deps): update aws-sdk-rust monorepo to v1.13.3
- chore(deps): update dependency typescript-eslint to v8.73.0
- chore(deps): update rust crate zeroize to v1.9.2
- chore(deps): update dependency @sveltejs/kit to v3.3.0
- chore(deps): update rust crate rmcp to v3.11.0
- chore(deps): update rust crate trash to v5.4.0
- chore(deps): update aws-sdk-rust monorepo to v1.133.0
- chore(deps): update dependency @sveltejs/kit to v3.3.1
- chore: refresh Rust lockfile and enable Renovate lock file maintenance
- chore(deps): update rust crate regex to v1.13.2
- chore(deps): update dependency svelte to v5.58.0
- chore(deps): update tauri monorepo
- chore(deps): update dependency vite-plugin-solid to v2.11.17
- chore(deps): update dependency @sveltejs/kit to v3.4.0
- chore(deps): update rust crate aws-sdk-s3 to v1.161.0
- docs: add security policy with private reporting channel
- chore(deps): update dependency solid-js to v1.9.20
- chore(deps): update aws-sdk-rust monorepo to v1.145.0
- chore(build): keep only line tables in dev builds to shrink target/
- chore(deps): update dependency svelte to v5.58.1
- chore(deps): update dependency svelte to v5.59.1
- chore(deps): update rust crate keyring-core to v1.1.0
- chore(deps): update rust crate aws-sdk-cloudfront to v1.146.0

## [0.4.0] - 2026-10-19

### Added

- feat: progressively load S3 listings with cancel and retry
- feat: bound recursive scans and reject incomplete preflights
- feat(s3): add explicit guarded content-write previews
- feat(s3): add bounded navigation cache and safe activity inspector
- feat(s3): preserve metadata attributes and harden provider compatibility
- feat(s3): discover AWS profiles and offer explicit CLI SSO sign-in
- feat: save reusable comparison and sync option presets
- feat: add native saved-job definition and identity foundation
- feat(jobs): bind private read-only clients and retain native comparisons
- feat(jobs): retain manifest-owned checked payload previews without execution
- feat(jobs): journal read-only attempts with durable recovery and review pauses
- feat(jobs): execute approved local creates with durable intent and verification
- feat(jobs): preserve supported S3 attributes in guarded create execution
- feat(jobs): execute checked small-object replacements with explicit approval
- feat(jobs): add guarded multipart execution and durable cleanup evidence
- feat(sync): add three-step setup and Compare-to-Sync handoff
- feat(compare): add bounded SFTP and archive comparison
- feat(viewer): improve JSON syntax colours and language selection

### Fixed

- fix: show actionable errors with expandable diagnostics
- fix: bound scan future frames and update provider search assertions
- fix(s3): fail closed when Garage ignores destination conditions
- fix(s3): retry multipart abort cleanup without replaying writes
- fix(jobs): enforce owner-only unnamed snapshot permissions on Linux
- fix(sync): offer real folder browsing and explicit pane shortcuts
- fix(sync): allow per-comparison scan limit editing
- fix(panes): move listing diagnostics below the file view
- fix(panes): hide routine listing diagnostics by default

### Changed

- Update CHANGELOG.md for v0.3.20

### Dependencies

- 2 dependency update(s) via Renovate

### Other

- chore: ignore Python bytecode caches
- test(s3): exercise guarded conflicts in provider matrices
- docs: design pinned manual sync jobs and native execution gates
- chore(deps): update dependency svelte-check to v4.7.7
- chore(deps): update dependency eslint to v10.13.0

## [0.3.20] - 2026-10-14

### Added

- feat: reveal credential fields and inspect comparison file diffs

### Fixed

- fix: allocate encrypted temporary files without salt-derived paths
- fix: improve S3 property summaries and version history layout
- fix: unify bucket properties controls and remove nested editor scrolling

### Changed

- Update CHANGELOG.md for v0.3.19

### Dependencies

- 5 dependency update(s) via Renovate

### Other

- chore: refresh compatible npm and Rust dependencies

## [0.3.19] - 2026-10-13

### Fixed

- fix: repair S3 connection flows and pane comparisons; add SSE-C support

### Changed

- Update CHANGELOG.md for v0.3.18

## [0.3.18] - 2026-10-12

### Changed

- Update CHANGELOG.md for v0.3.17
- Migrate to SvelteKit 3 and adapter-static 4
- Update CodeMirror language for shared stream parser types
- Update vulnerable transitive development dependencies

### Dependencies

- 40 dependency update(s) via Renovate

### Other

- Use structured Homebrew postflight steps
- Show S3 object size including retained versions
- Preserve S3 migration paths and verify contents with SHA-256
- Block releases when tag and source versions disagree

## [0.3.17] - 2026-09-26

### Fixed

- Fix sparse file disk usage
- Fix S3 delete labels

### Changed

- Update CHANGELOG.md for v0.3.16
- Update benchmark environment

### Dependencies

- 48 dependency update(s) via Renovate

### Other

- Switch MinIO tests to pinned Coollabs image
- Benchmark and optimize file list rendering

## [0.3.16] - 2026-08-26

### Added

- Add preview toolbar toggle
- Add swap panels toolbar action
- Add batch rename regex help
- Add regex search support
- Add navigation toolbar and favorite actions

### Fixed

- Fix PDF and text previews
- Fix S3 search integration API

### Changed

- Update CHANGELOG.md for v0.3.15

### Dependencies

- 9 dependency update(s) via Renovate

## [0.3.15] - 2026-08-21

### Changed

- Update CHANGELOG.md for v0.3.14
- Update CodeMirror

### Dependencies

- 45 dependency update(s) via Renovate

### Other

- Adapt SFTP for russh 0.63

## [0.3.14] - 2026-07-27

### Fixed

- Fix viewer and editor text selection

### Changed

- Update CHANGELOG.md for v0.3.13
- Update transitive Rust dependencies

### Dependencies

- 1 dependency update(s) via Renovate

## [0.3.13] - 2026-07-25

### Fixed

- Fix critical remote operation safety
- Fix SFTP test host enrollment
- Fix temp cleanup and comparison filters

### Changed

- Update CHANGELOG.md for v0.3.12
- Update dependencies and Node.js 26

### Dependencies

- 27 dependency update(s) via Renovate

### Other

- Implement resumable file transfers

## [0.3.12] - 2026-07-14

### Fixed

- Fix frozen confirm dialog when deleting a saved connection

### Changed

- Update aes-gcm and chacha20poly1305 to 0.11
- Update s3_integration tests for new delete_objects signature
- Update Cargo.lock: russh-sftp 2.3.0 and compatible transitive updates

### Dependencies

- 49 dependency update(s) via Renovate

### Other

- ci: fix flaky SeaweedFS S3 tests with retries + pinned image
- Hold TypeScript below v7 in Renovate until toolchain supports it
- Show progress for S3/SFTP deletes in the transfer panel
- Remove leftover debug traces logged at ERROR level
- Reconstruct changelog for 0.3.3-0.3.11 and fix release notes generation

## [0.3.11] - 2026-06-21

### Added

- Add eject button to sidebar devices
- Add in-app SMB/NFS network share mounting

### Dependencies

- 48 dependency update(s) via Renovate

## [0.3.10] - 2026-05-23

### Added

- Add frontend CI workflow

### Fixed

- Fix existing svelte eslint errors

### Changed

- Migrate from keyring v3 to keyring-core + per-platform stores

### Dependencies

- 29 dependency update(s) via Renovate

### Other

- Adapt SFTP agent auth to russh 0.61 AgentIdentity enum
- Adapt s3::crypto to rand 0.10 API
- Switch from deprecated md5::Context::compute to finalize
- Enable crypto-rust and vendored features on dbus-secret-service-keyring-store
- Surface remote-connection failures instead of swallowing them

## [0.3.9] - 2026-03-27

### Fixed

- Fix missing agent_socket param in test helper
- Fix missing agent_socket param in MCP server

### Other

- Custom SSH agent socket path, dependency updates

## [0.3.8] - 2026-03-18

### Other

- Large directory performance (1M+ files)

## [0.3.7] - 2026-03-18

### Fixed

- Fix paste in S3 dialog, disable autocomplete in input fields

## [0.3.6] - 2026-03-17

### Fixed

- Fix package-lock.json out of sync with package.json

### Other

- Viewer search mode, Nix support, dependency updates

## [0.3.5] - 2026-03-15

### Changed

- Update README: macOS only (remove Linux references)

### Other

- Remove .beads directory from repo
- Disk Usage two-way sync, deep caching, and dependency updates

## [0.3.4] - 2026-03-07

### Added

- Add drag-and-drop onto directory rows, fix data loss and DnD issues

### Fixed

- Fix package-lock.json sync for CI
- Fix release CI: create release before uploading MCP assets

### Other

- Open archives from SFTP/S3, add download size prompt and overwrite shortcut
- Remove Linux build from release CI (macOS only for now)

## [0.3.3] - 2026-03-04

### Added

- Add model inspector enhancements: VRAM estimation, comparison, tensor visualization
- Add MCP server for S3 and SFTP operations
- Add model inspector command and frontend wiring
- Add MCP server documentation and link from README
- Add disk usage analyzer and bump version to 0.3.3
- Add --help/--version to furman-mcp and Homebrew formula

### Fixed

- Fix release CI: build furman-mcp binary before bundling
- Fix release CI: enable mcp feature for furman-mcp build

## 0.3.2

### Added
- **Preferences overhaul** — 15 new settings across 4 reorganized tabs (General, Appearance, Network, Terminal). See [docs/preferences.md](docs/preferences.md).
  - **Date format** — choose ISO, EU, US, or relative timestamps
  - **Default view mode** — start panels in list, icon, or column view
  - **Row height** — compact, normal, or comfortable density
  - **Confirm before overwrite** — always, never, or ask on conflict
  - **Quick filter toggle** — disable keystroke filtering
  - **Image tooltip toggle** — disable hover previews
  - **S3 multipart tuning** — configurable upload threshold, part size, and concurrent parts
  - **SFTP timeouts** — configurable inactivity, keepalive, and operation timeouts
  - **Terminal customization** — font size (live update), scrollback lines, custom shell path
- **Progress throttling** — file copy/move operations emit ~20 progress updates/sec instead of one per file, reducing IPC overhead for many small files

## 0.3.1

### Added
- **Virtualized list scrolling** — smooth scrolling with large directories
- **Terminal for remote backends** — terminal works in SFTP and S3 panels

### Fixed
- Terminal rendering on remote panel switch

## 0.3.0

### Added
- **Status bar** — unified notifications replacing toast messages
- **CodeMirror editor** — replaced textarea with CodeMirror 6 with syntax highlighting and linting
- **Syntax highlighting** — highlight.js for Viewer and Preview pane
- **PDF preview** — inline PDF rendering in preview pane
- **Preview pane** — replaces inactive panel (Alt+P), with directory history
- **Clipboard operations** — Cmd+Shift+C/X/V for copy, cut, paste
- **Configurable columns** — choose which columns to display
- **Command palette** — Cmd+Shift+P to find and run any command
- **Undo** — Cmd+Z to undo delete (trash) and rename operations
- **Directory comparison** — Cmd+Shift+D to diff left and right panels
- **Context menu** — right-click for file operations
- **Batch rename** — find/replace, prefix/suffix, numbering, case transforms
- **Per-panel tabs** — Cmd+Alt+T for new tabs, Cmd+Alt+W to close

### Fixed
- Archive file viewing (F3/Enter/Cmd+3)
- Tab shortcuts on macOS
- Various accessibility warnings
