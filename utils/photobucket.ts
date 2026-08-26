export const PHOTOBUCKET_REGEX =
  /^https?:\/\/[a-z0-9]+\.photobucket\.com\/.*\.(?:jpg|jpeg|png|gif|webp)(?:\?.*)?$/i;

export function isPhotobucketUrl(url: string): boolean {
  try {
    return PHOTOBUCKET_REGEX.test(url);
  } catch {
    return false;
  }
}

export function toPhotobucketOriginal(url: string): string {
  if (url.includes("~original")) return url;
  return `${url}~original`;
}

export function toArchiveUrl(url: string): string {
  return `https://web.archive.org/web/*/${url}`;
}
