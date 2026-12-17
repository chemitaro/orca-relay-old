import assert from "node:assert/strict";
import test from "node:test";
import { restrict } from "../src/case.ts";
import { monitor } from "../src/monitor.ts";
import { fixture, msg } from "./fixture.ts";

test("T-10 control requires displayed result, expires once and leaves task unchanged", (t) => {
  const { db, clock, config } = fixture(t);
  const a = db.post("orca", { ...msg, kind: "request" });
  const reply_ref = db.get("dot", a.message_id).reply_via?.reply_ref;
  const { claim_ref } = db.claim("dot", {
    task_ref: a.task_ref,
    message_id: a.message_id,
    processing_generation: 1,
  });
  const work = { ...msg, reply_ref, task_ref: a.task_ref, processing_generation: 1, claim_ref };
  db.post("dot", { ...work, kind: "progress", client_msg_id: "start" });
  const result = db.post("dot", {
    ...work,
    kind: "result",
    client_msg_id: "end",
    scope_ref: config.scope,
  });
  const control = restrict(db, () => true);
  assert.throws(() => control("control"));
  db.get("orca", result.message_id);
  const m = db.find("id=?", result.message_id);
  assert.ok(m);
  db.record(m, "display", "bot");
  const prior = db.receipt("orca", { message_id: a.message_id });
  assert.throws(() => control(msg.client_msg_id));
  control("control");
  assert.throws(() => control("two"));
  const post = (id: string) => db.post("orca", { ...msg, kind: "question", client_msg_id: id });
  assert.throws(() => post("two"));
  const { message_id } = post("control");
  assert.throws(() => post("two"));
  const due = clock.ms + 120000;
  assert.equal(db.receipt("orca", { message_id }).response_due, due);
  assert.equal(db.get("dot", message_id).response_due_at, new Date(due).toISOString());
  const notices = () => monitor(db).filter((x) => x.id === message_id);
  for (const at of [due - 1, due]) {
    clock.ms = at;
    assert.equal(notices().length, 0);
  }
  clock.ms++;
  assert.deepEqual(notices()[0].missing, ["callback_accepted", "answer_by_deadline"]);
  assert.equal(notices().length, 1);
  assert.deepEqual(db.receipt("orca", { message_id: a.message_id }), prior);
});
