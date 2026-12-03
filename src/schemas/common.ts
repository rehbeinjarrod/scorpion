import * as z from "zod";

/** A calendar date written `YYYY-MM-DD`. */
export const isoDate = z.iso.date();

/** A list of free-form tags. */
export const tags = z.array(z.string().min(1));
