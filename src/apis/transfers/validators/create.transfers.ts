import { z } from "zod";
import { accountId, amount, idempotencyKey } from "../../shared.validators";
import type { typePayload } from "../types/create.transfers";

export const payloadSchema = z.object({
	from: accountId,
	to: accountId,
	amount,
	idempotencyKey,
}) satisfies z.ZodType<typePayload>;

export const validatePayload = (
	data: unknown,
):
	| { success: true; data: typePayload }
	| { success: false; error: z.ZodError } => {
	const result = payloadSchema.safeParse(data);

	if (result.success) {
		return { success: true, data: result.data };
	}

	return { success: false, error: result.error };
};
