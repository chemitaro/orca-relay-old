import { createHmac } from "node:crypto";
import { check, type Ledger } from "./ledger.ts";
import { equal } from "./mcp.ts";
import { name, type Subscriptions, TrialSubscriptions } from "./webhook.ts";
export async function deliver(
  h: Subscriptions,
  id: string,
  allow: (slot?: symbol) => boolean = () => true,
  resume: () => void = () => {},
) {
  const { db } = h;
  const state = (value: string, reason: string | null = null) =>
    db.sql.prepare("UPDATE jobs SET state=?,reason=? WHERE id=?").run(value, reason, id);
  const trial = h instanceof TrialSubscriptions;
  const start = db.tx(() => {
    const row = db.sql
      .prepare(
        "SELECT * FROM events JOIN jobs USING(id) WHERE id=? AND state='queued' AND due<=? AND n<4",
      )
      .get(id, db.now());
    if (!row || (trial && h.row()?.state === "checking")) return;
    const m = db.delivery(id),
      s = h.active();
    if (!m || !s || s.life !== row.life || !allow()) {
      state("held");
      return;
    }
    const n = Number(row.n) + 1;
    state("sending");
    db.sql.prepare("UPDATE events SET n=? WHERE id=?").run(n, id);
    db.sql.prepare("INSERT INTO attempts(id,n,at) VALUES(?,?,?)").run(id, n, db.now());
    return { m, s, n, body: Buffer.from(row.body as Uint8Array) };
  });
  if (!start) return;
  const { m, s, n, body } = start;
  let status = 0,
    uncertain = false,
    written = false;
  try {
    status = (
      await h.send(
        s.url,
        s.id,
        s.secrets,
        JSON.parse(body.toString()).eventId,
        body,
        (slot) => {
          check(
            allow(slot) &&
              db.valid(m) &&
              h.active()?.revision === s.revision &&
              (s.secrets.length === 1 || db.now() < s.rotation) &&
              db.sql.prepare("SELECT 1 FROM jobs WHERE id=? AND state='sending'").get(id),
          );
        },
        false,
        () => {
          written = true;
        },
      )
    ).status;
  } catch (e) {
    uncertain = written;
    const code = (e as NodeJS.ErrnoException)?.code;
    status =
      (code &&
        ["ECONNRESET", "ETIMEDOUT", "ECONNREFUSED", "ABORT_ERR", "EAI_AGAIN"].includes(code)) ||
      (e instanceof Error && e.message === "timeout")
        ? 408
        : 0;
  }
  resume();
  db.tx(() => {
    db.sql.prepare("UPDATE attempts SET status=? WHERE id=? AND n=?").run(status, id, n);
    if (trial) {
      if (!db.sql.prepare("SELECT 1 FROM jobs WHERE id=? AND state='sending'").get(id)) return;
      const current = h.row();
      if (uncertain && current?.revision !== s.revision) return state("held", "effect_unknown");
      if (
        !written &&
        current?.life === s.life &&
        current.revision !== s.revision &&
        current.state !== "off" &&
        allow()
      ) {
        db.sql.prepare("DELETE FROM attempts WHERE id=? AND n=?").run(id, n);
        db.sql.prepare("UPDATE events SET n=n-1 WHERE id=?").run(id);
        state("queued");
        return;
      }
    }
    if (status === 410) {
      const current = h.row();
      if (current?.life === s.life) h.disable(current);
    }
    if (status >= 200 && status < 300) {
      db.record(m, "callback_accepted", s.id);
      state("accepted");
    } else if (
      n < 4 &&
      (status === 408 || status === 429 || status >= 500) &&
      db.valid(m) &&
      (h.active()?.life === s.life ||
        (trial && h.row()?.state === "checking" && h.row()?.life === s.life)) &&
      allow()
    ) {
      db.sql.prepare("UPDATE events SET due=? WHERE id=?").run(db.now() + 1000 * 2 ** n, id);
      state("queued");
    } else state("held", status ? `callback_${status}` : "validation_failed");
  });
}
export function receive(
  db: Ledger,
  subscription: string,
  key: Buffer,
  headers: Record<string, string>,
  body: Buffer,
) {
  const id = headers["webhook-id"],
    time = headers["webhook-timestamp"];
  check(
    headers["X-MCP-Subscription-Id"] === subscription &&
      Math.abs(Number(time) - db.now() / 1000) <= 300,
  );
  const signature = createHmac("sha256", key)
    .update(`${id}.${time}.`)
    .update(body)
    .digest("base64");
  check(headers["webhook-signature"].split(" ").some((s) => equal(s, `v1,${signature}`)));
  const event = JSON.parse(body.toString());
  check(event.name === name && id === event.eventId);
  return db.tx(() => {
    const message = event.data?.message_id;
    check(typeof message === "string");
    const saved = db.sql.prepare("SELECT body FROM events WHERE id=?").get(message);
    check(saved && body.equals(Buffer.from(saved.body as Uint8Array)));
    db.sql.exec(
      "CREATE TABLE IF NOT EXISTS pending(subscription TEXT,id TEXT,PRIMARY KEY(subscription,id))",
    );
    if (!db.sql.prepare("INSERT OR IGNORE INTO inbox VALUES(?,?)").run(subscription, id).changes)
      return [];
    let cursor = db.sql
      .prepare("SELECT cursor FROM scans WHERE subscription=?")
      .get(subscription)?.cursor;
    const ids: string[] = [];
    for (;;) {
      const page = db.list("dot", { context_ref: db.current().id, cursor });
      ids.push(...page.messages.map((x) => x.message_id));
      cursor = page.next_cursor;
      if (page.messages.length < 50) break;
    }
    const save = db.sql.prepare("INSERT OR IGNORE INTO pending VALUES(?,?)");
    for (const item of ids) save.run(subscription, item);
    check(
      db.sql
        .prepare("SELECT 1 FROM pending WHERE subscription=? AND id=?")
        .get(subscription, message),
    );
    db.sql.prepare("INSERT OR REPLACE INTO scans VALUES(?,?)").run(subscription, cursor);
    return ids;
  });
}
