import { check, type Ledger, type Message } from "./ledger.ts";
export function restrict(db: Ledger, enabled: () => boolean) {
  db.validatePost = (side, p, parent) => {
    check(enabled() && db.now() < db.current().due);
    check(!db.sql.prepare("SELECT 1 FROM messages WHERE key=?").get(p.client_msg_id));
    const history = db.sql
      .prepare("SELECT data FROM messages ORDER BY seq")
      .all()
      .map((row) => JSON.parse(String(row.data)) as Message);
    if (!history.length) {
      check(
        side === "orca" &&
          p.kind === "request" &&
          !p.claim_ref &&
          p.processing_generation === undefined,
      );
      return;
    }
    const [a, start, q, note] = history;
    const elapsed = db.now() - a.created;
    check(p.task_ref === a.task_ref && p.processing_generation === 1);
    const slot = db.sql.prepare("SELECT expires FROM tasks WHERE id=?").get(a.task_ref as string);
    check(slot && db.now() < Number(slot.expires));
    if (side === "orca") {
      check(!p.claim_ref && q && parent?.message_id === q.message_id);
      if (p.kind === "message") check(history.length === 3);
      else
        check(
          p.kind === "answer" &&
            history.length >= 5 &&
            history.at(-1)?.input.kind === "progress" &&
            Number(history.at(-1)?.created) >= a.created + 300000,
        );
      return;
    }
    check(parent?.message_id === a.message_id);
    if (!start) check(p.kind === "progress");
    else if (!q) check(p.kind === "question");
    else {
      check(note);
      if (history.at(-1)?.input.kind === "answer") check(p.kind === "result" && elapsed > 300000);
      else
        check(
          p.kind === "progress" &&
            db.sql
              .prepare("SELECT 1 FROM evidence WHERE id=? AND kind='fetch'")
              .get(note.message_id),
        );
    }
  };
}
