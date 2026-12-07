import type { Database } from "bun:sqlite";

/** What every handler receives: the open database. */
export type AppContext = { db: Database };
