import { z } from "zod";
import { MAX_BALANCE } from "../db";

/** An account id: a positive safe integer. */
export const accountId = z.int().positive();

/** An amount of paise: an integer in 1 … MAX_BALANCE. */
export const amount = z.int().positive().max(MAX_BALANCE);

/** An Idempotency-Key header value: 1–255 characters, or absent. */
export const idempotencyKey = z.string().min(1).max(255).optional();
