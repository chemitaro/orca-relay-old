import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { envelope, estimateTime } from "./envelope.ts";
import { check, type Ledger, opaque, type PostOptions } from "./ledger.ts";
import { dailySchemas, tools } from "./schema.ts";

const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
export function dailyTools(db: Ledger, seal: Buffer) {
  check(db.profile === "daily" && seal.length === 32);
  const { sql } = db;
  ensureReferences(db);
  function slot(task: string) {
    const r = db.current();
    const row = sql.prepare("SELECT * FROM tasks WHERE id=? AND context=?").get(task, r.id);
    check(
      row &&
        typeof row.request === "string" &&
        typeof row.generation === "number" &&
        r.active &&
        r.dot.read &&
        db.now() < Math.min(r.due, r.until),
    );
    const a = db.find("id=?", row.request);
    check(a && a.task_ref === task && db.valid(a) && a.input.kind === "request");
    return { a, row, generation: row.generation };
  }
  function mode(task: string, value: string) {
    sql.prepare("INSERT OR IGNORE INTO modes VALUES(?,?)").run(task, value);
    check(sql.prepare("SELECT mode FROM modes WHERE task=?").get(task)?.mode === value);
  }
  function binding(task: string, n: number) {
    const { a, row, generation } = slot(task);
    return digest([
      db.current(),
      task,
      a.message_id,
      generation,
      n,
      n ? row.claim : null,
      n ? row.expires : null,
    ]);
  }
  function issue(task: string, n: number) {
    const token = opaque(),
      nonce = randomBytes(12),
      bound = binding(task, n);
    const cipher = createCipheriv("aes-256-gcm", seal, nonce);
    cipher.setAAD(Buffer.from(bound));
    const box = Buffer.concat([nonce, cipher.update(token), cipher.final(), cipher.getAuthTag()]);
    sql
      .prepare("INSERT INTO refs(hash,task,n,binding,box) VALUES(?,?,?,?,?)")
      .run(digest(token), task, n, bound, box);
    return token;
  }
  function current(task: string, n: number) {
    const ref = sql
      .prepare("SELECT * FROM refs WHERE task=? AND n=? AND message IS NULL")
      .get(task, n);
    if (!ref) return;
    const bound = binding(task, n);
    check(bound === ref.binding && ref.box instanceof Uint8Array);
    const b = Buffer.from(ref.box);
    const cipher = createDecipheriv("aes-256-gcm", seal, b.subarray(0, 12));
    cipher.setAAD(Buffer.from(bound));
    cipher.setAuthTag(b.subarray(-16));
    const token = Buffer.concat([cipher.update(b.subarray(12, -16)), cipher.final()]).toString();
    check(digest(token) === ref.hash);
    return token;
  }
  function lookup(token: string) {
    const ref = sql.prepare("SELECT * FROM refs WHERE hash=?").get(digest(token));
    check(
      ref &&
        typeof ref.task === "string" &&
        typeof ref.n === "number" &&
        ref.binding === binding(ref.task, ref.n),
    );
    const { task, n } = ref;
    const { row, a, generation } = slot(task);
    if (n || ref.message) check(typeof row.claim === "string" && db.now() < Number(row.expires));
    return { task, n, row, a, generation, ref };
  }
  function consume(token: string, message: string, intent: string) {
    check(
      sql
        .prepare("UPDATE refs SET message=?,intent=?,box=NULL WHERE hash=? AND message IS NULL")
        .run(message, intent, digest(token)).changes === 1,
    );
  }
  function get(input: unknown) {
    return db.tx(() => {
      const result = db.get("dot", tools.get_message.parse(input).message_id);
      let request_ref: string | undefined;
      if (result.kind === "request" && result.task_ref && result.reply_via) {
        const task = result.task_ref;
        if (!slot(task).row.claim) request_ref = current(task, 0) ?? issue(task, 0);
      }
      const m = db.find("id=?", result.message_id);
      check(
        m &&
          m.message_id === result.message_id &&
          m.from === "orca" &&
          m.input.kind === result.kind &&
          m.input.text === result.text,
      );
      const { metadata, lines } = envelope(m, { now: db.now() });
      const { text: _body, reply_via, ...fields } = result;
      return {
        metadata: { ...fields, ...metadata, reply_via: reply_via && { ...reply_via, request_ref } },
        lines,
      };
    });
  }
  function claim(input: unknown) {
    return db.tx(() => {
      const p = dailySchemas.claim_task.parse(input);
      if (!("request_ref" in p)) {
        mode(p.task_ref, "explicit");
        return { ...db.claim("dot", p), request_ref: undefined };
      }
      const { task, n, row, a, generation, ref } = lookup(p.request_ref);
      mode(task, "simple");
      check(row.state !== "completed" && db.current().dot.write);
      if (n === 0 && ref.message) {
        const request_ref = current(task, 1);
        check(request_ref && ref.intent === digest(row.claim));
        return {
          granted: false,
          state: row.state,
          expires: row.expires,
          processing_generation: generation,
          unanswered: db.questions(task).unanswered,
          request_ref,
        };
      }
      check(!ref.message);
      const result = db.claim("dot", {
        message_id: a.message_id,
        task_ref: task,
        processing_generation: generation,
      });
      if (n) {
        check(!result.granted);
        return { ...result, request_ref: p.request_ref };
      }
      check(result.granted);
      consume(p.request_ref, a.message_id, digest(result.claim_ref));
      return { ...result, claim_ref: undefined, request_ref: issue(task, 1) };
    });
  }
  function receipt(input: unknown, only = false) {
    const p = dailySchemas.get_receipt.parse(input);
    if (!("request_ref" in p)) {
      const out = db.receipt("dot", p);
      check(db.find("id=?", out.message_id)?.from === "dot");
      return { ...out, request_ref: undefined };
    }
    const { task, n, ref, row } = lookup(p.request_ref);
    check(n > 0 && typeof ref.message === "string");
    const result = db.receipt("dot", { message_id: ref.message });
    const request_ref =
      only || row.state === "completed" || !db.current().dot.write
        ? undefined
        : current(task, n + 1);
    return { ...result, request_ref };
  }
  function post(input: unknown, options: PostOptions = {}) {
    return db.tx(() => {
      const parsed = dailySchemas.post_message.parse(input);
      const { estimate_at, ...p } = { estimate_at: undefined as string | undefined, ...parsed };
      if (estimate_at !== undefined) {
        check(options.estimateAt === undefined);
        options = { estimateAt: estimate_at };
      }
      if (options.estimateAt !== undefined) {
        check(p.kind === "progress");
        estimateTime(options.estimateAt);
      }
      if (!("request_ref" in p)) {
        check(p.task_ref);
        mode(p.task_ref, "explicit");
        return { ...db.post("dot", p, undefined, options), request_ref: undefined };
      }
      const { task, n, row, a, generation, ref } = lookup(p.request_ref);
      check(n > 0);
      mode(task, "simple");
      const intent = digest([
        p.kind,
        p.text,
        ...(options.estimateAt === undefined ? [] : [options.estimateAt]),
      ]);
      if (ref.message) {
        if (ref.intent !== intent) throw Error("id_conflict");
        return { ...receipt({ request_ref: p.request_ref }), replayed: true };
      }
      check(row.state !== "completed");
      const saved = db.post(
        "dot",
        {
          kind: p.kind,
          text: p.text,
          context_ref: a.registration.id,
          task_ref: task,
          scope_ref: a.registration.scope,
          reply_ref: a.reply,
          processing_generation: generation,
          claim_ref: row.claim,
          client_msg_id: opaque(),
        },
        undefined,
        options,
      );
      consume(p.request_ref, saved.message_id, intent);
      return { ...saved, request_ref: p.kind === "result" ? undefined : issue(task, n + 1) };
    });
  }
  return { get, claim, post, receipt };
}

export function ensureReferences(db: Ledger) {
  const { sql } = db;
  sql.exec(`CREATE TABLE IF NOT EXISTS refs(hash TEXT PRIMARY KEY,task TEXT,n INTEGER,binding TEXT,box BLOB,message TEXT,intent TEXT,UNIQUE(task,n));
 CREATE TABLE IF NOT EXISTS modes(task TEXT PRIMARY KEY,mode TEXT);`);
}
