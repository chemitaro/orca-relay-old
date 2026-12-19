import { createHash } from "node:crypto";
import type { Raw } from "./automation.ts";
import { historyRow, latestRun, readChat } from "./capabilities.ts";
import { envelope } from "./envelope.ts";
import { check, type Ledger, type Message, opaque } from "./ledger.ts";
import { observe } from "./orca.ts";
import { quote } from "./receiver.ts";
import { type Attachment, directPrompt, type directTarget, resultOf } from "./target.ts";

const digest = (s: string) => createHash("sha256").update(s).digest("hex");
function matchesDisplay(raw: string, expected: string) {
  let left = 0,
    right = raw.length;
  while (right > expected.length) {
    const last = raw[right - 1];
    if (last !== " " && last !== "\t" && last !== "\n") break;
    right -= last === "\n" && raw[right - 2] === "\r" ? 2 : 1;
  }
  while (right - left > expected.length) {
    const start = left;
    while (raw[left] === "`" && raw[right - 1] === "`" && left < right) {
      left++;
      right--;
    }
    if (left === start || raw[left++] !== "\n" || raw[--right] !== "\n") return false;
  }
  return raw.slice(left, right) === expected;
}

type Reason = "effect_unknown" | "display_timeout" | "mismatch";
export function directDelivery(
  db: Ledger,
  m: Attachment,
  tool: string,
  execute: Raw,
  target: ReturnType<typeof directTarget>,
  reserve: (id: string, launch: () => Promise<string>) => Promise<string>,
  halt: (reason: Reason, id: string) => void,
) {
  const { sql } = db;
  ensureDisplays(db);
  let running = false,
    polling = false,
    receiving = false,
    failed = false;
  let next = 0,
    attempts = 0;
  const pending = () =>
    sql
      .prepare("SELECT * FROM displays WHERE shown IS NULL AND reason IS NOT 'display_mismatch'")
      .get();
  function fail(reason: Reason, id: string) {
    if (failed) return;
    failed = true;
    sql.prepare("UPDATE displays SET reason=? WHERE id=? AND shown IS NULL").run(reason, id);
    sql
      .prepare("UPDATE jobs SET state='held',reason=? WHERE id=? AND state IN ('queued','sending')")
      .run(reason, id);
    halt(reason, id);
  }
  function render(x: Message, number: string) {
    return db.profile === "daily"
      ? envelope(x, { number }).lines.join("\n")
      : quote(x.message_id, x.input.kind, number, x.input.text);
  }
  function message(id: string) {
    const x = db.find("id=?", id);
    check(
      !failed &&
        x &&
        x.message_id === id &&
        x.from === "dot" &&
        db.valid(x) &&
        x.registration.id === m.trial &&
        x.registration.generation === m.generation &&
        x.registration.range === m.range &&
        db.now() < x.registration.due,
    );
    if (db.profile === "daily") render(x, "0".repeat(32));
    if (x.task_ref) {
      const expires = sql.prepare("SELECT expires FROM tasks WHERE id=?").get(x.task_ref)?.expires;
      check(typeof expires === "number" && db.now() < expires);
    }
    return x;
  }
  function matches(row: Awaited<ReturnType<typeof latestRun>>, id: string) {
    check(
      row &&
        row.id === id &&
        row.automationId === m.automation &&
        row.trigger === "manual" &&
        row.sessionKind === "chat" &&
        row.error === null &&
        ["pending", "dispatching", "dispatched", "completed"].includes(row.status) &&
        (row.chatSessionId === m.chat ||
          (row.chatSessionId === null && ["pending", "dispatching"].includes(row.status))),
    );
    return row;
  }
  async function dispatch(id: string) {
    if (
      failed ||
      running ||
      pending() ||
      !sql.prepare("SELECT 1 FROM jobs WHERE id=? AND state='queued'").get(id)
    )
      return;
    running = true;
    let unknown = false;
    try {
      const runId = await target.perform(async (valid) => {
        db.tx(() => {
          valid();
          message(id);
          check(
            sql.prepare("UPDATE jobs SET state='sending' WHERE id=? AND state='queued'").run(id)
              .changes,
          );
          sql.prepare("INSERT INTO effects(key,id,at) VALUES(?,?,?)").run(id, id, db.now());
        });
        const raw = await reserve(id, () => {
          valid();
          message(id);
          check(sql.prepare("SELECT 1 FROM jobs WHERE id=? AND state='sending'").get(id));
          unknown = true;
          return execute(["automations", "run", m.automation, "--json"]);
        });
        valid();
        unknown = false;
        const result = resultOf(raw, m);
        check(typeof result.runId === "string");
        return matches(historyRow.parse(result.run), result.runId).id;
      }, true);
      db.tx(() => {
        const x = message(id);
        check(
          sql.prepare("UPDATE jobs SET state='accepted' WHERE id=? AND state='sending'").run(id)
            .changes,
        );
        sql.prepare("UPDATE effects SET admission=? WHERE id=?").run(runId, id);
        const at = db.now();
        sql
          .prepare(
            "INSERT INTO displays(id,run,registration,generation,task,chat,actor,admitted) VALUES(?,?,?,?,?,?,?,?)",
          )
          .run(id, runId, m.trial, m.generation, x.task_ref ?? null, m.chat, m.bot, at);
        db.record(x, "target_admitted", runId, at);
        next = at;
        attempts = 0;
      });
    } catch {
      fail(unknown ? "effect_unknown" : "mismatch", id);
    } finally {
      running = false;
    }
  }
  const timeout = new Error("display_timeout");
  function checkTime(admitted: unknown, at: number) {
    check(at >= Number(admitted));
    if (at >= Number(admitted) + 120000) throw timeout;
  }
  function checkEvidenceTime(x: Message, admitted: unknown, at: number) {
    checkTime(admitted, at);
    check(at < x.registration.due);
    if (x.task_ref) {
      const task = sql.prepare("SELECT expires FROM tasks WHERE id=?").get(x.task_ref);
      check(task && at < Number(task.expires));
    }
  }
  function current(id: string, run: string) {
    const row = pending(),
      x = message(id);
    check(
      row &&
        row.id === id &&
        row.run === run &&
        row.registration === m.trial &&
        row.generation === m.generation &&
        row.task === (x.task_ref ?? null) &&
        row.chat === m.chat &&
        row.actor === m.bot,
    );
    checkTime(row.admitted, db.now());
    return { row, x };
  }
  async function receive(
    bind: (guard: () => boolean) => void = () => {},
  ): Promise<{ preparing?: true; block?: string }> {
    check(!failed && !receiving);
    if (running) return { preparing: true };
    const row = pending();
    check(row && row.fetched === null);
    const id = String(row.id),
      run = String(row.run);
    receiving = true;
    try {
      return await target.perform(async (valid) => {
        current(id, run);
        const status = matches(await latestRun(m, execute), run).status;
        valid();
        if (status === "pending" || status === "dispatching") return { preparing: true as const };
        check(status === "dispatched");
        return db.tx(() => {
          const { row, x } = current(id, run);
          check(row.fetched === null);
          const number = opaque(),
            block = render(x, number),
            at = db.now();
          checkEvidenceTime(x, row.admitted, at);
          check(
            sql
              .prepare(
                "UPDATE displays SET number=?,expected=?,fetched=? WHERE id=? AND fetched IS NULL",
              )
              .run(number, digest(block), at, id).changes,
          );
          db.record(x, "fetch", m.bot, at);
          valid();
          bind(() => {
            try {
              const latest = current(id, run);
              return (
                latest.row.number === number &&
                latest.row.fetched === at &&
                latest.row.expected === digest(block) &&
                latest.x.generation === x.generation &&
                render(latest.x, number) === block &&
                !!sql
                  .prepare(
                    "SELECT 1 FROM evidence WHERE id=? AND kind='fetch' AND actor=? AND at=? AND generation=?",
                  )
                  .get(id, m.bot, at, m.generation)
              );
            } catch {
              return false;
            }
          });
          return { block };
        });
      });
    } catch (error) {
      fail(error === timeout ? "display_timeout" : "mismatch", id);
      throw Error("denied");
    } finally {
      receiving = false;
    }
  }
  async function tick() {
    if (failed || polling || running) return;
    const pendingRow = pending();
    if (!pendingRow) return;
    const id = String(pendingRow.id),
      run = String(pendingRow.run);
    if (db.now() >= Number(pendingRow.admitted) + 120000) return fail("display_timeout", id);
    if (db.now() < next) return;
    if (attempts >= 24) return fail("display_timeout", id);
    attempts++;
    next = db.now() + 5000;
    polling = true;
    try {
      await target.perform(async (valid) => {
        const history = matches(await latestRun(m, execute), run);
        valid();
        const { row } = current(id, run);
        if (history.status !== "completed") return;
        const snap = history.outputSnapshot;
        check(
          snap &&
            !snap.truncated &&
            typeof row.fetched === "number" &&
            snap.capturedAt >= row.fetched &&
            snap.capturedAt <= db.now() &&
            (db.profile === "daily" || digest(snap.content) === row.expected),
        );
        const page = await readChat(m, execute);
        valid();
        checkTime(row.admitted, db.now());
        if (page.state === "working") return;
        const [start, call, end] = page.entries;
        check(
          page.state === "done" &&
            start?.kind === "message" &&
            start.role === "user" &&
            start.text === directPrompt &&
            call?.kind === "tool" &&
            call.name === tool &&
            call.state === "completed" &&
            end?.kind === "message" &&
            end.role === "assistant",
        );
        db.tx(() => {
          valid();
          const { row: proof, x } = current(id, run);
          check(
            proof.admitted === row.admitted &&
              sql
                .prepare("SELECT 1 FROM effects WHERE id=? AND key=? AND admission=?")
                .get(id, id, run) &&
              sql
                .prepare("SELECT count(*) n FROM evidence WHERE id=? AND kind='target_admitted'")
                .get(id)?.n === 1 &&
              sql
                .prepare(
                  "SELECT 1 FROM evidence WHERE id=? AND kind='target_admitted' AND actor=? AND at=? AND generation=?",
                )
                .get(id, run, proof.admitted, m.generation) &&
              proof.fetched === row.fetched &&
              proof.expected === row.expected &&
              proof.number === row.number &&
              typeof proof.number === "string" &&
              sql
                .prepare(
                  "SELECT 1 FROM evidence WHERE id=? AND kind='fetch' AND actor=? AND at=? AND generation=?",
                )
                .get(id, m.bot, proof.fetched, m.generation),
          );
          const expected = render(x, proof.number);
          check(digest(expected) === proof.expected);
          const exact = end.text === snap.content && snap.content === expected;
          if (!exact) {
            check(db.profile === "daily");
            if (end.text !== snap.content || !matchesDisplay(snap.content, expected)) {
              for (const past of sql
                .prepare(
                  "SELECT id,number,expected FROM displays WHERE registration=? AND shown IS NOT NULL",
                )
                .iterate(m.trial)) {
                const old = db.find("id=?", past.id);
                check(old && typeof past.number === "string");
                const prior = render(old, past.number);
                check(
                  digest(prior) === past.expected &&
                    !matchesDisplay(snap.content, prior) &&
                    !matchesDisplay(end.text, prior),
                );
              }
              checkEvidenceTime(x, proof.admitted, db.now());
              check(
                sql
                  .prepare(
                    "UPDATE displays SET reason='display_mismatch' WHERE id=? AND shown IS NULL AND reason IS NULL",
                  )
                  .run(id).changes === 1,
              );
              check(
                sql
                  .prepare(
                    "UPDATE jobs SET state='held',reason='display_mismatch' WHERE id=? AND state='accepted'",
                  )
                  .run(id).changes === 1,
              );
              valid();
              checkEvidenceTime(x, proof.admitted, db.now());
              return;
            }
          }
          const at = db.now();
          checkEvidenceTime(x, proof.admitted, at);
          check(
            sql.prepare("UPDATE displays SET shown=? WHERE id=? AND shown IS NULL").run(at, id)
              .changes,
          );
          observe(db, {
            trial: m.trial,
            chat: x.registration.conversation,
            actor: x.registration.orca.subject,
            generation: m.generation,
            source: "dot",
            message_id: id,
            at,
            display: proof.number,
          });
          valid();
          checkEvidenceTime(x, proof.admitted, db.now());
        });
      });
    } catch (error) {
      fail(error === timeout ? "display_timeout" : "mismatch", id);
    } finally {
      polling = false;
    }
  }
  return { dispatch, receive, tick, busy: () => running || !!pending() };
}

export function ensureDisplays(db: Ledger) {
  const { sql } = db;
  sql.exec(`CREATE TABLE IF NOT EXISTS effects(key TEXT PRIMARY KEY,id TEXT UNIQUE,at INTEGER,admission TEXT UNIQUE);
 CREATE TABLE IF NOT EXISTS displays(id TEXT PRIMARY KEY,run TEXT UNIQUE,registration TEXT,generation INTEGER,task TEXT,chat TEXT,actor TEXT,admitted INTEGER,number TEXT UNIQUE,fetched INTEGER,expected TEXT,shown INTEGER,reason TEXT);
 CREATE UNIQUE INDEX IF NOT EXISTS one_display ON displays((1)) WHERE shown IS NULL AND reason IS NOT 'display_mismatch';`);
}
