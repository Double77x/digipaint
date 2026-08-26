import { describe, it, expect } from "vitest";
import {
  IMGUR_REGEX,
  isImgurUrl,
  isProxiedUrl,
  extractOriginalUrl,
  buildProxyUrl,
  isProxiedImgurUrl,
} from "../utils/imgur";

describe("IMGUR_REGEX (RE2-safe, no lookahead)", () => {
  it("rejects invalid RE2 lookahead", () => {
    expect(IMGUR_REGEX.source).not.toContain("?!");
  });

  it("matches direct i.imgur images", () => {
    expect(isImgurUrl("https://i.imgur.com/ABC123.jpg")).toBe(true);
    expect(isImgurUrl("https://i.imgur.com/DKhet.png")).toBe(true);
    expect(isImgurUrl("https://i.imgur.com/ABC123.gifv")).toBe(true);
    expect(isImgurUrl("https://imgur.com/ABC123")).toBe(true);
    expect(isImgurUrl("https://i.imgur.com/XYZ99.webp?param=1")).toBe(true);
  });

  it("rejects album/gallery pages — the old bug https://imgur.com/a/5V22H2X", () => {
    expect(isImgurUrl("https://imgur.com/a/5V22H2X")).toBe(false);
    expect(isImgurUrl("https://imgur.com/a/5V22H2X.png")).toBe(false);
    expect(isImgurUrl("https://imgur.com/gallery/ABC123")).toBe(false);
    expect(isImgurUrl("https://imgur.com/t/funny/ABC123")).toBe(false);
  });

  it("proxy URL for direct image does not append .png", () => {
    const url = "https://i.imgur.com/ABC123.jpg";
    const proxied = buildProxyUrl(url);
    expect(proxied).toBe(
      "https://external-content.duckduckgo.com/iu/?u=https%3A%2F%2Fi.imgur.com%2FABC123.jpg",
    );
    expect(proxied).not.toContain(".jpg.png");
  });

  it("isProxiedUrl detection", () => {
    expect(
      isProxiedUrl("https://external-content.duckduckgo.com/iu/?u=https://i.imgur.com/a.jpg"),
    ).toBe(true);
    expect(isProxiedUrl("https://i.imgur.com/a.jpg")).toBe(false);
  });

  it("extractOriginalUrl handles legacy .png append (any image ext)", () => {
    // legacy bug: https://i.imgur.com/abc.jpg -> ...?u=.../abc.jpg.png
    const legacy =
      "https://external-content.duckduckgo.com/iu/?u=https://i.imgur.com/ABC123.jpg.png";
    expect(extractOriginalUrl(legacy)).toBe("https://i.imgur.com/ABC123.jpg");
    // legacy without original ext: https://imgur.com/ABC123 -> ...?u=.../ABC123.png
    const legacyNoExt =
      "https://external-content.duckduckgo.com/iu/?u=https://imgur.com/ABC123.png";
    expect(extractOriginalUrl(legacyNoExt)).toBe("https://imgur.com/ABC123");
    // correctly proxied (no extra suffix) stays intact
    const correct = "https://external-content.duckduckgo.com/iu/?u=https://i.imgur.com/ABC123.jpg";
    expect(extractOriginalUrl(correct)).toBe("https://i.imgur.com/ABC123.jpg");
  });

  it("isProxiedImgurUrl true for legacy and correct", () => {
    expect(
      isProxiedImgurUrl(
        "https://external-content.duckduckgo.com/iu/?u=https://i.imgur.com/ABC123.jpg",
      ),
    ).toBe(true);
    expect(
      isProxiedImgurUrl(
        "https://external-content.duckduckgo.com/iu/?u=https://i.imgur.com/ABC123.jpg.png",
      ),
    ).toBe(true);
    expect(
      isProxiedImgurUrl(
        "https://external-content.duckduckgo.com/iu/?u=https://imgur.com/a/5V22H2X",
      ),
    ).toBe(false);
  });
});
