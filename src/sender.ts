import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import type { Raw } from "./automation.ts";
import { readChat } from "./capabilities.ts";
import { check, type Ledger } from "./ledger.ts";
import { post } from "./schema.ts";
import type { Attachment } from "./target.ts";

const input = post
  .pick({ text: true, client_msg_id: true })
  .extend({ kind: z.enum(["request", "answer", "message"]) });
const kinds = new Map([
  ["Dot 依頼", "request"],
  ["Dot 補足", "message"],
  ["Dot 回答", "answer"],
]);
const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

export function sender(
  db: Ledger,
  profile: "daily" | "trial",
  m: Attachment,
  tool: string,
  execute: Raw,
  enabled: () => boolean,
) {
  const { sql } = db;
  ensurePermissions(db);
  sql.exec("DELETE FROM permissions WHERE used=0");
  function resolve(value: unknown) {
    const p = input.parse(value),
      r = db.current();
    check(
      enabled() &&
        r.active &&
        r.id === m.trial &&
        r.range === m.range &&
        r.generation === m.generation &&
        db.now() < r.due,
    );
    const slot = sql
      .prepare("SELECT * FROM tasks WHERE context=? AND state!='completed'")
      .get(r.id);
    const base = { ...p, context_ref: r.id, scope_ref: r.scope };
    if (p.kind === "request") {
      check(!slot);
      const anchor =
        sql
          .prepare(
            "SELECT result FROM tasks JOIN messages ON tasks.result=messages.id WHERE context=? ORDER BY seq DESC LIMIT 1",
          )
          .get(r.id)?.result ?? null;
      if (anchor)
        check(sql.prepare("SELECT 1 FROM evidence WHERE id=? AND kind='display'").get(anchor));
      return { post: base, anchor, until: r.due };
    }
    check(
      slot &&
        slot.state === "waiting_input" &&
        typeof slot.id === "string" &&
        typeof slot.generation === "number" &&
        typeof slot.expires === "number" &&
        db.now() < slot.expires,
    );
    const { unanswered } = db.questions(slot.id);
    check(unanswered.length === 1);
    const q = db.find("id=?", unanswered[0]);
    check(
      q &&
        q.input.kind === "question" &&
        q.from === "dot" &&
        db.valid(q) &&
        q.generation === slot.generation,
    );
    for (const kind of ["display", "fetch"])
      check(sql.prepare("SELECT 1 FROM evidence WHERE id=? AND kind=?").get(q.message_id, kind));
    return {
      post: {
        ...base,
        task_ref: slot.id,
        processing_generation: slot.generation,
        reply_ref: q.reply,
      },
      anchor: q.message_id,
      until: Math.min(r.due, slot.expires),
    };
  }
  function register(data: ReturnType<typeof resolve>) {
    const { kind, text, client_msg_id } = data.post;
    const hash = digest([db.current(), m.chat, data.anchor, kind, text]);
    check(!sql.prepare("SELECT 1 FROM permissions WHERE intent=?").get(hash));
    sql
      .prepare("INSERT INTO permissions VALUES(?,?,?,0)")
      .run(hash, client_msg_id, JSON.stringify(data));
  }
  function authorize(value: unknown) {
    check(profile === "trial");
    db.tx(() => register(resolve(value)));
  }
  function pending() {
    return sql.prepare("SELECT * FROM permissions WHERE used=0").get();
  }
  async function send(key: string, valid: () => void) {
    valid();
    let data: ReturnType<typeof resolve>;
    if (profile === "daily") {
      const read = async () => {
        valid();
        const page = await readChat(m, execute);
        valid();
        const [user, call] = page.entries.slice(-2);
        check(
          page.state === "working" &&
            user?.kind === "message" &&
            user.role === "user" &&
            call?.kind === "tool" &&
            call.name === tool &&
            call.state === "running",
        );
        const split = user.text.indexOf("\n");
        check(split > 0);
        return resolve({
          kind: kinds.get(user.text.slice(0, split)),
          text: user.text.slice(split + 1),
          client_msg_id: key,
        });
      };
      data = await read();
      check(isDeepStrictEqual(data, await read()));
    } else {
      const row = pending();
      check(row && row.key === key);
      data = JSON.parse(String(row.data));
      const { kind, text } = data.post;
      check(isDeepStrictEqual(data, resolve({ kind, text, client_msg_id: key })));
    }
    valid();
    const saved = db.post("orca", data.post, () => {
      valid();
      check(enabled() && db.now() < data.until);
      if (profile === "daily") register(data);
      check(
        sql
          .prepare("UPDATE permissions SET used=1,data=NULL WHERE key=? AND data=? AND used=0")
          .run(key, JSON.stringify(data)).changes === 1,
      );
      valid();
    });
    check(!saved.replayed);
    return saved;
  }
  return { authorize, send, pendingKey: () => pending()?.key };
}

export function ensurePermissions(db: Ledger) {
  const { sql } = db;
  sql.exec(
    "CREATE TABLE IF NOT EXISTS permissions(intent TEXT PRIMARY KEY,key TEXT UNIQUE,data TEXT,used INTEGER);CREATE UNIQUE INDEX IF NOT EXISTS unused ON permissions(used) WHERE used=0;",
  );
}
