const MAX_FILENAME_LENGTH = 180;

/**
 * Sanitizes an uploaded filename so it is safe for Content-Disposition attachments,
 * logs, and ZIP entries (no path traversal, control chars, or leading dots).
 */
export function sanitizeFilename(input: string): string {
  const base = input
    .replace(/\\/g, '/')
    .split('/')
    .pop() ?? '';

  const cleaned = base
    // Remove ASCII control characters and reserved filesystem chars
    .replace(/[\u0000-\u001F\u007F<>:"/\\|?*]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '');

  if (!cleaned) {
    return 'file';
  }

  if (cleaned.length <= MAX_FILENAME_LENGTH) {
    return cleaned;
  }

  const lastDot = cleaned.lastIndexOf('.');
  if (lastDot > 0 && cleaned.length - lastDot <= 16) {
    const ext = cleaned.slice(lastDot);
    const stem = cleaned.slice(0, MAX_FILENAME_LENGTH - ext.length);
    return `${stem}${ext}`;
  }

  return cleaned.slice(0, MAX_FILENAME_LENGTH);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex++;
  }
  return `${value.toFixed(value >= 100 ? 0 : value >= 10 ? 1 : 2)} ${units[unitIndex]}`;
}
