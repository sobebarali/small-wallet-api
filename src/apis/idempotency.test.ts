import type { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { openDb } from "../db";
import { Refusal } from "../errors";
import { idempotent } from "./idempotency";

const setup = () => {
	const db = openDb(":memory:");
	db.run("CREATE TABLE effects (n INTEGER NOT NULL)");
	return db;
};

/** A unit of work that writes one row and returns the row count. */
const effect = (db: Database) => () => {
	db.run("INSERT INTO effects (n) VALUES (1)");
	return (db.query("SELECT count(*) AS c FROM effects").get() as { c: number })
		.c;
};

const effects = (db: Database) =>
	(db.query("SELECT count(*) AS c FROM effects").get() as { c: number }).c;

const keys = (db: Database) =>
	(
		db.query("SELECT count(*) AS c FROM idempotency_keys").get() as {
			c: number;
		}
	).c;

const refusal = (fn: () => unknown) => {
	try {
		fn();
	} catch (e) {
		expect(e).toBeInstanceOf(Refusal);
		return (e as Refusal).error;
	}
	throw new Error("expected a refusal");
};

describe("idempotent: no key", () => {
	test("runs the work every time and saves nothing", () => {
		const db = setup();
		expect(idempotent(db, undefined, "op", effect(db))).toBe(1);
		expect(idempotent(db, undefined, "op", effect(db))).toBe(2);
		expect(keys(db)).toBe(0);
	});
});

describe("idempotent: replay", () => {
	test("same key + same fingerprint: work runs once, the first result comes back", () => {
		const db = setup();
		expect(idempotent(db, "K", "op", effect(db))).toBe(1);
		expect(idempotent(db, "K", "op", effect(db))).toBe(1);
		expect(effects(db)).toBe(1);
	});
});

describe("idempotent: key reused for a different request", () => {
	test("422 IDEMPOTENCY_KEY_REUSED, work does not run, original still replays", () => {
		const db = setup();
		idempotent(db, "K", "op A", effect(db));
		expect(
			refusal(() => idempotent(db, "K", "op B", effect(db))),
		).toMatchObject({ code: "IDEMPOTENCY_KEY_REUSED", statusCode: 422 });
		expect(effects(db)).toBe(1);
		expect(idempotent(db, "K", "op A", effect(db))).toBe(1);
	});
});

describe("idempotent: refusals are saved", () => {
	test("a refusal is saved and replayed even when the work would now succeed", () => {
		const db = setup();
		let refuse = true;
		const work = () => {
			if (refuse) {
				throw new Refusal({ code: "NOPE", message: "no", statusCode: 422 });
			}
			return effect(db)();
		};
		expect(refusal(() => idempotent(db, "R", "op", work))).toMatchObject({
			code: "NOPE",
		});
		refuse = false;
		expect(refusal(() => idempotent(db, "R", "op", work))).toMatchObject({
			code: "NOPE",
		});
		expect(effects(db)).toBe(0);
		expect(keys(db)).toBe(1);
	});

	test("a refusal after a partial write rolls the write back but keeps the key", () => {
		const db = setup();
		const work = () => {
			db.run("INSERT INTO effects (n) VALUES (1)");
			throw new Refusal({ code: "LATE", message: "late", statusCode: 422 });
		};
		expect(refusal(() => idempotent(db, "L", "op", work))).toMatchObject({
			code: "LATE",
		});
		expect(effects(db)).toBe(0);
		expect(keys(db)).toBe(1);
	});
});

describe("idempotent: unexpected errors", () => {
	test("rethrow and leave no key, so a retry runs", () => {
		const db = setup();
		const boom = () => {
			db.run("INSERT INTO effects (n) VALUES (1)");
			throw new Error("boom");
		};
		expect(() => idempotent(db, "E", "op", boom)).toThrow("boom");
		expect(effects(db)).toBe(0);
		expect(keys(db)).toBe(0);
		expect(idempotent(db, "E", "op", effect(db))).toBe(1);
	});
});
