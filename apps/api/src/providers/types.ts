export interface ConnectionStatus {
  connected: boolean;
  message?: string;
}

export interface CreateUploadSessionInput {
  transferId: string;
  fileId: string;
  safeFilename: string;
  mimeType: string;
  sizeBytes: number;
  origin: string;
  chunkSize: number;
}

export interface UploadSession {
  providerUploadId: string;
  uploadUrl?: string;
  objectKey?: string;
}

export interface GetUploadPartUrlInput {
  objectKey: string;
  providerUploadId: string;
  partNumber: number;
  expiresInSeconds?: number;
}

export interface PresignedPartUrl {
  url: string;
  partNumber: number;
  expiresAt: string;
}

export interface CompleteUploadInput {
  objectKey?: string;
  providerUploadId: string;
  parts?: Array<{ partNumber: number; etag: string }>;
}

export interface StoredObject {
  providerObjectId: string;
  providerObjectKey: string;
  sizeBytes: number;
  checksum?: string;
}

export interface GetObjectMetadataInput {
  providerObjectId?: string;
  providerObjectKey?: string;
}

export interface ObjectMetadata {
  sizeBytes: number;
  mimeType?: string;
  checksum?: string;
}

export interface ReadObjectHeaderInput {
  providerObjectId?: string;
  providerObjectKey?: string;
  maxBytes?: number;
}

export interface CreateDownloadStreamInput {
  providerObjectId?: string;
  providerObjectKey?: string;
  range?: { start: number; end?: number };
  signal?: AbortSignal;
}

export interface DeleteObjectInput {
  providerObjectId?: string;
  providerObjectKey?: string;
}

export interface AbortUploadInput {
  providerObjectKey?: string;
  providerUploadId: string;
}

/**
 * Shared provider contract implemented by Google Drive (Phase 3)
 * and DropCode-owned Cloudflare R2 (Phase 3).
 */
export interface StorageProvider {
  testConnection(): Promise<ConnectionStatus>;
  createUploadSession(input: CreateUploadSessionInput): Promise<UploadSession>;
  getUploadPartUrl(input: GetUploadPartUrlInput): Promise<PresignedPartUrl>;
  completeUpload(input: CompleteUploadInput): Promise<StoredObject>;
  getObjectMetadata(input: GetObjectMetadataInput): Promise<ObjectMetadata>;
  readObjectHeader(input: ReadObjectHeaderInput): Promise<Uint8Array>;
  createDownloadStream(input: CreateDownloadStreamInput): Promise<ReadableStream<Uint8Array>>;
  deleteObject(input: DeleteObjectInput): Promise<void>;
  abortUpload(input: AbortUploadInput): Promise<void>;
}
