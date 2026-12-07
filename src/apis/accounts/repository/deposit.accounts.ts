import type { Database } from "bun:sqlite";
import { idempotent } from "../../idempotency";
import type { typePayload, typeResultData } from "../types/deposit.accounts";
import { creditAccount } from "./credit.accounts";
import { findAccount } from "./find.accounts";

export default async function deposit({
	db,
	id,
	amount,
	idempotencyKey,
}: typePayload & { db: Database }): Promise<typeResultData> {
	return idempotent(
		db,
		idempotencyKey,
		`deposit ${JSON.stringify({ id, amount })}`,
		() =>
			db
				.transaction(() => {
					findAccount(db, id);
					creditAccount(db, id, amount);
					return findAccount(db, id);
				})
				.immediate(),
	);
}
