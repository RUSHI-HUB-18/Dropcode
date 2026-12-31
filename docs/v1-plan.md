# DropCode V1 — Final Product and Engineering Plan

> **Goal:** Build and run DropCode V1 at **$0/month** on free tiers using a TypeScript monorepo (`pnpm` workspaces), Next.js, Fastify, Drizzle ORM, Neon PostgreSQL, Cloudflare R2, and Google Drive.

---

## 1. Confirmed product decisions

### Storage

- **Cloudflare R2:** One **DropCode-owned** Cloudflare account and private bucket shared by the service. No personal/user-connected R2 accounts in V1.
- **Google Drive:** Each sender connects their own Google Drive account (`drive.file` scope only).
- Sender manually selects either **Google Drive** or **Cloudflare R2**.
- DropCode never automatically switches the selected provider.
- **Free-tier protection for R2:** Cloudflare R2's free tier includes **10 GB-month** of storage. DropCode enforces a **service-wide 8.5 GB active-storage cap** (configurable via env var). If R2 is at capacity, the upload UI disables R2 temporarily and instructs the sender to use Google Drive instead.

### Transfer limits & guardrails

- Maximum total transfer size: **5 GB**
- Maximum files per transfer: **250 files** (configurable; protects Google Drive API rate limits, Neon 1 GB DB storage, and streaming ZIP overhead).
- Individual files can be any size as long as total transfer size ≤ 5 GB.
- Transfer expiry: **24 hours after upload completion** (`uploaded_at + 24h`). Only one expiry option in V1.
- Abandoned upload draft expiry: **6 hours after last activity** (`last_activity_at + 6h`), automatically cleaned up so stalled uploads do not consume the 10 GB R2 free tier.
- Upload chunk size: **16 MiB default** (adaptive down to **8 MiB** on slow/mobile networks). Both values satisfy R2's 5 MiB minimum part size and Google Drive's 256 KiB multiple requirement.
- Optional **PIN protection**:
  - Disabled by default.
  - **Numeric digits only** (4–8 digits).
  - Hashed with **Argon2id** (never stored in plaintext).
  - **No failed-attempt counter or lockout** in V1 (see security note in Section 6).

### Receiver limits & caps

The sender chooses the maximum number of receiver sessions:

- **1–5 receiver sessions**, or
- **No limit**

Additional free-tier and abuse guardrails (configurable via env vars):

- Max **2 concurrent active download streams** per transfer.
- Max **5 concurrent active Drive-proxy streams** server-wide (protects free-tier API memory/bandwidth).
- Max **10 completed downloads per day** (and/or configurable daily byte cap) for **`No limit`** transfers so a single link cannot exhaust quotas.

How counting works:

- If the sender chooses **2** receiver sessions, two receivers can successfully receive the complete transfer; after the second completes, the transfer closes (`Limit reached`) automatically.
- The transfer still expires automatically after **24 hours** from `uploaded_at`.
- **`No limit`** allows receivers until the 24-hour expiry, sender revocation, or daily abuse cap resets the next day.

### Receiver session definition

A receiver session represents one person successfully receiving the complete transfer.

A session is counted **only when**:

- The receiver completes **Download all** (uncompressed streaming ZIP using `STORE` mode), **or**
- The receiver completes downloading **every file individually** (tracked per file in `download_session_files`).

Interrupted or failed downloads do **not** consume a receiver slot.

### Delete vs. Revoke behavior

- **Revoke** (`POST /api/transfers/:transferId/revoke`): Immediately kills any active download streams, marks the transfer `Revoked`, permanently deletes provider files, and keeps the full transfer record in history.
- **Delete** (`DELETE /api/transfers/:transferId`): Immediately kills any active download streams (if still active), permanently deletes provider files, strips access code/PIN/provider references, and **keeps only lightweight history metadata (transfer name & file names, sizes, timestamps, status)** — no actual files or downloadable references remain.

---

## 2. Zero-cost ($0/month) hosting & free-tier stack

