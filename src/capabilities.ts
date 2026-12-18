import { z } from "zod";
import type { Raw } from "./automation.ts";
import { check } from "./ledger.ts";
import { ref } from "./start.ts";
import { type Attachment, attachment, directTarget, resultOf } from "./target.ts";

const commands = [
  ["automations", "show", "<id> [--json]"],
  ["automations", "run", "<id> [--json]"],
  ["automations", "runs", "[--id <automation-id>] [--limit <n>] [--cursor <cursor>] [--json]"],
  ["agent", "read", "<id> [--limit <n>] [--json]"],
  ["bot", "chats", "[--bot <name>] [--all] [--json]"],
] as const;
const snapshot = z.object({
  format: z.literal("plain_text"),
  content: z.string(),
  capturedAt: z.int(),
  truncated: z.boolean(),
});
export const historyRow = z.object({
  id: ref,
  automationId: z.uuid(),
  trigger: ref,
  status: ref,
  sessionKind: ref,
  chatSessionId: ref.nullable(),
  error: z.string().nullable(),
  outputSnapshot: snapshot.nullable(),
  event: z.never().optional(),
});
const entry = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("message"), role: ref, text: z.string() }),
  z.strictObject({ kind: z.literal("tool"), name: ref, state: ref.optional() }),
  z.strictObject({
    kind: z.enum(["question", "approval"]),
    text: z.string(),
    pending: z.boolean(),
  }),
  z.strictObject({ kind: z.literal("error"), text: z.string() }),
]);
export async function readChat(m: Attachment, execute: Raw) {
  const raw = await execute([
    "agent",
    "read",
    `orca_session_id:${m.chat}`,
    "--limit",
    "3",
    "--json",
  ]);
  return z
    .object({
      orcaSessionId: z.literal(m.chat),
      kind: z.literal("chat"),
      agent: z.literal(m.agent),
      source: z.literal("chat"),
      entries: z.array(entry).max(3),
      limited: z.boolean(),
      state: ref.optional(),
    })
    .parse(resultOf(raw, m));
}
export async function latestRun(m: Attachment, execute: Raw) {
  const raw = await execute([
    "automations",
    "runs",
    "--id",
    m.automation,
    "--limit",
    "1",
    "--json",
  ]);
  const { runs } = z
    .object({ runs: z.array(historyRow).max(1), nextCursor: z.string().nullable() })
    .parse(resultOf(raw, m));
  const row = runs.at(0);
  check(!row || row.automationId === m.automation);
  return row;
}
export class CapabilityFailure extends Error {
  readonly report;
  constructor(name: string, reason: string, unavailable = false) {
    super(unavailable ? "unknown" : "incompatible");
    this.report = { check: name, reason };
  }
}
export async function checkCapabilities(
  input: unknown,
  execute: Raw,
  valid: () => boolean = () => true,
) {
  let name = "preflight";
  try {
    const m = attachment.parse(input);
    const run: Raw = async (args) => {
      check(valid());
      name = args.slice(0, 2).join(" ") + (args.at(-1) === "--help" ? " --help" : "");
      const raw = await execute(args).catch((error: unknown) => {
        throw new CapabilityFailure(
          name,
          "execution",
          error instanceof Error && error.message === "unknown",
        );
      });
      if (!raw.trim()) throw new CapabilityFailure(name, "missing");
      check(valid() && raw.isWellFormed() && Buffer.byteLength(raw) <= 65536);
      return raw;
    };
    for (const [group, op, usage] of commands) {
      const help = await run([group, op, "--help"]);
      const lines = help.split(/\r?\n/).filter((l) => l.startsWith("Usage:"));
      check(lines.length === 1 && lines[0] === `Usage: orca ${group} ${op} ${usage}`);
    }
    return await directTarget(() => m, run, valid).perform(async (guard) => {
      const row = await latestRun(m, run);
      guard();
      check(
        !row ||
          [
            "completed",
            "dispatch_failed",
            "skipped_precheck",
            "skipped_missed",
            "skipped_unavailable",
            "skipped_needs_interactive_auth",
          ].includes(row.status),
      );
      await readChat(m, run);
      guard();
      return { history: row ? "observed" : "empty" };
    });
  } catch (error) {
    if (error instanceof CapabilityFailure) throw error;
    const runtime =
      error instanceof z.ZodError &&
      error.issues.some(
        (issue) => issue.path.join(".") === "_meta.runtimeId" && issue.code === "invalid_value",
      );
    throw new CapabilityFailure(name, runtime ? "runtime" : "shape");
  }
}
