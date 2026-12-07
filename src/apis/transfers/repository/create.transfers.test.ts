import type { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { MAX_BALANCE, openDb } from "../../../db";
import { Refusal } from "../../../errors";
import create from "./create.transfers";

/** Opens a database with accounts 1..n at the given balances. */
const seed = (...balances: number[]) => {
	const db = openDb(":memory:");
	for (const balance of balances) {
		db.run("INSERT INTO accounts (balance) VALUES (?)", [balance]);
	}
	return db;
};

const balances = (db: Database) =>
	(
		db.query("SELECT balance FROM accounts ORDER BY id").all() as {
			balance: number;
		}[]
	).map((r) => r.balance);

const refusalOf = (p: Promise<unknown>) =>
	p.then(
		() => {
			throw new Error("expected a refusal");
		},
		(e) => {
			expect(e).toBeInstanceOf(Refusal);
			return (e as Refusal).error;
		},
	);

describe("transfer (repository)", () => {
	test("moves the amount and returns both balances; total unchanged", async () => {
		const db = seed(10000, 0);
		expect(await create({ db, from: 1, to: 2, amount: 3000 })).toEqual({
			from: { id: 1, balance: 7000 },
			to: { id: 2, balance: 3000 },
			amount: 3000,
		});
		expect(balances(db)).toEqual([7000, 3000]);
	});
});

describe("transfer refused for insufficient funds (repository)", () => {
	test("amount above balance: INSUFFICIENT_FUNDS 422, both balances unchanged", async () => {
		const db = seed(7000, 3000);
		expect(
			await refusalOf(create({ db, from: 1, to: 2, amount: 50000 })),
		).toMatchObject({ code: "INSUFFICIENT_FUNDS", statusCode: 422 });
		expect(balances(db)).toEqual([7000, 3000]);
	});

	test("amount equal to balance is allowed and leaves 0", async () => {
		const db = seed(7000, 0);
		await create({ db, from: 1, to: 2, amount: 7000 });
		expect(balances(db)).toEqual([0, 7000]);
	});
});

describe("transfer refused for a bad account (repository)", () => {
	test("same account: SAME_ACCOUNT 400, balance unchanged", async () => {
		const db = seed(5000);
		expect(
			await refusalOf(create({ db, from: 1, to: 1, amount: 100 })),
		).toMatchObject({ code: "SAME_ACCOUNT", statusCode: 400 });
		expect(balances(db)).toEqual([5000]);
	});

	test("unknown from: ACCOUNT_NOT_FOUND 404 naming it", async () => {
		const db = seed(5000);
		const error = await refusalOf(create({ db, from: 9, to: 1, amount: 100 }));
		expect(error).toMatchObject({ code: "ACCOUNT_NOT_FOUND", statusCode: 404 });
		expect(error.message).toContain("9");
		expect(balances(db)).toEqual([5000]);
	});

	test("unknown to: ACCOUNT_NOT_FOUND 404 naming it; from not debited", async () => {
		const db = seed(5000);
		const error = await refusalOf(create({ db, from: 1, to: 9, amount: 100 }));
		expect(error).toMatchObject({ code: "ACCOUNT_NOT_FOUND", statusCode: 404 });
		expect(error.message).toContain("9");
		expect(balances(db)).toEqual([5000]);
	});
});

describe("transfer is all or nothing (repository)", () => {
	test("credit past MAX_BALANCE: BALANCE_LIMIT_EXCEEDED 422 and the debit rolls back", async () => {
		const db = seed(100, MAX_BALANCE - 10);
		expect(
			await refusalOf(create({ db, from: 1, to: 2, amount: 11 })),
		).toMatchObject({ code: "BALANCE_LIMIT_EXCEEDED", statusCode: 422 });
		expect(balances(db)).toEqual([100, MAX_BALANCE - 10]);
	});
});
