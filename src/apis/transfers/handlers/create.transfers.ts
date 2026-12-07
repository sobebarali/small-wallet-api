import type { AppContext } from "../../../context";
import { Refusal } from "../../../errors";
import create from "../repository/create.transfers";
import type {
	typePayload,
	typeResult,
	typeResultError,
} from "../types/create.transfers";

export default async function createTransfersHandler({
	from,
	to,
	amount,
	idempotencyKey,
	context,
}: typePayload & { context: AppContext }): Promise<typeResult> {
	try {
		const data = await create({
			db: context.db,
			from,
			to,
			amount,
			idempotencyKey,
		});

		return { data, error: null };
	} catch (error) {
		if (error instanceof Refusal) {
			return { data: null, error: error.error as typeResultError };
		}

		throw error;
	}
}
