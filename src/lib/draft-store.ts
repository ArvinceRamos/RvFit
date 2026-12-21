// Unsaved forms kept in the browser (or on the phone), so a reload or a closed tab does not lose them.
// One storage entry holds every draft of a kind, so logout clears them all with one key.

export function readDrafts(storage: Storage, storageKey: string): Record<string, unknown> {
  const raw = storage.getItem(storageKey);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function writeDraft(storage: Storage, storageKey: string, key: string, draft: unknown): void {
  storage.setItem(storageKey, JSON.stringify({ ...readDrafts(storage, storageKey), [key]: draft }));
}

export function clearDraft(storage: Storage, storageKey: string, key: string): void {
  const { [key]: removed, ...rest } = readDrafts(storage, storageKey);
  if (removed === undefined) return;
  if (Object.keys(rest).length === 0) storage.removeItem(storageKey);
  else storage.setItem(storageKey, JSON.stringify(rest));
}
