import type { typePayload, typeResultData } from "../types/deposit.accounts";

export default async function deposit({
	id,
	amount,
}: typePayload): Promise<typeResultData> {
	// TODO: Replace with your data access and return typeResultData.
	// To return an error, throw a Refusal (from '../../../errors'):
	//   throw new Refusal({ code: 'NOT_FOUND', message: 'Accounts not found', statusCode: 404 });
	const received = Object.keys({ id, amount }).join(", ");

	throw new Error(
		`deposit accounts repository is not implemented (received: ${received})`,
	);
}
