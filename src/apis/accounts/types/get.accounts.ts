import type { typeNotFound, typeValidationError } from "../../../errors";
import type { typeAccount } from "./accounts";

export type typePayload = { id: number };

export type typeResultData = typeAccount;

export type typeResultError =
	| typeValidationError
	| typeNotFound<"ACCOUNT_NOT_FOUND">;

export type typeResult =
	| { data: typeResultData; error: null }
	| { data: null; error: typeResultError };
