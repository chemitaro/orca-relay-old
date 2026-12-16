import assert from "node:assert/strict";
import test from "node:test";
import { fixture, msg } from "./fixture.ts";

test("T-03 same intent on independent connections has one reservation", async (t) => {
  const { db, open } = fixture(t);
  const other = open();
  const [a, b] = await Promise.all([db, other].map(async (x) => x.post("orca", msg)));
  assert.equal(a.message_id, b.message_id);
  assert.equal(b.replayed, true);
  assert.equal(open().jobs().length, 1);
});
test("T-03 durable sender and atomic recovery", (t) => {
  const { db, open, config } = fixture(t);
  const text = "界".repeat(2730) + "ab";
  const input = { ...msg, text };
  db.save(input);
  assert.deepEqual(open().pending("one"), input);
  for (const extra of [{ text: text + "c" }, { attachment: true }])
    assert.throws(() => db.post("orca", { ...input, ...extra }));
  db.sql.exec(
    "CREATE TEMP TRIGGER abort BEFORE INSERT ON jobs BEGIN SELECT RAISE(ABORT,'fault'); END",
  );
  assert.throws(() => db.post("orca", input), /fault/);
  assert.equal(open().jobs().length, 0);
  db.sql.exec("DROP TRIGGER abort");
  const saved = db.post("orca", input);
  assert.equal(saved.seq, 1);
  assert.equal(saved.receipt, "queued");
  db.close();
  const next = open();
  assert.equal(next.receipt("orca", { client_msg_id: "one" }).message_id, saved.message_id);
  assert.equal(
    next.post("orca", {
      ...input,
      scope_ref: config.scope,
      response_due_at: new Date(config.due).toISOString(),
    }).replayed,
    true,
  );
  for (const change of [
    { context_ref: "x" },
    { task_ref: "x" },
    { reply_ref: "x" },
    { kind: "question" },
    { text: "x" },
    { scope_ref: "x" },
    { response_due_at: new Date(0).toISOString() },
    { processing_generation: 2 },
    { claim_ref: "x" },
  ])
    assert.throws(() => next.post("orca", { ...input, ...change }), /id_conflict/);
  assert.equal(next.post("orca", { ...input, client_msg_id: "two" }).seq, 2);
  config.orca.read = false;
  assert.throws(() => next.post("orca", input), /denied/);
});
