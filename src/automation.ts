import { execFile } from "node:child_process";
import { z } from "zod";
import { check, type Ledger } from "./ledger.ts";
import { observe, run } from "./orca.ts";
import { ref } from "./start.ts";
export const prompt = "新着一覧から未処理分だけを取得し、この会話に出所・ID・本文を表示する。";
const mapping = z.strictObject({
  trial: ref,
  generation: z.int().positive(),
  runtimeId: ref,
  range: ref,
  bot: ref,
  chat: ref,
  automation: z.uuid(),
  updatedAt: z.int().positive(),
  prompt: z.literal(prompt),
  exclusive: z.literal(true),
  isolated: z.literal(true),
  connected: z.literal(true),
  home: z.literal(false),
});
type Mapping = z.infer<typeof mapping>;
export type Raw = (args: string[]) => Promise<string>;
export function localCli(file: string, caller?: string): Raw {
  return (args) =>
    new Promise((resolve, reject) =>
      execFile(
        file,
        args,
        {
          shell: false,
          env: caller ? { ORCA_AGENT_SESSION_ID: caller } : {},
          timeout: 10000,
          maxBuffer: 65536,
          encoding: "buffer",
        },
        (err, out) => {
          try {
            check(!err);
            resolve(new TextDecoder("utf-8", { fatal: true }).decode(out));
          } catch {
            const failure = Error("unknown");
            if (err?.killed) failure.name = "TimeoutError";
            reject(failure);
          }
        },
      ).stdin?.end(),
    );
}
export function automation(
  db: Ledger,
  read: () => unknown,
  execute: Raw,
  allowed: (slot?: symbol) => boolean,
  reserve: (id: string, action: (slot?: symbol) => Promise<string>) => Promise<string>,
  renewing = () => false,
  invalidate: () => void = () => {},
  subscription: () => unknown = () => undefined,
  resume: () => void = () => {},
) {
  const r = db.current();
  let bound: Mapping | undefined,
    busy = false;
  function current(duringShow = false, slot?: symbol) {
    check(allowed(slot) || (duringShow && renewing()));
    return checkedMapping();
  }
  function checkedMapping() {
    const m = mapping.parse(read());
    check(
      m.trial === r.id &&
        m.generation === r.generation &&
        m.range === r.range &&
        (!bound || JSON.stringify(m) === JSON.stringify(bound)),
    );
    return m;
  }
  async function command(m: Mapping, op: "show" | "run") {
    const raw = await execute(["automations", op, m.automation, "--json"]);
    check(Buffer.byteLength(raw) <= 65536);
    const reply = JSON.parse(raw);
    check(reply.ok === true && reply._meta.runtimeId === m.runtimeId);
    return reply.result;
  }
  async function show(m: Mapping) {
    const { automation: a } = await command(m, "show");
    check(JSON.stringify(current(true)) === JSON.stringify(m));
    check(
      a.id === m.automation &&
        a.updatedAt === m.updatedAt &&
        a.prompt === prompt &&
        a.enabled === false &&
        a.precheck === null &&
        a.executionTargetType === "local" &&
        !a.once &&
        !a.on?.length &&
        !a.extraAgentArgs &&
        !a.agentArgs,
    );
    z.strictObject({
      botId: z.literal(m.bot),
      runsIn: z.literal("chat"),
      chat: z.strictObject({ sessionId: z.literal(m.chat), title: z.string().optional() }),
      resultsTo: z.literal("none"),
    }).parse(a.bot);
  }
  async function attach() {
    check(!busy && !bound);
    busy = true;
    try {
      const m = current();
      await show(m);
      check(JSON.stringify(current()) === JSON.stringify(m));
      db.sql.exec("CREATE TABLE attachment(data TEXT)");
      db.sql.prepare("INSERT INTO attachment VALUES(?)").run(JSON.stringify(m));
      bound = m;
    } finally {
      busy = false;
    }
  }
  async function dispatch(id: string) {
    check(bound);
    const m = bound;
    if (busy || !db.sql.prepare("SELECT 1 FROM jobs WHERE id=? AND state='queued'").get(id)) return;
    busy = true;
    try {
      await show(m);
      if (renewing()) return;
    } catch {
      invalidate();
      db.sql.prepare("UPDATE jobs SET state='held' WHERE id=? AND state='queued'").run(id);
      return;
    } finally {
      busy = false;
    }
    const revision = subscription();
    await run(
      db,
      id,
      () => {
        current();
        return {
          execution: m.runtimeId,
          automation: m.automation,
          bot: r.orca.subject,
          chat: r.conversation,
          generation: r.generation,
          home: false,
          scheduled: false,
          forward: false,
          permitted: true,
          isolated: true,
        };
      },
      async () => {
        check(db.delivery(id) && JSON.stringify(current()) === JSON.stringify(m));
        return reserve(id, async (slot) => {
          check(
            JSON.stringify(current(false, slot)) === JSON.stringify(m) &&
              subscription() === revision,
          );
          check(db.sql.prepare("SELECT 1 FROM jobs WHERE id=? AND state='sending'").get(id));
          const message = db.delivery(id);
          check(message && message.message_id === id && message.from === "dot");
          if (message.task_ref) {
            const task = db.sql
              .prepare("SELECT claim,generation,expires FROM tasks WHERE id=?")
              .get(message.task_ref);
            check(
              task &&
                task.claim === message.input.claim_ref &&
                task.generation === message.input.processing_generation &&
                typeof task.expires === "number" &&
                db.now() < task.expires,
            );
          }
          const { run: x, runId } = await command(m, "run");
          check(
            x.automationId === m.automation &&
              x.trigger === "manual" &&
              x.id === runId &&
              ["pending", "dispatching", "dispatched", "completed"].includes(x.status) &&
              (x.chatSessionId == null || x.chatSessionId === m.chat),
          );
          return ref.parse(runId);
        });
      },
      undefined,
      resume,
    );
  }
  function display(input: unknown) {
    check(bound);
    const m = current();
    const p = z
      .strictObject({
        trial: z.literal(m.trial),
        actor: z.literal(m.bot),
        chat: z.literal(m.chat),
        generation: z.literal(m.generation),
        source: z.literal("dot"),
        at: z.int(),
        message_id: ref,
        text: z.string(),
        runId: ref,
        display: ref,
      })
      .parse(input);
    check(db.find("id=?", p.message_id)?.input.text === p.text);
    check(
      db.sql
        .prepare(
          "SELECT 1 FROM effects JOIN evidence USING(id) WHERE id=? AND admission=? AND kind='fetch' AND evidence.at<=?",
        )
        .get(p.message_id, p.runId, p.at),
    );
    observe(db, { ...p, chat: r.conversation, actor: r.orca.subject });
  }
  return {
    attach,
    dispatch,
    display,
    verify: (slot?: symbol) => {
      if (!bound) return true;
      if (!allowed(slot) && !renewing()) return false;
      checkedMapping();
      return true;
    },
    attached: () => !!bound,
  };
}
