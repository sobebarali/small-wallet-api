import type { typePayload, typeResultData } from "../types/get.accounts";

export default async function get({
	id,
}: typePayload): Promise<typeResultData> {
	// TODO: Replace with your data access and return typeResultData.
	// To return an error, throw a Refusal (from '../../../errors'):
	//   throw new Refusal({ code: 'NOT_FOUND', message: 'Accounts not found', statusCode: 404 });
	const received = Object.keys({ id }).join(", ");

	throw new Error(
		`get accounts repository is not implemented (received: ${received})`,
	);
}
