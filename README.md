# small-wallet-api

A small wallet service. Accounts hold a balance in paise (integer), and money moves between them.

## Stack

- [Bun](https://bun.sh) — runtime, test runner (`bun test`), and SQLite driver (`bun:sqlite`)
- [Hono](https://hono.dev) — HTTP framework, scaffolded with `bun create hono@latest` (bun template)
- SQLite — file-backed storage, so data survives a restart

No ORM, no frontend, no monorepo: the service is a handful of endpoints.

## Run

```sh
bun install
bun run dev
```

Server starts on http://localhost:3000.

## Status

v1 core is built: the four endpoints below, with tests (`bun test`). v2 adds idempotency keys. v3 adds the concurrency test. The restart test is the next increment. Contract: [`docs/spec.md`](docs/spec.md). Data lives in `wallet.sqlite` (set `DB_PATH` to change it).

## API

| Method | Path                     | Body                                     | Purpose                          |
| ------ | ------------------------ | ---------------------------------------- | -------------------------------- |
| `POST` | `/accounts`              | —                                        | Create an account with balance 0 |
| `POST` | `/accounts/:id/deposits` | `{ "amount": 5000 }`                     | Deposit paise into an account    |
| `POST` | `/transfers`             | `{ "from": 1, "to": 2, "amount": 2500 }` | Move paise between two accounts  |
| `GET`  | `/accounts/:id`          | —                                        | Read the balance                 |

Amounts are positive integers in paise (1 … 2^53−1). Anything else is `400 VALIDATION_ERROR`.

Errors are `{ "error": { "code", "message" } }`: `VALIDATION_ERROR` (400), `SAME_ACCOUNT` (400), `ACCOUNT_NOT_FOUND` (404), `INSUFFICIENT_FUNDS` (422), `BALANCE_LIMIT_EXCEEDED` (422), `IDEMPOTENCY_KEY_REUSED` (422). Full contract: [`docs/spec.md`](docs/spec.md).

Deposits and transfers accept an optional `Idempotency-Key` header (1–255 characters, UUID v4 recommended). Sending the same request again with the same key returns the first answer and moves no money. The same key with a different request is `422 IDEMPOTENCY_KEY_REUSED`. Keys do not expire.

## Design rules

- `balance INTEGER NOT NULL CHECK (balance >= 0 AND balance <= 2^53−1)`: the database itself refuses a negative balance, or one a JS number cannot hold exactly.
- A transfer runs in one `BEGIN IMMEDIATE` transaction. The debit is `UPDATE ... SET balance = balance - ? WHERE id = ? AND balance >= ?`. If it changes 0 rows, the transfer is refused and nothing is written.
- Idempotency keys live in `idempotency_keys` (key = primary key). Lookup, the money change and the key insert share one transaction; the money change runs as a savepoint, so a refusal is saved under the key without keeping any partial write.
- SQLite allows one writer at a time, so concurrent transfers serialize and cannot create or lose money.

## Tests

```sh
bun test
```

Each layer is tested against real SQLite in memory: repositories (`src/apis/*/repository/*.test.ts`), handlers, and HTTP routes via `app.request()` (`src/index.test.ts`).

- A transfer that succeeds and moves the right amount.
- A transfer that is refused because the balance would go below zero.
- The same request sent twice with one `Idempotency-Key` has the effect of one (`src/index.test.ts`, `src/apis/idempotency.test.ts`).
- Many transfers run at the same time, in one process and in 8 processes on one database file. The total across all accounts stays the same, no balance goes below zero, and each balance matches the transfers that succeeded (`src/concurrency.test.ts`).
- Planned stretch: data is still there after the database is closed and reopened.
