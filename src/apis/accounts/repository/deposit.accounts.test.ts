import { describe, expect, test } from "bun:test";
import { MAX_BALANCE, openDb } from "../../../db";
import { Refusal } from "../../../errors";
import deposit from "./deposit.accounts";

const balanceOf = (db: ReturnType<typeof openDb>, id: number) =>
	(
		db.query("SELECT balance FROM accounts WHERE id = ?").get(id) as {
			balance: number;
		}
	).balance;

describe("deposit (repository)", () => {
	test("adds the amount and returns the new balance", async () => {
		const db = openDb(":memory:");
		db.run("INSERT INTO accounts DEFAULT VALUES");
		expect(await deposit({ db, id: 1, amount: 10000 })).toEqual({
			id: 1,
			balance: 10000,
		});
		expect(await deposit({ db, id: 1, amount: 1 })).toEqual({
			id: 1,
			balance: 10001,
		});
	});

	test("unknown id is refused with ACCOUNT_NOT_FOUND 404", async () => {
		const db = openDb(":memory:");
		const error = await deposit({ db, id: 999, amount: 1 }).catch((e) => e);
		expect(error).toBeInstanceOf(Refusal);
		expect(error.error).toMatchObject({
			code: "ACCOUNT_NOT_FOUND",
			statusCode: 404,
		});
	});

	test("crossing MAX_BALANCE is refused with BALANCE_LIMIT_EXCEEDED 422, balance unchanged", async () => {
		const db = openDb(":memory:");
		db.run("INSERT INTO accounts (balance) VALUES (?)", [MAX_BALANCE - 10]);
		const error = await deposit({ db, id: 1, amount: 11 }).catch((e) => e);
		expect(error).toBeInstanceOf(Refusal);
		expect(error.error).toMatchObject({
			code: "BALANCE_LIMIT_EXCEEDED",
			statusCode: 422,
		});
		expect(balanceOf(db, 1)).toBe(MAX_BALANCE - 10);
	});

	test("reaching MAX_BALANCE exactly is allowed", async () => {
		const db = openDb(":memory:");
		db.run("INSERT INTO accounts (balance) VALUES (?)", [MAX_BALANCE - 10]);
		expect(await deposit({ db, id: 1, amount: 10 })).toEqual({
			id: 1,
			balance: MAX_BALANCE,
		});
	});
});
