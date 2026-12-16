import { randomBytes } from "node:crypto";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type { Side } from "./mcp.ts";
import { type Post, post, tools } from "./schema.ts";

type Party = {
  connection: string;
  producer: string;
  subject: string;
  read: boolean;
  write: boolean;
};
export type Registration = {
  id: string;
  tenant: string;
  conversation: string;
  generation: number;
  scope: string;
  range: string;
  until: number;
  due: number;
  active: boolean;
  orca: Party;
  dot: Party;
};
export type Message = {
  message_id: string;
  seq: number;
  from: Side;
  input: Post;
  created: number;
  registration: Registration;
  reply: string;
  task_ref?: string;
  in_reply_to?: string;
};
export const opaque = () => randomBytes(24).toString("base64url");
export function check(value: unknown): asserts value {
  if (!value) throw Error("denied");
}
export const opposite = (side: Side) => (side === "orca" ? "dot" : "orca");
export class Ledger {
  sql: DatabaseSync;
  current: () => Registration;
  now: () => number;
  constructor(path: string, current: () => Registration, now: () => number) {
    this.sql = new DatabaseSync(path);
    this.current = current;
    this.now = now;
    this.sql.exec(`PRAGMA journal_mode=WAL;PRAGMA synchronous=FULL;PRAGMA foreign_keys=ON;PRAGMA busy_timeout=3000;
 CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY,room TEXT,seq INTEGER,tenant TEXT,producer TEXT,key TEXT,intent TEXT,data TEXT,UNIQUE(room,seq),UNIQUE(tenant,producer,key));
 CREATE TABLE IF NOT EXISTS sender(key TEXT PRIMARY KEY,data TEXT); CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY REFERENCES messages(id),state TEXT DEFAULT 'queued');`);
  }
  close() {
    if (this.sql.isOpen) this.sql.close();
  }
  tx<T>(work: () => T) {
    this.sql.exec("BEGIN IMMEDIATE");
    try {
      const out = work();
      this.sql.exec("COMMIT");
      return out;
    } catch (e) {
      this.sql.exec("ROLLBACK");
      throw e;
    }
  }
  save(input: Post) {
    this.sql
      .prepare("INSERT INTO sender VALUES(?,?)")
      .run(input.client_msg_id, JSON.stringify(post.parse(input)));
  }
  pending(key: string): Post {
    return JSON.parse(
      String(this.sql.prepare("SELECT data FROM sender WHERE key=?").get(key)?.data),
    );
  }
  receipt(side: Side, input: unknown) {
    const query = tools.get_receipt.parse(input),
      r = this.current();
    const m = query.message_id
      ? this.find("id=?", query.message_id)
      : this.find(
          "tenant=? AND producer=? AND key=?",
          r.tenant,
          r[side].producer,
          query.client_msg_id as string,
        );
    check(
      m &&
        r.active &&
        r[side].read &&
        this.now() < r.until &&
        m.registration.id === r.id &&
        m.registration[side].connection === r[side].connection,
    );
    return { message_id: m.message_id, queued: m.created };
  }
  jobs() {
    return this.sql.prepare("SELECT * FROM jobs").all();
  }
  find(where: string, ...values: SQLInputValue[]): Message | undefined {
    const row = this.sql.prepare(`SELECT data FROM messages WHERE ${where}`).get(...values);
    if (row) return JSON.parse(String(row.data));
  }
  post(side: Side, input: unknown) {
    const p = post.parse(input);
    return this.tx(() => {
      const r = this.current();
      check(r.active && r[side].write && r[side].read && this.now() < r.until);
      const key = [r.tenant, r[side].producer, p.client_msg_id];
      const intent = JSON.stringify([
        r.conversation,
        r.generation,
        p.context_ref,
        p.task_ref,
        p.reply_ref,
        p.kind,
        p.text,
        p.scope_ref ?? r.scope,
        r.range,
        p.response_due_at ? Date.parse(p.response_due_at) : r.due,
        p.processing_generation,
        p.claim_ref,
      ]);
      const old = this.sql
        .prepare("SELECT * FROM messages WHERE tenant=? AND producer=? AND key=?")
        .get(...key);
      if (old) {
        if (old.intent !== intent) throw Error("id_conflict");
        return queued(JSON.parse(String(old.data)), true);
      }
      check(
        (!p.scope_ref || p.scope_ref === r.scope) &&
          (!p.response_due_at || Date.parse(p.response_due_at) === r.due),
      );
      check(p.context_ref === r.id && p.kind === "message" && !p.task_ref && !p.reply_ref);
      const seq =
        Number(
          this.sql.prepare("SELECT max(seq) n FROM messages WHERE room=?").get(r.conversation)?.n,
        ) + 1;
      const m: Message = {
        message_id: opaque(),
        seq,
        from: side,
        input: p,
        created: this.now(),
        registration: r,
        reply: opaque(),
      };
      this.sql
        .prepare("INSERT INTO messages VALUES(?,?,?,?,?,?,?,?)")
        .run(m.message_id, r.conversation, seq, ...key, intent, JSON.stringify(m));
      this.sql.prepare("INSERT INTO jobs(id) VALUES(?)").run(m.message_id);
      return queued(m, false);
    });
  }
}
function queued(m: Message, replayed: boolean) {
  const { message_id, seq, task_ref, in_reply_to } = m;
  return { message_id, seq, task_ref, in_reply_to, receipt: "queued", replayed };
}
