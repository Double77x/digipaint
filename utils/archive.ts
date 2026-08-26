/**
 * Wayback Machine helpers for reviving dead images.
 * Kept pure for unit testing — entrypoints import from here.
 */

export const AVAILABILITY_ENDPOINT = "https://archive.org/wayback/available";

export const ARCHIVE_WEB_HOST = "web.archive.org";

/**
 * Snapshot URLs returned by the availability API look like
 * https://web.archive.org/web/<timestamp>/<original-url>
 * Appending the `id_` modifier (…/web/<timestamp>id_/<original>) returns the
 * original captured bytes without any Wayback rewriting — what we want to feed
 * straight into an <img>.
 */
const SNAPSHOT_URL_REGEX = /^https:\/\/web\.archive\.org\/web\/(\d+)([a-z_]*)\/(.+)$/i;

/**
 * Build an availability API URL for a target resource.
 * No `timestamp` param → API returns the capture closest to now, which is the
 * most reliable default for dead hotlinks.
 */
export function buildAvailabilityUrl(targetUrl: string): string {
  return `${AVAILABILITY_ENDPOINT}?url=${encodeURIComponent(targetUrl)}`;
}

export interface AvailabilitySnapshot {
  url: string;
  timestamp: string;
}

interface RawClosestSnapshot {
  status?: unknown;
  timestamp?: unknown;
  url?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * Parse an availability API response body into a usable snapshot.
 * Only status "200" captures are accepted — redirect/error captures would not
 * render as images. Returns null when nothing usable was archived.
 */
export function parseAvailability(json: unknown): AvailabilitySnapshot | null {
  if (!isRecord(json)) return null;
  const snapshots = json.archived_snapshots;
  if (!isRecord(snapshots)) return null;
  const closest = snapshots.closest;
  if (!isRecord(closest)) return null;
  const raw = closest as RawClosestSnapshot;
  if (typeof raw.url !== "string" || raw.url.length === 0) return null;
  if (raw.status !== "200") return null;
  const timestamp = typeof raw.timestamp === "string" ? raw.timestamp : "";
  const normalized = normalizeSnapshotUrl(raw.url);
  if (!normalized) return null;
  return { url: normalized, timestamp };
}

/** Normalize http://web.archive.org responses to https. */
export function normalizeSnapshotUrl(snapshotUrl: string): string | null {
  try {
    const u = new URL(snapshotUrl);
    if (u.hostname !== ARCHIVE_WEB_HOST) return null;
    u.protocol = "https:";
    return u.href;
  } catch {
    return null;
  }
}

/**
 * Insert the `id_` modifier into a snapshot URL so the browser gets the
 * pristine captured bytes instead of any Wayback-processed response.
 * Returns the input unchanged if it already has the modifier, and null for
 * URLs that are not timestamped web.archive.org snapshots.
 */
export function toRawSnapshotUrl(snapshotUrl: string): string | null {
  const match = SNAPSHOT_URL_REGEX.exec(snapshotUrl);
  if (!match) return null;
  const [, timestamp, modifiers, rest] = match;
  if (!timestamp || !rest) return null;
  const mods = modifiers ?? "";
  if (mods.includes("id_")) return snapshotUrl;
  return `https://${ARCHIVE_WEB_HOST}/web/${timestamp}id_/${rest}`;
}

/**
 * Whether a URL is eligible for an archive lookup. Used by the content script
 * before spending a request on the availability API:
 * - only absolute http(s) URLs (no data:, blob:, about:)
 * - never archive.org itself (would loop)
 * - never the DuckDuckGo proxy host (callers unwrap those first via
 *   extractOriginalUrl; a failed proxy URL should be archived as its original)
 */
export function isRevivableUrl(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    if (u.hostname.endsWith("archive.org")) return false;
    if (u.hostname === "external-content.duckduckgo.com") return false;
    return u.href.length <= 2000;
  } catch {
    return false;
  }
}
