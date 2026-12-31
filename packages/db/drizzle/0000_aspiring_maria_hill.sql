CREATE TYPE "public"."cleanup_job_status" AS ENUM('pending', 'processing', 'succeeded', 'retrying', 'failed', 'dead_letter');--> statement-breakpoint
CREATE TYPE "public"."cleanup_job_type" AS ENUM('delete_object', 'abort_upload', 'delete_drive_folder');--> statement-breakpoint
CREATE TYPE "public"."download_file_status" AS ENUM('pending', 'downloading', 'completed', 'interrupted');--> statement-breakpoint
CREATE TYPE "public"."download_mode" AS ENUM('all', 'individual');--> statement-breakpoint
CREATE TYPE "public"."download_session_status" AS ENUM('created', 'authorized', 'downloading', 'completed', 'interrupted', 'released', 'killed', 'expired');--> statement-breakpoint
CREATE TYPE "public"."storage_connection_status" AS ENUM('connected', 'revoked', 'error');--> statement-breakpoint
CREATE TYPE "public"."storage_provider" AS ENUM('google_drive', 'r2');--> statement-breakpoint
CREATE TYPE "public"."transfer_file_status" AS ENUM('pending', 'uploading', 'verifying', 'uploaded', 'verified', 'rejected', 'deletion_pending', 'deleted');--> statement-breakpoint
CREATE TYPE "public"."transfer_status" AS ENUM('draft', 'uploading', 'verifying', 'active', 'limit_reached', 'expired', 'revoked', 'deletion_pending', 'deleted', 'deletion_failed', 'history_only');--> statement-breakpoint
CREATE TYPE "public"."upload_session_status" AS ENUM('created', 'uploading', 'completed', 'aborted', 'expired', 'failed');--> statement-breakpoint
CREATE TABLE "cleanup_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transfer_id" uuid NOT NULL,
	"transfer_file_id" uuid,
	"job_type" "cleanup_job_type" NOT NULL,
	"status" "cleanup_job_status" DEFAULT 'pending' NOT NULL,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_error" text,
	"locked_at" timestamp with time zone,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "download_session_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"download_session_id" uuid NOT NULL,
	"transfer_file_id" uuid NOT NULL,
	"status" "download_file_status" DEFAULT 'pending' NOT NULL,
	"bytes_streamed" bigint DEFAULT 0 NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "download_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transfer_id" uuid NOT NULL,
	"receiver_fingerprint" text NOT NULL,
	"mode" "download_mode" DEFAULT 'all' NOT NULL,
	"status" "download_session_status" DEFAULT 'created' NOT NULL,
	"reserved_at" timestamp with time zone,
	"last_activity_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reservation_expires_at" timestamp with time zone,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"bytes_streamed" bigint DEFAULT 0 NOT NULL,
	"resume_token_hash" text
);
--> statement-breakpoint
CREATE TABLE "idempotency_keys" (
	"key" text PRIMARY KEY NOT NULL,
	"user_id" uuid,
	"endpoint" text NOT NULL,
	"response_status" integer,
	"response_body" jsonb,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "oauth_states" (
	"state_hash" text PRIMARY KEY NOT NULL,
	"flow" text NOT NULL,
	"user_id" uuid,
	"code_verifier_encrypted" text NOT NULL,
	"redirect_path" text DEFAULT '/dashboard' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rate_limit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bucket" text NOT NULL,
	"key_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "security_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"transfer_id" uuid,
	"event_type" text NOT NULL,
	"ip_hash" text,
	"user_agent_hash" text,
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "storage_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"provider" "storage_provider" NOT NULL,
	"encrypted_refresh_token" text NOT NULL,
	"encryption_key_version" smallint DEFAULT 1 NOT NULL,
	"provider_account_id" text,
	"provider_metadata" jsonb DEFAULT '{}'::jsonb,
	"status" "storage_connection_status" DEFAULT 'connected' NOT NULL,
	"last_checked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transfer_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transfer_id" uuid NOT NULL,
	"original_filename" text,
	"safe_filename" text NOT NULL,
	"mime_type" text NOT NULL,
	"detected_mime_type" text,
	"size_bytes" bigint NOT NULL,
	"checksum" text,
	"provider_object_id" text,
	"provider_object_key" text,
	"status" "transfer_file_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transfers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"provider" "storage_provider" NOT NULL,
	"drive_folder_id" text,
	"encrypted_access_code" text,
	"encryption_key_version" smallint,
	"access_code_hash" text,
	"pin_hash" text,
	"pin_enabled" boolean DEFAULT false NOT NULL,
	"receiver_limit" smallint,
	"no_limit" boolean DEFAULT false NOT NULL,
	"completed_receiver_count" integer DEFAULT 0 NOT NULL,
	"daily_completed_count" integer DEFAULT 0 NOT NULL,
	"daily_count_reset_at" timestamp with time zone,
	"reserved_size_bytes" bigint DEFAULT 0 NOT NULL,
	"total_size_bytes" bigint DEFAULT 0 NOT NULL,
	"file_count" integer DEFAULT 0 NOT NULL,
	"status" "transfer_status" DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_activity_at" timestamp with time zone DEFAULT now() NOT NULL,
	"uploaded_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"closed_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"history_deleted_at" timestamp with time zone,
	CONSTRAINT "transfers_access_code_hash_unique" UNIQUE("access_code_hash")
);
--> statement-breakpoint
CREATE TABLE "upload_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transfer_file_id" uuid NOT NULL,
	"provider_upload_id" text NOT NULL,
	"confirmed_bytes" bigint DEFAULT 0 NOT NULL,
	"chunk_size" integer NOT NULL,
	"part_metadata" jsonb DEFAULT '{}'::jsonb,
	"status" "upload_session_status" DEFAULT 'created' NOT NULL,
	"last_activity_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"google_subject_id" text NOT NULL,
	"email" text NOT NULL,
	"display_name" text NOT NULL,
	"avatar_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_google_subject_id_unique" UNIQUE("google_subject_id")
);
--> statement-breakpoint
ALTER TABLE "cleanup_jobs" ADD CONSTRAINT "cleanup_jobs_transfer_id_transfers_id_fk" FOREIGN KEY ("transfer_id") REFERENCES "public"."transfers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cleanup_jobs" ADD CONSTRAINT "cleanup_jobs_transfer_file_id_transfer_files_id_fk" FOREIGN KEY ("transfer_file_id") REFERENCES "public"."transfer_files"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "download_session_files" ADD CONSTRAINT "download_session_files_download_session_id_download_sessions_id_fk" FOREIGN KEY ("download_session_id") REFERENCES "public"."download_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "download_session_files" ADD CONSTRAINT "download_session_files_transfer_file_id_transfer_files_id_fk" FOREIGN KEY ("transfer_file_id") REFERENCES "public"."transfer_files"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "download_sessions" ADD CONSTRAINT "download_sessions_transfer_id_transfers_id_fk" FOREIGN KEY ("transfer_id") REFERENCES "public"."transfers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_keys_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_states" ADD CONSTRAINT "oauth_states_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "security_events" ADD CONSTRAINT "security_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "security_events" ADD CONSTRAINT "security_events_transfer_id_transfers_id_fk" FOREIGN KEY ("transfer_id") REFERENCES "public"."transfers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "storage_connections" ADD CONSTRAINT "storage_connections_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_files" ADD CONSTRAINT "transfer_files_transfer_id_transfers_id_fk" FOREIGN KEY ("transfer_id") REFERENCES "public"."transfers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "upload_sessions" ADD CONSTRAINT "upload_sessions_transfer_file_id_transfer_files_id_fk" FOREIGN KEY ("transfer_file_id") REFERENCES "public"."transfer_files"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cleanup_jobs_status_next_idx" ON "cleanup_jobs" USING btree ("status","next_attempt_at");--> statement-breakpoint
CREATE UNIQUE INDEX "download_session_files_unique_idx" ON "download_session_files" USING btree ("download_session_id","transfer_file_id");--> statement-breakpoint
CREATE INDEX "download_sessions_transfer_status_idx" ON "download_sessions" USING btree ("transfer_id","status");--> statement-breakpoint
CREATE INDEX "download_sessions_reservation_expires_idx" ON "download_sessions" USING btree ("reservation_expires_at");--> statement-breakpoint
CREATE INDEX "idempotency_keys_expires_idx" ON "idempotency_keys" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "rate_limit_bucket_key_created_idx" ON "rate_limit_events" USING btree ("bucket","key_hash","created_at");--> statement-breakpoint
CREATE INDEX "security_events_transfer_idx" ON "security_events" USING btree ("transfer_id");--> statement-breakpoint
CREATE INDEX "security_events_created_idx" ON "security_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "sessions_user_id_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "storage_connections_user_provider_idx" ON "storage_connections" USING btree ("user_id","provider");--> statement-breakpoint
CREATE INDEX "transfer_files_transfer_id_idx" ON "transfer_files" USING btree ("transfer_id");--> statement-breakpoint
CREATE INDEX "transfers_user_id_created_idx" ON "transfers" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "transfers_provider_status_idx" ON "transfers" USING btree ("provider","status");--> statement-breakpoint
CREATE INDEX "transfers_expires_at_idx" ON "transfers" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "upload_sessions_file_id_idx" ON "upload_sessions" USING btree ("transfer_file_id");