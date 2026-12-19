import { panels } from '#lib/state/panels.svelte.js';
import { appState } from '#lib/state/app.svelte.js';
import { statusState } from '#lib/state/status.svelte.js';
import { sidebarState } from '#lib/state/sidebar.svelte.js';
import { workspacesState } from '#lib/state/workspaces.svelte.js';
import { connectionsState } from '#lib/state/connections.svelte.js';
import { s3BookmarksState } from '#lib/state/s3bookmarks.svelte.js';
import { sftpBookmarksState } from '#lib/state/sftpbookmarks.svelte.js';
import { folderVisits } from '#lib/state/folder-visits.js';
import type { Command } from '#lib/state/commands.svelte.js';
import { keychainGet } from '#lib/services/keychain.js';
import { resolveCapabilities } from '#lib/data/s3-providers.js';
import { error } from '#lib/services/log.js';
import type { PanelBackend, S3Bookmark, SftpBookmark, S3ConnectionInfo } from '#lib/types/index.js';

// ── Sidebar action types ────────────────────────────────────────────────────

export type SidebarAction =
  | { type: 'favorite'; path: string }
  | { type: 'add-favorite' }
  | { type: 'workspace'; name: string; leftPath: string; rightPath: string; activePanel: 'left' | 'right'; leftTabs?: string[]; rightTabs?: string[]; leftActiveTab?: number; rightActiveTab?: number }
  | { type: 'save-workspace' }
  | { type: 's3-bookmark'; id: string; name: string; profileId: string; path: string }
  | { type: 'sftp-bookmark'; id: string; name: string; profileId: string; path: string }
  | { type: 'volume'; mountPoint: string }
  | { type: 's3'; panel: 'left' | 'right'; bucket: string }
  | { type: 'theme' };

// ── Sidebar items builder ───────────────────────────────────────────────────

export function buildSidebarItems(): SidebarAction[] {
  const list: SidebarAction[] = [];
  for (const fav of sidebarState.favorites) {
    list.push({ type: 'favorite', path: fav.path });
  }
  list.push({ type: 'add-favorite' });
  for (const ws of workspacesState.workspaces) {
    list.push({ type: 'workspace', name: ws.name, leftPath: ws.leftPath, rightPath: ws.rightPath, activePanel: ws.activePanel, leftTabs: ws.leftTabs, rightTabs: ws.rightTabs, leftActiveTab: ws.leftActiveTab, rightActiveTab: ws.rightActiveTab });
  }
  list.push({ type: 'save-workspace' });
  for (const bm of s3BookmarksState.bookmarks) {
    list.push({ type: 's3-bookmark', id: bm.id, name: bm.name, profileId: bm.profileId, path: bm.path });
  }
  for (const bm of sftpBookmarksState.bookmarks) {
    list.push({ type: 'sftp-bookmark', id: bm.id, name: bm.name, profileId: bm.profileId, path: bm.path });
  }
  for (const vol of sidebarState.volumes) {
    list.push({ type: 'volume', mountPoint: vol.mount_point });
  }
  if (panels.left.s3Connection) {
    list.push({ type: 's3', panel: 'left', bucket: panels.left.s3Connection.bucket });
  }
  if (panels.right.s3Connection) {
    list.push({ type: 's3', panel: 'right', bucket: panels.right.s3Connection.bucket });
  }
  list.push({ type: 'theme' });
  return list;
}

// ── Bookmark navigation ─────────────────────────────────────────────────────

/** Open a local folder in the active panel, leaving an archive or remote connection first. */
export async function navigateLocal(path: string) {
  sidebarState.blur();
  const panel = panels.active;
  if (path.includes('://')) {
    // A favorite can also be a path on the panel's own connection.
    await panel.loadDirectory(path);
    return;
  }
  if (panel.backend === 'archive') {
    await panel.loadDirectory(path);
    // An archive opened from a remote panel returns to that connection.
    if ((panel.backend as PanelBackend) === 'local') return;
  }
  if (panel.backend === 's3') await panel.disconnectS3(path);
  else if (panel.backend === 'sftp') await panel.disconnectSftp(path);
  else await panel.loadDirectory(path);
}

