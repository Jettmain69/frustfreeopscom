/** Profile picture rules, mirrored by the profile-avatars bucket and set_profile_avatar(). */
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
const EXTENSIONS: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

export const avatarFileError = (file: { type: string; size: number }) =>
  !EXTENSIONS[file.type] ? "Choose a PNG, JPG or WebP picture."
    : file.size > AVATAR_MAX_BYTES ? "Choose a picture smaller than 2 MB."
    : file.size === 0 ? "That file is empty. Choose another picture." : null;

/** Each upload gets a new name so a replaced picture is never served from cache. */
export const avatarPath = (userId: string, mimeType: string, now: number) => `${userId}/avatar-${Math.floor(now)}.${EXTENSIONS[mimeType]}`;

export const initials = (name?: string | null) => (name ?? "?").split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]?.toUpperCase()).join("") || "?";
