import type { Database } from "bun:sqlite";
import { MAX_BALANCE } from "../../../db";
import { Refusal } from "../../../errors";

/**
 * Adds `amount` to an existing account unless the balance would pass
 * MAX_BALANCE. Checks only the ceiling: the caller proves the account exists.
 */
export function creditAccount(db: Database, id: number, amount: number): void {
	const { changes } = db
		.query(
			"UPDATE accounts SET balance = balance + $amount WHERE id = $id AND balance <= $max - $amount",
		)
		.run({ id, amount, max: MAX_BALANCE });
	if (changes !== 1) {
		throw new Refusal({
			code: "BALANCE_LIMIT_EXCEEDED",
			message: `Account ${id} cannot hold more than ${MAX_BALANCE} paise`,
			statusCode: 422,
		});
	}
}
