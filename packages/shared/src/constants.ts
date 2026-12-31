export const GIB = 1024 * 1024 * 1024;
export const MIB = 1024 * 1024;

export const LIMITS = {
  /** 5 GB maximum total transfer size */
  MAX_TRANSFER_BYTES: 5 * GIB,
  /** Practical cap to protect Google Drive quotas, Neon free DB size, and ZIP streaming */
  MAX_FILES_PER_TRANSFER: 250,
  /** 8.5 GB service-wide cap to keep DropCode inside Cloudflare R2's 10 GB-month free tier */
  R2_GLOBAL_CAP_BYTES: Math.floor(8.5 * GIB),
  /** Default upload chunk size (satisfies R2 5 MiB min & Drive 256 KiB multiple) */
  DEFAULT_CHUNK_SIZE_BYTES: 16 * MIB,
  /** Mobile/slow-network fallback upload chunk size */
  FALLBACK_CHUNK_SIZE_BYTES: 8 * MIB,
  /** Header bytes fetched post-upload for magic-byte validation */
  MAGIC_BYTE_HEADER_BYTES: 4096,
  /** Minimum receiver session limit options */
  MIN_RECEIVER_LIMIT: 1,
  MAX_RECEIVER_LIMIT: 5,
  /** Abuse & free-tier stream guardrails */
  MAX_CONCURRENT_STREAMS_PER_TRANSFER: 2,
  MAX_CONCURRENT_DRIVE_STREAMS_GLOBAL: 5,
  NO_LIMIT_DAILY_DOWNLOAD_CAP: 10,
  /** Lifetimes & reservation windows */
  TRANSFER_EXPIRY_HOURS: 24,
  DRAFT_EXPIRY_HOURS: 6,
  MIN_RESERVATION_HOURS: 2,
  RESERVATION_SLIDING_MINUTES: 15,
  /** Optional numeric-only PIN length */
  MIN_PIN_LENGTH: 4,
  MAX_PIN_LENGTH: 8,
  /** 16 Crockford Base32 chars = 80 bits of entropy */
  ACCESS_CODE_RANDOM_LENGTH: 16,
  ACCESS_CODE_PREFIX: 'DC',
} as const;

export const STORAGE_PROVIDERS = ['google_drive', 'r2'] as const;
export type StorageProviderType = (typeof STORAGE_PROVIDERS)[number];

export const TRANSFER_STATUSES = [
  'draft',
  'uploading',
  'verifying',
  'active',
  'limit_reached',
  'expired',
  'revoked',
  'deletion_pending',
  'deleted',
  'deletion_failed',
  'history_only',
] as const;
export type TransferStatus = (typeof TRANSFER_STATUSES)[number];

export const DOWNLOAD_SESSION_STATUSES = [
  'created',
  'authorized',
  'downloading',
  'completed',
  'interrupted',
  'released',
  'killed',
  'expired',
] as const;
export type DownloadSessionStatus = (typeof DOWNLOAD_SESSION_STATUSES)[number];

export const CLEANUP_JOB_STATUSES = [
  'pending',
  'processing',
  'succeeded',
  'retrying',
  'failed',
  'dead_letter',
] as const;
export type CleanupJobStatus = (typeof CLEANUP_JOB_STATUSES)[number];

export const CLEANUP_JOB_TYPES = [
  'delete_object',
  'abort_upload',
  'delete_drive_folder',
] as const;
export type CleanupJobType = (typeof CLEANUP_JOB_TYPES)[number];

export const STORAGE_CONNECTION_STATUSES = ['connected', 'revoked', 'error'] as const;
export type StorageConnectionStatus = (typeof STORAGE_CONNECTION_STATUSES)[number];
