export type Reminder = { event: SkillLoad["event"]; text: string };

type SkillLoad = {
  event: "PostToolUse" | "UserPromptExpansion";
  skill: unknown;
};

type HookInput = {
  hook_event_name?: unknown;
  tool_name?: unknown;
  tool_input?: unknown;
  command_name?: unknown;
};

const text =
  "If you are building a ticket, once you have acted on this review, call the `finish-build` skill: it holds the rest of the build. For any other review, ignore this reminder.";

export function reminderOnCodeReview(stdin: string): Reminder | undefined {
  const load = readSkillLoad(parseInput(stdin));
  if (load === undefined || !isCodeReview(load.skill)) return undefined;
  return { event: load.event, text };
}

function readSkillLoad(input: HookInput): SkillLoad | undefined {
  const event = input.hook_event_name;
  if (event === "UserPromptExpansion")
    return { event, skill: input.command_name };
  if (event !== "PostToolUse" || input.tool_name !== "Skill") return undefined;
  const tool = input.tool_input;
  return isObject(tool) && "skill" in tool
    ? { event, skill: tool.skill }
    : undefined;
}

function isCodeReview(skill: unknown): boolean {
  return typeof skill === "string" && /^(?:[^:]+:)?code-review$/.test(skill);
}

function parseInput(stdin: string): HookInput {
  try {
    const input: unknown = JSON.parse(stdin);
    return isObject(input) ? input : {};
  } catch {
    return {};
  }
}

function isObject(value: unknown): value is object {
  return typeof value === "object" && value !== null;
}
