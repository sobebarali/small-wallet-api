import type { Database } from "bun:sqlite";
import { type Context, Hono } from "hono";
import { logger } from "hono/logger";
import createAccount from "./apis/accounts/handlers/create.accounts";
import deposit from "./apis/accounts/handlers/deposit.accounts";
import getAccount from "./apis/accounts/handlers/get.accounts";
import { validatePayload as validateDeposit } from "./apis/accounts/validators/deposit.accounts";
import { validatePayload as validateGet } from "./apis/accounts/validators/get.accounts";
import createTransfer from "./apis/transfers/handlers/create.transfers";
import { validatePayload as validateTransfer } from "./apis/transfers/validators/create.transfers";

type Result<T> =
	| { data: T; error: null }
	| {
			data: null;
			error: { code: string; message: string; statusCode: number };
	  };

type Status = 200 | 201 | 400 | 404 | 422 | 500;

const fail = (c: Context, status: Status, code: string, message: string) =>
	c.json({ error: { code, message } }, status);

const invalid = (c: Context, message = "Request is not valid") =>
	fail(c, 400, "VALIDATION_ERROR", message);

/** Sends `data` with the success status, or the handler's error with its own status. */
const reply = <T>(c: Context, result: Result<T>, okStatus: Status = 200) =>
	result.error
		? fail(
				c,
				result.error.statusCode as Status,
				result.error.code,
				result.error.message,
			)
		: c.json(result.data, okStatus);

/** A path id is digits only; anything else becomes NaN and fails validation. */
const pathId = (raw: string) => (/^\d+$/.test(raw) ? Number(raw) : Number.NaN);

/** The JSON body, or undefined when it is missing or malformed. */
const body = async (
	c: Context,
): Promise<Record<string, unknown> | undefined> => {
	try {
		const parsed = await c.req.json();
		return parsed && typeof parsed === "object" ? parsed : undefined;
	} catch {
		return undefined; // malformed or empty JSON: the validator reports it as VALIDATION_ERROR
	}
};

/** Builds the HTTP app on an open database. */
export function createApp(db: Database) {
	const context = { db };
	const app = new Hono();

	app.use(logger());

	app.onError((err, c) => {
		console.error(err);
		return fail(c, 500, "INTERNAL_ERROR", "Something went wrong");
	});

	app.post("/accounts", async (c) =>
		reply(c, await createAccount({ context }), 201),
	);

	app.get("/accounts/:id", async (c) => {
		const input = validateGet({ id: pathId(c.req.param("id")) });
		if (!input.success)
			return invalid(c, "Account id must be a positive integer");
		return reply(c, await getAccount({ ...input.data, context }));
	});

	app.post("/accounts/:id/deposits", async (c) => {
		const input = validateDeposit({
			...(await body(c)),
			id: pathId(c.req.param("id")),
			idempotencyKey: c.req.header("Idempotency-Key"),
		});
		if (!input.success)
			return invalid(
				c,
				"amount must be an integer number of paise above 0; Idempotency-Key 1–255 characters",
			);
		return reply(c, await deposit({ ...input.data, context }));
	});

	app.post("/transfers", async (c) => {
		const input = validateTransfer({
			...(await body(c)),
			idempotencyKey: c.req.header("Idempotency-Key"),
		});
		if (!input.success)
			return invalid(
				c,
				"from, to and amount must be positive integers; Idempotency-Key 1–255 characters",
			);
		return reply(c, await createTransfer({ ...input.data, context }));
	});

	return app;
}
