# Wallet service

Status: v1 built and QA-verified 2026-12-07 on `9f57914` (64 HTTP rows against the running server, every request matched to its log line, 0 failures). `bun test`: 50 pass. Next: v2 idempotency keys.

A small HTTP wallet: accounts hold a balance in paise, money comes in by deposit and moves between accounts by transfer.

## External systems and current research

| Decision                  | Selected approach                                                                                                               | Rejected alternatives                                                                                                          | Rationale                                                                                                                                                                                                                 | Official sources                                                                                                                                                                        | Verified   |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| Money representation      | Integer paise in every column, body and response                                                                                | Decimal rupees, strings                                                                                                        | Category practice: Stripe amounts are in the smallest currency unit; TigerBeetle and Formance store integer amounts                                                                                                       | https://docs.stripe.com/currencies ; https://docs.tigerbeetle.com/coding/data-modeling/ ; https://docs.formance.com/ledger/                                                             | 2026-12-07 |
| Amount validation         | `z.int().positive()`: safe integers only, `> 0`                                                                                 | `z.number()` (accepts floats); allowing zero                                                                                   | zod 4 `z.int()` is limited to the safe-integer range; Stripe requires "a positive integer in the smallest currency unit". TigerBeetle permits zero since 0.16.0; we follow Stripe because a zero transfer has no use here | https://zod.dev/api ; https://zod.dev/v4/changelog ; https://docs.stripe.com/error-codes ; https://docs.tigerbeetle.com/reference/requests/create_transfers/                            | 2026-12-07 |
| Overdraft refusal         | Conditional debit `UPDATE … WHERE id = ? AND balance >= ?`; `changes === 0` means refuse. `CHECK (balance >= 0)` as backstop    | CHECK alone (turns a refusal into a thrown constraint error); read-then-write in app code                                      | Bun `.run()` returns `changes`; SQLite CHECK always ABORTs with `SQLITE_CONSTRAINT_CHECK`. TigerBeetle's `debits_must_not_exceed_credits` → `exceeds_credits` is the same rule                                            | https://bun.sh/docs/api/sqlite ; https://www.sqlite.org/lang_createtable.html ; https://www.sqlite.org/rescode.html ; https://docs.tigerbeetle.com/reference/requests/create_transfers/ | 2026-12-07 |
| Transfer atomicity        | `db.transaction(fn).immediate(...)`, fn synchronous; both legs check `changes === 1`, else throw to roll back                   | Plain `tx()` (`BEGIN` = DEFERRED, can fail `SQLITE_BUSY_SNAPSHOT` on read→write upgrade); `async` fn (escapes the transaction) | Bun commits on return, rolls back on throw, requires a synchronous fn. SQLite IMMEDIATE takes the write lock at BEGIN                                                                                                     | https://bun.sh/docs/api/sqlite ; https://www.sqlite.org/lang_transaction.html                                                                                                           | 2026-12-07 |
| Database file setup       | `new Database(path, { strict: true })`; `PRAGMA journal_mode = WAL`; `PRAGMA busy_timeout = 5000`                               | No `strict` (a misspelt param binds NULL silently); rollback journal                                                           | Bun documents `strict` and the WAL pragma; WAL allows one writer at a time; busy_timeout installs SQLite's busy handler                                                                                                   | https://bun.sh/docs/api/sqlite ; https://www.sqlite.org/wal.html ; https://www.sqlite.org/c3ref/busy_handler.html                                                                       | 2026-12-07 |
| Integer ceiling           | Keep `safeIntegers: false` (JS `number`); guard balances at `<= 9007199254740991` (2^53−1) by a conditional deposit and a CHECK | `safeIntegers: true` (`bigint` breaks JSON and zod); no ceiling                                                                | Bun rounds integers beyond 53 bits in default mode; SQLite silently switches to REAL on 64-bit overflow. Either would create or destroy money without an error                                                            | https://bun.sh/docs/api/sqlite ; https://www.sqlite.org/lang_expr.html                                                                                                                  | 2026-12-07 |
| Insufficient-funds status | **422** `INSUFFICIENT_FUNDS`                                                                                                    | 402 (Stripe), 400 (Formance `INSUFFICIENT_FUND`)                                                                               | ⚑ flagged: practice is split. The request is well-formed and the account exists; the state refuses it, which is what 422 means. Cheap to change before any client exists                                                  | https://docs.stripe.com/api/errors ; https://docs.formance.com/reference/api/errors                                                                                                     | 2026-12-07 |
| Error codes               | `SAME_ACCOUNT` (400), `ACCOUNT_NOT_FOUND` (404), `VALIDATION_ERROR` (400)                                                       | Splitting not-found by side (TigerBeetle `debit_/credit_account_not_found`)                                                    | TigerBeetle `accounts_must_be_different`; Formance and Stripe use 404 for a missing resource. One not-found code is enough while the message names the id                                                                 | https://docs.tigerbeetle.com/reference/requests/create_transfers/ ; https://docs.formance.com/reference/api/errors ; https://docs.stripe.com/error-codes                                | 2026-12-07 |
| Error body                | `{ "error": { "code", "message" } }`, code stable, message free text                                                            | Stripe's full object (`type`, `param`, `doc_url`)                                                                              | Formance: stable `errorCode`, unstable `errorMessage`. Stripe nests under `error`. We take the nesting and the stable/free split                                                                                          | https://docs.stripe.com/api/errors ; https://docs.formance.com/reference/api/errors                                                                                                     | 2026-12-07 |
| Deposit model             | Direct credit to the account                                                                                                    | Double-entry from a hidden external account                                                                                    | ⚑ against practice (unverified): no first-party page found on deposit modelling (Blnk docs timed out). Direct credit is the smallest thing that meets the task                                                            | —                                                                                                                                                                                       | 2026-12-07 |
| HTTP testing              | `app.request()` against the Hono app, no server process                                                                         | `Bun.serve` + `fetch` in tests                                                                                                 | Hono documents `request` for testing                                                                                                                                                                                      | https://hono.dev/docs/api/hono                                                                                                                                                          | 2026-12-07 |
| Error and request logging | `app.onError` → 500 for unexpected errors; `hono/logger` for one line per request                                               | try/catch per route; custom logger                                                                                             | Both documented Hono built-ins                                                                                                                                                                                            | https://hono.dev/docs/api/hono ; https://hono.dev/docs/middleware/builtin/logger                                                                                                        | 2026-12-07 |

