import { execFile } from "node:child_process";
import { z } from "zod";
import { check, type Ledger, type Message } from "./ledger.ts";
import { ref } from "./start.ts";
export const contractSchema = z.strictObject({
  execution: ref,
  automation: ref.regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]+$/),
  bot: ref,
  chat: ref,
  generation: z.int().positive(),
  home: z.literal(false),
  scheduled: z.literal(false),
  forward: z.literal(false),
  permitted: z.literal(true),
  isolated: z.literal(true),
});
type Contract = z.infer<typeof contractSchema>;
export type Runner = (args: string[], body?: string) => Promise<string>;
export function runner(file: string): Runner {
  check(file.startsWith("/"));
  return (args, body) =>
    new Promise((resolve, reject) => {
      const child = execFile(
        file,
        args,
        { shell: false, env: {}, timeout: 10000, maxBuffer: 65536 },
        (err, out) => {
          try {
            check(!err);
            resolve(ref.parse(JSON.parse(out).id));
          } catch {
            reject(Error("unknown"));
          }
        },
      );
      child.stdin?.on("error", () => reject(Error("unknown")));
      child.stdin?.end(body);
    });
}
function authorized(m: Message, input: unknown) {
  const c = contractSchema.parse(input);
  check(
    m.from === "dot" &&
      m.registration.orca.subject === c.bot &&
      m.registration.conversation === c.chat &&
      m.registration.generation === c.generation,
  );
  return c;
}
function action(m: Message, c: Contract) {
  check(m.input.kind !== "answer");
  return {
    key: m.message_id,
    args: ["automations", "run", c.automation, "--json"],
    body: undefined,
  };
}
export async function run(db: Ledger, id: string, read: () => unknown, execute: Runner) {
  db.sql.exec(
    "CREATE TABLE IF NOT EXISTS effects(key TEXT PRIMARY KEY,id TEXT UNIQUE,at INTEGER,admission TEXT)",
  );
  const state = (s: string) => db.sql.prepare("UPDATE jobs SET state=? WHERE id=?").run(s, id);
  const reserved = db.tx(() => {
    if (!db.sql.prepare("SELECT 1 FROM jobs WHERE id=? AND state='queued'").get(id)) return;
    const m = db.delivery(id);
    if (!m) return;
    try {
      const c = authorized(m, read()),
        command = action(m, c);
      check(
        db.sql
          .prepare("INSERT OR IGNORE INTO effects(key,id,at) VALUES(?,?,?)")
          .run(command.key, id, db.now()).changes,
      );
      state("sending");
      return { m, c, command };
    } catch {
      state("held");
    }
  });
  if (!reserved) return;
  const { m, c, command } = reserved;
  try {
    check(db.valid(m) && JSON.stringify(authorized(m, read())) === JSON.stringify(c));
    const admission = ref.parse(await execute(command.args, command.body));
    db.tx(() => {
      db.sql.prepare("UPDATE effects SET admission=? WHERE id=?").run(admission, id);
      db.record(m, "target_admitted", admission);
      state("accepted");
    });
  } catch {
    state("held");
  }
}
export function observe(
  db: Ledger,
  p: {
    trial: string;
    chat: string;
    actor: string;
    generation: number;
    source: string;
    message_id: string;
    at: number;
    display: string;
  },
) {
  const m = db.find("id=?", p.message_id);
  check(m && db.valid(m) && m.from === "dot");
  const r = m.registration;
  check(
    p.trial === r.id &&
      p.chat === r.conversation &&
      p.actor === r.orca.subject &&
      p.generation === r.generation &&
      p.source === m.from &&
      p.display &&
      p.at >= m.created &&
      p.at <= db.now(),
  );
  db.record(m, "display", p.actor, p.at);
}
