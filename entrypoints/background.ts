import { isExtensionMessage } from "@/utils/messaging";
import { buildAvailabilityUrl, parseAvailability, toRawSnapshotUrl } from "@/utils/archive";

const AVAILABILITY_TIMEOUT_MS = 10_000;
const CACHE_MAX_ENTRIES = 1000;

export default defineBackground(() => {
  const api: any =
    typeof browser !== "undefined"
      ? browser
      : (globalThis as unknown as { chrome: typeof browser }).chrome;

  /** url -> raw snapshot URL (null = looked up, nothing usable archived). */
  const snapshotCache = new Map<string, string | null>();

  function cachePut(url: string, snapshotUrl: string | null): void {
    if (snapshotCache.size >= CACHE_MAX_ENTRIES) {
      const oldest = snapshotCache.keys().next();
      if (!oldest.done) snapshotCache.delete(oldest.value);
    }
    snapshotCache.set(url, snapshotUrl);
  }

  async function resolveSnapshot(url: string): Promise<string | null> {
    const cached = snapshotCache.get(url);
    if (cached !== undefined) return cached;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), AVAILABILITY_TIMEOUT_MS);
    try {
      const res = await fetch(buildAvailabilityUrl(url), {
        signal: controller.signal,
        credentials: "omit",
      });
      if (!res.ok) throw new Error(`availability api ${res.status}`);
      const json: unknown = await res.json();
      const snapshot = parseAvailability(json);
      if (!snapshot) {
        cachePut(url, null);
        return null;
      }
      const rawUrl = toRawSnapshotUrl(snapshot.url);
      // Availability returned something we can't turn into a raw image URL —
      // treat as a miss so callers don't retry it.
      cachePut(url, rawUrl);
      return rawUrl;
    } catch {
      // Network errors are not cached: transient failures should retry later.
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  api.runtime.onMessage.addListener(
    (message: unknown, sender: any, sendResponse: (r: unknown) => void) => {
      if (!isExtensionMessage(message)) {
        // Leave non-extension messages untouched so response channels of other
        // listeners keep working; only claim messages we handle below.
        if (
          typeof message === "object" &&
          message !== null &&
          (message as Record<string, unknown>).type === "resolveArchive"
        ) {
          sendResponse(null);
        }
        return;
      }

      if (message.type === "updateBadge") {
        if (sender?.tab?.id != null) {
          api.action.setBadgeText({
            text: message.count.toString(),
            tabId: sender.tab.id,
          });
          api.action.setBadgeBackgroundColor({
            color: "#4CAF50",
            tabId: sender.tab.id,
          });
        }
      } else if (message.type === "incrementTotal") {
        // Use storage api — WXT's storage is nicer but keep parity with original.
        api.storage.local.get(["totalProxied"], (result: Record<string, number>) => {
          const current = result.totalProxied ?? 0;
          api.storage.local.set({ totalProxied: current + message.amount });
        });
      } else if (message.type === "incrementRevived") {
        api.storage.local.get(["revivedTotal"], (result: Record<string, number>) => {
          const current = result.revivedTotal ?? 0;
          api.storage.local.set({ revivedTotal: current + message.amount });
        });
      } else if (message.type === "resolveArchive") {
        const respond = (snapshotUrl: string | null) => {
          try {
            sendResponse({ type: "archiveResult", url: message.url, snapshotUrl });
          } catch {
            // Tab closed before the response was delivered — nothing to do.
          }
        };
        resolveSnapshot(message.url).then(respond, () => respond(null));
        return true; // keep the message channel open for the async response
      }
    },
  );
});
