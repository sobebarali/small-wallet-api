import { describe, expect, test } from "bun:test";
import { openDb } from "../../../db";
import create from "./create.accounts";

describe("create account (repository)", () => {
	test("inserts an account at balance 0 and returns it", async () => {
		const db = openDb(":memory:");
		expect(await create({ db })).toEqual({ id: 1, balance: 0 });
		expect(await create({ db })).toEqual({ id: 2, balance: 0 });
	});
});
