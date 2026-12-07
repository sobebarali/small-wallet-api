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

Scaffold only. `src/index.ts` is the Hono hello-world. The API below is the plan, not yet implemented.

## Planned API

| Method | Path                     | Body                                     | Purpose                          |
| ------ | ------------------------ | ---------------------------------------- | -------------------------------- |
| `POST` | `/accounts`              | —                                        | Create an account with balance 0 |
| `POST` | `/accounts/:id/deposits` | `{ "amount": 5000 }`                     | Deposit paise into an account    |
| `POST` | `/transfers`             | `{ "from": 1, "to": 2, "amount": 2500 }` | Move paise between two accounts  |
| `GET`  | `/accounts/:id`          | —                                        | Read the balance                 |

Amounts are positive integers in paise. Floats are rejected.

Write requests accept an optional `Idempotency-Key` header. A repeated key returns the saved response and does not move money a second time.

## Design rules

- `balance INTEGER NOT NULL CHECK (balance >= 0)`: the database itself refuses a negative balance.
- A transfer runs in one transaction. The debit is `UPDATE ... SET balance = balance - ? WHERE id = ? AND balance >= ?`. If it changes 0 rows, the transfer is refused and nothing is written.
- Idempotency keys live in a table with the key as primary key. The key and its saved response are inserted in the same transaction as the transfer.
- SQLite allows one writer at a time, so concurrent transfers serialize and cannot create or lose money.

## Tests (planned)

```sh
bun test
```

- A transfer that succeeds and moves the right amount.
- A transfer that is refused because the balance would go below zero.
- Stretch: the same request sent twice with one `Idempotency-Key` has the effect of one.
- Stretch: many transfers run at the same time, and the total across all accounts stays the same.
- Stretch: data is still there after the database is closed and reopened.
