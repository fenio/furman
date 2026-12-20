export interface FileEntry {
  name: string;
  path: string;
  size: number;
  is_dir: boolean;
  is_symlink: boolean;
  symlink_target: string | null;
  modified: number; // epoch ms
  permissions: number; // unix mode
  owner: string;
  group: string;
  extension: string | null;
  git_status: string | null;
  storage_class: string | null;
}

export interface DirListing {
  path: string;
  entries: FileEntry[];
  total_size: number;
  free_space: number;
}

export interface S3ListingPage {
  entries: FileEntry[];
  total_size: number;
  next_token: string | null;
}

export interface VolumeInfo {
  name: string;
  mount_point: string;
  total_space: number;
  free_space: number;
  fs_type: string;
  ejectable: boolean;
}

export interface ProgressEvent {
  id: string;
  bytes_done: number;
  bytes_total: number;
  current_file: string;
  files_done: number;
  files_total: number;
}

export type TerminalDisplayMode = 'none' | 'bottom' | 'in-pane' | 'quake';

export interface TerminalOutput {
  id: string;
  data: string;
}

export interface TerminalExit {
  id: string;
  code: number | null;
}

export type ColumnId = 'name' | 'size' | 'modified' | 'extension' | 'permissions' | 'owner' | 'group';
export type SortField = 'name' | 'size' | 'modified' | 'extension' | 'storage_class';
export type SortDirection = 'asc' | 'desc';
export type ViewMode = 'list' | 'icon' | 'column';
export type ViewerMode = 'text' | 'image' | 'hex' | 'table';
export type ModalType =
  | 'none'
  | 'confirm'
  | 'input'
  | 'viewer'
  | 'editor'
  | 'volume-selector'
  | 'connection-manager'
  | 'compare'
  | 'file-diff'
  | 'overwrite'
  | 'search'
  | 'sync'
  | 'preferences'
  | 's3-activity'
  | 'properties'
  | 'batch-edit'
  | 'shortcuts'
  | 'multi-rename'
  | 'command-palette'
  | 'local-batch-edit'
  | 'create-archive';

export type SearchMode = 'name' | 'content';

export interface SearchResult {
  type: 'Result';
  path: string;
  name: string;
  size: number;
  is_dir: boolean;
  line_number: number | null;
  snippet: string | null;
}

export interface SearchDone {
  type: 'Done';
  total_found: number;
  cancelled: boolean;
}

export type SearchEvent = SearchResult | SearchDone | ScanEvent;
export interface ScanLimits { max_objects: number; max_requests: number; max_seconds: number; max_results: number }
export type ScanOutcome = 'complete' | 'cancelled' | 'limited' | 'failed';
export interface ScanProgress {
  scanned: number; matched: number; requests: number; bytes_read: number; s3_bytes_read: number; elapsed_ms: number;
}
export type ScanEvent =
  | { type: 'ScanProgress'; progress: ScanProgress }
  | { type: 'ScanFinished'; progress: ScanProgress; outcome: ScanOutcome; message: string | null };

export interface SyncEntry {
  relative_path: string;
  status: 'new' | 'modified' | 'deleted' | 'same';
  source_size: number;
  dest_size: number;
  source_modified: number;
  dest_modified: number;
  source_etag: string;
  dest_etag: string;
}

export type SyncEvent =
  | { type: 'ScanProgress'; progress: ScanProgress }
  | { type: 'ScanStopped'; progress: ScanProgress; outcome: ScanOutcome; message: string }
  | ({ type: 'Entry' } & SyncEntry)
  | { type: 'Progress'; scanned: number }
  | { type: 'Done'; total: number; new_count: number; modified: number; deleted: number };

export interface GitRepoInfo {
  branch: string;
  ahead: number;
  behind: number;
  dirty: boolean;
}

export interface FileProperties {
  name: string;
  path: string;
  size: number;
  is_dir: boolean;
  is_symlink: boolean;
  symlink_target: string | null;
  created: number; // epoch ms
  modified: number; // epoch ms
  accessed: number; // epoch ms
  permissions: number; // unix mode
  owner: string;
  group: string;
  kind: string; // "File", "Directory", or "Symlink"
}

export interface S3ObjectProperties {
  server_side_encryption?: string | null;
  key: string;
  size: number;
  modified: number; // epoch ms
  content_type: string | null;
  etag: string | null;
  storage_class: string | null;
  restore_status: string | null;
  version_id: string | null;
}

