export type BadgeMessage = { type: "updateBadge"; count: number };
export type IncrementMessage = { type: "incrementTotal"; amount: number };
export type ResolveArchiveMessage = { type: "resolveArchive"; url: string };
export type ArchiveResultMessage = {
  type: "archiveResult";
  url: string;
  snapshotUrl: string | null;
};
export type IncrementRevivedMessage = { type: "incrementRevived"; amount: number };
export type ExtensionMessage =
  | BadgeMessage
  | IncrementMessage
  | ResolveArchiveMessage
  | IncrementRevivedMessage;

export function isExtensionMessage(msg: unknown): msg is ExtensionMessage {
  if (typeof msg !== "object" || msg === null) return false;
  const m = msg as Record<string, unknown>;
  if (m.type === "updateBadge") return typeof m.count === "number";
  if (m.type === "incrementTotal") return typeof m.amount === "number";
  if (m.type === "resolveArchive") return typeof m.url === "string" && m.url.length > 0;
  if (m.type === "incrementRevived") return typeof m.amount === "number";
  return false;
}

export function isArchiveResultMessage(msg: unknown): msg is ArchiveResultMessage {
  if (typeof msg !== "object" || msg === null) return false;
  const m = msg as Record<string, unknown>;
  return (
    m.type === "archiveResult" &&
    typeof m.url === "string" &&
    (m.snapshotUrl === null || typeof m.snapshotUrl === "string")
  );
}