| Layer | Recommended Free Choice | Key Free-Tier Limits | Important Caveats |
| --- | --- | --- | --- |
| **Frontend (Next.js)** | **Cloudflare Pages / Workers** (preferred for bandwidth) or **Vercel Hobby** | $0, generous/unlimited static bandwidth on Cloudflare; 100 GB bandwidth on Vercel Hobby | Vercel Hobby is strictly non-commercial. |
| **Database (PostgreSQL)** | **Neon Free** (via **Drizzle ORM**) | 1 GB storage/project, 100 CU-hours/mo, **no credit card**, does **not** pause for 7 days | Supabase Free is an alternative (500 MB DB, pauses after 7 days idle). |
| **R2 Object Storage** | **Cloudflare R2 Free** | 10 GB-month storage, 1M Class A ops, 10M Class B ops, **$0 egress** | Card required to activate R2. Keep active usage ≤ **8.5 GB** via DropCode's global cap to stay $0. |
| **R2 Download Delivery** | **Cloudflare Worker proxy** (R2 binding + signed short-lived token) *or* short-lived presigned R2 GET URLs | 100k Worker req/day (Free), 10 ms CPU/req (I/O wait is excluded), **$0 egress** | Avoids routing large R2 downloads through Fastify completely. |
| **Persistent Fastify API + Drive Streaming Gateway + Cleanup Worker** | **Oracle Cloud Always Free** (Ampere A1 VM: 2 OCPUs, 12 GB RAM, 200 GB disk, **10 TB/mo outbound**) | Truly always-on, huge egress allowance | Card required for signup; free ARM capacity can be scarce in some regions. |
| **Fallback API Host** (if Oracle unavailable) | **Koyeb Free** or **Render Free** | 512 MB RAM, 0.1 CPU; sleeps when idle | **Warning:** Render Free only includes **5 GB/month outbound** (April 2026 limit) and spins down after 15 min idle. Only practical for API metadata + R2 flows that bypass Fastify — *not* heavy 5 GB Google Drive streaming. |
| **Cache / Locks / Rate Limits** | **PostgreSQL (Neon)** — **no Redis in V1** | Included in Neon Free | Use atomic transactions, `FOR UPDATE SKIP LOCKED`, and DB tables for rate limits & cleanup locks. |
| **ORM & Migrations** | **Drizzle ORM** + `drizzle-kit` | Open source ($0) | Zero extra runtime engine; end-to-end TypeScript safety. |
| **Auth & Storage OAuth** | **Google Cloud OAuth 2.0** (`openid`, `email`, `profile`, separate `drive.file`) | $0 | App stays in Testing mode until verified for public `drive.file` consent screen. |

> **Cost-control rule:** DropCode enforces R2's 8.5 GB cap, file-count cap (250), concurrent-stream caps, and `No limit` daily caps in code, plus a native **Cloudflare R2 lifecycle rule** that aborts incomplete multipart uploads after 24 hours.

---

## 3. User experience

### Landing page

Main actions:

- Upload files
- Enter access code

Core message:

> Share files securely with a private access code.

Include:

- Google sign-in button
- Product explanation
- Storage provider overview (with live R2 availability indicator if near the 8.5 GB cap)
- Simple upload and receive cards
- Responsive mobile layout

A sender must authenticate with Google before creating a transfer.

### Authentication

Google login and Google Drive connection are **separate**:

- **Google login:** Authenticates the DropCode user (`openid`, `email`, `profile`).
- **Google Drive connection:** Separate settings flow requesting only the `drive.file` scope. Users can sign in without Drive, connect later, reconnect if revoked, or disconnect at any time. DropCode must never request unrestricted Drive access.

### Sender dashboard

Display:

- Total transfers
- Active transfers
- Expired transfers
- Total files shared
- Current storage usage (and global R2 free-tier status)
- Connected Google Drive status

### Transfer history

Each transfer displays:

- Transfer name / file names (retained even after `Delete`, with actual files permanently removed)
- Access code (hidden/removed once deleted or revoked)
- Storage provider
- File count
- Total size
- Created time, upload completion time (`uploaded_at`), expiry time
- Receiver limit & completed count
- Status
- PIN enabled/disabled
- Actions: View details, Copy code (when active), Revoke, Delete from history (keeps filename metadata only)

Transfer statuses:

```text
Draft
Uploading
Verifying
Active
Limit reached
Expired
Revoked
Deletion pending
Deleted
Deletion failed
History only
```

### Upload flow

1. Sender signs in with Google.
2. Sender selects a storage provider (R2 is disabled if the 8.5 GB global free-tier cap is reached).
3. Sender adds files via drag-and-drop or file selection.
4. Frontend validates total size ≤ 5 GB, file count ≤ 250, readability, and metadata.
5. Sender optionally enables a **numeric PIN** (4–8 digits).
6. Sender selects receiver access: `1`, `2`, `3`, `4`, `5`, or `No limit`.
7. Backend atomically creates the transfer & upload sessions (reserving declared bytes against the 5 GB transfer limit and global R2 cap).
8. Browser uploads chunks (16 MiB default / 8 MiB fallback) **directly** to Google Drive or Cloudflare R2 — never through a normal Fastify/Next.js request body.
9. Backend verifies provider metadata **and** performs post-upload **magic-byte validation** via a Range `GET` (first 4 KB) from the provider.
10. Transfer becomes `Active`, `uploaded_at` is set, and `expires_at = uploaded_at + 24 hours`.
11. DropCode generates the ≥ 80-bit access code (stored HMAC-hashed + encrypted with key version).
12. Sender sees the share success page.

