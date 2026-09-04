import { describe, it, expect } from "vitest";
import { isExtensionMessage, isArchiveResultMessage } from "../utils/messaging";

describe("isExtensionMessage", () => {
  it("accepts legacy badge + total messages", () => {
    expect(isExtensionMessage({ type: "updateBadge", count: 3 })).toBe(true);
    expect(isExtensionMessage({ type: "incrementTotal", amount: 2 })).toBe(true);
  });

  it("accepts archive messages", () => {
    expect(isExtensionMessage({ type: "resolveArchive", url: "https://x/y.jpg" })).toBe(true);
    expect(isExtensionMessage({ type: "incrementRevived", amount: 1 })).toBe(true);
  });

  it("rejects malformed messages", () => {
    expect(isExtensionMessage(null)).toBe(false);
    expect(isExtensionMessage({ type: "updateBadge" })).toBe(false);
    expect(isExtensionMessage({ type: "resolveArchive", url: "" })).toBe(false);
    expect(isExtensionMessage({ type: "incrementRevived" })).toBe(false);
    expect(isExtensionMessage({ type: "unknown" })).toBe(false);
  });
});

describe("isArchiveResultMessage", () => {
  it("accepts hit and miss results", () => {
    expect(isArchiveResultMessage({ type: "archiveResult", url: "u", snapshotUrl: "s" })).toBe(
      true,
    );
    expect(isArchiveResultMessage({ type: "archiveResult", url: "u", snapshotUrl: null })).toBe(
      true,
    );
  });

  it("rejects malformed results", () => {
    expect(isArchiveResultMessage({ type: "archiveResult", url: "u" })).toBe(false);
    expect(isArchiveResultMessage({ type: "archiveResult", snapshotUrl: null })).toBe(false);
    expect(isArchiveResultMessage(null)).toBe(false);
  });
});
