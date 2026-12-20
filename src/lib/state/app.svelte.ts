import type { ModalType, ViewerMode, PanelBackend, S3ProviderCapabilities, S3ConnectionInfo, SftpConnectionInfo, S3Profile, SortField, SortDirection, ArchiveInfo, ArchiveOptions, FileEntry, ColumnId } from '#lib/types/index.js';
import { DEFAULT_VISIBLE_COLUMNS } from '#lib/utils/columns.js';
import type { Theme } from '@tauri-apps/api/window';
import { saveConfig, type Config } from '#lib/services/config.js';
import { sidebarState } from '#lib/state/sidebar.svelte.js';
import { workspacesState } from '#lib/state/workspaces.svelte.js';
import { connectionsState } from '#lib/state/connections.svelte.js';
import { s3BookmarksState } from '#lib/state/s3bookmarks.svelte.js';
import { sftpBookmarksState } from '#lib/state/sftpbookmarks.svelte.js';
import { transfersState } from '#lib/state/transfers.svelte.js';
import { statusState } from '#lib/state/status.svelte.js';
import { s3SetBandwidthLimit, s3SetMultipartConfig, s3SetScanLimits } from '#lib/services/s3.js';
import type { ScanLimits } from '#lib/types/index.js';
import { DEFAULT_SCAN_LIMITS, scanLimitsFromConfig, validScanLimits } from '#lib/utils/scan.js';
import type { ViewMode } from '#lib/types/index.js';
import type { S3ConnectCallback } from '#lib/types/index.js';
import { errorText } from '#lib/utils/error-report.js';

export function canSyncBackends(source: string, destination: string): boolean {
  const supported = (backend: string) => backend === 'local' || backend === 's3';
  return supported(source) && supported(destination);
}

