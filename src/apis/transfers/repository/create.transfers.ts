import type { typePayload, typeResultData } from "../types/create.transfers";

export default async function create({
	from,
	to,
	amount,
}: typePayload): Promise<typeResultData> {
	// TODO: Replace with your data access and return typeResultData.
	// To return an error, throw a Refusal (from '../../../errors'):
	//   throw new Refusal({ code: 'NOT_FOUND', message: 'Transfers not found', statusCode: 404 });
	const received = Object.keys({ from, to, amount }).join(", ");

	throw new Error(
		`create transfers repository is not implemented (received: ${received})`,
	);
}
