export const LINK_SHARING_REMINDER = "Make sure anyone with the link can open it";
/** Any secure (https) link is accepted; mirrors is_secure_link() in the database. */
export const isSecureLink = (url: string) => /^https:\/\/[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}(:\d+)?([/?#]\S*)?$/i.test(url.trim());
