import { describe, expect, test } from "bun:test";
import { openDb } from "../../../db";
import { Refusal } from "../../../errors";
import get from "./get.accounts";

describe("get account (repository)", () => {
	test("returns id and balance", async () => {
		const db = openDb(":memory:");
		db.run("INSERT INTO accounts (balance) VALUES (5000)");
		expect(await get({ db, id: 1 })).toEqual({ id: 1, balance: 5000 });
	});

	test("unknown id is refused with ACCOUNT_NOT_FOUND 404", async () => {
		const db = openDb(":memory:");
		const error = await get({ db, id: 999 }).catch((e) => e);
		expect(error).toBeInstanceOf(Refusal);
		expect(error.error).toMatchObject({
			code: "ACCOUNT_NOT_FOUND",
			statusCode: 404,
		});
	});
});
