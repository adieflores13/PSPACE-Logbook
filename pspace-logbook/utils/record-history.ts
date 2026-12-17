import type { Endorsement, Flight, RecordChange, RecordTypes, RecordKind, SimSession } from "@/types/records";

type StoredRecord = RecordTypes[RecordKind];

/** Records without a revision predate editing and are treated as revision zero. */
export function checkChange(current: StoredRecord | undefined, change: RecordChange) {
  const { before, after } = change;
  if (!current || current.id !== before.id || (current.revision ?? 0) !== (before.revision ?? 0)) {
    throw new Error("This record changed or was deleted. Reopen it before making changes.");
  }
  if (after && (after.id !== current.id || (current.createdAt && after.createdAt !== current.createdAt) || after.revision !== (current.revision ?? 0) + 1)) {
    throw new Error("The updated record does not match the original.");
  }
  if (after) {
    const previous: Record<string, unknown> = current;
    const changed = Object.entries(after).some(([key, value]) =>
      key !== "revision" && key !== "legacyDefaults" && previous[key] !== value);
    if (!changed) throw new Error("There are no changes to save.");
  }
}

export function applyChange<T extends StoredRecord>(records: T[], id: string, next: T | null): T[] {
  return next ? records.map((item) => item.id === id ? next : item) : records.filter((item) => item.id !== id);
}

export function activeEndorsements(all: Endorsement[], flights: Flight[], sessions: SimSession[]) {
  const revisions = {
    flight: new Map(flights.map((item) => [item.id, item.revision ?? 0])),
    sim: new Map(sessions.map((item) => [item.id, item.revision ?? 0])),
  };
  return all.filter((item) => revisions[item.entryKind].get(item.entryId) === (item.entryRevision ?? 0));
}
