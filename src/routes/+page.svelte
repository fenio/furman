<script lang="ts">
  import { onMount } from 'svelte';
  import { SvelteMap } from 'svelte/reactivity';
  import { listen } from '@tauri-apps/api/event';
  import { panels } from '#lib/state/panels.svelte.js';
  import { appState } from '#lib/state/app.svelte.js';
  import { terminalState } from '#lib/state/terminal.svelte.js';
  import { sidebarState } from '#lib/state/sidebar.svelte.js';
  import { workspacesState } from '#lib/state/workspaces.svelte.js';
  import { loadConfig } from '#lib/services/config.js';
  import DualPanel from '#lib/components/DualPanel.svelte';
  import Sidebar from '#lib/components/Sidebar.svelte';
  import FunctionBar from '#lib/components/FunctionBar.svelte';
  import StatusBar from '#lib/components/StatusBar.svelte';
  import TerminalPanel from '#lib/components/TerminalPanel.svelte';
  import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
  import ArchiveDialog from '#lib/components/ArchiveDialog.svelte';
  import InputDialog from '#lib/components/InputDialog.svelte';
  import TransferPanel from '#lib/components/TransferPanel.svelte';
  import { initLogging } from '#lib/services/log.js';
  import Viewer from '#lib/components/Viewer.svelte';
  import TableViewer from '#lib/components/TableViewer.svelte';
  import Editor from '#lib/components/Editor.svelte';
  import ConnectionManager from '#lib/components/ConnectionManager.svelte';
  import SearchDialog from '#lib/components/SearchDialog.svelte';
  import PreferencesDialog from '#lib/components/PreferencesDialog.svelte';
  import OverwriteDialog from '#lib/components/OverwriteDialog.svelte';
  import GuardedWriteDialog from '#lib/components/GuardedWriteDialog.svelte';
  import S3ActivityDialog from '#lib/components/S3ActivityDialog.svelte';
  import { guardedWrites } from '#lib/state/guarded-writes.svelte.js';
  import PropertiesDialog from '#lib/components/PropertiesDialog.svelte';
  import SyncWizard from '#lib/components/SyncWizard.svelte';
  import type { SyncLocation } from '#lib/utils/sync-workflow.js';
  import ConfigSaveNotice from '#lib/components/ConfigSaveNotice.svelte';
  import JobJournalNotice from '#lib/components/JobJournalNotice.svelte';
  import CompareDialog from '#lib/components/CompareDialog.svelte';
  import FileDiffDialog from '#lib/components/FileDiffDialog.svelte';
  import { comparisonState } from '#lib/state/comparison.svelte.js';
  import ShortcutsDialog from '#lib/components/ShortcutsDialog.svelte';
  import S3BatchEditDialog from '#lib/components/S3BatchEditDialog.svelte';
  import LocalBatchEditDialog from '#lib/components/LocalBatchEditDialog.svelte';
  import MultiRenameDialog from '#lib/components/MultiRenameDialog.svelte';
  import TransferProgressDialog from '#lib/components/TransferProgressDialog.svelte';
  import CommandPalette from '#lib/components/CommandPalette.svelte';
  import { commandRegistry } from '#lib/state/commands.svelte.js';
  import { connectionsState } from '#lib/state/connections.svelte.js';
  import { transfersState } from '#lib/state/transfers.svelte.js';
  import { s3BookmarksState } from '#lib/state/s3bookmarks.svelte.js';
  import { sftpBookmarksState } from '#lib/state/sftpbookmarks.svelte.js';
  import type { SyncEntry } from '#lib/types/index.js';
  import { folderCommands } from '#lib/actions/navigation.js';
  import { closeViewer, closeEditor } from '#lib/actions/viewers.js';

  let _bottomResizing = $state(false);
  let _quakeResizing = $state(false);

  onMount(() => {
    let unlisten: (() => void) | undefined;
    const reloadTimers = new SvelteMap<string, ReturnType<typeof setTimeout>>();

    function scheduleRefresh(tab: import('#lib/state/panels.svelte.js').PanelData) {
      if (tab.backend !== 'local') return;
      const key = tab.watchId;
      if (reloadTimers.has(key)) return;
      reloadTimers.set(key, setTimeout(() => {
        reloadTimers.delete(key);
        tab.refresh();
      }, 300));
    }

    (async () => {
      await initLogging();
      const config = await loadConfig();
      appState.initSettings(config);
      if (appState.startupSound) {
        new Audio('/whip.mp3').play().catch(() => {});
      }

      let homePath: string;
      try {
        const { homeDir } = await import('@tauri-apps/api/path');
        homePath = await homeDir();
      } catch {
        homePath = '';
      }

      sidebarState.loadFavorites(homePath, config.favorites);
      workspacesState.load(config.workspaces);
      connectionsState.load(config.connections);
      s3BookmarksState.load(config.s3Bookmarks);
      sftpBookmarksState.load(config.sftpBookmarks);
      await Promise.all([
        panels.left.loadDirectory(homePath),
        panels.right.loadDirectory(homePath)
      ]);

      // Listen for filesystem changes and debounce-reload affected tabs
      unlisten = await listen<{ kind: string; paths: string[] }>('fs-change', (event) => {
        const { paths } = event.payload;
        const allTabs = [...panels.leftTabs, ...panels.rightTabs];

        for (const p of paths) {
          const lastSlash = p.lastIndexOf('/');
          const parent = lastSlash <= 0 ? '/' : p.substring(0, lastSlash);
          for (const tab of allTabs) {
            if (tab.backend === 'local' && parent === tab.path) {
              scheduleRefresh(tab);
            }
          }
        }
      });
    })();

    return () => {
      unlisten?.();
      for (const tab of panels.leftTabs) tab.stopWatching();
      for (const tab of panels.rightTabs) tab.stopWatching();
      for (const timer of reloadTimers.values()) clearTimeout(timer);
      reloadTimers.clear();
    };
  });

  const archiveExtensions = new Set(['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz', 'zst']);

  // Handle entry activation (Enter / double-click) from DualPanel
  async function handleEntryActivate(index: number) {
    const panel = panels.active;
    const entry = panel.filteredSortedEntries[index];
    if (!entry) return;

    if (entry.is_dir) {
      if (entry.name === '..') {
        // Navigate to parent — focus on the directory we just left
        let focusName: string | undefined;
        if (panel.backend === 'archive') {
          const hashIndex = panel.path.indexOf('#');
          const internalPath = hashIndex >= 0 ? panel.path.slice(hashIndex + 1) : '';
          const trimmed = internalPath.replace(/\/+$/, '');
          focusName = trimmed ? trimmed.split('/').pop() : undefined;
        } else {
          focusName = panel.path.replace(/\/+$/, '').split('/').pop() ?? '';
        }
        await panel.loadDirectory(entry.path, focusName);
      } else {
        await panel.loadDirectory(entry.path);
      }
    } else {
      const lower = (entry.extension ?? '').toLowerCase();
      if (archiveExtensions.has(lower) && panel.backend === 'local') {
        await panel.enterArchive(entry.path);
      }
    }
    // Non-directory files are handled by Enter key in layout
  }

  // Bottom panel resize
  function startBottomResize(e: MouseEvent) {
    e.preventDefault();
    _bottomResizing = true;
    const startY = e.clientY;
    const startHeight = terminalState.bottomPanelHeight;

    function onMove(ev: MouseEvent) {
      const delta = startY - ev.clientY;
      terminalState.bottomPanelHeight = Math.max(100, Math.min(600, startHeight + delta));
    }
    function onUp() {
      _bottomResizing = false;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    }
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  // Quake console resize
  function startQuakeResize(e: MouseEvent) {
    e.preventDefault();
    _quakeResizing = true;
    const startY = e.clientY;
    const startHeight = terminalState.quakeHeight;

    function onMove(ev: MouseEvent) {
      const delta = ev.clientY - startY;
      const vh = (delta / window.innerHeight) * 100;
      terminalState.quakeHeight = Math.max(15, Math.min(80, startHeight + vh));
    }
    function onUp() {
      _quakeResizing = false;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    }
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  function handleDrop(sourceSide: 'left' | 'right', shiftKey: boolean) {
    // Set active panel to the drag source so active = source, inactive = drop target
    panels.activePanel = sourceSide;
    // Dispatch synthetic keydown to reuse the existing copy/move flow
    window.dispatchEvent(new KeyboardEvent('keydown', { key: shiftKey ? 'F6' : 'F5' }));
  }

  function handleSearchNavigate(dirPath: string, fileName: string) {
    appState.closeModal();
    panels.active.loadDirectory(dirPath, fileName);
  }

  function handleSyncExecute(entries: SyncEntry[], source: SyncLocation, destination: SyncLocation) {
    // Capture sync state before closeModal() resets it
    const sourceBackend = source.backend;
    const sourcePath = source.path;
    const sourceS3Id = source.s3Id;
    const destBackend = destination.backend;
    const destPath = destination.path;
    const destS3Id = destination.s3Id;

    appState.closeModal();
    if (entries.length === 0) return;
    // Dispatch custom event for +layout.svelte to handle the actual transfers
    window.dispatchEvent(
      new CustomEvent('sync-execute', {
        detail: {
          entries,
          sourceBackend,
          sourcePath,
          sourceS3Id,
          destBackend,
          destPath,
          destS3Id,
        },
      }),
    );
  }

  function hideQuake(e: KeyboardEvent) {
    if (e.key === 'Escape' && terminalState.displayMode === 'quake') {
      terminalState.displayMode = 'none';
    }
  }
</script>

<div class="app-container">
  <ConfigSaveNotice />
  <JobJournalNotice />
  <!-- Quake console overlay -->
  {#if terminalState.displayMode === 'quake'}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div
      class="quake-console"
      style="height: {terminalState.quakeHeight}vh"
      role="region"
      onkeydown={hideQuake}
    >
      <TerminalPanel />
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
      <div class="quake-resize-handle" role="separator" onmousedown={startQuakeResize}></div>
    </div>
  {/if}

  <div class="main-content">
    <div class="panels-row">
      <Sidebar />
      <DualPanel onEntryActivate={handleEntryActivate} onDrop={handleDrop} />
    </div>

    {#if terminalState.displayMode === 'bottom'}
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
      <div class="bottom-resize-handle" role="separator" onmousedown={startBottomResize}></div>
      <div class="bottom-terminal" style="height: {terminalState.bottomPanelHeight}px">
        <TerminalPanel />
      </div>
    {/if}
  </div><!-- /main-content -->

  <TransferPanel />
  <StatusBar />
  <FunctionBar />

  {#if appState.modal === 'confirm'}
    <ConfirmDialog
      message={appState.confirmMessage}
      alertOnly={appState.confirmAlertOnly}
      onConfirm={() => {
        const cb = appState.confirmCallback;
        if (cb) cb();
      }}
      onCancel={() => appState.closeModal()}
    />
  {/if}

  {#if appState.modal === 'input'}
    <InputDialog
      prompt={appState.inputPrompt}
      value={appState.inputValue}
      inputType={appState.inputType}
      onSubmit={(val) => {
        const cb = appState.inputCallback;
        if (cb) cb(val);
      }}
      onCancel={() => {
        const cancelled = appState.inputCancelCallback;
        appState.closeModal();
        cancelled?.();
      }}
    />
  {/if}

  {#if appState.modal === 'create-archive' && appState.archiveCallback}
    <ArchiveDialog
      fileName={appState.archiveFileName}
      onSubmit={appState.archiveCallback}
      onCancel={() => appState.closeModal()}
    />
  {/if}

  {#if appState.modal === 'viewer'}
    {#key appState.viewerPath}
      {#if appState.viewerMode === 'table'}
        <TableViewer
          path={appState.viewerPath}
          onClose={closeViewer}
          onShowText={() => { appState.viewerMode = 'text'; }}
        />
      {:else}
        <Viewer
          path={appState.viewerPath}
          mode={appState.viewerMode}
          onClose={closeViewer}
        />
      {/if}
    {/key}
  {/if}

  {#if appState.modal === 'editor'}
    <Editor
      path={appState.editorPath}
      onClose={closeEditor}
    />
  {/if}

  {#if appState.modal === 'search'}
    <SearchDialog
      root={appState.searchRoot}
      backend={appState.searchBackend}
      s3ConnectionId={appState.searchS3ConnectionId}
      onNavigate={handleSearchNavigate}
      onClose={() => appState.closeModal()}
    />
  {/if}

  {#if appState.modal === 'compare'}
    <CompareDialog
      leftPath={panels.left.path} leftBackend={panels.left.backend}
      rightPath={panels.right.path} rightBackend={panels.right.backend}
      onCompare={(mode, excludes) => {
        appState.closeModal();
        comparisonState.startComparison(
          panels.left.path, panels.left.backend, panels.left.backend === 'sftp' ? panels.left.sftpConnection?.connectionId ?? '' : panels.left.backend === 's3' ? panels.left.s3Connection?.connectionId ?? '' : '',
          panels.right.path, panels.right.backend, panels.right.backend === 'sftp' ? panels.right.sftpConnection?.connectionId ?? '' : panels.right.backend === 's3' ? panels.right.s3Connection?.connectionId ?? '' : '',
          mode, excludes,
        );
      }}
      onClose={() => appState.closeModal()}
    />
  {/if}

  {#if appState.modal === 'file-diff' && comparisonState.diffPair}
    <FileDiffDialog pair={comparisonState.diffPair} onClose={() => {
      comparisonState.diffPair = null;
      appState.closeModal();
    }} />
  {/if}

  {#if appState.modal === 'connection-manager'}
    <ConnectionManager
      initialTab={appState.connectionManagerTab}
      initialData={appState.connectionManagerInitialData}
      onConnect={appState.connectCallback ? (...args) => {
        const cb = appState.connectCallback;
        appState.closeModal();
        return cb?.(...args);
      } : undefined}
      onClose={() => appState.closeModal()}
    />
  {/if}

  {#if appState.modal === 's3-activity'}
    <S3ActivityDialog onClose={() => appState.closeModal()} />
  {/if}

  {#if appState.modal === 'overwrite'}
    <OverwriteDialog
      files={appState.overwriteFiles}
      onOverwrite={() => {
        const cb = appState.overwriteCallback;
        appState.closeModal();
        if (cb) cb('overwrite');
      }}
      onSkip={() => {
        const cb = appState.overwriteCallback;
        appState.closeModal();
        if (cb) cb('skip');
      }}
      onCancel={() => appState.closeModal()}
    />
  {/if}

  {#if appState.modal === 'preferences'}
    <PreferencesDialog onClose={() => appState.closeModal()} />
  {/if}

  {#if appState.modal === 'properties'}
    <PropertiesDialog
      path={appState.propertiesPath}
      backend={appState.propertiesBackend}
      s3ConnectionId={appState.propertiesS3ConnectionId}
      sftpConnectionId={appState.propertiesSftpConnectionId}
      sftpConnection={appState.propertiesSftpConnection}
      archiveInfo={appState.propertiesArchiveInfo}
      capabilities={appState.propertiesCapabilities}
      s3Connection={appState.propertiesS3Connection}
      onClose={() => appState.closeModal()}
    />
  {/if}

  {#if appState.modal === 'batch-edit'}
    <S3BatchEditDialog
      keys={appState.batchEditKeys}
      s3ConnectionId={appState.batchEditS3ConnectionId}
      capabilities={appState.batchEditCapabilities}
      onClose={() => appState.closeModal()}
    />
  {/if}

  {#if appState.modal === 'local-batch-edit'}
    <LocalBatchEditDialog
      paths={appState.localBatchEditPaths}
      backend={appState.localBatchEditBackend}
      sftpConnectionId={appState.localBatchEditSftpConnectionId}
      onClose={() => {
        appState.closeModal();
        panels.active.loadDirectory(panels.active.path);
      }}
    />
  {/if}

  {#if appState.modal === 'shortcuts'}
    <ShortcutsDialog onClose={() => appState.closeModal()} />
  {/if}

  {#if appState.modal === 'multi-rename'}
    <MultiRenameDialog
      entries={appState.multiRenameEntries}
      backend={appState.multiRenameBackend}
      s3ConnectionId={appState.multiRenameS3ConnectionId}
      sftpConnectionId={appState.multiRenameSftpConnectionId}
      onClose={() => appState.closeModal()}
      onDone={() => {
        appState.closeModal();
        panels.active.loadDirectory(panels.active.path);
      }}
    />
  {/if}

  {#if appState.modal === 'sync'}
    <SyncWizard
      source={{ backend: appState.syncSourceBackend, path: appState.syncSourcePath, s3Id: appState.syncSourceS3Id }}
      destination={{ backend: appState.syncDestBackend, path: appState.syncDestPath, s3Id: appState.syncDestS3Id }}
      locations={[panels.left, panels.right].map((panel, index) => ({ backend: panel.backend, path: panel.path, s3Id: panel.s3Connection?.connectionId ?? '', profileId: panel.s3Connection?.profileId, bucket: panel.s3Connection?.bucket, label: connectionsState.s3Profiles.find(profile => profile.id === panel.s3Connection?.profileId)?.name ?? `${index === 0 ? 'Left' : 'Right'} pane` }))}
      options={appState.syncSetupOptions}
      onSync={handleSyncExecute}
      onClose={() => appState.closeModal()}
    />
  {/if}

  {#if appState.modal === 'command-palette'}
    <CommandPalette
      commands={commandRegistry}
      folders={folderCommands()}
      onClose={() => appState.closeModal()}
    />
  {/if}

  {#if transfersState.dialogVisible}
    <TransferProgressDialog />
  {/if}
  {#if guardedWrites.request}
    <GuardedWriteDialog request={guardedWrites.request} />
  {/if}
</div>

<style>
  .app-container {
    display: flex;
    flex-direction: column;
    width: 100vw;
    height: 100vh;
    overflow: hidden;
    background: var(--bg-primary);
  }

  .main-content {
    display: flex;
    flex-direction: column;
    flex: 1 1 0;
    min-height: 0;
  }

  .panels-row {
    display: flex;
    flex-direction: row;
    flex: 1 1 0;
    min-height: 0;
  }

  /* Bottom terminal panel */
  .bottom-terminal {
    flex-shrink: 0;
    border-top: 1px solid var(--border-subtle);
  }

  .bottom-resize-handle {
    height: 3px;
    background: var(--border-subtle);
    cursor: ns-resize;
    flex-shrink: 0;
    border-radius: 2px;
    padding: 1px 0;
  }

  .bottom-resize-handle:hover {
    background: var(--border-active);
  }

  /* Quake console */
  .quake-console {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    z-index: 150;
    background: var(--bg-primary);
    border-bottom: 2px solid var(--border-active);
    border-radius: 0 0 var(--radius-md) var(--radius-md);
    animation: quake-slide-down 0.25s ease-out;
  }

  @keyframes quake-slide-down {
    from {
      transform: translateY(-100%);
    }
    to {
      transform: translateY(0);
    }
  }

  .quake-resize-handle {
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    height: 3px;
    cursor: ns-resize;
    border-radius: 2px;
    padding: 1px 0;
  }

  .quake-resize-handle:hover {
    background: var(--border-active);
  }
</style>
