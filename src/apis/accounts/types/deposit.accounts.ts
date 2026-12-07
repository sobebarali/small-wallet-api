import type {
	typeNotFound,
	typeUnprocessable,
	typeValidationError,
} from "../../../errors";
import type { typeAccount } from "./accounts";

/**
 * `amount` is integer paise, 1 … Number.MAX_SAFE_INTEGER. `idempotencyKey`
 * comes from the Idempotency-Key header (1–255 characters).
 */
export type typePayload = {
	id: number;
	amount: number;
	idempotencyKey?: string | undefined;
};

export type typeResultData = typeAccount;

export type typeResultError =
	| typeValidationError
	| typeNotFound<"ACCOUNT_NOT_FOUND">
	| typeUnprocessable<"BALANCE_LIMIT_EXCEEDED">
	| typeUnprocessable<"IDEMPOTENCY_KEY_REUSED">;

export type typeResult =
	| { data: typeResultData; error: null }
	| { data: null; error: typeResultError };
