import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  CLEANUP_JOB_STATUSES,
  CLEANUP_JOB_TYPES,
  DOWNLOAD_SESSION_STATUSES,
  STORAGE_CONNECTION_STATUSES,
  STORAGE_PROVIDERS,
  TRANSFER_STATUSES,
} from '@dropcode/shared';

export const storageProviderEnum = pgEnum('storage_provider', STORAGE_PROVIDERS);
export const storageConnectionStatusEnum = pgEnum(
  'storage_connection_status',
  STORAGE_CONNECTION_STATUSES,
);
export const transferStatusEnum = pgEnum('transfer_status', TRANSFER_STATUSES);
export const downloadSessionStatusEnum = pgEnum(
  'download_session_status',
  DOWNLOAD_SESSION_STATUSES,
);
export const cleanupJobStatusEnum = pgEnum('cleanup_job_status', CLEANUP_JOB_STATUSES);
export const cleanupJobTypeEnum = pgEnum('cleanup_job_type', CLEANUP_JOB_TYPES);

export const downloadModeEnum = pgEnum('download_mode', ['all', 'individual']);
export const downloadFileStatusEnum = pgEnum('download_file_status', [
  'pending',
  'downloading',
  'completed',
  'interrupted',
]);
export const transferFileStatusEnum = pgEnum('transfer_file_status', [
  'pending',
  'uploading',
  'verifying',
  'uploaded',
  'verified',
  'rejected',
  'deletion_pending',
  'deleted',
]);
export const uploadSessionStatusEnum = pgEnum('upload_session_status', [
  'created',
  'uploading',
  'completed',
  'aborted',
  'expired',
  'failed',
]);

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  googleSubjectId: text('google_subject_id').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull(),
  avatarUrl: text('avatar_url'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('sessions_user_id_idx').on(table.userId)],
);

/**
 * Per-user storage connections — Google Drive (`drive.file`) only in V1.
 * Cloudflare R2 is a single DropCode-owned bucket configured via server env vars.
 */
export const storageConnections = pgTable(
  'storage_connections',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: storageProviderEnum('provider').notNull(),
    encryptedRefreshToken: text('encrypted_refresh_token').notNull(),
    encryptionKeyVersion: smallint('encryption_key_version').notNull().default(1),
    providerAccountId: text('provider_account_id'),
    providerMetadata: jsonb('provider_metadata').$type<Record<string, unknown>>().default({}),
    status: storageConnectionStatusEnum('status').notNull().default('connected'),
    lastCheckedAt: timestamp('last_checked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('storage_connections_user_provider_idx').on(table.userId, table.provider)],
);

export const transfers = pgTable(
  'transfers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    provider: storageProviderEnum('provider').notNull(),
    driveFolderId: text('drive_folder_id'),
    encryptedAccessCode: text('encrypted_access_code'),
    encryptionKeyVersion: smallint('encryption_key_version'),
    accessCodeHash: text('access_code_hash').unique(),
    pinHash: text('pin_hash'),
    pinEnabled: boolean('pin_enabled').notNull().default(false),
    receiverLimit: smallint('receiver_limit'),
    noLimit: boolean('no_limit').notNull().default(false),
    completedReceiverCount: integer('completed_receiver_count').notNull().default(0),
    dailyCompletedCount: integer('daily_completed_count').notNull().default(0),
    dailyCountResetAt: timestamp('daily_count_reset_at', { withTimezone: true }),
    reservedSizeBytes: bigint('reserved_size_bytes', { mode: 'number' }).notNull().default(0),
    totalSizeBytes: bigint('total_size_bytes', { mode: 'number' }).notNull().default(0),
    fileCount: integer('file_count').notNull().default(0),
    status: transferStatusEnum('status').notNull().default('draft'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    lastActivityAt: timestamp('last_activity_at', { withTimezone: true }).defaultNow().notNull(),
    uploadedAt: timestamp('uploaded_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    historyDeletedAt: timestamp('history_deleted_at', { withTimezone: true }),
  },
  (table) => [
    index('transfers_user_id_created_idx').on(table.userId, table.createdAt),
    index('transfers_provider_status_idx').on(table.provider, table.status),
    index('transfers_expires_at_idx').on(table.expiresAt),
  ],
);

export const transferFiles = pgTable(
  'transfer_files',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    transferId: uuid('transfer_id')
      .notNull()
      .references(() => transfers.id, { onDelete: 'cascade' }),
    originalFilename: text('original_filename'),
    safeFilename: text('safe_filename').notNull(),
    mimeType: text('mime_type').notNull(),
    detectedMimeType: text('detected_mime_type'),
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
    checksum: text('checksum'),
    providerObjectId: text('provider_object_id'),
    providerObjectKey: text('provider_object_key'),
    status: transferFileStatusEnum('status').notNull().default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('transfer_files_transfer_id_idx').on(table.transferId)],
);

export const uploadSessions = pgTable(
  'upload_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    transferFileId: uuid('transfer_file_id')
      .notNull()
      .references(() => transferFiles.id, { onDelete: 'cascade' }),
    providerUploadId: text('provider_upload_id').notNull(),
    confirmedBytes: bigint('confirmed_bytes', { mode: 'number' }).notNull().default(0),
    chunkSize: integer('chunk_size').notNull(),
    partMetadata: jsonb('part_metadata').$type<Record<string, unknown>>().default({}),
    status: uploadSessionStatusEnum('status').notNull().default('created'),
    lastActivityAt: timestamp('last_activity_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('upload_sessions_file_id_idx').on(table.transferFileId)],
);

export const downloadSessions = pgTable(
  'download_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    transferId: uuid('transfer_id')
      .notNull()
      .references(() => transfers.id, { onDelete: 'cascade' }),
    receiverFingerprint: text('receiver_fingerprint').notNull(),
    mode: downloadModeEnum('mode').notNull().default('all'),
    status: downloadSessionStatusEnum('status').notNull().default('created'),
    reservedAt: timestamp('reserved_at', { withTimezone: true }),
    lastActivityAt: timestamp('last_activity_at', { withTimezone: true }).defaultNow().notNull(),
    /** Minimum 2h from reserved_at, extended by 15m sliding window while streaming, capped by transfer expires_at */
    reservationExpiresAt: timestamp('reservation_expires_at', { withTimezone: true }),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    bytesStreamed: bigint('bytes_streamed', { mode: 'number' }).notNull().default(0),
    resumeTokenHash: text('resume_token_hash'),
  },
  (table) => [
    index('download_sessions_transfer_status_idx').on(table.transferId, table.status),
    index('download_sessions_reservation_expires_idx').on(table.reservationExpiresAt),
  ],
);

export const downloadSessionFiles = pgTable(
  'download_session_files',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    downloadSessionId: uuid('download_session_id')
      .notNull()
      .references(() => downloadSessions.id, { onDelete: 'cascade' }),
    transferFileId: uuid('transfer_file_id')
      .notNull()
      .references(() => transferFiles.id, { onDelete: 'cascade' }),
    status: downloadFileStatusEnum('status').notNull().default('pending'),
    bytesStreamed: bigint('bytes_streamed', { mode: 'number' }).notNull().default(0),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('download_session_files_unique_idx').on(
      table.downloadSessionId,
      table.transferFileId,
    ),
  ],
);

