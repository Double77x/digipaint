import { isProxiedImgurUrl, isImgurUrl, extractOriginalUrl } from "@/utils/imgur";
import { isPhotobucketUrl, toArchiveUrl } from "@/utils/photobucket";
import { isRevivableUrl } from "@/utils/archive";
import { isArchiveResultMessage } from "@/utils/messaging";
import type { ExtensionMessage } from "@/utils/messaging";

function getApi(): any {
  return typeof browser !== "undefined"
    ? browser
    : (globalThis as unknown as { chrome: typeof browser }).chrome;
}

function sendMessage(msg: ExtensionMessage): void {
  try {
    getApi().runtime.sendMessage(msg);
  } catch {
    // extension context invalidated
  }
}

function isImgurHost(hostname: string): boolean {
  return hostname === "imgur.com" || hostname.endsWith(".imgur.com");
}

function isBlockedAlbumPage(): boolean {
  // Imgur's UK block page is a minimal 403 with "Content Not Available"
  return (
    document.title === "Content Not Available" ||
    document.body?.textContent?.includes("Content not available in your region") === true
  );
}

function handleAlbumPage(): void {
  // O(1) gate first: the text scan below serializes the whole document and
  // must never run on non-imgur pages.
  if (!isImgurHost(window.location.hostname)) return;
  if (!isBlockedAlbumPage()) return;
  const path = window.location.pathname;
  const isAlbum = path.startsWith("/a/") || path.startsWith("/gallery/");
  if (!isAlbum) return;
  // Avoid duplicate banner
  if (document.getElementById("digipaint-album-banner")) return;
  const banner = document.createElement("div");
  banner.id = "digipaint-album-banner";
  banner.style.cssText =
    "position:fixed;top:0;left:0;right:0;z-index:2147483647;background:#fff;border-bottom:1px solid #e5e5ea;padding:12px 16px;font-family:monospace;font-size:12px;color:#1d1d1f;display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap";
  banner.innerHTML = `
    <span style="font-weight:700">Album blocked in your region</span>
    <span style="color:#6e6e73">Imgur albums can't be proxied as images.</span>
    <a href="${toArchiveUrl(window.location.href)}" target="_blank" rel="noreferrer" style="background:#000;color:#fff;padding:6px 10px;text-decoration:none;border-radius:3px">View on Wayback</a>
  `;
  document.body.prepend(banner);
  document.body.style.paddingTop = "48px";
}

/**
 * Photobucket keeps a manual escape hatch: the ~original rewrite often fails,
 * so offer a Wayback browse link. Actual inline restoration is handled by the
 * generic broken-image reviver below.
 */
function handlePhotobucketFallback(img: HTMLImageElement): void {
  if (!isPhotobucketUrl(img.src)) return;
  if (img.dataset.photobucketFallback === "1") return;
  img.dataset.photobucketFallback = "1";
  img.addEventListener(
    "error",
    () => {
      if (img.parentElement?.querySelector(".digipaint-photobucket-link")) return;
      const archiveUrl = toArchiveUrl(img.src.replace("~original", ""));
      const link = document.createElement("a");
      link.href = archiveUrl;
      link.target = "_blank";
      link.rel = "noreferrer";
      link.textContent = "Try Wayback";
      link.className = "digipaint-photobucket-link";
      link.style.cssText =
        "display:inline-block;margin:4px 0 0 0;font-family:monospace;font-size:10px;background:#000;color:#fff;padding:3px 6px;text-decoration:none;border-radius:3px";
      img.insertAdjacentElement("afterend", link);
    },
    { once: true },
  );
}

/**
 * Small FIFO limiter: caps concurrent availability-API requests and spaces
 * out starts so busy forum threads don't hammer web.archive.org.
 */