class AppState {
  configSaveError = $state('');
  private configSaveAttempt = 0;
  theme = $state<'dark' | 'light'>('dark');
  layoutMode = $state<'dual' | 'single'>('dual');
  modal = $state<ModalType>('none');
  viewerPath = $state('');
  viewerMode = $state<ViewerMode>('text');
  viewerContent = $state('');
  viewerTempPath = $state('');
  editorPath = $state('');
  editorContent = $state('');
  editorDirty = $state(false);
  editorS3ConnectionId = $state('');
  editorS3Key = $state('');
  editorSftpConnectionId = $state('');
  editorSftpPath = $state('');
  editorTempPath = $state('');
  confirmMessage = $state('');
  confirmCallback = $state<(() => void) | null>(null);
  confirmAlertOnly = $state(false);
  inputPrompt = $state('');
  inputValue = $state('');
  inputCallback = $state<((value: string) => void) | null>(null);
  inputType = $state<'text' | 'password'>('text');
  inputCancelCallback = $state<(() => void) | null>(null);
  archiveFileName = $state('');
  archiveCallback = $state<((options: ArchiveOptions) => Promise<string | null>) | null>(null);
  iconSize = $state(48);
  startupSound = $state(true);
  showHidden = $state(false);
  calculateDirSizes = $state(true);
  connectCallback = $state<S3ConnectCallback | null>(null);
  connectionManagerTab = $state<'saved' | 'connect'>('saved');
  connectionManagerInitialData = $state<Partial<S3Profile> | undefined>(undefined);
  diskUsagePath = $state('');
  diskUsageTitle = $state('');
  diskUsagePanel = $state<'left' | 'right' | 'none'>('none');
  searchRoot = $state('');
  searchBackend = $state<PanelBackend>('local');
  searchS3ConnectionId = $state('');
  sortField = $state<SortField>('name');
  sortDirection = $state<SortDirection>('asc');
  externalEditor = $state('');
  overwriteFiles = $state<string[]>([]);
  overwriteCallback = $state<((action: 'overwrite' | 'skip') => void) | null>(null);
  propertiesPath = $state('');
  propertiesBackend = $state<PanelBackend>('local');
  propertiesS3ConnectionId = $state('');
  propertiesSftpConnectionId = $state('');
  propertiesCapabilities = $state<S3ProviderCapabilities | undefined>(undefined);
  propertiesS3Connection = $state<S3ConnectionInfo | undefined>(undefined);
  propertiesSftpConnection = $state<SftpConnectionInfo | undefined>(undefined);
  propertiesArchiveInfo = $state<ArchiveInfo | undefined>(undefined);
  syncSourceBackend = $state<PanelBackend>('local');
  syncSetupOptions = $state<{ mode: 'sha256' | 'size_mtime'; exclusions: string[]; fromComparison?: boolean } | null>(null);
  syncSourcePath = $state('');
  syncSourceS3Id = $state('');
  syncDestBackend = $state<PanelBackend>('local');
  syncDestPath = $state('');
  syncDestS3Id = $state('');
  secureTempCleanup = $state(false);
  syncExcludePatterns = $state('.DS_Store, Thumbs.db, .git/**');
  batchEditKeys = $state<string[]>([]);
  batchEditS3ConnectionId = $state('');
  batchEditCapabilities = $state<S3ProviderCapabilities | undefined>(undefined);
  multiRenameEntries = $state<FileEntry[]>([]);
  multiRenameBackend = $state<PanelBackend>('local');
  multiRenameS3ConnectionId = $state('');
  multiRenameSftpConnectionId = $state('');
  localBatchEditPaths = $state<string[]>([]);
  localBatchEditBackend = $state<'local' | 'sftp'>('local');
  localBatchEditSftpConnectionId = $state('');
  visibleColumns = $state<ColumnId[]>([...DEFAULT_VISIBLE_COLUMNS]);
  defaultViewMode = $state<ViewMode>('list');
  dateFormat = $state<'iso' | 'eu' | 'us' | 'relative'>('iso');
  confirmOverwrite = $state<'always' | 'never' | 'ask'>('ask');
  quickFilterEnabled = $state(true);
  imageTooltips = $state(true);
  rowHeight = $state<'compact' | 'normal' | 'comfortable'>('normal');
  multipartThreshold = $state(8388608);
  multipartPartSize = $state(8388608);
  concurrentParts = $state(4);
  s3ScanLimits = $state<ScanLimits>({ ...DEFAULT_SCAN_LIMITS });
  private scanLimitsPending: Promise<void> = Promise.resolve();

  setS3ScanLimit(key: keyof ScanLimits, value: number): Promise<void> {
    this.scanLimitsPending = this.scanLimitsPending.then(async () => {
      const limits = { ...this.s3ScanLimits, [key]: value };
      if (!validScanLimits(limits)) { this.showAlert('Invalid scan limits. Use positive whole numbers within the displayed ranges.'); return; }
      try {
        await s3SetScanLimits(limits);
        this.s3ScanLimits = limits;
        await this.persistConfig();
      } catch (error) { this.showAlert('Could not apply or save scan limits: ' + String(error)); }
    });
    return this.scanLimitsPending;
  }
  /** Max remote file size (bytes) to download without confirmation. 0 = always ask, -1 = never ask. */
  remoteDownloadLimit = $state(104857600);
  sftpInactivityTimeout = $state(300);
  sftpKeepaliveInterval = $state(30);
  sftpOperationTimeout = $state(60);
  terminalFontSize = $state(13);
  terminalShellPath = $state('');
  terminalScrollback = $state(5000);

  setVisibleColumns(cols: ColumnId[]) {
    // Name is always required
    if (!cols.includes('name')) cols = ['name', ...cols];
    this.visibleColumns = cols;
    this.persistConfig();
  }

  setDefaultViewMode(val: ViewMode) {
    this.defaultViewMode = val;
    this.persistConfig();
  }

  setDateFormat(val: 'iso' | 'eu' | 'us' | 'relative') {
    this.dateFormat = val;
    this.persistConfig();
  }

  setConfirmOverwrite(val: 'always' | 'never' | 'ask') {
    this.confirmOverwrite = val;
    this.persistConfig();
  }

