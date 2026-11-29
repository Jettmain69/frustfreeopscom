export const IDENTITY_FILE_LIMIT = 10 * 1024 * 1024;
export const IDENTITY_FILE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
export function identityFileError(file: Pick<File, 'size' | 'type'>) {
  if (!IDENTITY_FILE_TYPES.includes(file.type)) return 'Choose a JPG, PNG, WebP or PDF document.';
  if (file.size > IDENTITY_FILE_LIMIT) return 'Your document must be 10 MB or smaller.';
  if (file.size === 0) return 'Choose a non-empty document.';
  return '';
}
export const identityVerified = (status: string | undefined) => status === 'verified';