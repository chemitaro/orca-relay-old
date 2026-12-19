import type { Ledger, Message } from "./ledger.ts";
export function monitor(db: Ledger) {
  return db.tx(() => {
    const now = db.now();
    ensureNotices(db);
    const add = db.sql.prepare("INSERT OR IGNORE INTO notices VALUES(?,?,?,?,?)");
    if (db.sql.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='displays'").get())
      db.sql
        .prepare(`INSERT OR IGNORE INTO notices
        SELECT id,'display',admitted+120000,?,reason FROM displays
        WHERE shown IS NULL AND reason IN ('display_timeout','mismatch','display_mismatch')`)
        .run(now);
    const messages: Message[] = db.sql
      .prepare("SELECT data FROM messages ORDER BY seq")
      .all()
      .map((row) => JSON.parse(String(row.data)));
    for (const m of messages) {
      const id = m.message_id;
      function missing(kind: string, due: number, action: string) {
        if (now > due) add.run(id, kind, due, now, action);
      }
      const arrival = m.created + (m.registration.arrivalMs ?? 120000);
      if (
        !db.sql
          .prepare("SELECT 1 FROM evidence WHERE id=? AND kind IN ('fetch','display') AND at<=?")
          .get(id, arrival)
      )
        missing("arrival", arrival, "check recipient and conversation");
      const due = m.controlDue ?? m.registration.due;
      if (
        m.input.kind === "question" &&
        !messages.some((x) => x.in_reply_to === id && x.input.kind === "answer" && x.created <= due)
      )
        missing(
          "answer",
          due,
          m.controlDue
            ? "check subscription history, conversation and unanswered question"
            : "check unanswered question",
        );
      if (m.input.kind !== "request") continue;
      const children = messages.filter((x) => x.in_reply_to === id);
      const result = children.find((x) => x.input.kind === "result");
      if (!result || result.created > due) missing("result", due, "check processing state");
      const updates = children.filter((x) => x.input.kind === "progress");
      const interval = m.registration.updateMs ?? 300000;
      if (!updates.length || interval <= 0) continue;
      for (
        let end = updates[0].created + interval;
        end < Math.min(now, result?.created ?? now);
        end += interval
      ) {
        if (!updates.some((x) => x.created > end - interval && x.created <= end))
          missing("progress", end, "check latest progress");
      }
    }
    return db.sql
      .prepare("SELECT * FROM notices ORDER BY due,id,kind")
      .all()
      .map((n) => {
        const evidence = db.sql
          .prepare("SELECT kind,at FROM evidence WHERE id=? ORDER BY at DESC,rowid DESC")
          .all(n.id);
        const m = messages.find((m) => m.message_id === n.id);
        const expected =
          m?.from === "orca"
            ? ["callback_accepted", "fetch"]
            : ["target_admitted", "fetch", "display"];
        const missing = expected.filter((k) => !evidence.some((e) => e.kind === k));
        if (n.kind !== "arrival" && n.kind !== "display")
          missing.push(String(n.kind) + "_by_deadline");
        return {
          ...n,
          id: n.id,
          kind: n.kind,
          action: n.action,
          due: n.due,
          last_kind: evidence[0]?.kind ?? "queued",
          last_at: evidence[0]?.at ?? m?.created,
          missing,
        };
      });
  });
}

export function ensureNotices(db: Ledger) {
  db.sql.exec(
    "CREATE TABLE IF NOT EXISTS notices(id TEXT,kind TEXT,due INTEGER,detected INTEGER,action TEXT,PRIMARY KEY(id,kind,due))",
  );
}