export interface S3ObjectVersion {
  version_id: string;
  is_latest: boolean;
  is_delete_marker: boolean;
  size: number;
  modified: number; // epoch ms
  etag: string | null;
  storage_class: string | null;
}

export interface S3Bucket {
  name: string;
  created: number; // epoch ms
}

export interface S3BucketVersioning {
  status: string;
  mfa_delete: string;
}

export interface S3EncryptionRule {
  sse_algorithm: string;
  kms_key_id: string | null;
  bucket_key_enabled: boolean;
}

export interface S3BucketEncryption {
  rules: S3EncryptionRule[];
}

export interface S3ObjectMetadata {
  revision: string | null;
  content_type: string | null;
  content_disposition: string | null;
  cache_control: string | null;
  content_encoding: string | null;
  custom: Record<string, string>;
}

export interface S3Tag {
  key: string;
  value: string;
}

export interface S3MultipartUpload {
  key: string;
  upload_id: string;
  initiated: number;
}

export interface S3LifecycleTransition {
  days: number;
  storage_class: string;
}

export interface S3LifecycleRule {
  id: string;
  prefix: string;
  enabled: boolean;
  transitions: S3LifecycleTransition[];
  expiration_days: number | null;
  noncurrent_transitions: S3LifecycleTransition[];
  noncurrent_expiration_days: number | null;
  abort_incomplete_days: number | null;
}

export type TransferCheckpoint = {
  files_completed: string[];
  bytes_done: number;
  bytes_total: number;
  files_done: number;
  files_total: number;
};

export type S3UploadCheckpoint = {
  files_completed: string[];
  current_file_upload_id: string | null;
  current_file_key: string | null;
  completed_parts: { part_number: number; etag: string }[];
  bytes_done: number;
  bytes_total: number;
  files_done: number;
  files_total: number;
};

export interface S3CorsRule {
  allowed_origins: string[];
  allowed_methods: string[];
  allowed_headers: string[];
  expose_headers: string[];
  max_age_seconds: number | null;
}

export interface S3PublicAccessBlock {
  block_public_acls: boolean;
  ignore_public_acls: boolean;
  block_public_policy: boolean;
  restrict_public_buckets: boolean;
}

export interface S3AclGrant {
  grantee_type: string;
  grantee_id: string | null;
  grantee_uri: string | null;
  grantee_email: string | null;
  grantee_display_name: string | null;
  permission: string;
}

export interface S3BucketAcl {
  owner_id: string;
  owner_display_name: string | null;
  grants: S3AclGrant[];
}

export interface S3BucketWebsite {
  enabled: boolean;
  index_document: string;
  error_document: string | null;
}

export interface S3BucketLogging {
  enabled: boolean;
  target_bucket: string | null;
  target_prefix: string | null;
}

export interface S3BucketOwnership {
  object_ownership: string;
}

export interface S3ObjectLockConfig {
  enabled: boolean;
  default_retention_mode: string | null;  // "GOVERNANCE" | "COMPLIANCE"
  default_retention_days: number | null;
  default_retention_years: number | null;
}

export interface S3ObjectRetention {
  mode: string | null;              // "GOVERNANCE" | "COMPLIANCE"
  retain_until_date: string | null; // ISO-8601
}

export interface S3ObjectLegalHold {
  status: string; // "ON" | "OFF"
}

export interface KmsKeyInfo {
  key_id: string;
  arn: string;
  alias: string | null;
}

// ── S3 Inventory Types ──────────────────────────────────────────────────────

export interface S3InventoryDestination {
  bucket_arn: string;
  prefix: string | null;
  format: string;
  account_id: string | null;
}

export interface S3InventoryConfiguration {
  id: string;
  enabled: boolean;
  destination: S3InventoryDestination;
  schedule: string;
  included_object_versions: string;
  optional_fields: string[];
  filter_prefix: string | null;
}

// ── S3 Replication Types ─────────────────────────────────────────────────────

export interface S3ReplicationDestination {
  bucket_arn: string;
  storage_class: string | null;
  account: string | null;
  kms_key_id: string | null;
}

export interface S3ReplicationRule {
  id: string | null;
  priority: number | null;
  status: string;
  filter_prefix: string | null;
  destination: S3ReplicationDestination;
  delete_marker_replication: boolean;
}

export interface S3ReplicationConfiguration {
  role: string;
  rules: S3ReplicationRule[];
}

// ── S3 Event Notification Types ──────────────────────────────────────────────

