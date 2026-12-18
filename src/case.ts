import { check, type Ledger, type Message } from "./ledger.ts";
export function restrict(db: Ledger, enabled: () => boolean) {
  db.sql.exec(
    "CREATE TABLE control(singleton INTEGER PRIMARY KEY CHECK(singleton=1),operation TEXT,due INTEGER)",
  );
  db.validatePost = (side, p, parent) => {
    check(enabled());
    const control = db.sql.prepare("SELECT * FROM control").get();
    if (control) {
      const due = db.now() + 120000;
      check(
        !control.due &&
          control.operation === p.client_msg_id &&
          side === "orca" &&
          p.kind === "question" &&
          !p.claim_ref &&
          p.processing_generation === undefined &&
          !p.response_due_at &&
          due < db.current().until - 600000,
      );
      db.sql.prepare("UPDATE control SET due=?").run(due);
      return due;
    }
    check(db.now() < db.current().due);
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
  return (id: string) =>
    db.tx(() => {
      check(
        enabled() &&
          id.trim() &&
          id.length <= 256 &&
          db.now() + 120000 < db.current().until - 600000,
      );
      check(
        db.sql
          .prepare(
            "SELECT 1 FROM tasks WHERE state='completed' AND EXISTS(SELECT 1 FROM evidence WHERE id=tasks.result AND kind='fetch') AND EXISTS(SELECT 1 FROM evidence WHERE id=tasks.result AND kind='display')",
          )
          .get(),
      );
      check(!db.sql.prepare("SELECT 1 FROM messages WHERE key=?").get(id));
      db.sql.prepare("INSERT INTO control VALUES(1,?,NULL)").run(id);
    });
}

export function directCases(db: Ledger, profile: "daily" | "trial", enabled: () => boolean) {
  check(db.profile === profile);
  const { sql } = db;
  function proof(id: string, kind: string) {
    return !!sql.prepare("SELECT 1 FROM evidence WHERE id=? AND kind=?").get(id, kind);
  }
  db.validatePost = (side, p, parent) => {
    const r = db.current();
    check(enabled() && db.now() < r.due);
    const history = sql
      .prepare("SELECT data FROM messages WHERE room=? ORDER BY seq")
      .all(r.conversation)
      .map((row) => JSON.parse(String(row.data)) as Message);
    const previous = history.findLast((x) => x.from === "dot");
    if (previous) check(proof(previous.message_id, "display"));
    if (p.kind === "request") {
      check(side === "orca" && !p.task_ref && !parent && !p.claim_ref && !p.processing_generation);
      if (history.length)
        check(
          profile === "daily" &&
            history.at(-1)?.input.kind === "result" &&
            !sql.prepare("SELECT 1 FROM jobs WHERE state!='accepted'").get(),
        );
      return;
    }
    const a = history.findLast((x) => x.input.kind === "request");
    check(a?.task_ref && p.task_ref === a.task_ref && parent);
    const task = sql.prepare("SELECT * FROM tasks WHERE id=? AND context=?").get(a.task_ref, r.id);
    check(
      task &&
        task.state !== "completed" &&
        task.generation === p.processing_generation &&
        db.now() < Number(task.expires),
    );
    const messages = history.filter((x) => x.task_ref === a.task_ref);
    const { unanswered } = db.questions(a.task_ref);
    if (side === "orca") {
      check(
        !p.claim_ref &&
          ["message", "answer"].includes(p.kind) &&
          unanswered.length === 1 &&
          parent.message_id === unanswered[0] &&
          parent.input.kind === "question" &&
          proof(parent.message_id, "display"),
      );
    } else {
      check(
        parent.message_id === a.message_id && ["progress", "question", "result"].includes(p.kind),
      );
      if (messages.length === 1) check(p.kind === "progress");
      if (p.kind === "question") check(task.state === "started" && !unanswered.length);
      if (task.state === "waiting_input") check(unanswered.length === 1 && p.kind === "progress");
    }
    if (profile === "daily") return;
    const order = [
      "request",
      "progress",
      "question",
      "message",
      "progress",
      "progress",
      "answer",
      "result",
    ];
    check(order[messages.length] === p.kind && p.processing_generation === 1);
    const [, start, , note, , , answer] = messages;
    if (note) check(proof(note.message_id, "fetch"));
    if (start) {
      const elapsed = db.now() - start.created;
      check(elapsed >= 0 && elapsed <= 600000);
      if (messages.length === 4) check(elapsed < 300000);
      if (messages.length === 5) check(elapsed >= 300000 && elapsed < 600000);
    }
    if (answer)
      check(
        proof(answer.message_id, "fetch") &&
          db.now() > a.created + 300000 &&
          task.state === "started",
      );
  };
}
