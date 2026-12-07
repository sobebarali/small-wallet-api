import type { Database } from "bun:sqlite";
import { Refusal, type typeError } from "../errors";

type Outcome<T> = { data: T } | { error: typeError<string, number, unknown> };

/**
 * Runs `work` at most once per idempotency key.
 *
 * Without a key, `work` runs as it would anyway. With one, the key lookup,
 * `work`, and the key insert share one IMMEDIATE transaction: a seen key with
 * the same fingerprint gets its saved outcome back, and a seen key with another
 * fingerprint is refused with IDEMPOTENCY_KEY_REUSED. `work` runs as a nested
 * transaction (a SAVEPOINT), so a Refusal rolls back its own writes while the
 * refusal itself is still saved and replayed. Any other error rolls back
 * everything, the key included, so a retry runs again.
 *
 * `work` must be synchronous: bun:sqlite transactions cannot span an await.
 */
export function idempotent<T>(
	db: Database,
	key: string | undefined,
	fingerprint: string,
	work: () => T,
): T {
	if (key === undefined) return work();

	const outcome = db
		.transaction((): Outcome<T> => {
			const seen = db
				.query(
					"SELECT fingerprint, outcome FROM idempotency_keys WHERE key = $key",
				)
				.get({ key }) as { fingerprint: string; outcome: string } | null;

			if (seen) {
				if (seen.fingerprint !== fingerprint) {
					return {
						error: {
							code: "IDEMPOTENCY_KEY_REUSED",
							message:
								"This Idempotency-Key was already used for a different request",
							statusCode: 422,
						},
					};
				}
				return JSON.parse(seen.outcome) as Outcome<T>;
			}

			let result: Outcome<T>;
			try {
				result = { data: db.transaction(work)() };
			} catch (error) {
				if (!(error instanceof Refusal)) throw error;
				result = { error: error.error };
			}
			db.query(
				"INSERT INTO idempotency_keys (key, fingerprint, outcome) VALUES ($key, $fingerprint, $outcome)",
			).run({ key, fingerprint, outcome: JSON.stringify(result) });
			return result;
		})
		.immediate();

	if ("error" in outcome) throw new Refusal(outcome.error);
	return outcome.data;
}
