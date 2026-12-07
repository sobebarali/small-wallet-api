import type { Database } from "bun:sqlite";
import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { plan, type Sent } from "./concurrency.worker";
import { openDb } from "./db";
import { createApp } from "./index";

const ACCOUNTS = 10;
const SEED = 10000;

const dirs: string[] = [];
afterAll(() => {
	for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

const post = (
	app: ReturnType<typeof createApp>,
	path: string,
	body?: unknown,
) =>
	app.request(path, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: body === undefined ? undefined : JSON.stringify(body),
	});

/** ACCOUNTS accounts with ids 1..ACCOUNTS, each at SEED paise. */
const seed = async (app: ReturnType<typeof createApp>) => {
	for (let i = 1; i <= ACCOUNTS; i++) {
		await post(app, "/accounts");
		await post(app, `/accounts/${i}/deposits`, { amount: SEED });
	}
};

const balances = (db: Database) =>
	db.query("SELECT id, balance FROM accounts ORDER BY id").all() as {
		id: number;
		balance: number;
	}[];

/** Jepsen bank invariants plus per-account reconciliation against the 200 answers. */
const expectBankHolds = (db: Database, sent: Sent[]) => {
	const statuses = new Set(sent.map((s) => s.status));
	expect([...statuses].filter((s) => s !== 200 && s !== 422)).toEqual([]);
	for (const s of sent.filter((s) => s.status === 422)) {
		expect(s.body).toMatchObject({ error: { code: "INSUFFICIENT_FUNDS" } });
	}

	const expected = new Map<number, number>();
	for (let i = 1; i <= ACCOUNTS; i++) expected.set(i, SEED);
	for (const s of sent.filter((s) => s.status === 200)) {
		expected.set(s.from, (expected.get(s.from) as number) - s.amount);
		expected.set(s.to, (expected.get(s.to) as number) + s.amount);
	}

	const rows = balances(db);
	expect(rows.reduce((sum, r) => sum + r.balance, 0)).toBe(ACCOUNTS * SEED);
	expect(rows.every((r) => r.balance >= 0)).toBe(true);
	expect(rows.map((r) => [r.id, r.balance])).toEqual([...expected.entries()]);
};

/** Spawns one worker per seed on dbPath, all starting at the same moment. */
const spawnWorkers = (
	dbPath: string,
	mode: string,
	seeds: number[],
	count: number,
) => {
	const startAt = Date.now() + 500;
	return seeds.map((s) =>
		Bun.spawn(
			[
				"bun",
				join(import.meta.dir, "concurrency.worker.ts"),
				dbPath,
				String(startAt),
				mode,
				String(s),
				String(count),
				String(ACCOUNTS),
			],
			{ stdout: "pipe", stderr: "inherit" },
		),
	);
};

/** The worker's results are its last stdout line; hono/logger lines come before. */
const results = async (proc: ReturnType<typeof Bun.spawn>) => {
	const out = await new Response(proc.stdout as ReadableStream).text();
	expect(await proc.exited).toBe(0);
	return JSON.parse(out.trim().split("\n").at(-1) as string) as Sent[];
};

const fileDb = () => {
	const dir = mkdtempSync(join(tmpdir(), "wallet-concurrency-"));
	dirs.push(dir);
	return join(dir, "wallet.sqlite");
};

describe("21. concurrent transfers in one process", () => {
	test("500 transfers at once: no money appears or disappears", async () => {
		const db = openDb(":memory:");
		const app = createApp(db);
		await seed(app);
		const transfers = plan(21, 500, ACCOUNTS);
		const sent = await Promise.all(
			transfers.map(async (t) => {
				const res = await post(app, "/transfers", t);
				return { ...t, status: res.status, body: await res.json() };
			}),
		);
		expect(sent.some((s) => s.status === 422)).toBe(true); // the run reaches the overdraft guard
		expectBankHolds(db, sent);
	});
});

describe("22. concurrent transfers across processes", () => {
	test("8 processes × 300 transfers on one file: every read sums to the total", async () => {
		const path = fileDb();
		const db = openDb(path);
		await seed(createApp(db));

		const procs = spawnWorkers(path, "random", [1, 2, 3, 4, 5, 6, 7, 8], 300);
		let running = true;
		const reads: { s: number; m: number }[] = [];
		const done = Promise.all(procs.map(results)).finally(() => {
			running = false;
		});
		while (running) {
			reads.push(
				db
					.query("SELECT sum(balance) AS s, min(balance) AS m FROM accounts")
					.get() as {
					s: number;
					m: number;
				},
			);
			await Bun.sleep(1);
		}
		const sent = (await done).flat();

		expect(sent.length).toBe(8 * 300);
		expect(reads.length).toBeGreaterThan(10);
		expect(reads.filter((r) => r.s !== ACCOUNTS * SEED || r.m < 0)).toEqual([]);
		expectBankHolds(db, sent);
	}, 30000);
});

describe("23. same idempotency key across processes", () => {
	test("8 processes send one keyed transfer at once: one effect, one answer", async () => {
		const path = fileDb();
		const db = openDb(path);
		await seed(createApp(db));

		const sent = (
			await Promise.all(
				spawnWorkers(path, "keyed", [1, 2, 3, 4, 5, 6, 7, 8], 1).map(results),
			)
		).flat();

		expect(sent.map((s) => s.status)).toEqual(Array(8).fill(200));
		expect(new Set(sent.map((s) => JSON.stringify(s.body))).size).toBe(1);
		expect(balances(db).slice(0, 2)).toEqual([
			{ id: 1, balance: SEED - 700 },
			{ id: 2, balance: SEED + 700 },
		]);
	}, 30000);
});
