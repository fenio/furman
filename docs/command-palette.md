# Command Palette

Press **Cmd+Shift+P** (macOS) or **Ctrl+Shift+P** (Linux) to open the command palette.

## Usage

- Type to filter commands by name, or to find a folder by name or path
- Arrow keys to navigate, Enter to execute, Escape to close
- Commands are organized by category: File, Navigation, Panel, Terminal, Connection, S3, Search, Display
- S3/SFTP-specific commands are hidden when the active panel is not using that backend
- Each command shows its keyboard shortcut on the right

## Folders

Folders appear once you start typing and open in the active panel:

- Sidebar favorites
- S3 and SFTP bookmarks, connecting first if needed
- Local folders you open often or opened recently (up to 200, stored only on this computer)

Opening a local folder from an S3 or SFTP panel disconnects that panel.

## Categories

| Category   | Examples                                         |
|------------|--------------------------------------------------|
| File       | Rename, Copy, Move, Delete, Create directory     |
| Navigation | Go to parent, Switch panel, Jump to first/last   |
| Panel      | Toggle layout, Toggle sidebar, Sync directories  |
| Terminal   | Bottom terminal, In-pane terminal, Quake console |
| Connection | Connect/Disconnect, Connection Manager           |
| S3         | Presigned URL, Copy S3 URI, Bulk storage class   |
| Search     | Search files                                     |
| Display    | Toggle theme, Preferences, Keyboard shortcuts    |
| Folder     | Favorites, bookmarks, often used folders         |