  setQuickFilterEnabled(val: boolean) {
    this.quickFilterEnabled = val;
    this.persistConfig();
  }

  setImageTooltips(val: boolean) {
    this.imageTooltips = val;
    this.persistConfig();
  }

  setRowHeight(val: 'compact' | 'normal' | 'comfortable') {
    this.rowHeight = val;
    this.persistConfig();
  }

  setRemoteDownloadLimit(val: number) {
    this.remoteDownloadLimit = val;
    this.persistConfig();
  }

  setMultipartThreshold(val: number) {
    this.multipartThreshold = val;
    s3SetMultipartConfig(val, this.multipartPartSize, this.concurrentParts).catch(() => {});
    this.persistConfig();
  }

  setMultipartPartSize(val: number) {
    this.multipartPartSize = val;
    s3SetMultipartConfig(this.multipartThreshold, val, this.concurrentParts).catch(() => {});
    this.persistConfig();
  }

  setConcurrentParts(val: number) {
    this.concurrentParts = val;
    s3SetMultipartConfig(this.multipartThreshold, this.multipartPartSize, val).catch(() => {});
    this.persistConfig();
  }

  setSftpInactivityTimeout(val: number) {
    this.sftpInactivityTimeout = val;
    this.persistConfig();
  }

  setSftpKeepaliveInterval(val: number) {
    this.sftpKeepaliveInterval = val;
    this.persistConfig();
  }

  setSftpOperationTimeout(val: number) {
    this.sftpOperationTimeout = val;
    this.persistConfig();
  }

  setTerminalFontSize(val: number) {
    this.terminalFontSize = val;
    this.persistConfig();
  }

  setTerminalShellPath(val: string) {
    this.terminalShellPath = val;
    this.persistConfig();
  }

  setTerminalScrollback(val: number) {
    this.terminalScrollback = val;
    this.persistConfig();
  }

  showCommandPalette() {
    this.modal = 'command-palette';
  }

  showSearch(root: string, backend: PanelBackend = 'local', s3ConnectionId: string = '') {
    this.searchRoot = root;
    this.searchBackend = backend;
    this.searchS3ConnectionId = s3ConnectionId;
    this.modal = 'search';
  }

  showDiskUsage(path: string, inactivePanel: 'left' | 'right') {
    this.diskUsagePath = path;
    this.diskUsageTitle = path.replace(/\/+$/, '').split('/').pop() || path;
    this.diskUsagePanel = inactivePanel;
  }

  closeDiskUsage() {
    this.diskUsagePath = '';
    this.diskUsageTitle = '';
    this.diskUsagePanel = 'none';
  }

  showPreferences() {
    this.modal = 'preferences';
  }

  setExternalEditor(val: string) {
    this.externalEditor = val;
    this.persistConfig();
  }

  setShowHidden(val: boolean) {
    this.showHidden = val;
    this.persistConfig();
  }

  setCalculateDirSizes(val: boolean) {
    this.calculateDirSizes = val;
    this.persistConfig();
  }

  setStartupSound(val: boolean) {
    this.startupSound = val;
    this.persistConfig();
  }

  setSecureTempCleanup(val: boolean) {
    this.secureTempCleanup = val;
    this.persistConfig();
  }

  setMaxConcurrent(val: number) {
    transfersState.maxConcurrent = val;
    this.persistConfig();
  }

  setBandwidthLimit(val: number) {
    transfersState.bandwidthLimit = val;
    s3SetBandwidthLimit(val).catch(() => {});
    this.persistConfig();
  }

  toggleLayout() {
    this.layoutMode = this.layoutMode === 'dual' ? 'single' : 'dual';
    this.persistConfig();
  }

  showConfirm(message: string, callback: () => void) {
    this.confirmMessage = message;
    this.confirmCallback = callback;
    this.confirmAlertOnly = false;
    this.modal = 'confirm';
  }

