import type { AppContext } from "../../../context";
import { Refusal } from "../../../errors";
import deposit from "../repository/deposit.accounts";
import type {
	typePayload,
	typeResult,
	typeResultError,
} from "../types/deposit.accounts";

export default async function depositAccountsHandler({
	id,
	amount,
	idempotencyKey,
	context,
}: typePayload & { context: AppContext }): Promise<typeResult> {
	try {
		const data = await deposit({ db: context.db, id, amount, idempotencyKey });

		return { data, error: null };
	} catch (error) {
		if (error instanceof Refusal) {
			return { data: null, error: error.error as typeResultError };
		}

		throw error;
	}
}
