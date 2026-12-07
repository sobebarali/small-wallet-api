import type { Database } from "bun:sqlite";
import { Refusal } from "../../../errors";
import type { typeAccount } from "../types/accounts";

/** Reads one account, or refuses with ACCOUNT_NOT_FOUND. Shared by every op that names an account. */
export function findAccount(db: Database, id: number): typeAccount {
	const account = db
		.query("SELECT id, balance FROM accounts WHERE id = $id")
		.get({ id }) as typeAccount | null;
	if (!account) {
		throw new Refusal({
			code: "ACCOUNT_NOT_FOUND",
			message: `Account ${id} not found`,
			statusCode: 404,
		});
	}
	return account;
}
