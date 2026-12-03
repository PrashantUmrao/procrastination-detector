import { createHash } from "node:crypto";

// Routes supply schema-normalized fields in a fixed order, including both timestamps.
// Scope the key by collection and owner so an exact replay can use the built-in _id index.
export function sessionRecordId(collection: string, fields: { userId: string }) {
  return createHash("sha256").update(collection).update("\0").update(JSON.stringify(fields)).digest("hex").slice(0, 24);
}

// Two cold requests can race on a unique index before either insert is visible.
// Reapply the same owner and state predicates once, with insertion disabled.
export async function saveSessionRecord<T>(write: (upsert: boolean) => PromiseLike<T | null>) {
  try {
    return await write(true);
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error;
    const existing = await write(false);
    if (!existing) throw error;
    return existing;
  }
}
