import { describe, expect, test } from "bun:test";
import { openDb } from "../../../db";
import create from "./create.accounts";
import deposit from "./deposit.accounts";
import get from "./get.accounts";

describe("accounts handlers", () => {
	test("create, deposit, get return { data, error: null }", async () => {
		const context = { db: openDb(":memory:") };
		expect(await create({ context })).toEqual({
			data: { id: 1, balance: 0 },
			error: null,
		});
		expect(await deposit({ context, id: 1, amount: 500 })).toEqual({
			data: { id: 1, balance: 500 },
			error: null,
		});
		expect(await get({ context, id: 1 })).toEqual({
			data: { id: 1, balance: 500 },
			error: null,
		});
	});

	test("a refusal comes back as error, not a throw", async () => {
		const context = { db: openDb(":memory:") };
		const result = await get({ context, id: 404 });
		expect(result.data).toBeNull();
		expect(result.error).toMatchObject({
			code: "ACCOUNT_NOT_FOUND",
			statusCode: 404,
		});
		expect(await deposit({ context, id: 404, amount: 1 })).toMatchObject({
			data: null,
			error: { code: "ACCOUNT_NOT_FOUND" },
		});
	});
});
