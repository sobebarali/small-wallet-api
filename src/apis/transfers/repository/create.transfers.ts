import type { Database } from "bun:sqlite";
import { Refusal } from "../../../errors";
import { creditAccount } from "../../accounts/repository/credit.accounts";
import { findAccount } from "../../accounts/repository/find.accounts";
import { idempotent } from "../../idempotency";
import type { typePayload, typeResultData } from "../types/create.transfers";

export default async function create({
	db,
	from,
	to,
	amount,
	idempotencyKey,
}: typePayload & { db: Database }): Promise<typeResultData> {
	return idempotent(
		db,
		idempotencyKey,
		`transfer ${JSON.stringify({ from, to, amount })}`,
		() => transfer(db, from, to, amount),
	);
}

function transfer(
	db: Database,
	from: number,
	to: number,
	amount: number,
): typeResultData {
	if (from === to) {
		throw new Refusal({
			code: "SAME_ACCOUNT",
			message: "Cannot transfer to the same account",
			statusCode: 400,
		});
	}
	// One IMMEDIATE transaction: the write lock is taken at BEGIN, and any
	// refusal below throws, so nothing is written unless both legs succeed.
	return db
		.transaction(() => {
			findAccount(db, from);
			findAccount(db, to);
			const debit = db
				.query(
					"UPDATE accounts SET balance = balance - $amount WHERE id = $id AND balance >= $amount",
				)
				.run({ id: from, amount });
			if (debit.changes !== 1) {
				throw new Refusal({
					code: "INSUFFICIENT_FUNDS",
					message: `Account ${from} has less than ${amount} paise`,
					statusCode: 422,
				});
			}
			creditAccount(db, to, amount);
			return { from: findAccount(db, from), to: findAccount(db, to), amount };
		})
		.immediate();
}
