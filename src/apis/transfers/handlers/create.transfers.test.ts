import { describe, expect, test } from "bun:test";
import { openDb } from "../../../db";
import create from "./create.transfers";

describe("transfer handler", () => {
	test("success returns data; insufficient funds returns error", async () => {
		const db = openDb(":memory:");
		db.run("INSERT INTO accounts (balance) VALUES (1000), (0)");
		const context = { db };
		expect(await create({ context, from: 1, to: 2, amount: 400 })).toEqual({
			data: {
				from: { id: 1, balance: 600 },
				to: { id: 2, balance: 400 },
				amount: 400,
			},
			error: null,
		});
		expect(
			await create({ context, from: 1, to: 2, amount: 601 }),
		).toMatchObject({
			data: null,
			error: { code: "INSUFFICIENT_FUNDS", statusCode: 422 },
		});
	});
});
