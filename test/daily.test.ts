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

import { dailyTools } from "../src/references.ts";

test("T-08 a lost claim and a lost post recover only the immediate successor", (t) => {
  const { db, config } = fixture(t, "daily");
  directCases(db, "daily", () => true);
  const tools = dailyTools(db, Buffer.alloc(32, 3));
  const { message_id, task_ref } = db.post("orca", { ...msg, kind: "request" });
  const first = tools.get({ message_id }).metadata.reply_via?.request_ref;
  assert.ok(first);
  assert.equal(tools.get({ message_id }).metadata.reply_via?.request_ref, first);
  const initial = tools.claim({ request_ref: first });
  assert.equal(initial.granted, true);
  const ref = initial.request_ref;
  assert.ok(ref);
  assert.equal(tools.claim({ request_ref: first }).request_ref, ref);
  assert.equal(tools.get({ message_id }).metadata.reply_via?.request_ref, undefined);
  assert.throws(() => tools.claim({ task_ref, message_id, processing_generation: 1 }));
  const post = { request_ref: ref, kind: "progress", text: "same" };
  db.reserve = () => {
    throw Error("rollback");
  };
  assert.throws(() => tools.post(post), /rollback/);
  db.reserve = undefined;
  const saved = tools.post(post);
  const receipt = tools.receipt({ request_ref: ref });
  const next = receipt.request_ref;
  assert.ok(next);
  assert.equal(receipt.message_id, saved.message_id);
  assert.equal(tools.receipt({ request_ref: ref }, true).request_ref, undefined);
  assert.equal(tools.receipt({ message_id: saved.message_id }).request_ref, undefined);
  assert.equal(tools.post(post).message_id, saved.message_id);
  assert.throws(() => tools.post({ ...post, text: "different" }), /id_conflict/);
  assert.throws(() => tools.post({ ...post, task_ref }));
  const display = (id: string) => {
    const m = db.find("id=?", id);
    assert.ok(m);
    db.record(m, "display", "bot");
  };
  display(saved.message_id);
  const second = tools.post({ ...post, request_ref: next });
  assert.notEqual(second.message_id, saved.message_id);
  assert.equal(tools.receipt({ request_ref: ref }).request_ref, undefined);
  display(second.message_id);
  const q = tools.post({ request_ref: second.request_ref, kind: "question", text: "why" });
  display(q.message_id);
  const reply_ref = db.get("orca", q.message_id).reply_via?.reply_ref;
  const answer = db.post("orca", {
    ...msg,
    kind: "answer",
    task_ref,
    reply_ref,
    processing_generation: 1,
    client_msg_id: "answer",
  });
  const result = { request_ref: q.request_ref, kind: "result", text: "done" };
  assert.throws(() => tools.post(result));
  assert.throws(() => tools.post({ ...result, kind: "progress" }));
  tools.get({ message_id: answer.message_id });
  assert.throws(() => tools.post(result));
  assert.throws(() => tools.post({ ...result, kind: "progress" }));
  assert.equal(tools.claim({ request_ref: q.request_ref }).state, "started");
  assert.equal(tools.post(result).request_ref, undefined);
  config.generation++;
  assert.throws(() => tools.receipt({ request_ref: ref }));
});

import { directDelivery } from "../src/display.ts";
import { attachment, directTarget } from "../src/target.ts";
import { directCli, directMapping } from "./raw.ts";

