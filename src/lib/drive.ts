export const DRIVE_SHARING_REMINDER = "Make sure link sharing is set to 'Anyone with the link can view'";
export const isDriveLink = (url: string) => /^https:\/\/(drive|docs)\.google\.com\/\S+$/i.test(url.trim());
