import { Database } from "bun:sqlite";

/** Largest integer a JS number holds exactly. Balances stay at or below it. */
export const MAX_BALANCE = Number.MAX_SAFE_INTEGER;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS accounts (
	id         INTEGER PRIMARY KEY AUTOINCREMENT,
	balance    INTEGER NOT NULL DEFAULT 0
	           CHECK (balance >= 0 AND balance <= ${MAX_BALANCE}),
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ponytail: keys never expire; add a retention sweep (Stripe prunes at 24 h) when the table size matters.
CREATE TABLE IF NOT EXISTS idempotency_keys (
	key         TEXT PRIMARY KEY CHECK (length(key) BETWEEN 1 AND 255),
	fingerprint TEXT NOT NULL,
	outcome     TEXT NOT NULL,
	created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
`;

/**
 * Opens the database and applies the schema. `strict` makes a missing or
 * misspelt parameter throw instead of binding NULL. WAL and busy_timeout let a
 * file database take one writer at a time without failing callers at once.
 */
export function openDb(path: string): Database {
	const db = new Database(path, { strict: true, create: true });
	if (path !== ":memory:") {
		db.run("PRAGMA journal_mode = WAL");
		db.run("PRAGMA busy_timeout = 5000");
	}
	db.run(SCHEMA);
	return db;
}
