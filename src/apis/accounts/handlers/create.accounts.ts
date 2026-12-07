import type { AppContext } from "../../../context";
import { Refusal } from "../../../errors";
import create from "../repository/create.accounts";
import type { typeResult, typeResultError } from "../types/create.accounts";

export default async function createAccountsHandler(_input: {
	context: AppContext;
}): Promise<typeResult> {
	try {
		const data = await create();

		return { data, error: null };
	} catch (error) {
		if (error instanceof Refusal) {
			return { data: null, error: error.error as typeResultError };
		}

		throw error;
	}
}