export interface S3NotificationRule {
  id: string | null;
  destination_type: string;
  destination_arn: string;
  events: string[];
  filter_prefix: string | null;
  filter_suffix: string | null;
}

export interface S3NotificationConfiguration {
  rules: S3NotificationRule[];
  event_bridge_enabled: boolean;
}

// ── S3 Access Point Types ────────────────────────────────────────────────────

export interface S3AccessPoint {
  name: string;
  access_point_arn: string;
  alias: string;
  bucket: string;
  network_origin: string; // "Internet" | "VPC"
  vpc_id: string | null;
}

export interface S3AccessPointDetail {
  name: string;
  access_point_arn: string;
  alias: string;
  bucket: string;
  network_origin: string;
  vpc_id: string | null;
  public_access_block: S3PublicAccessBlock | null;
  creation_date: string | null;
  endpoints: Record<string, string>;
}

// ── CloudFront Types ────────────────────────────────────────────────────────

export interface CfDistributionSummary {
  id: string;
  domain_name: string;
  status: string;
  enabled: boolean;
  comment: string;
  last_modified: string;
  price_class: string;
  http_version: string;
  aliases: string[];
}

export interface CfCustomErrorResponse {
  error_code: number;
  response_page_path: string | null;
  response_code: string | null;
  error_caching_min_ttl: number | null;
}

export interface CfDistributionConfig {
  comment: string;
  enabled: boolean;
  default_root_object: string;
  price_class: string;
  http_version: string;
  viewer_protocol_policy: string;
  aliases: string[];
  custom_error_responses: CfCustomErrorResponse[];
}

export interface CfDistribution {
  id: string;
  domain_name: string;
  status: string;
  etag: string;
  config: CfDistributionConfig;
}

export interface CfInvalidation {
  id: string;
  status: string;
  create_time: string;
  paths: string[];
}

// ── Model Inspector Types ────────────────────────────────────────────────────

export interface TensorInfo {
  name: string;
  dtype: string;
  shape: number[];
  size_bytes: number;
  param_count: number;
}

export interface TablePreview {
  /** Tables and views in a database; empty for single-table files. */
  tables: string[];
  table: string | null;
  columns: { name: string; kind: string }[];
  rows: (string | null)[][];
  /** Null when unknown. */
  total_rows: number | null;
  truncated: boolean;
}

export interface ModelMetadata {
  format: string;
  file_size: number;
  model_name: string | null;
  architecture: string | null;
  description: string | null;
  quantization: string | null;
  tensor_count: number;
  total_parameters: number;
  total_tensor_bytes: number;
  // GGUF-specific
  context_length: number | null;
  embedding_size: number | null;
  block_count: number | null;
  head_count: number | null;
  head_count_kv: number | null;
  vocab_size: number | null;
  gguf_version: number | null;
  byte_order: string | null;
  // ONNX-specific
  ir_version: number | null;
  producer_name: string | null;
  producer_version: string | null;
  opset_versions: string[];
  // Common
  metadata: Record<string, string>;
  tensors: TensorInfo[];
  tensors_truncated: boolean;
}

// ── Disk Usage Types ─────────────────────────────────────────────────────────

export interface DiskUsageEntry {
  name: string;
  path: string;
  size: number;
  is_dir: boolean;
  item_count: number;
}

export interface DiskUsageDone {
  total_size: number;
  total_files: number;
  total_dirs: number;
  cancelled: boolean;
}

export interface DiskUsageLevelData {
  parent_path: string;
  entries: DiskUsageEntry[];
  total_size: number;
  total_files: number;
  total_dirs: number;
}

export type DiskUsageEvent =
  | { type: 'Progress'; files_scanned: number }
  | ({ type: 'Entry' } & DiskUsageEntry)
  | ({ type: 'Level' } & DiskUsageLevelData)
  | ({ type: 'Done' } & DiskUsageDone);

// ── DirListEvent (streamed directory listing) ────────────────────────────────

export type DirListEvent =
  | { type: 'Batch'; entries: FileEntry[] }
  | { type: 'Done'; path: string; total_size: number; free_space: number; entry_count: number; git_statuses: Record<string, string> | null };

export type PanelBackend = 'local' | 's3' | 'sftp' | 'archive';

export interface ArchiveOptions {
  fileName: string;
  /** 7z level, 0 (store) to 9. */
  level: number;
  password?: string;
}

