import { z } from "zod";
import type { typePayload } from "../types/create.transfers";

export const payloadSchema = z.object({
	from: z.number(),
	to: z.number(),
	amount: z.number(),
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
