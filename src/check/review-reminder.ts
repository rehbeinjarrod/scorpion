export type Reminder = { event: string; text: string };

type HookInput = {
  hook_event_name?: unknown;
  tool_name?: unknown;
  tool_input?: unknown;
  command_name?: unknown;
};

const text =
  "If you are building a ticket, once you have acted on this review, call the `finish-build` skill: it holds the rest of the build. For any other review, ignore this reminder.";

export function reminderOnCodeReview(stdin: string): Reminder | undefined {
  const input = parseInput(stdin);
  const event = input?.hook_event_name;
  if (input === undefined || typeof event !== "string") return undefined;
  const skill = loadedSkill(event, input);
  if (typeof skill !== "string" || !isCodeReview(skill)) return undefined;
  return { event, text };
}

function loadedSkill(event: string, input: HookInput): unknown {
  if (event === "UserPromptExpansion") return input.command_name;
  if (event !== "PostToolUse" || input.tool_name !== "Skill") return undefined;
  const tool = input.tool_input;
  return isObject(tool) && "skill" in tool ? tool.skill : undefined;
}

function isCodeReview(skill: string): boolean {
  return /^(?:[^:]+:)?code-review$/.test(skill);
}

function parseInput(stdin: string): HookInput | undefined {
  try {
    const input: unknown = JSON.parse(stdin);
    return isObject(input) ? input : undefined;
  } catch {
    return undefined;
  }
}

function isObject(value: unknown): value is object {
  return typeof value === "object" && value !== null;
}
