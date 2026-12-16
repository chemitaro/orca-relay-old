import assert from "node:assert/strict";
import test from "node:test";
import { fixture, msg } from "./fixture.ts";

test("T-05 competing claims and reconciled replacement", async (t) => {
  const { db, open, clock } = fixture(t);
  const request = db.post("orca", { ...msg, kind: "request" });
  const args = {
    task_ref: request.task_ref,
    message_id: request.message_id,
    processing_generation: 1,
  };
  db.get("dot", request.message_id);
  const claims = await Promise.all([db, open()].map(async (x) => x.claim("dot", args)));
  assert.equal(claims.filter((c) => c.claim_ref).length, 1);
  clock.ms += 1800000;
  assert.throws(() => db.claim("dot", args));
  assert.ok(request.task_ref);
  db.reconcile(request.task_ref, true, true, 1);
  assert.throws(() => db.claim("dot", args));
  assert.ok(db.claim("dot", { ...args, processing_generation: 2 }).granted);
  assert.throws(() => db.reconcile(request.task_ref as string, true, true, 1));
  assert.equal(db.claim("dot", { ...args, processing_generation: 2 }).granted, false);
});
test("T-05 all answers must be fetched then reconciled", (t) => {
  const { db, config } = fixture(t);
  const request = db.post("orca", { ...msg, kind: "request" });
  const task_ref = request.task_ref;
  const args = { task_ref, message_id: request.message_id, processing_generation: 1 };
  const reply_ref = db.get("dot", request.message_id).reply_via?.reply_ref;
  const { claim_ref } = db.claim("dot", args);
  const work = { ...msg, task_ref, reply_ref, claim_ref, processing_generation: 1 };
  const result = { ...work, kind: "result", scope_ref: config.scope, client_msg_id: "result" };
  assert.throws(() => db.post("dot", result));
  const progress = { ...work, kind: "progress" };
  db.post("dot", progress);
  const questions = ["a", "b"].map((client_msg_id) =>
    db.post("dot", { ...work, kind: "question", client_msg_id }),
  );
  db.post("orca", { ...msg, task_ref, client_msg_id: "note" });
  db.post("dot", { ...progress, client_msg_id: "update" });
  for (const [i, q] of questions.entries()) {
    const answer = {
      ...msg,
      kind: "answer",
      task_ref,
      client_msg_id: String(i),
      reply_ref: db.get("orca", q.message_id).reply_via?.reply_ref,
    };
    const a = db.post("orca", answer);
    assert.throws(() => db.post("orca", { ...answer, client_msg_id: "duplicate" }));
    assert.equal(db.claim("dot", args).unanswered.length, 1 - i);
    assert.throws(() => db.post("dot", result));
    db.get("dot", a.message_id);
  }
  assert.throws(() => db.post("dot", result));
  assert.equal(db.claim("dot", args).state, "started");
  assert.throws(() => db.post("dot", { ...result, scope_ref: "old" }));
  const done = db.post("dot", result);
  assert.equal(db.get("orca", done.message_id).reply_via, null);
  assert.throws(() => db.post("dot", { ...progress, client_msg_id: "late" }));
});
test("T-05 replacement cannot fetch or dispatch previous generation answers", (t) => {
  const { db } = fixture(t);
  const { message_id, task_ref } = db.post("orca", { ...msg, kind: "request" });
  assert.ok(task_ref);
  const reply_ref = db.get("dot", message_id).reply_via?.reply_ref;
  const { claim_ref } = db.claim("dot", { message_id, task_ref, processing_generation: 1 });
  const work = { ...msg, reply_ref, task_ref, claim_ref, processing_generation: 1 };
  db.post("dot", { ...work, kind: "progress" });
  const q = db.post("dot", { ...work, kind: "question", client_msg_id: "q" });
  const a = db.post("orca", {
    ...msg,
    task_ref,
    kind: "answer",
    client_msg_id: "a",
    reply_ref: db.get("orca", q.message_id).reply_via?.reply_ref,
  });
  db.reconcile(task_ref, true, true, 1);
  assert.throws(() => db.get("dot", a.message_id));
  assert.equal(db.delivery(a.message_id), undefined);
  assert.equal(db.get("dot", message_id).processing_generation, 2);
  const note = { ...msg, task_ref, client_msg_id: "late" };
  assert.throws(() => db.post("orca", { ...note, processing_generation: 1 }));
  db.post("orca", { ...note, processing_generation: 2 });
});
test("T-05 request waits for outstanding standalone questions", (t) => {
  const { db } = fixture(t);
  const q = db.post("orca", { ...msg, kind: "question" });
  const reply_ref = db.get("dot", q.message_id).reply_via?.reply_ref;
  const request = { ...msg, kind: "request", client_msg_id: "next" };
  assert.throws(() => db.post("orca", request));
  db.post("dot", { ...msg, kind: "answer", reply_ref });
  assert.ok(db.post("orca", request).task_ref);
});
