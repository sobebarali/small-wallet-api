/**
 * Child process for src/concurrency.test.ts (Check 22, 23).
 * Opens its own connection on a shared database file, waits for a common
 * start time, fires transfers, and prints its results as the last stdout line.
 *
 * Args: <dbPath> <startAt ms> <mode: random|keyed> <seed> <count> <accounts>
 */
import { openDb } from "./db";
import { createApp } from "./index";

export type Sent = {
	from: number;
	to: number;
	amount: number;
	status: number;
	body: unknown;
};

/** mulberry32: a small seeded PRNG, so a failing run can be replayed. */
export const rng = (seed: number) => () => {
	seed = (seed + 0x6d2b79f5) | 0;
	let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
	t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Random transfers between distinct accounts 1..n, amount 1..3000. */
export const plan = (seed: number, count: number, n: number) => {
	const next = rng(seed);
	return Array.from({ length: count }, () => {
		const from = 1 + Math.floor(next() * n);
		const to = 1 + ((from - 1 + 1 + Math.floor(next() * (n - 1))) % n);
		return { from, to, amount: 1 + Math.floor(next() * 3000) };
	});
};

if (import.meta.main) {
	const [dbPath, startAt, mode, seed, count, accounts] = Bun.argv.slice(2);
	const app = createApp(openDb(dbPath as string));
	const transfers =
		mode === "keyed"
			? [{ from: 1, to: 2, amount: 700 }]
			: plan(Number(seed), Number(count), Number(accounts));
	const headers: Record<string, string> = {
		"content-type": "application/json",
	};
	if (mode === "keyed") headers["Idempotency-Key"] = "same-key-every-process";

	await Bun.sleep(Math.max(0, Number(startAt) - Date.now()));
	const sent: Sent[] = [];
	for (const t of transfers) {
		const res = await app.request("/transfers", {
			method: "POST",
			headers,
			body: JSON.stringify(t),
		});
		sent.push({ ...t, status: res.status, body: await res.json() });
	}
	console.log(JSON.stringify(sent));
}
