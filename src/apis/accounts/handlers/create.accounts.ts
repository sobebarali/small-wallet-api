import type { AppContext } from "../../../context";
import { Refusal } from "../../../errors";
import create from "../repository/create.accounts";
import type { typeResult, typeResultError } from "../types/create.accounts";

export default async function createAccountsHandler({
	context,
}: {
	context: AppContext;
}): Promise<typeResult> {
	try {
		const data = await create({ db: context.db });

		return { data, error: null };
	} catch (error) {
		if (error instanceof Refusal) {
			return { data: null, error: error.error as typeResultError };
		}

		throw error;
	}
}
