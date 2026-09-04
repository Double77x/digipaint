import { describe, it, expect } from "vitest";
import {
  AVAILABILITY_ENDPOINT,
  buildAvailabilityUrl,
  parseAvailability,
  normalizeSnapshotUrl,
  toRawSnapshotUrl,
  isRevivableUrl,
} from "../utils/archive";

describe("buildAvailabilityUrl", () => {
  it("encodes the target URL", () => {
    expect(buildAvailabilityUrl("https://i.imgur.com/abc.jpg?x=1&y=2")).toBe(
      `${AVAILABILITY_ENDPOINT}?url=${encodeURIComponent("https://i.imgur.com/abc.jpg?x=1&y=2")}`,
    );
  });
});

describe("parseAvailability", () => {
  const validResponse = {
    url: "https://i.imgur.com/abc.jpg",
    archived_snapshots: {
      closest: {
        status: "200",
        timestamp: "20190628184705",
        url: "http://web.archive.org/web/20190628184705/https://i.imgur.com/abc.jpg",
      },
    },
  };

  it("parses a usable 200 capture", () => {
    expect(parseAvailability(validResponse)).toEqual({
      url: "https://web.archive.org/web/20190628184705/https://i.imgur.com/abc.jpg",
      timestamp: "20190628184705",
    });
  });

  it("rejects non-200 captures (redirect/error pages)", () => {
    const response = {
      archived_snapshots: {
        closest: { ...validResponse.archived_snapshots.closest, status: "404" },
      },
    };
    expect(parseAvailability(response)).toBeNull();
  });

  it("rejects responses with no closest snapshot", () => {
    expect(parseAvailability({ archived_snapshots: {} })).toBeNull();
    expect(parseAvailability({})).toBeNull();
  });

  it("rejects malformed payloads", () => {
    expect(parseAvailability(null)).toBeNull();
    expect(parseAvailability("nope")).toBeNull();
    expect(parseAvailability({ archived_snapshots: { closest: { url: 42 } } })).toBeNull();
  });
});

describe("normalizeSnapshotUrl", () => {
  it("upgrades http archive URLs to https", () => {
    expect(normalizeSnapshotUrl("http://web.archive.org/web/2020/x.png")).toBe(
      "https://web.archive.org/web/2020/x.png",
    );
  });

  it("rejects non-archive hosts", () => {
    expect(normalizeSnapshotUrl("https://evil.example/web/2020/x.png")).toBeNull();
  });

  it("rejects invalid URLs", () => {
    expect(normalizeSnapshotUrl("not a url")).toBeNull();
  });
});

describe("toRawSnapshotUrl", () => {
  it("inserts the id_ modifier for pristine bytes", () => {
    expect(
      toRawSnapshotUrl("https://web.archive.org/web/20190628184705/https://i.imgur.com/a.jpg"),
    ).toBe("https://web.archive.org/web/20190628184705id_/https://i.imgur.com/a.jpg");
  });

  it("is idempotent when id_ already present", () => {
    const url = "https://web.archive.org/web/20190628184705id_/https://i.imgur.com/a.jpg";
    expect(toRawSnapshotUrl(url)).toBe(url);
  });

  it("rejects URLs without a timestamp segment", () => {
    expect(toRawSnapshotUrl("https://web.archive.org/web/*/https://i.imgur.com/a.jpg")).toBeNull();
  });

  it("rejects non-archive URLs", () => {
    expect(toRawSnapshotUrl("https://example.com/web/2020/x.png")).toBeNull();
  });
});

describe("isRevivableUrl", () => {
  it("accepts plain http(s) image URLs", () => {
    expect(isRevivableUrl("https://i.imgur.com/abc.jpg")).toBe(true);
    expect(isRevivableUrl("http://old.forum.example/uploads/pic.jpeg")).toBe(true);
  });

  it("rejects non-http schemes", () => {
    expect(isRevivableUrl("data:image/png;base64,AAAA")).toBe(false);
    expect(isRevivableUrl("blob:https://example.com/1234")).toBe(false);
    expect(isRevivableUrl("about:blank")).toBe(false);
  });

  it("never archives archive.org itself", () => {
    expect(isRevivableUrl("https://web.archive.org/web/2020/x.png")).toBe(false);
    expect(isRevivableUrl("https://archive.org/details/foo")).toBe(false);
  });

  it("skips DuckDuckGo proxy URLs (callers unwrap those first)", () => {
    expect(
      isRevivableUrl("https://external-content.duckduckgo.com/iu/?u=https://i.imgur.com/a.jpg"),
    ).toBe(false);
  });

  it("rejects unparseable input", () => {
    expect(isRevivableUrl("")).toBe(false);
    expect(isRevivableUrl("/relative/path.png")).toBe(false);
  });
});