test("saved result cannot launch after the processing lease expires", async (t) => {
  const { db, clock, config } = fixture(t, "daily");
  directCases(db, "daily", () => true);
  const { message_id, task_ref } = db.post("orca", { ...msg, kind: "request" });
  const reply_ref = db.get("dot", message_id).reply_via?.reply_ref;
  const processing_generation = 1;
  const { claim_ref, expires } = db.claim("dot", { message_id, task_ref, processing_generation });
  const work = { ...msg, reply_ref, claim_ref, processing_generation, task_ref };
  const start = db.post("dot", { ...work, kind: "progress", client_msg_id: "start" });
  const first = db.find("id=?", start.message_id);
  assert.ok(first);
  db.record(first, "display", "bot");
  const saved = db.post("dot", {
    ...work,
    kind: "result",
    scope_ref: config.scope,
    client_msg_id: "result",
  });
  const m = attachment.parse(directMapping);
  let launches = 0;
  const execute = async (args: string[]) => JSON.stringify(directCli(args));
  const delivery = directDelivery(
    db,
    m,
    "shell",
    execute,
    directTarget(
      () => m,
      execute,
      () => true,
    ),
    (_id, launch) => {
      launches++;
      return launch();
    },
    () => {},
  );
  clock.ms = expires;
  await delivery.dispatch(saved.message_id);
  assert.equal(launches, 0);
  assert.equal(db.receipt("dot", { message_id: saved.message_id }).delivery, "held");
});

test("daily task expiry excludes supplements and answers but keeps the request readable", (t) => {
  const { db, clock } = fixture(t, "daily");
  directCases(db, "daily", () => true);
  const { message_id, task_ref } = db.post("orca", { ...msg, kind: "request" });
  const reply_ref = db.get("dot", message_id).reply_via?.reply_ref;
  const processing_generation = 1;
  const { claim_ref, expires } = db.claim("dot", { message_id, task_ref, processing_generation });
  const work = { ...msg, reply_ref, claim_ref, processing_generation, task_ref };
  for (const kind of ["progress", "question"]) {
    const post = db.post("dot", { ...work, kind, client_msg_id: kind });
    const m = db.find("id=?", post.message_id);
    assert.ok(m);
    db.record(m, "display", "bot");
  }
  const question = db.find("key=?", "question");
  assert.ok(question);
  const reply = db.get("orca", question.message_id).reply_via?.reply_ref;
  const ids = ["message", "answer"].map(
    (kind) =>
      db.post("orca", {
        ...msg,
        task_ref,
        processing_generation,
        reply_ref: reply,
        kind,
        client_msg_id: kind,
      }).message_id,
  );
  clock.ms = expires;
  for (const id of ids) {
    assert.ok(!db.delivery(id));
    assert.throws(() => db.get("dot", id));
  }
  assert.equal(db.get("dot", message_id).message_id, message_id);
});

test("T-07 rejected daily envelopes roll back fetch and first reference", (t) => {
  const { db, clock } = fixture(t, "daily");
  directCases(db, "daily", () => true);
  const tools = dailyTools(db, Buffer.alloc(32, 1));
  const { message_id } = db.post("orca", { ...msg, kind: "request" });
  const original = db.find("id=?", message_id);
  assert.ok(original);
  for (const patch of [
    { envelopeVersion: undefined },
    { envelopeVersion: 1 },
    { envelopeVersion: "2" },
    { envelopeVersion: 3 },
    { firstProgress: true },
    { message_id: "z".repeat(32) },
    { input: { ...original.input, kind: "question" } },
    { input: { ...original.input, text: "a".repeat(8193) } },
  ]) {
    db.sql
      .prepare("UPDATE messages SET data=? WHERE id=?")
      .run(JSON.stringify({ ...original, ...patch }), message_id);
    assert.throws(() => tools.get({ message_id }), /denied/);
    for (const table of ["refs", "evidence"])
      assert.equal(
        db.sql
          .prepare(`SELECT 1 FROM ${table} WHERE ${table === "refs" ? "1" : "kind='fetch'"}`)
          .get(),
        undefined,
      );
  }
  db.sql.prepare("UPDATE messages SET data=? WHERE id=?").run(JSON.stringify(original), message_id);
  const first = tools.get({ message_id });
  clock.ms += 1000;
  assert.deepEqual(tools.get({ message_id }), {
    ...first,
    metadata: { ...first.metadata, now_jst: "1970-01-01 09:00:02 JST" },
  });
});
