import { openDb } from "./db";
import { createApp } from "./index";

// Entry point for `bun run dev` / `bun run start`: Bun serves the default export.
export default createApp(openDb(process.env.DB_PATH ?? "wallet.sqlite"));