  showAlert(message: string) {
    this.confirmMessage = message;
    this.confirmCallback = null;
    this.confirmAlertOnly = true;
    this.modal = 'confirm';
  }

  showInput(prompt: string, defaultValue: string, callback: (value: string) => void, type: 'text' | 'password' = 'text', onCancel: (() => void) | null = null) {
    this.inputPrompt = prompt;
    this.inputValue = defaultValue;
    this.inputCallback = callback;
    this.inputType = type;
    this.inputCancelCallback = onCancel;
    this.modal = 'input';
  }

  /** `callback` returns a message to show in the dialog, or null when done. */
  showCreateArchive(fileName: string, callback: (options: ArchiveOptions) => Promise<string | null>) {
    this.archiveFileName = fileName;
    this.archiveCallback = callback;
    this.modal = 'create-archive';
  }

  showConnect(callback: S3ConnectCallback) {
    this.connectCallback = callback;
    this.connectionManagerTab = 'connect';
    this.modal = 'connection-manager';
  }

  showConnectionManager() {
    this.connectCallback = null;
    this.connectionManagerTab = 'saved';
    this.connectionManagerInitialData = undefined;
    this.modal = 'connection-manager';
  }

  showConnectionManagerSave(initialData: Partial<S3Profile>) {
    this.connectCallback = null;
    this.connectionManagerTab = 'connect';
    this.connectionManagerInitialData = initialData;
    this.modal = 'connection-manager';
  }

  showProperties(path: string, backend: PanelBackend, opts?: {
    s3ConnectionId?: string;
    capabilities?: S3ProviderCapabilities;
    s3Connection?: S3ConnectionInfo;
    sftpConnectionId?: string;
    sftpConnection?: SftpConnectionInfo;
    archiveInfo?: ArchiveInfo;
  }) {
    this.propertiesPath = path;
    this.propertiesBackend = backend;
    this.propertiesS3ConnectionId = opts?.s3ConnectionId ?? '';
    this.propertiesSftpConnectionId = opts?.sftpConnectionId ?? '';
    this.propertiesCapabilities = opts?.capabilities;
    this.propertiesS3Connection = opts?.s3Connection;
    this.propertiesSftpConnection = opts?.sftpConnection;
    this.propertiesArchiveInfo = opts?.archiveInfo;
    this.modal = 'properties';
  }

  showBatchEdit(keys: string[], s3ConnectionId: string, capabilities?: S3ProviderCapabilities) {
    this.batchEditKeys = keys;
    this.batchEditS3ConnectionId = s3ConnectionId;
    this.batchEditCapabilities = capabilities;
    this.modal = 'batch-edit';
  }

  showLocalBatchEdit(paths: string[], backend: 'local' | 'sftp', sftpConnectionId?: string) {
    this.localBatchEditPaths = paths;
    this.localBatchEditBackend = backend;
    this.localBatchEditSftpConnectionId = sftpConnectionId ?? '';
    this.modal = 'local-batch-edit';
  }

  showMultiRename(entries: FileEntry[], backend: PanelBackend, opts?: { s3ConnectionId?: string; sftpConnectionId?: string }) {
    this.multiRenameEntries = entries;
    this.multiRenameBackend = backend;
    this.multiRenameS3ConnectionId = opts?.s3ConnectionId ?? '';
    this.multiRenameSftpConnectionId = opts?.sftpConnectionId ?? '';
    this.modal = 'multi-rename';
  }

  showOverwrite(files: string[], callback: (action: 'overwrite' | 'skip') => void) {
    this.overwriteFiles = files;
    this.overwriteCallback = callback;
    this.modal = 'overwrite';
  }

