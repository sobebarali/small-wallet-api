import { beforeEach, describe, expect, test } from "bun:test";
import { MAX_BALANCE, openDb } from "./db";
import { createApp } from "./index";

let app: ReturnType<typeof createApp>;

beforeEach(() => {
	app = createApp(openDb(":memory:"));
});

const post = (path: string, body?: unknown) =>
	app.request(path, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: body === undefined ? undefined : JSON.stringify(body),
	});

const json = async (res: Response) => ({
	status: res.status,
	body: await res.json(),
});

const newAccount = async (balance = 0) => {
	const { id } = await (await post("/accounts")).json();
	if (balance > 0) await post(`/accounts/${id}/deposits`, { amount: balance });
	return id as number;
};

const balanceOf = async (id: number) =>
	(await (await app.request(`/accounts/${id}`)).json()).balance;

describe("1. create account", () => {
	test("POST /accounts → 201 at balance 0; GET reads it back", async () => {
		expect(await json(await post("/accounts"))).toEqual({
			status: 201,
			body: { id: 1, balance: 0 },
		});
		expect(await json(await app.request("/accounts/1"))).toEqual({
			status: 200,
			body: { id: 1, balance: 0 },
		});
	});
});

describe("2. deposit", () => {
	test("deposit 10000 → 200 with new balance", async () => {
		const a = await newAccount();
		expect(
			await json(await post(`/accounts/${a}/deposits`, { amount: 10000 })),
		).toEqual({ status: 200, body: { id: a, balance: 10000 } });
		expect(await balanceOf(a)).toBe(10000);
	});

	test("unknown account → 404 ACCOUNT_NOT_FOUND", async () => {
		const res = await json(await post("/accounts/999/deposits", { amount: 1 }));
		expect(res.status).toBe(404);
		expect(res.body.error.code).toBe("ACCOUNT_NOT_FOUND");
	});

	test("crossing MAX_BALANCE → 422 BALANCE_LIMIT_EXCEEDED, balance unchanged", async () => {
		const a = await newAccount(MAX_BALANCE - 10);
		const res = await json(
			await post(`/accounts/${a}/deposits`, { amount: 11 }),
		);
		expect(res.status).toBe(422);
		expect(res.body.error.code).toBe("BALANCE_LIMIT_EXCEEDED");
		expect(await balanceOf(a)).toBe(MAX_BALANCE - 10);
	});
});

describe("3. transfer that works", () => {
	test("3000 A→B: 200, A 7000, B 3000, total unchanged", async () => {
		const a = await newAccount(10000);
		const b = await newAccount();
		expect(
			await json(await post("/transfers", { from: a, to: b, amount: 3000 })),
		).toEqual({
			status: 200,
			body: {
				from: { id: a, balance: 7000 },
				to: { id: b, balance: 3000 },
				amount: 3000,
			},
		});
		expect((await balanceOf(a)) + (await balanceOf(b))).toBe(10000);
	});

	test("exactly the whole balance leaves 0", async () => {
		const a = await newAccount(7000);
		const b = await newAccount();
		expect(
			(await post("/transfers", { from: a, to: b, amount: 7000 })).status,
		).toBe(200);
		expect(await balanceOf(a)).toBe(0);
	});
});

describe("4. transfer refused", () => {
	test("50000 from 7000: 422 INSUFFICIENT_FUNDS, both balances unchanged", async () => {
		const a = await newAccount(7000);
		const b = await newAccount(3000);
		const res = await json(
			await post("/transfers", { from: a, to: b, amount: 50000 }),
		);
		expect(res.status).toBe(422);
		expect(res.body.error.code).toBe("INSUFFICIENT_FUNDS");
		expect(await balanceOf(a)).toBe(7000);
		expect(await balanceOf(b)).toBe(3000);
	});

	test("same account → 400 SAME_ACCOUNT", async () => {
		const a = await newAccount(5000);
		const res = await json(
			await post("/transfers", { from: a, to: a, amount: 1 }),
		);
		expect(res.status).toBe(400);
		expect(res.body.error.code).toBe("SAME_ACCOUNT");
		expect(await balanceOf(a)).toBe(5000);
	});

	test("unknown from or to → 404 ACCOUNT_NOT_FOUND, other account unchanged", async () => {
		const a = await newAccount(5000);
		for (const body of [
			{ from: 999, to: a, amount: 1 },
			{ from: a, to: 999, amount: 1 },
		]) {
			const res = await json(await post("/transfers", body));
			expect(res.status).toBe(404);
			expect(res.body.error.code).toBe("ACCOUNT_NOT_FOUND");
		}
		expect(await balanceOf(a)).toBe(5000);
	});
});

describe("validation", () => {
	const badAmounts = [0, -1, 1.5, "100", null, MAX_BALANCE + 1];

	test.each(badAmounts)(
		"deposit amount %p → 400 VALIDATION_ERROR",
		async (amount) => {
			const a = await newAccount(100);
			const res = await json(await post(`/accounts/${a}/deposits`, { amount }));
			expect(res.status).toBe(400);
			expect(res.body.error.code).toBe("VALIDATION_ERROR");
			expect(await balanceOf(a)).toBe(100);
		},
	);

	test.each(badAmounts)(
		"transfer amount %p → 400 VALIDATION_ERROR",
		async (amount) => {
			const a = await newAccount(100);
			const b = await newAccount();
			const res = await json(
				await post("/transfers", { from: a, to: b, amount }),
			);
			expect(res.status).toBe(400);
			expect(res.body.error.code).toBe("VALIDATION_ERROR");
			expect(await balanceOf(a)).toBe(100);
		},
	);

	test("missing amount, missing body, malformed JSON → 400 VALIDATION_ERROR", async () => {
		const a = await newAccount();
		const responses = [
			await post(`/accounts/${a}/deposits`, {}),
			await post(`/accounts/${a}/deposits`),
			await post("/transfers", { from: a }),
			await app.request("/transfers", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: "{not json",
			}),
		];
		for (const res of responses) {
			const { status, body } = await json(res);
			expect(status).toBe(400);
			expect(body.error.code).toBe("VALIDATION_ERROR");
		}
	});

	test.each(["abc", "0", "-1", "1.5", "1e3"])(
		"GET /accounts/%s → 400 VALIDATION_ERROR",
		async (id) => {
			const res = await json(await app.request(`/accounts/${id}`));
			expect(res.status).toBe(400);
			expect(res.body.error.code).toBe("VALIDATION_ERROR");
		},
	);

	test("GET /accounts/999 → 404 ACCOUNT_NOT_FOUND", async () => {
		const res = await json(await app.request("/accounts/999"));
		expect(res.status).toBe(404);
		expect(res.body.error.code).toBe("ACCOUNT_NOT_FOUND");
	});
});

describe("unexpected errors", () => {
	test("→ 500 INTERNAL_ERROR without the stack in the body", async () => {
		const db = openDb(":memory:");
		db.run("DROP TABLE accounts");
		const broken = createApp(db);
		const res = await broken.request("/accounts", { method: "POST" });
		expect(res.status).toBe(500);
		const body = await res.json();
		expect(body.error.code).toBe("INTERNAL_ERROR");
		expect(JSON.stringify(body)).not.toContain("at ");
	});
});
