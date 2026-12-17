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
const mapping = z.strictObject({
  parent: ref,
  original: ref.regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/),
  execution: ref,
  actor: ref,
  chat: ref,
  pending: z.literal(true),
  forward: z.literal(false),
  generation: z.int().positive(),
});
export function bind(db: Ledger, input: unknown) {
  const p = mapping.parse(input);
  const q = db.find("id=?", p.parent);
  check(
    q &&
      db.valid(q) &&
      q.from === "orca" &&
      q.input.kind === "question" &&
      p.chat === q.registration.conversation &&
      p.actor === q.registration.dot.subject &&
      p.generation === q.registration.generation,
  );
  db.sql.exec(
    "CREATE TABLE IF NOT EXISTS formal(parent TEXT PRIMARY KEY,execution TEXT,original TEXT)",
  );
  db.sql.prepare("INSERT INTO formal VALUES(?,?,?)").run(p.parent, p.execution, p.original);
}
function action(db: Ledger, m: Message, c: Contract, verify: () => unknown) {
  if (m.input.kind === "answer") {
    check(m.in_reply_to);
    const row = db.sql
      .prepare("SELECT original FROM formal WHERE parent=? AND execution=?")
      .get(m.in_reply_to, c.execution);
    check(row && typeof row.original === "string");
    const proof = mapping.parse(verify());
    check(
      proof.parent === m.in_reply_to &&
        proof.execution === c.execution &&
        proof.original === row.original &&
        proof.actor === m.registration.dot.subject &&
        proof.chat === c.chat &&
        proof.generation === c.generation,
    );
    return {
      key: JSON.stringify([c.execution, row.original]),
      args: ["orchestration", "reply", "--id", row.original, "--body-file", "-", "--json"],
      body: m.input.text,
    };
  }
  return {
    key: m.message_id,
    args: ["automations", "run", c.automation, "--json"],
    body: undefined,
  };
}
export async function run(
  db: Ledger,
  id: string,
  read: () => unknown,
  execute: Runner,
  verify: () => unknown = () => null,
  resume: () => void = () => {},
) {
  db.sql.exec(
    "CREATE TABLE IF NOT EXISTS effects(key TEXT PRIMARY KEY,id TEXT UNIQUE,at INTEGER,admission TEXT)",
  );
  const state = (s: string, reason: string | null = null) =>
    db.sql.prepare("UPDATE jobs SET state=?,reason=? WHERE id=?").run(s, reason, id);
  const reserved = db.tx(() => {
    if (!db.sql.prepare("SELECT 1 FROM jobs WHERE id=? AND state='queued'").get(id)) return;
    const m = db.delivery(id);
    if (!m) return;
    try {
      const c = authorized(m, read()),
        command = action(db, m, c, verify);
      check(
        db.sql
          .prepare("INSERT OR IGNORE INTO effects(key,id,at) VALUES(?,?,?)")
          .run(command.key, id, db.now()).changes,
      );
      state("sending");
      return { m, c, command };
    } catch {
      state("held", "contract_or_reserved");
    }
  });
  if (!reserved) return;
  const { m, c, command } = reserved;
  try {
    check(db.valid(m) && JSON.stringify(authorized(m, read())) === JSON.stringify(c));
    check(action(db, m, c, verify).key === command.key);
    let admission: string;
    try {
      admission = ref.parse(await execute(command.args, command.body));
    } finally {
      resume();
    }
    db.tx(() => {
      db.sql.prepare("UPDATE effects SET admission=? WHERE id=?").run(admission, id);
      if (!db.sql.prepare("SELECT 1 FROM jobs WHERE id=? AND state='sending'").get(id)) return;
      db.record(m, "target_admitted", admission);
      state("accepted");
    });
  } catch {
    state("held", "effect_unknown");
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
