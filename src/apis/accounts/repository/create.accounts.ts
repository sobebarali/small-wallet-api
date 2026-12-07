import type { Database } from "bun:sqlite";
import type { typeResultData } from "../types/create.accounts";

export default async function create({
	db,
}: {
	db: Database;
}): Promise<typeResultData> {
	return db
		.query("INSERT INTO accounts DEFAULT VALUES RETURNING id, balance")
		.get() as typeResultData;
}
