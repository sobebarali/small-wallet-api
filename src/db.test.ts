import { describe, expect, test } from "bun:test";
import { openDb } from "./db";

describe("schema", () => {
	test("a new account starts at balance 0", () => {
		const db = openDb(":memory:");
		db.run("INSERT INTO accounts DEFAULT VALUES");
		expect(db.query("SELECT id, balance FROM accounts").get()).toEqual({
			id: 1,
			balance: 0,
		});
	});

	test("CHECK refuses a negative balance", () => {
		const db = openDb(":memory:");
		db.run("INSERT INTO accounts DEFAULT VALUES");
		expect(() =>
			db.run("UPDATE accounts SET balance = -1 WHERE id = 1"),
		).toThrow(/CHECK constraint failed/);
	});

	test("CHECK refuses a balance above Number.MAX_SAFE_INTEGER", () => {
		const db = openDb(":memory:");
		db.run("INSERT INTO accounts DEFAULT VALUES");
		expect(() =>
			db.run("UPDATE accounts SET balance = 9007199254740992 WHERE id = 1"),
		).toThrow(/CHECK constraint failed/);
	});

	test("strict mode refuses a missing parameter instead of binding NULL", () => {
		const db = openDb(":memory:");
		expect(() =>
			db.query("SELECT $id AS id").get({} as Record<string, number>),
		).toThrow();
	});

	test("(v2) idempotency_keys: key is the primary key", () => {
		const db = openDb(":memory:");
		const insert = () =>
			db.run(
				"INSERT INTO idempotency_keys (key, fingerprint, outcome) VALUES ('k', 'f', '{}')",
			);
		insert();
		expect(insert).toThrow(/UNIQUE constraint failed/);
	});

	test("(v2) idempotency_keys: key length must be 1..255", () => {
		const db = openDb(":memory:");
		const insert = (key: string) =>
			db
				.query(
					"INSERT INTO idempotency_keys (key, fingerprint, outcome) VALUES ($key, 'f', '{}')",
				)
				.run({ key });
		expect(() => insert("")).toThrow(/CHECK constraint failed/);
		expect(() => insert("x".repeat(256))).toThrow(/CHECK constraint failed/);
		insert("x".repeat(255));
	});
});