  showSync(
    source: { backend: PanelBackend; path: string; s3Id: string },
    dest: { backend: PanelBackend; path: string; s3Id: string },
    options: { mode: 'sha256' | 'size_mtime'; exclusions: string[]; fromComparison?: boolean } | null = null,
  ) {
    if (!canSyncBackends(source.backend, dest.backend)) {
      statusState.setMessage('Sync not supported for SFTP/archive panels');
      return;
    }
    this.syncSourceBackend = source.backend;
    this.syncSetupOptions = options ? { ...options, exclusions: [...options.exclusions] } : null;
    this.syncSourcePath = source.path;
    this.syncSourceS3Id = source.s3Id;
    this.syncDestBackend = dest.backend;
    this.syncDestPath = dest.path;
    this.syncDestS3Id = dest.s3Id;
    this.modal = 'sync';
  }

  setIconSize(size: number) {
    this.iconSize = size;
    this.persistConfig();
  }

  private applyTheme() {
    document.documentElement.setAttribute('data-theme', this.theme);
    import('@tauri-apps/api/window').then(({ getCurrentWindow }) => {
      getCurrentWindow().setTheme(this.theme as Theme).catch(() => {});
    }).catch(() => {});
  }

  initSettings(config: Config) {
    this.theme = config.theme;
    this.layoutMode = config.layoutMode;
    this.applyTheme();
    this.iconSize = config.iconSize;
    this.startupSound = config.startupSound;
    this.showHidden = config.showHidden;
    this.externalEditor = config.externalEditor;
    this.calculateDirSizes = config.calculateDirSizes;
    this.sortField = config.sortField ?? 'name';
    this.sortDirection = config.sortDirection ?? 'asc';
    transfersState.bandwidthLimit = config.bandwidthLimit ?? 0;
    transfersState.maxConcurrent = config.maxConcurrent ?? 2;
    this.secureTempCleanup = config.secureTempCleanup ?? false;
    this.syncExcludePatterns = config.syncExcludePatterns ?? '.DS_Store, Thumbs.db, .git/**';
    this.visibleColumns = config.visibleColumns ?? [...DEFAULT_VISIBLE_COLUMNS];
    this.defaultViewMode = config.defaultViewMode ?? 'list';
    this.dateFormat = config.dateFormat ?? 'iso';
    this.confirmOverwrite = config.confirmOverwrite ?? 'ask';
    this.quickFilterEnabled = config.quickFilterEnabled ?? true;
    this.imageTooltips = config.imageTooltips ?? true;
    this.rowHeight = config.rowHeight ?? 'normal';
    this.multipartThreshold = config.multipartThreshold ?? 8388608;
    this.multipartPartSize = config.multipartPartSize ?? 8388608;
    this.concurrentParts = config.concurrentParts ?? 4;
    this.s3ScanLimits = scanLimitsFromConfig(config.s3ScanLimits);
    this.remoteDownloadLimit = config.remoteDownloadLimit ?? 104857600;
    this.sftpInactivityTimeout = config.sftpInactivityTimeout ?? 300;
    this.sftpKeepaliveInterval = config.sftpKeepaliveInterval ?? 30;
    this.sftpOperationTimeout = config.sftpOperationTimeout ?? 60;
    this.terminalFontSize = config.terminalFontSize ?? 13;
    this.terminalShellPath = config.terminalShellPath ?? '';
    this.terminalScrollback = config.terminalScrollback ?? 5000;
    s3SetBandwidthLimit(transfersState.bandwidthLimit).catch(() => {});
    s3SetMultipartConfig(this.multipartThreshold, this.multipartPartSize, this.concurrentParts).catch(() => {});
    this.scanLimitsPending = s3SetScanLimits(this.s3ScanLimits).catch(error => this.showAlert('Could not apply saved scan limits; backend defaults remain active: ' + String(error)));
  }

  toggleTheme() {
    this.theme = this.theme === 'dark' ? 'light' : 'dark';
    this.applyTheme();
    this.persistConfig();
  }