---

## 4. Storage provider behavior

Both providers implement the same application-level interface:

```ts
interface StorageProvider {
  testConnection(): Promise<ConnectionStatus>;

  createUploadSession(
    input: CreateUploadSessionInput
  ): Promise<UploadSession>;

  getUploadPartUrl(
    input: GetUploadPartUrlInput
  ): Promise<PresignedPartUrl>;

  completeUpload(
    input: CompleteUploadInput
  ): Promise<StoredObject>;

  getObjectMetadata(
    input: GetObjectMetadataInput
  ): Promise<ObjectMetadata>;

  readObjectHeader(
    input: ReadObjectHeaderInput // Range: bytes=0-4095 for magic-byte validation
  ): Promise<Uint8Array>;

  createDownloadStream(
    input: CreateDownloadStreamInput
  ): Promise<ReadableStream>;

  deleteObject(
    input: DeleteObjectInput // Permanent delete
  ): Promise<void>;

  abortUpload(
    input: AbortUploadInput
  ): Promise<void>;
}
```

### Google Drive

- OAuth 2.0 with `drive.file` scope only.
- Resumable uploads initiated server-side (passing the browser's `Origin` header so direct browser CORS uploads work without exposing OAuth tokens).
- Encrypted refresh tokens (with `encryption_key_version`), refresh handling, revocation detection, and quota checks.
- Folder structure inside sender's Drive:

```text
DropCode Transfers/
  └── {transferId}/
        ├── file-a
        ├── file-b
        └── file-c
```

- **Permanent deletion:** Cleanup calls `drive.files.delete` (bypasses Google Drive Trash permanently). The Drive connection screen must clearly inform senders that expired/revoked/deleted DropCode files are permanently deleted and cannot be recovered from Trash.
- Multiple receivers access files through the Fastify gateway; **no public Drive links or sharing permissions** are ever created.
- If the refresh token is revoked, downloads fail safely and the sender is prompted to reconnect Drive.

### Cloudflare R2 (DropCode-owned single account)

- AWS S3-compatible SDK (`@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`).
- Single private bucket; credentials live **only** server-side (never exposed to browser, never stored per user).
- Multipart uploads with **16 MiB default / 8 MiB mobile fallback** parts, presigned part URLs, failed-part retry, and resume.
- Bucket CORS rule must allow `PUT` from the frontend origin and expose the `ETag` response header.
- Native bucket lifecycle rule auto-aborts incomplete multipart uploads after 24 hours.
- Internal object keys (never raw filenames):

```text
users/{userId}/transfers/{transferId}/{fileId}
```

---

## 5. Upload & verification architecture

```mermaid
sequenceDiagram
    participant Browser
    participant API
    participant Provider
    participant Database

    Browser->>API: Create transfer (file list + declared sizes)
    API->>Database: Atomically reserve bytes (<= 5 GB, <= 250 files, R2 <= 8.5 GB)
    API->>Provider: Create resumable/multipart session (Origin for Drive)
    Provider-->>API: Session URI / upload ID
    API-->>Browser: Temporary upload session/part URLs

    loop File chunks (16 MiB default / 8 MiB fallback)
        Browser->>Provider: Upload chunk/part directly
        Provider-->>Browser: Offset or ETag
        Browser->>API: Persist confirmed upload progress
    end

    Browser->>API: Complete upload
    API->>Provider: Complete upload + fetch metadata
    API->>Provider: Range GET bytes=0-4095 (magic-byte check)
    API->>API: Validate actual size, magic bytes & MIME consistency
    API->>Database: Mark file verified & transfer Active (uploaded_at, expires_at)
    API-->>Browser: Transfer Active + access code
```

Requirements:

- Track confirmed provider offsets or part ETags.
- Retry failed chunks/parts and resume after refresh or network drop.
- Enforce 5 GB limit atomically at session creation **and** re-verify actual provider size on completion (abort & delete if exceeded).
- Run **magic-byte signature validation** against the first 4 KB retrieved from the provider via Range `GET` (flag/reject mismatches for known binary types, sanitize dangerous HTML/SVG types served as attachments only, never execute).
- Never trust browser completion claims.
- Abort abandoned multipart uploads and clean up abandoned Drive sessions after **6 hours** of inactivity.

---

## 6. Sharing system

### Access code

- Cryptographically secure code with **≥ 80 bits of randomness** (minimum required security target).
- Using a 32-character unambiguous Crockford Base32 alphabet (5 bits/char), **16 random characters = 80 bits**:

```text
DC-7K4M-92QX-4B8P-N3TW
```

- Case-insensitive on input (strip hyphens/whitespace, normalize uppercase).
- Rate-limited lookup endpoint.
- Stored as:
  - **Keyed hash (HMAC-SHA256)** for lookup (`access_code_hash`).
  - **Encrypted** (`encrypted_access_code` + `encryption_key_version`) so the authenticated sender can view it in history while active.
- Never logged; never shown to unauthenticated users.

### Optional PIN

- Disabled by default.
- **Numeric digits only** (4–8 digits).
- Hashed with **Argon2id**; never stored in plaintext.
- **No failed-attempt counter or lockout** in V1 (per product decision).
- *Security note:* Without failed-attempt lockout, a 4-digit numeric PIN alone has only 10,000 combinations. Brute-force protection therefore relies on the **80-bit access code** being required first, plus global/endpoint lookup rate limiting.

### Receiver lookup flow

1. Receiver enters access code.
2. Backend normalizes input and looks up `access_code_hash`.
3. Backend validates transfer exists, is `Active`, has not expired, and has not reached receiver or daily limits.
4. If PIN is enabled, receiver enters the numeric PIN.
5. Backend creates a short-lived receiver session.
6. Receiver sees the sanitized file list.
7. Receiver downloads via **Download all** or individual file links.

---

## 7. Receiver session & download routing

### Hybrid zero-cost download path

To stay $0/month and avoid routing large downloads through Fastify whenever possible:

- **Cloudflare R2 transfers (zero Fastify egress):**
  - **Primary:** Serve individual R2 files through a **Cloudflare Worker download proxy** (`dl.<domain>`) bound directly to the private R2 bucket. Fastify issues a short-lived HMAC-signed download token (containing `sessionId`, `fileId`, `exp`). The Worker validates the token, checks revocation/expiry against the API/state endpoint, supports HTTP Range requests, streams directly from R2 at **$0 egress**, and reports completion back via `waitUntil`.
  - **Optional fallback for individual R2 files:** Short-lived S3 presigned `GET` URLs if Worker proxy limits are ever approached (note: presigned URLs expose the R2 endpoint temporarily and rely on client confirmation + short expiry).
  - **`Download all` ZIP for R2:** Stream uncompressed ZIP (`STORE` mode) via the streaming gateway/Worker without buffering in RAM.
- **Google Drive transfers:**
  - Must stream through the **persistent Fastify gateway** (Drive requires the sender's OAuth token; no anonymous signed URL without making files public).
  - Protected by **max 2 concurrent streams/transfer**, **max 5 concurrent Drive streams server-wide**, and **daily cap for `No limit` transfers**.

### Session states & slot reservation

```text
Created -> Authorized -> Downloading -> Completed
                              |
                              +-> Interrupted -> (resume) -> Downloading
                              +-> Released (inactivity timeout or cancelled)
                              +-> Killed (transfer revoked)
                              +-> Expired
```

Key rules:

- **Atomic reservation:** Inside a PostgreSQL transaction with `SELECT ... FOR UPDATE` on `transfers`, verify `completed_receiver_count + active_reserved_count < receiver_limit` (unless `no_limit = true`).
- Because slots are reserved atomically, reaching `Limit reached` mathematically occurs only when the final allowed session finishes — preventing over-allocation.
- **Minimum 2-hour active window (+ 15 min sliding extension):** Once a receiver reserves/starts a download, their slot stays active for **at least 2 hours** (`reserved_at + 2 hours`) so slow 5 GB downloads and resumes have plenty of time. While bytes are actively streaming beyond 2 hours, it extends via a 15-minute sliding window (`GREATEST(reserved_at + 2 hours, last_activity_at + 15 min)`), always capped by the transfer's 24-hour expiry or revocation.
- **Immediate kill on Revoke:** Revoking a transfer immediately aborts active streams via `AbortController` and blocks any further token/Range requests.
- **Per-file tracking:** `download_session_files` tracks each individual file finished in a session. A session becomes `Completed` once **every** file in the transfer has finished (or the full `Download all` ZIP stream finishes).
- **Signed resume token** allows reconnecting an interrupted download within the reservation window.
- **`Download all` ZIP:** Uncompressed `STORE` mode (low CPU for 5 GB transfers; HTTP Range requests do not apply to dynamically streamed ZIPs).
- Backend records only **server-side stream completion**, never claiming the browser finished writing to disk.

---

## 8. Automatic cleanup

A background cleanup loop runs inside the persistent Fastify service (single-process V1, or separate worker if scaled) using PostgreSQL `FOR UPDATE SKIP LOCKED` — no Redis needed.

Cleanup triggers:

- Transfer expires (`expires_at <= now()`, i.e. 24h after `uploaded_at`).
- Receiver limit is reached (`Limit reached`).
- Sender clicks **Revoke** or **Delete**.
- Upload draft is abandoned (`last_activity_at + 6h <= now()`).
- Multipart upload is incomplete (backed up by R2 lifecycle rule after 24h).

Cleanup steps:

1. Create `cleanup_jobs` row(s).
2. Lock job with `FOR UPDATE SKIP LOCKED`.
3. Permanently delete provider object (`drive.files.delete` for Drive; `DeleteObjectCommand` / `AbortMultipartUploadCommand` for R2).
4. Confirm provider deletion.
5. Retry failures with exponential backoff (up to dead letter).
6. Write audit event to `security_events`.
7. Mark object deleted **only** after provider confirmation.
8. For sender **Delete**, transition transfer to `History only` (clearing secrets/provider keys while keeping transfer name & `transfer_files.safe_filename` / `size_bytes` for history display).

Cleanup states:

```text
Pending | Processing | Succeeded | Retrying | Failed | Dead letter
```

---

## 9. Database schema (Drizzle ORM + Neon PostgreSQL)

Tables:

### `users`
- `id` (uuid PK)
- `google_subject_id` (unique text)
- `email`
- `display_name`
- `avatar_url`
- `created_at`, `updated_at`

### `storage_connections` *(Google Drive only in V1)*
- `id` (uuid PK)
- `user_id` (FK -> `users.id`)
- `provider` (`'google_drive'`)
- `encrypted_refresh_token`
- `encryption_key_version` (smallint)
- `provider_account_id`
- `provider_metadata` (jsonb)
- `status` (`connected` | `revoked` | `error`)
- `last_checked_at`, `created_at`, `updated_at`

*(Removed `encrypted_r2_credentials` — R2 is DropCode-owned only in V1.)*

### `transfers`
- `id` (uuid PK)
- `user_id` (FK -> `users.id`)
- `name` (text — retained for history)
- `provider` (`'google_drive'` | `'r2'`)
- `encrypted_access_code` (nullable after revoke/delete)
- `encryption_key_version` (smallint, nullable)
- `access_code_hash` (unique nullable text — HMAC-SHA256)
- `pin_hash` (nullable text — Argon2id)
- `pin_enabled` (boolean)
- `receiver_limit` (smallint, nullable when `no_limit`)
- `no_limit` (boolean)
- `completed_receiver_count` (integer, default 0)
- `daily_completed_count` (integer, default 0)
- `daily_count_reset_at` (timestamptz)
- `reserved_size_bytes` (bigint — reserved atomically during upload)
- `total_size_bytes` (bigint — verified actual size)
- `file_count` (integer, ≤ 250)
- `status` (enum — see Section 3)
- `created_at`
- `uploaded_at` (timestamptz — when upload & verification finished; starts 24h expiry)
- `expires_at` (`uploaded_at + 24h`, or `last_activity_at + 6h` while draft)
- `closed_at` (timestamptz — when `Limit reached` or `Expired`)
- `revoked_at` (timestamptz)
- `history_deleted_at` (timestamptz — when user removed files/code and moved to `History only`)

### `transfer_files`
- `id` (uuid PK)
- `transfer_id` (FK -> `transfers.id`)
- `original_filename` (cleared/sanitized when moved to `History only`)
- `safe_filename` (retained in history)
- `mime_type`
- `detected_mime_type` (from post-upload magic-byte check)
- `size_bytes` (bigint)
- `checksum` (nullable)
- `provider_object_id` (nullable after delete)
- `provider_object_key` (nullable after delete)
- `status`
- `created_at`

### `upload_sessions`
- `id` (uuid PK)
- `transfer_file_id` (FK -> `transfer_files.id`)
- `provider_upload_id`
- `confirmed_bytes` (bigint)
- `chunk_size` (integer — 16 MiB default / 8 MiB fallback)
- `part_metadata` (jsonb — ETags / offsets)
- `status`
- `last_activity_at`

### `download_sessions`
- `id` (uuid PK)
- `transfer_id` (FK -> `transfers.id`)
- `receiver_fingerprint` (hashed)
- `mode` (`'all'` | `'individual'`)
- `status` (`Created` | `Authorized` | `Downloading` | `Completed` | `Interrupted` | `Released` | `Killed` | `Expired`)
- `reserved_at`
- `last_activity_at` (updated while streaming)
- `reservation_expires_at` (`GREATEST(reserved_at + 2 hours, last_activity_at + 15 min)`, capped by transfer expiry)
- `started_at`, `completed_at`
- `bytes_streamed` (bigint)
- `resume_token_hash`

### `download_session_files` *(new — tracks individual file completion)*
- `id` (uuid PK)
- `download_session_id` (FK -> `download_sessions.id`)
- `transfer_file_id` (FK -> `transfer_files.id`)
- `status` (`Pending` | `Downloading` | `Completed` | `Interrupted`)
- `bytes_streamed` (bigint)
- `completed_at`
- Unique constraint on `(download_session_id, transfer_file_id)`

### `cleanup_jobs`
- `id` (uuid PK)
- `transfer_id` (FK -> `transfers.id`)
- `transfer_file_id` (nullable FK -> `transfer_files.id`)
- `job_type` (`delete_object` | `abort_upload` | `delete_drive_folder`)
- `status`
- `attempt_count`
- `next_attempt_at`
- `last_error`
- `locked_at`, `completed_at`

### `security_events`
- `id` (uuid PK)
- `user_id` (nullable)
- `transfer_id` (nullable)
- `event_type`
- `ip_hash`
- `user_agent_hash`
- `metadata` (jsonb — never secrets/codes/PINs)
- `created_at`

### Supporting tables
- `oauth_states`
- `rate_limit_events` (replaces Redis for V1)
- `idempotency_keys`
- `sessions` (server-side auth sessions for Google Sign-In)

All reservation, R2-cap, byte-cap, and receiver-limit checks use atomic PostgreSQL transactions and row-level locks.

---

## 10. API structure

### Authentication
```text
GET    /auth/google/start
GET    /auth/google/callback
POST   /auth/logout
GET    /api/me
```

### Storage connections
```text
GET    /api/storage                        # Drive status + global R2 availability/quota
POST   /api/storage/google/connect         # Separate drive.file OAuth flow
GET    /api/storage/google/callback
DELETE /api/storage/google
POST   /api/storage/google/test
```

*(Removed per-user `POST /api/storage/r2/connect` and `DELETE /api/storage/r2`.)*

### Transfers
```text
GET    /api/transfers
POST   /api/transfers
GET    /api/transfers/:transferId
GET    /api/transfers/:transferId/code
POST   /api/transfers/:transferId/revoke   # Immediately kill streams, delete files, keep record
DELETE /api/transfers/:transferId          # Immediately kill streams, delete files, keep filename-only history
```

### Uploads
```text
POST   /api/transfers/:transferId/files
POST   /api/files/:fileId/upload-session
POST   /api/files/:fileId/progress
POST   /api/files/:fileId/complete         # Verifies metadata + 4 KB magic-byte check
POST   /api/files/:fileId/retry
GET    /api/files/:fileId/status
```

### Receiver access
```text
POST   /api/receive/lookup
POST   /api/receive/:transferId/pin
POST   /api/receive/:transferId/session
GET    /api/receive/:transferId/files
```

### Downloads
```text
POST   /api/download-sessions/:sessionId/reserve
POST   /api/download-sessions/:sessionId/files/:fileId/token   # Issues signed Worker/stream token
GET    /api/download-sessions/:sessionId/files/:fileId         # Drive stream gateway (or fallback)
GET    /api/download-sessions/:sessionId/all                   # Streaming STORE ZIP
GET    /api/download-sessions/:sessionId/resume
POST   /api/download-sessions/:sessionId/release
POST   /internal/downloads/complete                            # Signed callback from R2 Worker
```

---

## 11. Monorepo & frontend requirements

### Monorepo structure (`pnpm` workspaces)

```text
dropcode/
├── apps/
│   ├── web/              # Next.js + TypeScript + Tailwind CSS
│   ├── api/              # Fastify + TypeScript + streaming gateway + cleanup worker
│   └── r2-proxy/         # Cloudflare Worker (R2 binding + signed download tokens)
├── packages/
│   ├── db/               # Drizzle ORM schema, client & migrations
│   └── shared/           # Shared types, Zod schemas, constants, access-code utils
├── design/               # Inspected Stitch HTML+CSS reference templates (6 screens)
├── docs/
│   └── v1-plan.md
├── pnpm-workspace.yaml
└── package.json
```

### Inspected Stitch design files (`design/`)

All 6 reference screens are in the repo:

- `design/1._landing_page.html`
- `design/2._user_dashboard.html`
- `design/3._upload_page.html`
- `design/4._share_success.html`
- `design/5._receiver_page.html`
- `design/6._settings_page.html`

**Design tokens to preserve:**

- **Fonts:** `Red Hat Text` (headings), `Instrument Sans` (UI/body), `Source Code Pro` (access codes / technical values) + Material Symbols icons
- **Colors:** Light primary `#3525CD` / `#4F46E5`, tint `#EEF0FF`, secondary `#0051D5`, tertiary `#5C00CA`, success `#15803D`, warning `#B45309`, dark mode class support

**Required adaptations when porting to Next.js (mockup vs. V1 plan):**

- **Transfer limit copy:** Change `10 GB` → **`5 GB`** (plus **250 files** cap).
- **Access code UI:** Expand 7-char `DRP-8492` displays/inputs → **16-char Crockford Base32** (`DC-7K4M-92QX-4B8P-N3TW`, ≥ 80 bits).
- **Expiry options:** Remove `7 days` / `30 days` / `Never expire` selectors; V1 is **24 hours after upload completion**.
- **R2 settings & copy:** Remove user-owned R2 `Reconnect` / `Disconnect` / *"rotate R2 keys"* / *"public links enabled"* copy — R2 is a single **DropCode-owned private bucket** (show live availability/quota status only).
- **Auth & security toggles:** Replace *Email verification* toggle on Upload with **optional numeric PIN (4–8 digits)**; remove V2-only *2FA* and *Email notifications* toggles from Settings.
- **Receiver limit UI:** Replace binary *Multiple downloads* toggle with **`1–5` / `No limit`** selector, and display `completed / limit` in Dashboard & Receiver views.
- **Drive permanent-delete warning:** Add notice in Drive connection/disconnect modal that files are permanently deleted (bypassing Trash).
- **New states/screens to add:** Numeric PIN entry step, `Revoked` & `Limit reached` receiver states, R2 `8.5 GB full` disabled provider state, and `History only` (filename-only deleted) transfer row state.

### Frontend requirements

- Next.js, TypeScript, Tailwind CSS
- Responsive mobile layout, accessible controls, toasts, loading/empty/error/retry states

Required screens (17):

1. Landing page
2. Google authentication
3. Sender dashboard
4. Transfer history (including `History only` filename records)
5. Storage settings (Google Drive connect/reconnect/disconnect + R2 availability)
6. Upload page
7. Upload progress and retry
8. Provider selection (disables R2 if global 8.5 GB cap reached)
9. Share success page
10. Receiver code entry
11. Optional numeric PIN entry
12. Receiver file list
13. Download progress
14. Transfer status
15. Expired transfer page
16. Revoked transfer page
17. Receiver-limit-reached page

Clearly show: selected provider, total size, 5 GB limit, 250 file limit, receiver limit & completed count, expiry time, PIN status, and transfer status.

---

## 12. Security requirements

- HTTPS everywhere in production
- **Cookie / origin topology ($0, no custom domain):** V1 runs on **free provider subdomains** (`*.pages.dev` for Next.js, `*.workers.dev` for R2 download proxy, and the API host URL). Route `/api/*` and `/auth/*` through a **same-origin proxy** on the frontend/Worker so `HttpOnly`, `Secure`, `SameSite=Lax` session cookies and CSRF checks (`Origin`/`Referer` + CSRF header) work without buying a domain. *(If a custom parent domain is added later, switch seamlessly to `app.<domain>`, `api.<domain>`, `dl.<domain>`.)*
- Server-side authorization on every sender route
- DB-backed rate limiting on access-code lookup, login callbacks, and download session creation (no failed-attempt lockout on numeric PIN per Section 6)
- Argon2id PIN hashing
- HMAC-SHA256 access-code hashing + encrypted-with-key-version storage for active sender history
- Encrypted Google refresh tokens with `encryption_key_version`
- Single private R2 bucket; no credentials in browser; no public Drive links; no secrets in logs
- **Post-upload magic-byte validation** (4 KB Range `GET` from provider)
- Filename sanitization, path traversal prevention, `Content-Disposition: attachment`, never execute uploaded files
- Security headers (CSP, HSTS, `X-Content-Type-Options: nosniff`)
- Audit events in `security_events` for sensitive actions
- V1 does **not** include malware scanning.

---

## 13. Deployment architecture ($0 free subdomains)

```text
Browser
  ├── https://<app>.pages.dev           ──► Cloudflare Pages / Next.js frontend
  │     ├── /api/* & /auth/*            ──► Same-origin proxy to Persistent Fastify API
  │     │                                      (keeps HttpOnly SameSite=Lax cookies working)
  │     │                                   Oracle Cloud Always Free VM:
  │     │                                     ├── Neon PostgreSQL (Drizzle ORM)
  │     │                                     ├── Google Drive API (OAuth + Drive streaming)
  │     │                                     ├── Cloudflare R2 S3 API (presign, verify, delete)
  │     │                                     └── In-process cleanup worker (SKIP LOCKED)
  └── https://<r2-proxy>.workers.dev    ──► Cloudflare Worker (R2 binding, $0 egress downloads)
```

---

## 14. Implementation order

- **Phase 1 — Discovery & specs:** Design templates inspected (`design/`); finalize `env` templates, Drizzle schema, API Zod contracts, and R2/Drive CORS checklists.
- **Phase 2 — Monorepo foundation:** Set up `pnpm` workspaces (`apps/web`, `apps/api`, `apps/r2-proxy`, `packages/db`, `packages/shared`), Neon + Drizzle migrations, Google Sign-In, secure sessions, audit logging, DB rate limiting.
- **Phase 3 — Providers:** Google Drive `drive.file` connection + folder creation + resumable uploads (`Origin` header) + permanent delete; DropCode-owned R2 multipart uploads (16/8 MiB) + global 8.5 GB cap + lifecycle rule + contract tests.
- **Phase 4 — Transfers & uploads:** Transfer creation with atomic byte/file reservation, progress persistence, retry/resume, post-upload 4 KB magic-byte check, 16-char (80-bit) access code generation/encryption, optional numeric Argon2id PIN, 24h `uploaded_at` expiry & 6h abandoned-draft deletion.
- **Phase 5 — Receiver & zero-egress downloads:** Lookup, numeric PIN check, atomic reservations + **minimum 2-hour active window** (plus 15-min sliding stream extension), `download_session_files`, Cloudflare Worker R2 proxy, Fastify Drive streaming gateway (concurrent & daily caps), uncompressed `STORE` ZIP `Download all`, interrupted recovery, immediate kill on Revoke.
- **Phase 6 — Cleanup:** Revocation, expiry cleanup, `Limit reached` cleanup, 6h abandoned-draft cleanup, retryable `cleanup_jobs` with backoff, `History only` transformation on `DELETE`.
- **Phase 7 — UI integration:** Port the 6 `design/*.html` Stitch templates (with V1 copy/feature adaptations above) into Next.js across all 17 screens/states.
- **Phase 8 — Verification:** Unit tests, provider contract tests, real Drive & R2 tests, 5 GB & interrupted upload tests, concurrent receiver & cap tests, magic-byte tests, revoke-kills-stream test, cleanup retry tests, production free-tier deployment check.

---

## 15. V1 acceptance criteria

V1 is complete when all of the following pass:

- Runs completely at **$0/month** within documented free-tier limits.
- Sender signs in with Google, separately connects Google Drive (`drive.file`), and manually chooses Google Drive or DropCode-owned R2 (no personal R2).
- Both providers support real direct resumable/multipart uploads (16 MiB / 8 MiB fallback) with resume & retry.
- Enforces ≤ 5 GB total, ≤ 250 files, and global R2 ≤ 8.5 GB cap atomically.
- Post-upload metadata + 4 KB magic-byte validation runs before a transfer becomes `Active`.
- Access codes have ≥ 80 bits (16 Base32 chars), HMAC-hashed for lookup and encrypted (with key version) for active history.
- Optional numeric-only Argon2id PIN works without failed-attempt lockout.
- Receivers need no account; atomic limits (1–5) and `No limit` (with daily & concurrent caps) work accurately.
- Individual file completion (`download_session_files`) and `Download all` (`STORE` ZIP) count a slot only after full completion; **minimum 2-hour active reservation window** (+ 15-min sliding extension while streaming) protects slow 5 GB downloads.
- Abandoned drafts are deleted automatically after 6 hours of inactivity.
- R2 downloads bypass Fastify via Cloudflare Worker ($0 egress); Drive downloads stream via persistent Fastify with zero full-file RAM buffering.
- Revoke immediately kills active streams and permanently deletes provider files; `DELETE` permanently deletes files and retains filename-only history (`History only`).
- Drive files are permanently deleted (bypassing Trash); R2 incomplete uploads are cleaned by both worker and lifecycle rule.
- Failed cleanup jobs retry safely and audit events log all sensitive actions without secrets.
- Real Drive + R2 integration tests pass and documentation is up to date.

---

## 16. Account setup order (created as we build)

No accounts are required upfront — we will create each free account right when its phase begins:

1. **Neon Postgres Free** (no credit card) — needed in **Phase 2** for Drizzle migrations & sessions.
2. **Google Cloud Console OAuth 2.0** ($0) — needed in **Phase 2** (Sign-In) and **Phase 3** (`drive.file`).
3. **Cloudflare Free (R2 + Workers + Pages)** (card required to enable R2; stay ≤ 8.5 GB to remain $0) — needed in **Phase 3** (R2 uploads) & **Phase 5** (Worker proxy).
4. **Oracle Cloud Always Free** (card required for signup; fallback: Koyeb/Render Free with noted limits) — needed in **Phase 8** (production deployment).

> **Plan status:** Finalized and ready to build. No remaining open decisions.
