import assert from "node:assert/strict";
import test from "node:test";
import { directCases } from "../src/case.ts";
import { fixture, msg } from "./fixture.ts";

test("T-07 daily permits another task only after display and all deliveries", (t) => {
  const { db, config } = fixture(t, "daily");
  directCases(db, "daily", () => true);
  const a = { ...msg, kind: "request" };
  const b = { ...a, client_msg_id: "next" };
  const { message_id, task_ref } = db.post("orca", a);
  assert.throws(() => db.post("orca", b));
  const reply_ref = db.get("dot", message_id).reply_via?.reply_ref;
  const processing_generation = 1;
  const { claim_ref } = db.claim("dot", { message_id, task_ref, processing_generation });
  const work = { ...msg, reply_ref, claim_ref, processing_generation, task_ref };
  const start = db.post("dot", { ...work, kind: "progress", client_msg_id: "start" });
  const result = { ...work, kind: "result", scope_ref: config.scope, client_msg_id: "result" };
  assert.throws(() => db.post("dot", result));
  const display = (id: string) => {
    const m = db.find("id=?", id);
    assert.ok(m);
    db.record(m, "display", "bot");
  };
  display(start.message_id);
  const done = db.post("dot", result);
  assert.throws(() => db.post("orca", b));
  display(done.message_id);
  assert.throws(() => db.post("orca", b));
  db.sql.exec("UPDATE jobs SET state='accepted'");
  const next = db.post("orca", b);
  assert.notEqual(next.task_ref, task_ref);
  assert.throws(() => db.post("dot", { ...work, kind: "progress", client_msg_id: "late" }));
  assert.equal(db.post("orca", a).message_id, message_id);
  assert.equal(db.jobs().length, 4);
});
