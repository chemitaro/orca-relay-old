import { randomBytes } from "node:crypto";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { type EnvelopeFields, envelope, estimateTime } from "./envelope.ts";
import type { Side } from "./mcp.ts";
import { type Post, post, tools } from "./schema.ts";
import { openStorage, type Verify } from "./storage.ts";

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
  arrivalMs?: number;
  updateMs?: number;
  active: boolean;
  orca: Party;
  dot: Party;
};
export type Message = EnvelopeFields & {
  message_id: string;
  seq: number;
  from: Side;
  input: Post;
  created: number;
  controlDue?: number;
  registration: Registration;
  reply: string;
  task_ref?: string;
  in_reply_to?: string;
  generation?: number;
};
export type PostOptions = { estimateAt?: string };
export const opaque = () => randomBytes(24).toString("base64url");
export function check(value: unknown): asserts value {
  if (!value) throw Error("denied");
}
export const opposite = (side: Side) => (side === "orca" ? "dot" : "orca");
export class Ledger {
  sql: DatabaseSync;
  current: () => Registration;
  now: () => number;
  readonly profile?: "daily" | "trial";
  constructor(
    path: string,
    current: () => Registration,
    now: () => number,
    verifyExisting?: Verify,
    options?: Parameters<typeof openStorage>[2],
    profile?: "daily" | "trial",
  ) {
    this.profile = profile;
    this.current = current;
    this.now = now;
    if (path === ":memory:") {
      check(!verifyExisting);
      this.sql = new DatabaseSync(path);
    } else {
      this.sql = openStorage(path, verifyExisting, options);
      if (verifyExisting) return;
    }
    try {
      this.sql.exec(`PRAGMA journal_mode=WAL;PRAGMA synchronous=FULL;PRAGMA foreign_keys=ON;PRAGMA busy_timeout=3000;
 CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY,room TEXT,seq INTEGER,tenant TEXT,producer TEXT,key TEXT,intent TEXT,data TEXT,UNIQUE(room,seq),UNIQUE(tenant,producer,key));
 CREATE TABLE IF NOT EXISTS positions(token TEXT PRIMARY KEY,binding TEXT,seq INTEGER);
 CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY,context TEXT ${profile === "daily" ? "" : "UNIQUE"},request TEXT,state TEXT DEFAULT 'queued',generation INTEGER DEFAULT 1,claim TEXT,expires INTEGER,result TEXT);
 ${profile === "daily" ? "CREATE UNIQUE INDEX open_task ON tasks(context) WHERE state!='completed';" : ""}
 CREATE TABLE IF NOT EXISTS answers(parent TEXT PRIMARY KEY,answer TEXT UNIQUE);
 CREATE TABLE IF NOT EXISTS evidence(id TEXT,kind TEXT,at INTEGER,actor TEXT,generation INTEGER);
 CREATE TABLE IF NOT EXISTS sender(key TEXT PRIMARY KEY,data TEXT); CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY REFERENCES messages(id),state TEXT DEFAULT 'queued',reason TEXT);`);
    } catch (error) {
      this.close();
      throw error;
    }
  }
  close() {
    if (this.sql.isOpen) this.sql.close();
  }
  tx<T>(work: () => T) {
    const nested = this.profile === "daily" && this.sql.isTransaction;
    this.sql.exec(nested ? "SAVEPOINT operation" : "BEGIN IMMEDIATE");
    try {
      const out = work();
      this.sql.exec(nested ? "RELEASE operation" : "COMMIT");
      return out;
    } catch (e) {
      this.sql.exec(nested ? "ROLLBACK TO operation;RELEASE operation" : "ROLLBACK");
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
        this.valid(m) &&
        m.registration.id === r.id &&
        m.registration[side].connection === r[side].connection,
    );
    return this.evidenceFor(m);
  }
  evidenceFor(m: Message) {
    const r = m.registration;
    const first = (...kinds: string[]) =>
      this.sql
        .prepare(
          "SELECT min(at) at FROM evidence WHERE id=? AND kind IN (SELECT value FROM json_each(?))",
        )
        .get(m.message_id, JSON.stringify(kinds))?.at ?? null;
    const job = this.sql.prepare("SELECT state,reason FROM jobs WHERE id=?").get(m.message_id);
    const held_reason = job?.state === "held" ? (job.reason ?? "authorization_or_stop") : null;
    return {
      held_reason,
      message_id: m.message_id,
      queued: m.created,
      arrival_due: m.created + (r.arrivalMs ?? 120000),
      response_due: m.controlDue ?? r.due,
      task: m.task_ref
        ? this.sql.prepare("SELECT state,generation,expires FROM tasks WHERE id=?").get(m.task_ref)
        : null,
      question:
        m.input.kind === "question"
          ? this.sql.prepare("SELECT 1 FROM answers WHERE parent=?").get(m.message_id)
            ? "answered"
            : "unanswered"
          : null,
      delivery: job?.state,
      missing: (this.validatePost
        ? m.from === "orca"
          ? ["callback_accepted", "fetch"]
          : ["target_admitted", "fetch", "display"]
        : ["callback_accepted", "target_admitted", "fetch", "display"]
      ).filter((k) => first(k) === null),
      next: held_reason
        ? m.from === "orca"
          ? "check subscription and attempts"
          : m.input.kind === "answer"
            ? "check original question and request history"
            : "check automation history and conversation"
        : first("fetch", "display") === null
          ? "check recipient and conversation"
          : "check task and outstanding replies",
      callback_accepted: first("callback_accepted"),
      target_admitted: first("target_admitted"),
      fetch: first("fetch"),
      display: first("display"),
      target_observed: first("fetch", "display"),
    };
  }
  valid(m: Message) {
    if (
      m.task_ref &&
      m.generation !== undefined &&
      this.sql.prepare("SELECT generation FROM tasks WHERE id=?").get(m.task_ref)?.generation !==
        m.generation
    )
      return false;
    if (this.profile === "daily" && m.from === "orca" && m.task_ref && m.input.kind !== "request") {
      const task = this.sql
        .prepare("SELECT generation,expires FROM tasks WHERE id=?")
        .get(m.task_ref);
      if (
        !task ||
        task.generation !== m.input.processing_generation ||
        !(this.now() < Number(task.expires))
      )
        return false;
    }
    if (m.task_ref && m.from === "dot") {
      const slot = this.sql.prepare("SELECT * FROM tasks WHERE id=?").get(m.task_ref);
      if (
        !slot ||
        slot.generation !== m.input.processing_generation ||
        slot.claim !== m.input.claim_ref ||
        (slot.result !== m.message_id && this.now() >= Number(slot.expires))
      )
        return false;
    }
    const r = this.current();
    return (
      r.active &&
      r[m.from].write &&
      r[opposite(m.from)].read &&
      this.now() < r.until &&
      JSON.stringify(m.registration) === JSON.stringify(r)
    );
  }
  delivery(id: string) {
    const m = this.find("id=?", id);
    if (m && this.valid(m)) return m;
    this.sql.prepare("UPDATE jobs SET state='held' WHERE id=?").run(id);
  }
  record(m: Message, kind: string, actor: string, at = this.now()) {
    this.sql
      .prepare("INSERT INTO evidence VALUES(?,?,?,?,?)")
      .run(m.message_id, kind, at, actor, m.registration.generation);
  }
  list(side: Side, input: unknown) {
    const { context_ref, cursor, limit } = tools.list_messages.parse(input);
    const r = this.current(),
      binding = JSON.stringify([side, r]);
    check(context_ref === r.id && r.active && r[side].read && this.now() < r.until);
    const start = cursor
      ? this.sql
          .prepare("SELECT seq FROM positions WHERE token=? AND binding=?")
          .get(cursor, binding)?.seq
      : 0;
    check(typeof start === "number");
    let seq = start;
    const messages = [];
    for (const row of this.sql
      .prepare("SELECT data FROM messages WHERE room=? AND seq>? ORDER BY seq")
      .iterate(r.conversation, start)) {
      const m: Message = JSON.parse(String(row.data));
      seq = m.seq;
      if (m.from !== side && this.valid(m))
        messages.push({ seq, message_id: m.message_id, kind: m.input.kind });
      if (messages.length === limit) break;
    }
    const next_cursor = opaque();
    this.sql.prepare("INSERT INTO positions VALUES(?,?,?)").run(next_cursor, binding, seq);
    return { messages, next_cursor };
  }
  get(side: Side, id: string) {
    return this.tx(() => {
      const m = this.find("id=?", id);
      check(m && m.from !== side && this.valid(m));
      const r = m.registration;
      this.record(m, "fetch", r[side].subject);
      const slot = m.task_ref
        ? this.sql.prepare("SELECT * FROM tasks WHERE id=?").get(m.task_ref)
        : undefined;
      const answered = this.sql.prepare("SELECT 1 FROM answers WHERE parent=?").get(id);
      return {
        message_id: id,
        processing_generation: slot?.generation,
        unanswered: m.task_ref ? this.questions(m.task_ref).unanswered : [],
        seq: m.seq,
        kind: m.input.kind,
        text: m.input.text,
        context_ref: r.id,
        task_ref: m.task_ref,
        in_reply_to: m.in_reply_to,
        scope_ref: r.scope,
        range: r.range,
        response_due_at: new Date(m.controlDue ?? r.due).toISOString(),
        reply_via:
          m.controlDue || answered || slot?.state === "completed" || !r[side].write
            ? null
            : { tool: "post_message", context_ref: r.id, reply_ref: m.reply },
      };
    });
  }
  questions(task: string) {
    const rows = this.sql
      .prepare(
        `SELECT m.id,a.answer,EXISTS(SELECT 1 FROM evidence WHERE id=a.answer AND kind='fetch') seen FROM messages m LEFT JOIN answers a ON a.parent=m.id WHERE json_extract(m.data,'$.task_ref')=? AND json_extract(m.data,'$.generation')=(SELECT generation FROM tasks WHERE id=json_extract(m.data,'$.task_ref')) AND json_extract(m.data,'$.input.kind')='question'`,
      )
      .all(task);
    return {
      unanswered: rows.filter((q) => !q.answer).map((q) => q.id),
      ready: rows.every((q) => q.seen),
    };
  }
  claim(side: Side, input: unknown) {
    const { task_ref, message_id, processing_generation } = tools.claim_task.parse(input);
    return this.tx(() => {
      const m = this.find("id=?", message_id);
      const slot = this.sql
        .prepare("SELECT * FROM tasks WHERE id=? AND request=?")
        .get(task_ref, message_id);
      check(
        side === "dot" &&
          m &&
          this.valid(m) &&
          m.registration.dot.write &&
          slot &&
          slot.generation === processing_generation &&
          slot.state !== "completed",
      );
      check(this.sql.prepare("SELECT 1 FROM evidence WHERE id=? AND kind='fetch'").get(message_id));
      const { unanswered, ready } = this.questions(task_ref);
      const granted = !slot.claim;
      const expires = granted
        ? Math.min(this.now() + 1800000, m.registration.until)
        : Number(slot.expires);
      check(this.now() < expires);
      const claim_ref = granted ? opaque() : undefined;
      const state = slot.state === "waiting_input" && ready ? "started" : String(slot.state);
      this.sql
        .prepare("UPDATE tasks SET state=?,claim=?,expires=? WHERE id=?")
        .run(state, claim_ref ?? slot.claim, expires, task_ref);
      return { granted, claim_ref, expires, state, processing_generation, unanswered };
    });
  }
  reconcile(task: string, stopped: boolean, checked: boolean, generation: number) {
    check(stopped && checked);
    check(
      this.sql
        .prepare(
          "UPDATE tasks SET claim=NULL,expires=NULL,generation=generation+1,state='queued' WHERE id=? AND generation=? AND claim IS NOT NULL AND state!='completed'",
        )
        .run(task, generation).changes,
    );
  }
  validatePost?: (side: Side, input: Post, parent?: Message) => number | undefined;
  reserve?: (m: Message) => void;
  jobs() {
    return this.sql.prepare("SELECT * FROM jobs").all();
  }
  find(where: string, ...values: SQLInputValue[]): Message | undefined {
    const row = this.sql.prepare(`SELECT data FROM messages WHERE ${where}`).get(...values);
    if (row) return JSON.parse(String(row.data));
  }
  post(
    side: Side,
    input: unknown,
    confirm?: (message: Message) => void,
    { estimateAt }: PostOptions = {},
  ) {
    const p = post.parse(input);
    if (estimateAt !== undefined)
      check(this.profile === "daily" && side === "dot" && p.kind === "progress");
    const estimate = estimateAt === undefined ? undefined : estimateTime(estimateAt);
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
        ...(estimateAt === undefined ? [] : [estimateAt]),
      ]);
      const old = this.sql
        .prepare("SELECT * FROM messages WHERE tenant=? AND producer=? AND key=?")
        .get(...key);
      if (old) {
        if (old.intent !== intent) throw Error("id_conflict");
        const previous: Message = JSON.parse(String(old.data));
        check(this.valid(previous));
        return queued(previous, true);
      }
      check(
        (!p.scope_ref || p.scope_ref === r.scope) &&
          (!p.response_due_at || Date.parse(p.response_due_at) === r.due),
      );
      check(p.context_ref === r.id && r[opposite(side)].read);
      const slot =
        this.profile === "daily"
          ? p.kind === "request"
            ? this.sql
                .prepare("SELECT * FROM tasks WHERE context=? AND state!='completed'")
                .get(r.id)
            : this.sql
                .prepare("SELECT * FROM tasks WHERE context=? AND id=?")
                .get(r.id, p.task_ref ?? null)
          : this.sql.prepare("SELECT * FROM tasks WHERE context=?").get(r.id);
      const parent = p.reply_ref
        ? this.find("json_extract(data,'$.reply')=?", p.reply_ref)
        : undefined;
      if (p.reply_ref)
        check(
          parent &&
            this.sql
              .prepare("SELECT 1 FROM evidence WHERE id=? AND kind='fetch'")
              .get(parent.message_id) &&
            parent.from !== side &&
            this.valid(parent) &&
            parent.task_ref === p.task_ref,
        );
      const controlDue = this.validatePost?.(side, p, parent);
      if (controlDue) {
        check(
          slot?.state === "completed" &&
            side === "orca" &&
            p.kind === "question" &&
            !p.task_ref &&
            !parent,
        );
      } else if (p.kind === "request") {
        check(side === "orca" && !slot && !parent && !p.task_ref);
        check(
          !this.sql
            .prepare(`SELECT 1 FROM messages m LEFT JOIN answers a ON a.parent=m.id
          WHERE json_extract(m.data,'$.registration.id')=? AND json_extract(m.data,'$.input.kind')='question'
          AND json_extract(m.data,'$.task_ref') IS NULL AND a.answer IS NULL`)
            .get(r.id),
        );
      } else {
        check(p.task_ref === slot?.id);
        if (slot) {
          check(slot.state !== "completed");
          check(
            p.processing_generation === undefined || p.processing_generation === slot.generation,
          );
          if (side === "dot")
            check(
              slot.claim &&
                p.claim_ref === slot.claim &&
                p.processing_generation === slot.generation &&
                this.now() < Number(slot.expires),
            );
          if (p.kind === "progress" || p.kind === "result" || p.kind === "question") {
            check(
              side === "dot"
                ? parent?.message_id === slot.request
                : p.kind === "question" && parent?.input.kind === "progress",
            );
            if (p.kind === "question")
              check(slot.state === "started" || slot.state === "waiting_input");
            if (p.kind === "result")
              check(
                slot.state === "started" &&
                  p.scope_ref === r.scope &&
                  this.questions(String(slot.id)).ready,
              );
          } else
            check(
              p.kind === "message" || (p.kind === "answer" && parent?.input.kind === "question"),
            );
        } else if (p.kind === "answer") check(parent?.input.kind === "question");
        else check(p.kind === "message" || (p.kind === "question" && !slot && !parent));
      }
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
        controlDue,
        registration: r,
        reply: opaque(),
        task_ref: p.kind === "request" ? opaque() : p.task_ref,
        in_reply_to: parent?.message_id,
        generation: slot && !controlDue ? Number(slot.generation) : undefined,
      };
      if (this.profile === "daily") {
        m.envelopeVersion = 2;
        if (p.kind === "progress") {
          m.firstProgress = !this.sql
            .prepare(`SELECT 1 FROM messages WHERE seq<?
            AND json_extract(data,'$.task_ref')=? AND json_extract(data,'$.generation')=?
            AND json_extract(data,'$.from')='dot' AND json_extract(data,'$.input.kind')='progress'`)
            .get(seq, m.task_ref ?? null, m.generation ?? null);
          if (estimate !== undefined) {
            check(
              slot &&
                typeof slot.expires === "number" &&
                m.created < estimate &&
                estimate < Math.min(r.due, r.until, slot.expires),
            );
            m.estimateAt = estimateAt;
          }
        }
        // The actual display number is issued on receipt and has the same byte length.
        envelope(m, { number: "0".repeat(32) });
      }
      if (slot && !controlDue) {
        if (p.kind === "progress" && slot.state === "queued")
          this.sql.prepare("UPDATE tasks SET state='started' WHERE id=?").run(slot.id);
        if (p.kind === "question")
          this.sql.prepare("UPDATE tasks SET state='waiting_input' WHERE id=?").run(slot.id);
        if (p.kind === "result")
          this.sql
            .prepare("UPDATE tasks SET state='completed',result=? WHERE id=?")
            .run(m.message_id, slot.id);
      }
      if (p.kind === "request")
        this.sql
          .prepare("INSERT INTO tasks(id,context,request) VALUES(?,?,?)")
          .run(m.task_ref as string, r.id, m.message_id);
      if (p.kind === "answer")
        this.sql
          .prepare("INSERT INTO answers VALUES(?,?)")
          .run(m.in_reply_to as string, m.message_id);
      this.sql
        .prepare("INSERT INTO messages VALUES(?,?,?,?,?,?,?,?)")
        .run(m.message_id, r.conversation, seq, ...key, intent, JSON.stringify(m));
      this.sql.prepare("INSERT INTO jobs(id) VALUES(?)").run(m.message_id);
      this.reserve?.(m);
      confirm?.(m);
      return queued(m, false);
    });
  }
}
function queued(m: Message, replayed: boolean) {
  const { message_id, seq, task_ref, in_reply_to } = m;
  return { message_id, seq, task_ref, in_reply_to, receipt: "queued", replayed };
}
