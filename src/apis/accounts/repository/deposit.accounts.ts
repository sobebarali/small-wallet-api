import type { Database } from "bun:sqlite";
import type { typePayload, typeResultData } from "../types/deposit.accounts";
import { creditAccount } from "./credit.accounts";
import { findAccount } from "./find.accounts";

export default async function deposit({
	db,
	id,
	amount,
}: typePayload & { db: Database }): Promise<typeResultData> {
	return db
		.transaction(() => {
			findAccount(db, id);
			creditAccount(db, id, amount);
			return findAccount(db, id);
		})
		.immediate();
}