No page above showed a last-updated date, so the 12-month recency of the practice sources is unconfirmed.

## Invariants

1. A balance is an integer in `0 … 9007199254740991` paise. Enforced by: `CHECK (balance >= 0 AND balance <= 9007199254740991)`, the conditional debit, the conditional deposit.
2. An amount is an integer in `1 … 9007199254740991`. Enforced by: the zod validator, before any SQL runs.
3. A transfer changes both balances or neither. Enforced by: one `IMMEDIATE` transaction; each leg must change exactly one row, else throw and roll back.
4. The sum of all balances changes only by deposits. Follows from 3: a transfer subtracts and adds the same amount.
5. A refused request changes no balance.

## Entities

```sql
CREATE TABLE IF NOT EXISTS accounts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  balance    INTEGER NOT NULL DEFAULT 0
             CHECK (balance >= 0 AND balance <= 9007199254740991),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
```

<!-- deferred: no transfers table, so no history. Ceiling: balances cannot be audited. Upgrade trigger: idempotency (v2) needs a stored record per request. -->

## Workflows

1. **Create account.** Client → `POST /accounts` → a new account with balance 0.
2. **Deposit.** Client → `POST /accounts/:id/deposits` with an amount → balance rises by the amount. One statement: `UPDATE accounts SET balance = balance + ? WHERE id = ? AND balance <= 9007199254740991 - ?`. Zero rows changed: unknown account (404) or ceiling (422), told apart by a lookup.
3. **Transfer.** Client → `POST /transfers` with `from`, `to`, amount → `from` falls, `to` rises by the amount. **One `IMMEDIATE` transaction:** check both accounts exist; debit `from` with `AND balance >= ?` (0 rows = `INSUFFICIENT_FUNDS`); credit `to` with the ceiling guard (0 rows = `BALANCE_LIMIT_EXCEEDED`). Any refusal throws inside the transaction, so nothing is written.
4. **Read balance.** Client → `GET /accounts/:id` → the account's id and balance.

## API

| Method | Path                     | Body                                     | Success                                                                                            | Errors (status, code)                                                                                                       |
| ------ | ------------------------ | ---------------------------------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `POST` | `/accounts`              | none                                     | `201 { "id": 1, "balance": 0 }`                                                                    | —                                                                                                                           |
| `GET`  | `/accounts/:id`          | —                                        | `200 { "id": 1, "balance": 5000 }`                                                                 | 400 `VALIDATION_ERROR`, 404 `ACCOUNT_NOT_FOUND`                                                                             |
| `POST` | `/accounts/:id/deposits` | `{ "amount": 5000 }`                     | `200 { "id": 1, "balance": 5000 }`                                                                 | 400 `VALIDATION_ERROR`, 404 `ACCOUNT_NOT_FOUND`, 422 `BALANCE_LIMIT_EXCEEDED`                                               |
| `POST` | `/transfers`             | `{ "from": 1, "to": 2, "amount": 2500 }` | `200 { "from": { "id": 1, "balance": 2500 }, "to": { "id": 2, "balance": 2500 }, "amount": 2500 }` | 400 `VALIDATION_ERROR`, 400 `SAME_ACCOUNT`, 404 `ACCOUNT_NOT_FOUND`, 422 `INSUFFICIENT_FUNDS`, 422 `BALANCE_LIMIT_EXCEEDED` |

