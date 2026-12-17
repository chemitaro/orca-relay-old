import assert from "node:assert/strict";
import test from "node:test";
import { restrict } from "../src/case.ts";
import { fixture, msg } from "./fixture.ts";

test("T-08 only the original task, question and reconciled claim can finish", (t) => {
  const { db, config, clock } = fixture(t);
  restrict(db, () => true);
  assert.throws(() => db.post("orca", msg));
  const a = db.post("orca", { ...msg, kind: "request" });
  const task_ref = a.task_ref,
    processing_generation = 1;
  const claim = () =>
    db.claim("dot", { message_id: a.message_id, task_ref, processing_generation });
  const reply_ref = db.get("dot", a.message_id).reply_via?.reply_ref;
  const { claim_ref } = claim();
  const work = { ...msg, task_ref, processing_generation, reply_ref, claim_ref };
  const start = { ...work, kind: "progress", client_msg_id: "start" };
  const first = db.post("dot", start);
  const other = db.get("orca", first.message_id).reply_via?.reply_ref;
  const q = db.post("dot", { ...work, kind: "question", client_msg_id: "q" });
  const note = {
    ...msg,
    task_ref,
    processing_generation,
    client_msg_id: "supplement",
    reply_ref: db.get("orca", q.message_id).reply_via?.reply_ref,
  };
  for (const patch of [
    { reply_ref: other },
    { task_ref: "other" },
    { processing_generation: 2 },
    { processing_generation: undefined },
  ])
    assert.throws(() => db.post("orca", { ...note, ...patch }));
  const n = db.post("orca", note);
  db.get("dot", n.message_id);
  db.post("dot", { ...start, client_msg_id: "waiting" });
  const answer = { ...note, kind: "answer", client_msg_id: "answer" };
  assert.throws(() => db.post("orca", answer));
  clock.ms += 300000;
  db.post("dot", { ...start, client_msg_id: "periodic" });
  const saved = db.post("orca", answer);
  assert.equal(db.post("orca", answer).message_id, saved.message_id);
  assert.throws(() => db.post("orca", { ...answer, text: "changed" }), /id_conflict/);
  const result = { ...work, scope_ref: config.scope, client_msg_id: "result", kind: "result" };
  clock.ms++;
  assert.throws(() => db.post("dot", result));
  db.get("dot", saved.message_id);
  assert.throws(() => db.post("dot", result));
  assert.equal(claim().state, "started");
  const done = db.post("dot", result);
  assert.equal(done.in_reply_to, a.message_id);
  assert.throws(() => db.post("dot", { ...result, client_msg_id: "late" }));
  assert.equal(db.jobs().length, 8);
});