export interface ArchiveInfo {
  archivePath: string;
  internalPath: string;
  /** Last password entered; kept only in memory while the archive is open. */
  password?: string;
  /** Temporary remote archive download owned by this panel. */
  temporaryPath?: string;
  /** When opened from a remote backend, stores info to restore on exit. */
  remoteOrigin?: {
    backend: PanelBackend;
    path: string;
    remoteName: string;
    s3Connection?: S3ConnectionInfo;
    sftpConnection?: SftpConnectionInfo;
  };
}

export interface S3ProviderCapabilities {
  versioning: boolean;
  lifecycleRules: boolean;
  cors: boolean;
  bucketPolicy: boolean;
  acl: boolean;
  publicAccessBlock: boolean;
  encryption: boolean;
  storageClasses: string[];
  glacierRestore: boolean;
  presignedUrls: boolean;
  objectMetadata: boolean;
  objectTags: boolean;
  bucketTags: boolean;
  multipartUploadCleanup: boolean;
  websiteHosting: boolean;
  requesterPays: boolean;
  objectOwnership: boolean;
  serverAccessLogging: boolean;
  objectLock: boolean;
  listBuckets: boolean;
  cloudfront: boolean;
  inventory: boolean;
  replication: boolean;
  eventNotifications: boolean;
  accessPoints: boolean;
}

export interface S3ConnectionInfo {
  profileId?: string;
  sseCustomerKeyEnabled?: boolean;
  bucket: string;
  region: string;
  endpoint?: string;
  profile?: string;
  connectionId: string;
  provider?: string;
  capabilities?: S3ProviderCapabilities;
}

export type S3ConnectCallback = (
  bucket: string, region: string, endpoint?: string, profile?: string,
  accessKey?: string, secretKey?: string, provider?: string,
  customCapabilities?: S3ProviderCapabilities, roleArn?: string,
  externalId?: string, sessionName?: string, sessionDurationSecs?: number,
  useTransferAcceleration?: boolean, anonymous?: boolean, webIdentityToken?: string,
  proxyUrl?: string, proxyUsername?: string, proxyPassword?: string, sseCustomerKey?: string,
) => void | Promise<void>;

export interface S3Bookmark {
  id: string;
  name: string;
  profileId: string;
  path: string; // e.g. "s3://mybucket/data/reports/"
}

export interface SftpBookmark {
  id: string;
  name: string;
  profileId: string;
  path: string; // e.g. "sftp://host:22/remote/path/"
}

export type ConnectionProtocol = 's3' | 'sftp';

export interface ConnectionProfileBase {
  type: ConnectionProtocol;
  id: string;
  name: string;
}

export interface S3Profile extends ConnectionProfileBase {
  sseCustomerKeyEnabled?: boolean; // Actual key is stored only in OS keychain.
  type: 's3';
  bucket: string;
  region: string;
  endpoint?: string;
  profile?: string;
  credentialType: 'keychain' | 'aws-profile' | 'default' | 'anonymous' | 'oidc';
  accessKeyId?: string;
  provider?: string;
  customCapabilities?: S3ProviderCapabilities;
  roleArn?: string;
  externalId?: string;
  sessionName?: string;
  sessionDurationSecs?: number;
  useTransferAcceleration?: boolean;
  oidcIssuerUrl?: string;
  oidcClientId?: string;
  oidcScopes?: string;
  defaultClientEncryption?: boolean;
  encryptionCipher?: 'aes-256-gcm' | 'chacha20-poly1305';
  kdfMemoryCost?: number;     // KiB (default: 19456)
  kdfTimeCost?: number;       // iterations (default: 2)
  kdfParallelism?: number;    // threads (default: 1)
  autoEncryptMinSize?: number; // bytes; skip encryption if all files < this (0 = always)
  autoEncryptExtensions?: string[]; // only encrypt files with these extensions (empty = all)
  proxyUrl?: string;       // "http://proxy:8080" or "system" for env auto-detect
  proxyUsername?: string;
  // proxyPassword stored in keychain as "furman-s3-proxy-{profile.id}"
}

export interface SftpConnectionInfo {
  connectionId: string;
  host: string;
  port: number;
  username: string;
  agentSocket?: string;
  /** `host` is a name from ~/.ssh/config, which also supplies the port, user and keys. */
  sshConfig?: boolean;
}

export interface SftpProfile extends ConnectionProfileBase {
  type: 'sftp';
  host: string;
  port: number;
  username: string;
  authMethod: 'password' | 'key' | 'agent' | 'config';
  keyPath?: string;
  agentSocket?: string;
}

export type ConnectionProfile = S3Profile | SftpProfile;
