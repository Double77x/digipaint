/**
 * Shared imgur detection + proxy helpers.
 * Kept pure for unit testing — entrypoints import from here.
 */

/**
 * Only direct image/media URLs — excludes album/gallery pages (/a/, /gallery/).
 * Mirrors rules.json regexFilter (RE2-safe: no lookaheads, single path segment).
 * Accepts i.imgur.com and imgur.com with optional image extension. Prevents
 * trying to proxy album HTML like https://imgur.com/a/5V22H2X (which breaks via
 * duckduckgo and shows 404). RE2 doesn't support (?!…), so we rely on
 * single-segment `[A-Za-z0-9]+` to reject `/a/…` (two segments).
 */
export const IMGUR_REGEX =
  /^https?:\/\/(?:i\.)?imgur\.com\/[A-Za-z0-9]+(?:\.(?:jpg|jpeg|png|gif|gifv|mp4|webp))?(?:\?.*)?$/i;

export const PROXY_HOST = "external-content.duckduckgo.com";
export const PROXY_PATH = "/iu/";

/**
 * Whether a URL is an imgur resource (direct image, page, api, etc.)
 * Mirrors the regex used in rules.json regexFilter.
 */
export function isImgurUrl(url: string): boolean {
  try {
    return IMGUR_REGEX.test(url);
  } catch {
    return false;
  }
}

/**
 * Whether a URL is already proxied via DuckDuckGo.
 */
export function isProxiedUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.hostname === PROXY_HOST && u.pathname === PROXY_PATH;
  } catch {
    return false;
  }
}

/**
 * Extract the original imgur URL from a DuckDuckGo proxy URL.
 * Returns null if not a proxy URL or no `u` param.
 * Handles legacy proxy URLs that were created by the old buggy rule
 * `\\0.png` (e.g. https://i.imgur.com/abc.jpg → …?u=…/abc.jpg.png).
 * The old rule always appended `.png`, never other extensions, so we only
 * strip a trailing `.png` when the remainder is still a valid imgur URL.
 * Stripping *any* image extension would break correctly-proxied URLs like
 * https://i.imgur.com/abc.jpg → https://i.imgur.com/abc (legit but stripped).
 */
export function extractOriginalUrl(proxiedUrl: string): string | null {
  try {
    const u = new URL(proxiedUrl);
    if (u.hostname !== PROXY_HOST) return null;
    const raw = u.searchParams.get("u");
    if (!raw) return null;
    if (raw.toLowerCase().endsWith(".png")) {
      const withoutPng = raw.slice(0, -4);
      if (isImgurUrl(withoutPng)) return withoutPng;
    }
    return raw;
  } catch {
    return null;
  }
}

/**
 * Build a DuckDuckGo proxy URL for a given imgur URL.
 * Mirrors the fixed rules.json: https://external-content.duckduckgo.com/iu/?u=\0
 * (no .png suffix — album URLs like /a/5V22H2X are no longer proxied at all).
 */
export function buildProxyUrl(originalUrl: string): string {
  return `https://${PROXY_HOST}${PROXY_PATH}?u=${encodeURIComponent(originalUrl)}`;
}

/**
 * Build the *actual* URL produced by the current rules.json regexSubstitution
 * `https://external-content.duckduckgo.com/iu/?u=\0` (no encoding).
 */
export function buildProxyUrlFromRule(originalUrl: string): string {
  return `https://${PROXY_HOST}${PROXY_PATH}?u=${originalUrl}`;
}

/**
 * Whether a proxied URL wraps an imgur original (used by content script
 * to decide whether to bump the badge when the main frame itself was proxied).
 */
export function isProxiedImgurUrl(url: string): boolean {
  const original = extractOriginalUrl(url);
  return original !== null && isImgurUrl(original);
}
