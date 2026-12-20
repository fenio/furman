import type { ArchiveInfo } from '#lib/types/index.js';

/** Matches PASSWORD_ERROR in src-tauri/src/commands/archive.rs. */
export function isArchivePasswordError(err: unknown): boolean {
  return String(err).includes('Archive password is missing or wrong');
}

export function archivePasswordPrompt(archive: ArchiveInfo): string {
  return archive.password ? 'Wrong password. Archive password:' : 'Archive password:';
}

/** A trailing .zip or .7z in `name` picks the format; anything else becomes a zip. */
export function archiveFileName(name: string): string {
  const trimmed = name.trim();
  return /\.(zip|7z)$/.test(trimmed) ? trimmed : `${trimmed.replace(/\.(zip|7z)$/i, '')}.zip`;
}
