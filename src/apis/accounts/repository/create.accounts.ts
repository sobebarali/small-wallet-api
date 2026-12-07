import type { typeResultData } from "../types/create.accounts";

export default async function create(): Promise<typeResultData> {
	// TODO: Replace with your data access and return typeResultData.
	// To return an error, throw a Refusal (from '../../../errors'):
	//   throw new Refusal({ code: 'NOT_FOUND', message: 'Accounts not found', statusCode: 404 });
	throw new Error("create accounts repository is not implemented");
}