  persistConfig() {
    const attempt = ++this.configSaveAttempt;
    const pending = saveConfig({
      theme: this.theme,
      layoutMode: this.layoutMode,
      iconSize: this.iconSize,
      startupSound: this.startupSound,
      showHidden: this.showHidden,
      calculateDirSizes: this.calculateDirSizes,
      externalEditor: this.externalEditor,
      favorites: sidebarState.favorites,
      workspaces: workspacesState.workspaces,
      connections: connectionsState.profiles,
      s3Bookmarks: s3BookmarksState.bookmarks,
      sftpBookmarks: sftpBookmarksState.bookmarks,
      bandwidthLimit: transfersState.bandwidthLimit,
      maxConcurrent: transfersState.maxConcurrent,
      secureTempCleanup: this.secureTempCleanup,
      sortField: this.sortField,
      sortDirection: this.sortDirection,
      syncExcludePatterns: this.syncExcludePatterns,
      visibleColumns: this.visibleColumns,
      defaultViewMode: this.defaultViewMode,
      dateFormat: this.dateFormat,
      confirmOverwrite: this.confirmOverwrite,
      quickFilterEnabled: this.quickFilterEnabled,
      imageTooltips: this.imageTooltips,
      rowHeight: this.rowHeight,
      multipartThreshold: this.multipartThreshold,
      multipartPartSize: this.multipartPartSize,
      concurrentParts: this.concurrentParts,
      s3ScanLimits: { ...this.s3ScanLimits },
      remoteDownloadLimit: this.remoteDownloadLimit,
      sftpInactivityTimeout: this.sftpInactivityTimeout,
      sftpKeepaliveInterval: this.sftpKeepaliveInterval,
      sftpOperationTimeout: this.sftpOperationTimeout,
      terminalFontSize: this.terminalFontSize,
      terminalShellPath: this.terminalShellPath,
      terminalScrollback: this.terminalScrollback,
    });
    // Preferences and some legacy callers deliberately do not await saves.
    // Observe failures without swallowing rejection for Save & Connect callers.
    void pending.then(
      () => { if (attempt === this.configSaveAttempt) this.configSaveError = ''; },
      error => { if (attempt === this.configSaveAttempt) this.configSaveError = errorText(error); },
    );
    return pending;
  }

  closeModal() {
    this.modal = 'none';
    this.editorPath = '';
    this.editorContent = '';
    this.editorDirty = false;
    this.editorS3ConnectionId = '';
    this.editorS3Key = '';
    this.editorSftpConnectionId = '';
    this.editorSftpPath = '';
    this.confirmMessage = '';
    this.confirmCallback = null;
    this.confirmAlertOnly = false;
    this.inputPrompt = '';
    this.inputValue = '';
    this.inputCallback = null;
    this.inputType = 'text';
    this.inputCancelCallback = null;
    this.archiveFileName = '';
    this.archiveCallback = null;
    this.connectCallback = null;
    this.connectionManagerInitialData = undefined;
    this.diskUsagePath = '';
    this.diskUsageTitle = '';
    this.diskUsagePanel = 'none';
    this.searchRoot = '';
    this.searchBackend = 'local';
    this.searchS3ConnectionId = '';
    this.overwriteFiles = [];
    this.overwriteCallback = null;
    this.propertiesPath = '';
    this.propertiesBackend = 'local';
    this.propertiesS3ConnectionId = '';
    this.propertiesSftpConnectionId = '';
    this.propertiesCapabilities = undefined;
    this.propertiesS3Connection = undefined;
    this.propertiesSftpConnection = undefined;
    this.propertiesArchiveInfo = undefined;
    this.batchEditKeys = [];
    this.batchEditS3ConnectionId = '';
    this.batchEditCapabilities = undefined;
    this.multiRenameEntries = [];
    this.multiRenameBackend = 'local';
    this.multiRenameS3ConnectionId = '';
    this.multiRenameSftpConnectionId = '';
    this.localBatchEditPaths = [];
    this.localBatchEditBackend = 'local';
    this.localBatchEditSftpConnectionId = '';
    this.syncSourceBackend = 'local';
    this.syncSetupOptions = null;
    this.syncSourcePath = '';
    this.syncSourceS3Id = '';
    this.syncDestBackend = 'local';
    this.syncDestPath = '';
    this.syncDestS3Id = '';
  }
}

export const appState = new AppState();