- Error body: `{ "error": { "code": "...", "message": "..." } }`. Clients switch on `code`.
- `VALIDATION_ERROR`: malformed JSON, missing field, an `amount`/`from`/`to` that is not an integer in range, or an `:id` that is not a positive integer.
- `ACCOUNT_NOT_FOUND` on a transfer names the missing id in `message`. `SAME_ACCOUNT` is checked before existence.
- Any other error is `500 { "error": { "code": "INTERNAL_ERROR", ... } }` with the stack in the server log, never in the body.
- Transfer returns 200, not 201: no transfer resource exists in v1.
- No endpoint accepts `Idempotency-Key` in v1.

## Not in v1

- **Idempotency keys** — stretch increment v2. Stripe and Formance return 409 for a reused key; that is the planned shape.
- **Concurrency test** — stretch increment v3. v1 already runs transfers in `IMMEDIATE` transactions; v3 proves it under load.
- **Restart test** — stretch increment v4. v1 already writes to a file at `DB_PATH`; v4 proves it survives.
- **Transfer history / ledger entries** — no endpoint reads them; balances are enough for the task.
- **Double-entry deposits from an external account** — direct credit meets the task (see research).
- **Currency per account** — the task fixes one unit, paise.
- **Pending / two-phase transfers, overdraft limits, account closing** — category features (TigerBeetle) the task does not ask for.
- **JSON body for unknown routes** — `GET /nope` returns Hono's default `404` with `text/plain` `404 Not Found`, not the error body. Found by QA 2026-12-07. Needs a new code (e.g. `ROUTE_NOT_FOUND`), so it is a contract change for a later increment.
- **List endpoints, pagination, auth** — out of scope for the task.

## Check

1. Create → `201 { id, balance: 0 }`; `GET` it → `200 { id, balance: 0 }`.
2. Create A; deposit 10000 into A → `200 { balance: 10000 }`; `GET` A → 10000.
3. **Transfer that works:** A = 10000, B = 0; transfer 3000 A→B → `200`; A = 7000, B = 3000; total still 10000.
4. **Transfer refused:** A = 7000, B = 3000; transfer 50000 A→B → `422 INSUFFICIENT_FUNDS`; A = 7000, B = 3000.
5. Transfer exactly A's balance → `200`, A = 0.
6. Transfer A→A → `400 SAME_ACCOUNT`; A unchanged.
7. Transfer from or to an unknown id → `404 ACCOUNT_NOT_FOUND`; the other account unchanged.
8. Amounts `0`, `-1`, `1.5`, `"100"`, missing, `9007199254740992` on deposit and transfer → `400 VALIDATION_ERROR`; balances unchanged.
9. `GET /accounts/abc`, `GET /accounts/0` → `400 VALIDATION_ERROR`; `GET /accounts/999` → `404 ACCOUNT_NOT_FOUND`.
10. Deposit into unknown id → `404 ACCOUNT_NOT_FOUND`.
11. A = 9007199254740991 − 10; deposit 11 → `422 BALANCE_LIMIT_EXCEEDED`; A unchanged. Same for a transfer credit that would cross the ceiling.
12. Malformed JSON body → `400 VALIDATION_ERROR`.

## Verification plan

- **Repository tests** (`bun test`, real SQLite `:memory:`): conditional debit returns `changes === 0` on overdraft; CHECK rejects a direct negative write; transfer rolls back the debit when the credit leg fails.
- **Handler tests:** each declared error code from Check 4, 6, 7, 10, 11.
- **Route tests** via `app.request()`: every Check scenario, status and body.
- **Bite checks:** remove `AND balance >= ?` → Check 4 must go red (CHECK then throws → 500, not 422); split the transaction → the rollback test must go red.
- **QA** against `bun run dev` on `output/qa/qa.sqlite`: every row above over real HTTP, each matched to its `hono/logger` line.
- Concurrency and restart: not in v1 (see above).
