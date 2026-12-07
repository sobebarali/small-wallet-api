import type { Database } from "bun:sqlite";
import type { typePayload, typeResultData } from "../types/get.accounts";
import { findAccount } from "./find.accounts";

export default async function get({
	db,
	id,
}: typePayload & { db: Database }): Promise<typeResultData> {
	return findAccount(db, id);
}
