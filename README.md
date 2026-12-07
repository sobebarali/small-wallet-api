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

v1 core is built: the four endpoints below, with tests (`bun test`). Idempotency keys, the concurrency test and the restart test are the next increments. Contract: [`docs/spec.md`](docs/spec.md). Data lives in `wallet.sqlite` (set `DB_PATH` to change it).

## API

| Method | Path                     | Body                                     | Purpose                          |
| ------ | ------------------------ | ---------------------------------------- | -------------------------------- |
| `POST` | `/accounts`              | —                                        | Create an account with balance 0 |
| `POST` | `/accounts/:id/deposits` | `{ "amount": 5000 }`                     | Deposit paise into an account    |
| `POST` | `/transfers`             | `{ "from": 1, "to": 2, "amount": 2500 }` | Move paise between two accounts  |
| `GET`  | `/accounts/:id`          | —                                        | Read the balance                 |

Amounts are positive integers in paise (1 … 2^53−1). Anything else is `400 VALIDATION_ERROR`.

Errors are `{ "error": { "code", "message" } }`: `VALIDATION_ERROR` (400), `SAME_ACCOUNT` (400), `ACCOUNT_NOT_FOUND` (404), `INSUFFICIENT_FUNDS` (422), `BALANCE_LIMIT_EXCEEDED` (422). Full contract: [`docs/spec.md`](docs/spec.md).

Planned (v2): an optional `Idempotency-Key` header, so a repeated request does not move money a second time.

## Design rules

- `balance INTEGER NOT NULL CHECK (balance >= 0 AND balance <= 2^53−1)`: the database itself refuses a negative balance, or one a JS number cannot hold exactly.
- A transfer runs in one `BEGIN IMMEDIATE` transaction. The debit is `UPDATE ... SET balance = balance - ? WHERE id = ? AND balance >= ?`. If it changes 0 rows, the transfer is refused and nothing is written.
- Planned (v2): idempotency keys in a table with the key as primary key, inserted in the same transaction as the transfer.
- SQLite allows one writer at a time, so concurrent transfers serialize and cannot create or lose money.

## Tests

```sh
bun test
```

Each layer is tested against real SQLite in memory: repositories (`src/apis/*/repository/*.test.ts`), handlers, and HTTP routes via `app.request()` (`src/index.test.ts`).

- A transfer that succeeds and moves the right amount.
- A transfer that is refused because the balance would go below zero.
- Planned stretch: the same request sent twice with one `Idempotency-Key` has the effect of one.
- Planned stretch: many transfers run at the same time, and the total across all accounts stays the same.
- Planned stretch: data is still there after the database is closed and reopened.
