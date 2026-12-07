import type {
	typeBadRequest,
	typeNotFound,
	typeUnprocessable,
	typeValidationError,
} from "../../../errors";
import type { typeAccount } from "../../accounts/types/accounts";

/**
 * `from` and `to` are account ids; `amount` is integer paise, 1 …
 * Number.MAX_SAFE_INTEGER. `idempotencyKey` comes from the Idempotency-Key
 * header (1–255 characters).
 */
export type typePayload = {
	from: number;
	to: number;
	amount: number;
	idempotencyKey?: string | undefined;
};

export type typeResultData = {
	from: typeAccount;
	to: typeAccount;
	amount: number;
};

export type typeResultError =
	| typeValidationError
	| typeBadRequest<"SAME_ACCOUNT">
	| typeNotFound<"ACCOUNT_NOT_FOUND">
	| typeUnprocessable<"INSUFFICIENT_FUNDS">
	| typeUnprocessable<"BALANCE_LIMIT_EXCEEDED">
	| typeUnprocessable<"IDEMPOTENCY_KEY_REUSED">;

export type typeResult =
	| { data: typeResultData; error: null }
	| { data: null; error: typeResultError };
