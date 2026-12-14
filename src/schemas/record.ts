import * as z from "zod";

const relativePath = String.raw`^(?![a-zA-Z][a-zA-Z\d+.-]*:)(?![/#])\S+`;

export const relativeLink = z.string().regex(new RegExp(`${relativePath}$`), {
  message: "Must be a relative path",
});

export const recordLink = z
  .string()
  .regex(new RegExp(String.raw`${relativePath}\.md$`), {
    message: "Must be a relative path to a Markdown file",
  });

export const originator = z
  .string()
  .regex(/\S/, { message: "Must name a person or role" });

export const recordStatus = z
  .enum(["draft", "approved", "superseded", "retired"])
  .meta({ description: "Where the record is in its lifecycle" });

export function recordId(prefix: string) {
  return z.string().regex(new RegExp(`^${prefix}-\\d{4}$`), {
    message: `Must be ${prefix}-NNNN`,
  });
}

export const supersededBy = recordLink.optional().meta({
  description:
    "The record of the same kind that replaced this one, required exactly when status is superseded",
});

export function exactlyWhen(
  ctx: z.RefinementCtx,
  field: string,
  value: unknown,
  required: boolean,
  messages: { required: string; forbidden: string },
) {
  if (required === (value !== undefined)) return;
  ctx.addIssue({
    code: "custom",
    path: [field],
    message: required ? messages.required : messages.forbidden,
  });
}

export function checkSupersededBy(
  record: { status: string; "superseded-by"?: string | undefined },
  ctx: z.RefinementCtx,
) {
  exactlyWhen(
    ctx,
    "superseded-by",
    record["superseded-by"],
    record.status === "superseded",
    {
      required: "Required when status is superseded",
      forbidden: "Only a superseded record has one",
    },
  );
}

export function onlyWhen(condition: Record<string, unknown>, field: string) {
  return {
    if: { properties: condition, required: Object.keys(condition) },
    // biome-ignore lint/suspicious/noThenProperty: JSON Schema's if/then keyword
    then: { required: [field] },
    else: { not: { required: [field] } },
  };
}

export const supersededByRule = onlyWhen(
  { status: { const: "superseded" } },
  "superseded-by",
);
