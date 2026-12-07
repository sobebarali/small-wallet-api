import type { typeAccount } from "./accounts";

export type typePayload = Record<string, never>;

export type typeResultData = typeAccount;

export type typeResultError = never;

export type typeResult =
	| { data: typeResultData; error: null }
	| { data: null; error: typeResultError };