export async function navigateBookmark(bm: S3Bookmark) {
  sidebarState.blur();
  const profile = connectionsState.s3Profiles.find((p) => p.id === bm.profileId);
  if (!profile) {
    statusState.setMessage('S3 profile not found — save the connection as a profile first');
    return;
  }

  const panel = panels.active;

  // Extract bucket from bookmark path (s3://bucket/...)
  const bmBucket = bm.path.replace(/^s3:\/\//, '').split('/')[0];

  // If already connected to the same bucket, just navigate
  if (panel.backend === 's3' && panel.s3Connection && panel.s3Connection.bucket === bmBucket) {
    await panel.loadDirectory(bm.path);
    return;
  }

  // Connect using the profile
  let secretKey: string | undefined;
  const accessKey: string | undefined = profile.accessKeyId;
  const isAnonymous = profile.credentialType === 'anonymous';
  if (!isAnonymous && profile.credentialType === 'keychain' && profile.accessKeyId) {
    try {
      const secret = await keychainGet(profile.id);
      if (secret) secretKey = secret;
    } catch (err: unknown) {
      error(String(err));
      appState.showAlert('Failed to retrieve credentials from keychain');
      return;
    }
  }

  const connectionId = `s3-${Date.now()}`;
  const caps = resolveCapabilities({ provider: profile.provider, customCapabilities: profile.customCapabilities });
  const info: S3ConnectionInfo = { bucket: profile.bucket, region: profile.region, connectionId, provider: profile.provider, capabilities: caps, profileId: profile.id };
  if (profile.endpoint) info.endpoint = profile.endpoint;
  if (profile.profile) info.profile = profile.profile;

  try {
    await panel.connectS3(
      info,
      profile.endpoint,
      isAnonymous ? undefined : profile.profile,
      isAnonymous ? undefined : accessKey,
      isAnonymous ? undefined : secretKey,
      isAnonymous ? undefined : profile.roleArn,
      isAnonymous ? undefined : profile.externalId,
      isAnonymous ? undefined : profile.sessionName,
      isAnonymous ? undefined : profile.sessionDurationSecs,
      isAnonymous ? undefined : profile.useTransferAcceleration,
      isAnonymous || undefined,
    );
    // connectS3 loads the bucket root; now navigate to the bookmarked path
    if (bm.path !== `s3://${profile.bucket}/`) {
      await panel.loadDirectory(bm.path);
    }
  } catch (err: unknown) {
    error(String(err));
    appState.showAlert('Failed to connect: ' + String(err));
  }
}

export async function navigateSftpBookmark(bm: SftpBookmark) {
  sidebarState.blur();
  const profile = connectionsState.sftpProfiles.find((p) => p.id === bm.profileId);
  if (!profile) {
    statusState.setMessage('SFTP profile not found — save the connection as a profile first');
    return;
  }

  const panel = panels.active;

  if (panel.backend === 'sftp' && panel.sftpConnection &&
      panel.sftpConnection.host === profile.host &&
      panel.sftpConnection.port === profile.port) {
    await panel.loadDirectory(bm.path);
    return;
  }

  let password: string | undefined;
  if (profile.authMethod === 'password') {
    try {
      const secret = await keychainGet(profile.id);
      if (secret) password = secret;
    } catch (err: unknown) {
      error(String(err));
      appState.showAlert('Failed to retrieve credentials from keychain');
      return;
    }
  }

  try {
    const connectionId = `sftp-${Date.now()}`;
    await panel.connectSftp(
      { connectionId, host: profile.host, port: profile.port, username: profile.username, sshConfig: profile.authMethod === 'config' },
      password,
      profile.keyPath,
    );
    if (bm.path !== `sftp://${profile.host}:${profile.port}/`) {
      await panel.loadDirectory(bm.path);
    }
  } catch (err: unknown) {
    error(String(err));
    appState.showAlert('Failed to connect: ' + String(err));
  }
}

// ── Command palette folders ─────────────────────────────────────────────────

/** Favorites, bookmarks and often used local folders, as palette entries. */
export function folderCommands(): Command[] {
  const local = new Map<string, string>();
  for (const fav of sidebarState.favorites) {
    // Remote paths keep their trailing slash: S3 treats it as part of the folder.
    local.set(fav.path.includes('://') ? fav.path : fav.path.replace(/\/+$/, '') || '/', fav.name);
  }
  for (const visited of folderVisits.list()) {
    const path = visited.replace(/\/+$/, '') || '/';
    if (!local.has(path)) local.set(path, path.split('/').pop() || '/');
  }

  return [
    ...Array.from(local, ([path, label]): Command => ({
      id: `folder:${path}`,
      label,
      detail: path,
      category: 'Folder',
      execute: async () => {
        const panel = panels.active;
        await navigateLocal(path);
        if (panel.error) folderVisits.forget(path);
      },
    })),
    ...s3BookmarksState.bookmarks.map((bm): Command => ({
      id: `s3:${bm.id}`, label: bm.name, detail: bm.path, category: 'Folder', execute: () => navigateBookmark(bm),
    })),
    ...sftpBookmarksState.bookmarks.map((bm): Command => ({
      id: `sftp:${bm.id}`, label: bm.name, detail: bm.path, category: 'Folder', execute: () => navigateSftpBookmark(bm),
    })),
  ];
}

// ── Tab / workspace restoration ─────────────────────────────────────────────

export function restoreTabsForSide(side: 'left' | 'right', paths: string[], activeIdx: number) {
  while ((side === 'left' ? panels.leftTabs : panels.rightTabs).length > paths.length) {
    panels.closeTab(side, (side === 'left' ? panels.leftTabs : panels.rightTabs).length - 1);
  }
  const loads: Promise<void>[] = [];
  for (let i = 0; i < paths.length; i++) {
    if (i >= (side === 'left' ? panels.leftTabs : panels.rightTabs).length) {
      panels.addTab(side);
    }
    loads.push((side === 'left' ? panels.leftTabs : panels.rightTabs)[i].loadDirectory(paths[i]));
  }
  if (side === 'left') panels.leftActiveTab = activeIdx;
  else panels.rightActiveTab = activeIdx;
  Promise.all(loads);
}

export function activateSidebarItem(action: SidebarAction) {
  if (!action) return;
  switch (action.type) {
    case 'favorite':
      navigateLocal(action.path);
      break;
    case 'add-favorite': {
      const path = panels.active.path;
      const name = path.replace(/\/+$/, '').split('/').pop() || path;
      sidebarState.addFavorite(name, path);
      break;
    }
    case 'workspace':
      sidebarState.blur();
      panels.activePanel = action.activePanel;
      if (action.leftTabs && action.leftTabs.length > 0) {
        restoreTabsForSide('left', action.leftTabs, action.leftActiveTab ?? 0);
      } else {
        panels.left.loadDirectory(action.leftPath);
      }
      if (action.rightTabs && action.rightTabs.length > 0) {
        restoreTabsForSide('right', action.rightTabs, action.rightActiveTab ?? 0);
      } else {
        panels.right.loadDirectory(action.rightPath);
      }
      break;
    case 'save-workspace':
      sidebarState.blur();
      appState.showInput('Workspace name:', '', (name) => {
        appState.closeModal();
        if (!name) return;
        workspacesState.save({
          name,
          leftPath: panels.left.path,
          rightPath: panels.right.path,
          activePanel: panels.activePanel,
          leftTabs: panels.leftTabs.map(t => t.path),
          rightTabs: panels.rightTabs.map(t => t.path),
          leftActiveTab: panels.leftActiveTab,
          rightActiveTab: panels.rightActiveTab,
        });
      });
      break;
    case 's3-bookmark':
      navigateBookmark({ id: action.id, name: action.name, profileId: action.profileId, path: action.path });
      break;
    case 'sftp-bookmark':
      navigateSftpBookmark({ id: action.id, name: action.name, profileId: action.profileId, path: action.path });
      break;
    case 'volume':
      navigateLocal(action.mountPoint);
      break;
    case 's3':
      sidebarState.blur();
      panels.activePanel = action.panel;
      panels.active.loadDirectory(`s3://${action.bucket}/`);
      break;
    case 'theme':
      appState.toggleTheme();
      break;
  }
}
