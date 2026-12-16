import assert from "node:assert/strict";
import test from "node:test";
import { fixture, msg } from "./fixture.ts";

test("T-04 valid references cannot switch execution slots", (t) => {
  const { db, config } = fixture(t);
  const a = db.post("orca", { ...msg, kind: "request" });
  const original = structuredClone(config);
  config.id = "other";
  config.dot.connection = "next";
  config.orca.connection = "second";
  const b = db.post("orca", {
    ...msg,
    kind: "request",
    context_ref: "other",
    client_msg_id: "two",
  });
  const via = db.get("dot", b.message_id).reply_via;
  assert.ok(via);
  Object.assign(config, original);
  const own = db.get("dot", a.message_id).reply_via;
  const { claim_ref } = db.claim("dot", {
    task_ref: a.task_ref,
    message_id: a.message_id,
    processing_generation: 1,
  });
  const work = { ...msg, claim_ref, processing_generation: 1 };
  for (const task_ref of [a.task_ref, b.task_ref])
    assert.throws(() => db.post("dot", { ...work, task_ref, reply_ref: via.reply_ref }));
  db.post("dot", { ...work, task_ref: a.task_ref, reply_ref: own?.reply_ref });
  assert.throws(() => db.get("dot", b.message_id));
  assert.throws(() => db.get("orca", a.message_id));
});
test("T-04 pages, parent and final authorization", (t) => {
  const { db, open, config, clock } = fixture(t);
  for (let i = 0; i < 51; i++) db.post("dot", { ...msg, client_msg_id: String(i) });
  const args = { context_ref: config.id };
  const first = db.list("orca", args);
  assert.equal(first.messages.length, 50);
  assert.throws(() => db.list("orca", { ...args, limit: 51 }));
  const next = { ...args, cursor: first.next_cursor };
  assert.throws(() => db.list("dot", next));
  assert.equal(open().list("orca", next).messages[0].seq, 51);
  const q = db.post("orca", { ...msg, kind: "question" });
  const via = db.get("dot", q.message_id).reply_via;
  assert.ok(via);
  const a = db.post("dot", { ...msg, ...viaArgs(via), kind: "answer" });
  assert.equal(a.in_reply_to, q.message_id);
  assert.throws(() =>
    db.post("dot", { ...msg, ...viaArgs(via), client_msg_id: "again", kind: "answer" }),
  );
  const base = structuredClone(config);
  for (const patch of [
    { active: false },
    { generation: 2 },
    { scope: "changed" },
    { dot: { ...config.dot, read: false } },
    { dot: { ...config.dot, subject: "other" } },
    {},
  ]) {
    Object.assign(config, base, patch);
    if (!Object.keys(patch).length) clock.ms = config.until;
    assert.throws(() => db.get("dot", q.message_id));
    assert.equal(db.delivery(q.message_id), undefined);
    assert.throws(() => db.receipt("dot", { message_id: q.message_id }));
  }
});
function viaArgs(v: { reply_ref: string }) {
  return { reply_ref: v.reply_ref };
}
test("T-04 reply is issued only after receipt", (t) => {
  const { db } = fixture(t);
  const q = db.post("orca", { ...msg, kind: "question" });
  const stored = db.find("id=?", q.message_id);
  assert.throws(() => db.post("dot", { ...msg, kind: "answer", reply_ref: stored?.reply }));
});