function createLimiter(maxConcurrent: number, minGapMs: number) {
  let active = 0;
  let nextSlotAt = 0;
  const waiting: Array<() => void> = [];
  function pump(): void {
    while (active < maxConcurrent && waiting.length > 0) {
      const run = waiting.shift();
      if (!run) return;
      active++;
      const now = Date.now();
      const delay = Math.max(0, nextSlotAt - now);
      nextSlotAt = now + delay + minGapMs;
      setTimeout(run, delay);
    }
  }
  return function schedule(task: () => Promise<string | null>): Promise<string | null> {
    return new Promise<string | null>((resolve) => {
      waiting.push(() => {
        task()
          .catch(() => null)
          .then((result) => {
            active--;
            pump();
            resolve(result);
          });
      });
      pump();
    });
  };
}

/**
 * Declared-dimension junk (1×1 tracking pixels, spacer gifs) fails all the
 * time and is never worth an archive lookup.
 */
function isJunkSize(img: HTMLImageElement): boolean {
  const w = Number.parseInt(img.getAttribute("width") ?? "", 10);
  const h = Number.parseInt(img.getAttribute("height") ?? "", 10);
  return (Number.isFinite(w) && w <= 2) || (Number.isFinite(h) && h <= 2);
}

export default defineContentScript({
  matches: ["<all_urls>"],
  runAt: "document_idle",
  main() {
    let pageCount = 0;
    const processedElements = new Set<HTMLImageElement>();
    const proxyHost = "external-content.duckduckgo.com";

    // --- Broken-image revival ---------------------------------------------

    /** Images already through one revival attempt — prevents loops. */
    const attempted = new WeakSet<HTMLImageElement>();
    /** In-flight / completed lookups keyed by canonical target URL. */
    const inflight = new Map<string, Promise<string | null>>();
    const MAX_CONCURRENT_LOOKUPS = 3;
    const MIN_LOOKUP_GAP_MS = 250;
    const MAX_DEDUPE_ENTRIES = 500;
    const scheduleLookup = createLimiter(MAX_CONCURRENT_LOOKUPS, MIN_LOOKUP_GAP_MS);

    /**
     * Round-trip to the background worker, which queries the Wayback
     * availability API (no page CORS/CSP restrictions) and caches results.
     * Supports both callback-style (chrome) and promise-style (firefox)
     * message APIs.
     */
    function requestSnapshot(url: string): Promise<string | null> {
      return new Promise<string | null>((resolve) => {
        let settled = false;
        let safetyTimer: ReturnType<typeof setTimeout>;
        const done = (resp: unknown) => {
          if (settled) return;
          settled = true;
          clearTimeout(safetyTimer);
          resolve(isArchiveResultMessage(resp) ? resp.snapshotUrl : null);
        };
        try {
          const ret = getApi().runtime.sendMessage({ type: "resolveArchive", url }, done);
          if (ret && typeof ret.then === "function") {
            ret.then(done, () => done(null));
          }
          // Safety net if neither callback nor promise ever resolves.
          safetyTimer = setTimeout(() => done(null), 15_000);
        } catch {
          done(null);
        }
      });
    }

    function lookupSnapshot(url: string): Promise<string | null> {
      const existing = inflight.get(url);
      if (existing) return existing;
      // Bound the dedupe map on long-lived SPA tabs. Entries only exist to
      // avoid duplicate lookups; dropping resolved ones is always safe.
      if (inflight.size >= MAX_DEDUPE_ENTRIES && !inflight.has(url)) inflight.clear();
      const promise = scheduleLookup(() => requestSnapshot(url));
      inflight.set(url, promise);
      return promise;
    }

    async function revive(img: HTMLImageElement, targetUrl: string): Promise<void> {
      const snapshotUrl = await lookupSnapshot(targetUrl);
      if (!snapshotUrl || !snapshotUrl.startsWith("https://web.archive.org/web/")) return;
      if (!img.isConnected) return;
      // Clear responsive sources first or they override our src.
      img.removeAttribute("srcset");
      img.removeAttribute("sizes");
      img.dataset.digipaintRevived = "1";
      img.src = snapshotUrl;
      sendMessage({ type: "incrementRevived", amount: 1 });
    }

    function handleBrokenImage(img: HTMLImageElement): void {
      if (attempted.has(img)) return;
      attempted.add(img);
      if (!img.src || isJunkSize(img)) return;
      // Unwrap DuckDuckGo-proxied URLs so we archive the original resource.
      const target = extractOriginalUrl(img.src) ?? img.src;
      if (!isRevivableUrl(target)) return;
      void revive(img, target);
    }

    /** Pick up images that were already broken before this script ran. */
    function scanForBrokenImages(): void {
      for (const img of document.images) {
        if (attempted.has(img)) continue;
        if (img.complete && img.naturalWidth === 0 && img.getAttribute("src")) {
          handleBrokenImage(img);
        }
      }
    }

    // ----------------------------------------------------------------------

    function checkRedirect(): void {
      try {
        const url = new URL(window.location.href);
        if (url.hostname === proxyHost) {
          const originalUrl = url.searchParams.get("u");
          if (originalUrl && isImgurUrl(originalUrl)) {
            pageCount++;
            sendMessage({ type: "updateBadge", count: pageCount });
            sendMessage({ type: "incrementTotal", amount: 1 });
          } else if (isProxiedImgurUrl(window.location.href)) {
            // fallback via helper (handles .png suffix)
            pageCount++;
            sendMessage({ type: "updateBadge", count: pageCount });
            sendMessage({ type: "incrementTotal", amount: 1 });
          }
        }
      } catch {
        // ignore invalid URLs
      }
    }

    function processImages(): void {
      const images = document.querySelectorAll("img");
      let newCount = 0;

      images.forEach((img) => {
        if (processedElements.has(img as HTMLImageElement)) return;
        // Also check srcset, data-src, and currentSrc for modern lazy-load
        const candidates = [
          img.src,
          img.currentSrc,
          img.getAttribute("srcset") ?? "",
          img.getAttribute("data-src") ?? "",
        ];
        const isImgur = candidates.some((c) => c && isImgurUrl(c)) || isImgurUrl(img.src);
        const isPhotobucket =
          candidates.some((c) => c && isPhotobucketUrl(c)) || isPhotobucketUrl(img.src);
        if (isImgur || isPhotobucket) {
          processedElements.add(img as HTMLImageElement);
          newCount++;
          if (isPhotobucket) handlePhotobucketFallback(img as HTMLImageElement);
        }
      });

      if (newCount > 0) {
        pageCount += newCount;
        sendMessage({ type: "updateBadge", count: pageCount });
        sendMessage({ type: "incrementTotal", amount: newCount });
      }
    }

    checkRedirect();
    handleAlbumPage();
    processImages();
    scanForBrokenImages();

    // `error` doesn't bubble — listen in the capture phase to catch every
    // failed <img> load, including lazy-loaded ones.
    document.addEventListener(
      "error",
      (event) => {
        const target = event.target;
        if (target instanceof HTMLImageElement) handleBrokenImage(target);
      },
      true,
    );

    // Mutation storms (ads, SPAs, infinite scroll) must not trigger a
    // full-document pass per batch — collapse them into one idle-scheduled
    // pass per window.
    let passScheduled = false;
    function schedulePagePass(): void {
      if (passScheduled) return;
      passScheduled = true;
      const run = () => {
        passScheduled = false;
        handleAlbumPage();
        processImages();
        scanForBrokenImages();
      };
      if (typeof requestIdleCallback === "function") {
        requestIdleCallback(run, { timeout: 300 });
      } else {
        setTimeout(run, 150);
      }
    }

    // Watch for SPA / lazy-load mutations
    const observer = new MutationObserver(schedulePagePass);
    const target = document.body ?? document.documentElement;
    if (target) {
      observer.observe(target, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["src", "srcset", "data-src"],
      });
    }
  },
});