export const cleanupJobs = pgTable(
  'cleanup_jobs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    transferId: uuid('transfer_id')
      .notNull()
      .references(() => transfers.id, { onDelete: 'cascade' }),
    transferFileId: uuid('transfer_file_id').references(() => transferFiles.id, {
      onDelete: 'set null',
    }),
    jobType: cleanupJobTypeEnum('job_type').notNull(),
    status: cleanupJobStatusEnum('status').notNull().default('pending'),
    attemptCount: integer('attempt_count').notNull().default(0),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).defaultNow().notNull(),
    lastError: text('last_error'),
    lockedAt: timestamp('locked_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (table) => [index('cleanup_jobs_status_next_idx').on(table.status, table.nextAttemptAt)],
);

export const securityEvents = pgTable(
  'security_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    transferId: uuid('transfer_id').references(() => transfers.id, { onDelete: 'set null' }),
    eventType: text('event_type').notNull(),
    ipHash: text('ip_hash'),
    userAgentHash: text('user_agent_hash'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('security_events_transfer_idx').on(table.transferId),
    index('security_events_created_idx').on(table.createdAt),
  ],
);

export const oauthStates = pgTable('oauth_states', {
  stateHash: text('state_hash').primaryKey(),
  flow: text('flow').notNull(), // 'login' | 'google_drive'
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
  codeVerifierEncrypted: text('code_verifier_encrypted').notNull(),
  redirectPath: text('redirect_path').notNull().default('/dashboard'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const rateLimitEvents = pgTable(
  'rate_limit_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bucket: text('bucket').notNull(),
    keyHash: text('key_hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('rate_limit_bucket_key_created_idx').on(table.bucket, table.keyHash, table.createdAt)],
);

export const idempotencyKeys = pgTable(
  'idempotency_keys',
  {
    key: text('key').primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    endpoint: text('endpoint').notNull(),
    responseStatus: integer('response_status'),
    responseBody: jsonb('response_body').$type<Record<string, unknown>>(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idempotency_keys_expires_idx').on(table.expiresAt)],
);
