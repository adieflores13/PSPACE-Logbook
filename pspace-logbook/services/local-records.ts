import * as SQLite from "expo-sqlite";
import type { Aircraft, Flight, LocalProfile, RecordChange, SimSession } from "@/types/records";
import { applyChange, checkChange } from "@/utils/record-history";
import type { AccountUser } from "@/types/auth";
let database: Promise<SQLite.SQLiteDatabase> | undefined;
async function getDatabase() {
  if (!database) {
    database = (async () => {
      const db = await SQLite.openDatabaseAsync("pspace-logbook.db");
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;
        CREATE TABLE IF NOT EXISTS aircraft (id TEXT PRIMARY KEY NOT NULL, registration TEXT UNIQUE NOT NULL, payload TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS flights (id TEXT PRIMARY KEY NOT NULL, aircraft_id TEXT NOT NULL REFERENCES aircraft(id), payload TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY NOT NULL, payload TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS account_aircraft (owner TEXT NOT NULL, id TEXT NOT NULL, registration TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(owner, id), UNIQUE(owner, registration));
        CREATE TABLE IF NOT EXISTS account_flights (owner TEXT NOT NULL, id TEXT NOT NULL, aircraft_id TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(owner, id), FOREIGN KEY(owner, aircraft_id) REFERENCES account_aircraft(owner, id));
        CREATE TABLE IF NOT EXISTS record_history (owner TEXT NOT NULL, payload TEXT NOT NULL);
        PRAGMA user_version = 3;
      `);
      return db;
    })().catch((error) => { database = undefined; throw error; });
  }
  return database;
}
export async function loadAircraft(owner?: string): Promise<Aircraft[]> {
  const rows = await (await getDatabase()).getAllAsync<{ payload: string }>(owner ? "SELECT payload FROM account_aircraft WHERE owner = ? ORDER BY rowid DESC" : "SELECT payload FROM aircraft ORDER BY rowid DESC", ...(owner ? [owner] : []));
  return rows.map(({ payload }) => JSON.parse(payload));
}
export async function saveAircraft(aircraft: Aircraft, owner?: string): Promise<void> {
  const db = await getDatabase();
  if (owner) await db.runAsync("INSERT INTO account_aircraft (owner, id, registration, payload) VALUES (?, ?, ?, ?)", owner, aircraft.id, aircraft.registration, JSON.stringify(aircraft));
  else await db.runAsync("INSERT INTO aircraft (id, registration, payload) VALUES (?, ?, ?)", aircraft.id, aircraft.registration, JSON.stringify(aircraft));
}
export async function loadFlights(owner?: string): Promise<Flight[]> {
  const rows = await (await getDatabase()).getAllAsync<{ payload: string }>(owner ? "SELECT payload FROM account_flights WHERE owner = ? ORDER BY rowid DESC" : "SELECT payload FROM flights ORDER BY rowid DESC", ...(owner ? [owner] : []));
  return rows.map(({ payload }) => JSON.parse(payload));
}
export async function saveFlight(flight: Flight, owner?: string): Promise<void> {
  const db = await getDatabase();
  if (owner) await db.runAsync("INSERT INTO account_flights (owner, id, aircraft_id, payload) VALUES (?, ?, ?, ?)", owner, flight.id, flight.aircraftId, JSON.stringify(flight));
  else await db.runAsync("INSERT INTO flights (id, aircraft_id, payload) VALUES (?, ?, ?)", flight.id, flight.aircraftId, JSON.stringify(flight));
}

export async function loadHistory(owner: string): Promise<RecordChange[]> {
  const rows = await (await getDatabase()).getAllAsync<{ payload: string }>(
    "SELECT payload FROM record_history WHERE owner = ? ORDER BY rowid DESC", owner);
  return rows.map(({ payload }) => JSON.parse(payload));
}

// Never apply an edit or deletion without its matching history entry.
export async function commitChange(owner: string, change: RecordChange) {
  if (!owner) throw new Error("Please sign in first.");
  const db = await getDatabase();
  const id = change.before.id;
  await db.withExclusiveTransactionAsync(async (tx) => {
    if (change.kind === "sim") {
      const key = `${owner}:sim-sessions`;
      const row = await tx.getFirstAsync<{ payload: string }>("SELECT payload FROM settings WHERE key = ?", key);
      const sessions: SimSession[] = row ? JSON.parse(row.payload) : [];
      checkChange(sessions.find((session) => session.id === id), change);
      const next = applyChange(sessions, id, change.after);
      await tx.runAsync("UPDATE settings SET payload = ? WHERE key = ?", JSON.stringify(next), key);
    } else {
      const table = change.kind === "aircraft" ? "account_aircraft" : "account_flights";
      const row = await tx.getFirstAsync<{ payload: string }>(`SELECT payload FROM ${table} WHERE owner = ? AND id = ?`, owner, id);
      checkChange(row && JSON.parse(row.payload), change);
      if (!change.after) {
        if (change.kind === "aircraft" && await tx.getFirstAsync("SELECT 1 FROM account_flights WHERE owner = ? AND aircraft_id = ? LIMIT 1", owner, id)) {
          throw new Error("This aircraft is still linked to saved flights.");
        }
        await tx.runAsync(`DELETE FROM ${table} WHERE owner = ? AND id = ?`, owner, id);
      } else if (change.kind === "aircraft") {
        await tx.runAsync("UPDATE account_aircraft SET registration = ?, payload = ? WHERE owner = ? AND id = ?",
          change.after.registration, JSON.stringify(change.after), owner, id);
      } else {
        if (!await tx.getFirstAsync("SELECT 1 FROM account_aircraft WHERE owner = ? AND id = ?", owner, change.after.aircraftId)) {
          throw new Error("Choose an existing aircraft.");
        }
        await tx.runAsync("UPDATE account_flights SET aircraft_id = ?, payload = ? WHERE owner = ? AND id = ?",
          change.after.aircraftId, JSON.stringify(change.after), owner, id);
      }
    }
    await tx.runAsync("INSERT INTO record_history (owner, payload) VALUES (?, ?)", owner, JSON.stringify(change));
  });
}

export type CollectionName = "sim-sessions" | "endorsements" | "certifications";
export type SettingName = CollectionName | "pilot-details" | "agreement";
export async function loadSetting<T>(name: SettingName, owner: string): Promise<T | null> {
  const row = await (await getDatabase()).getFirstAsync<{ payload: string }>("SELECT payload FROM settings WHERE key = ?", `${owner}:${name}`);
  return row ? JSON.parse(row.payload) : null;
}
export async function saveSetting<T>(name: SettingName, value: T, owner: string): Promise<void> {
  await (await getDatabase()).runAsync("INSERT INTO settings (key, payload) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET payload = excluded.payload", `${owner}:${name}`, JSON.stringify(value));
}
export async function loadCollection<T>(name: CollectionName, owner: string): Promise<T[]> { return (await loadSetting<T[]>(name, owner)) ?? []; }
export async function saveCollection<T>(name: CollectionName, items: readonly T[], owner: string): Promise<void> { await saveSetting(name, items, owner); }

export async function loadProfile(owner?: string): Promise<LocalProfile | null> {
  const row = await (await getDatabase()).getFirstAsync<{ payload: string }>("SELECT payload FROM settings WHERE key = ?", owner ? `${owner}:profile` : "profile");
  return row ? JSON.parse(row.payload) : null;
}
export async function saveProfile(profile: LocalProfile, owner?: string): Promise<void> {
  await (await getDatabase()).runAsync("INSERT INTO settings (key, payload) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET payload = excluded.payload", owner ? `${owner}:profile` : "profile", JSON.stringify(profile));
}

export async function cacheAccount(user: AccountUser, owner: string) { await (await getDatabase()).runAsync("INSERT INTO settings (key, payload) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET payload = excluded.payload", `${owner}:account`, JSON.stringify(user)); }
export async function cachedAccount(owner: string): Promise<AccountUser | null> {
  const row = await (await getDatabase()).getFirstAsync<{ payload: string }>("SELECT payload FROM settings WHERE key = ?", `${owner}:account`);
  return row ? JSON.parse(row.payload) : null;
}
export async function needsLegacyChoice(owner: string) {
  const db = await getDatabase();
  const handled = await db.getFirstAsync("SELECT key FROM settings WHERE key IN (?, ?)", "legacy-owner", `${owner}:legacy-declined`);
  const legacy = await db.getFirstAsync<{ count: number }>("SELECT COUNT(*) AS count FROM aircraft");
  const existing = await db.getFirstAsync<{ count: number }>("SELECT COUNT(*) AS count FROM account_aircraft WHERE owner = ?", owner);
  return !handled && !!legacy?.count && !existing?.count;
}
export async function resolveLegacyRecords(owner: string, importRecords: boolean) {
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async (tx) => {
    if (!importRecords) { await tx.runAsync("INSERT OR IGNORE INTO settings (key, payload) VALUES (?, ?)", `${owner}:legacy-declined`, "true"); return; }
    const claimed = await tx.getFirstAsync("SELECT key FROM settings WHERE key = ?", "legacy-owner");
    if (claimed) throw new Error("These records have already been assigned to an account.");
    const existing = await tx.getFirstAsync<{ count: number }>("SELECT COUNT(*) AS count FROM account_aircraft WHERE owner = ?", owner);
    if (existing?.count) throw new Error("Existing records can only be imported into an empty logbook.");
    await tx.runAsync("INSERT INTO account_aircraft (owner, id, registration, payload) SELECT ?, id, registration, payload FROM aircraft ORDER BY rowid", owner);
    await tx.runAsync("INSERT INTO account_flights (owner, id, aircraft_id, payload) SELECT ?, id, aircraft_id, payload FROM flights ORDER BY rowid", owner);
    await tx.runAsync("INSERT INTO settings (key, payload) VALUES (?, ?)", "legacy-owner", JSON.stringify(owner));
  });
}
