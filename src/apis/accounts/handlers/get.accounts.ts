import type { AppContext } from "../../../context";
import { Refusal } from "../../../errors";
import get from "../repository/get.accounts";
import type {
	typePayload,
	typeResult,
	typeResultError,
} from "../types/get.accounts";

export default async function getAccountsHandler({
	id,
	context,
}: typePayload & { context: AppContext }): Promise<typeResult> {
	try {
		const data = await get({ db: context.db, id });

		return { data, error: null };
	} catch (error) {
		if (error instanceof Refusal) {
			return { data: null, error: error.error as typeResultError };
		}

		throw error;
	}
}
