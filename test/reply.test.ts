import assert from "node:assert/strict";
import test from "node:test";
import { bind, run } from "../src/orca.ts";
import { contract } from "./contract.ts";
import { fixture, msg } from "./fixture.ts";

test("T-09 disconnect after effect never causes another reply", async (t) => {
  const { db, open } = fixture(t);
  function answer(key: string, valid = true) {
    const q = db.post("orca", { ...msg, client_msg_id: key, kind: "question" });
    if (valid)
      bind(db, {
        parent: q.message_id,
        original: "original",
        execution: contract.execution,
        actor: "parent",
        chat: "room",
        pending: true,
        forward: false,
        generation: 1,
      });
    return db.post("dot", {
      ...msg,
      client_msg_id: key,
      kind: "answer",
      reply_ref: db.get("dot", q.message_id).reply_via?.reply_ref,
    }).message_id;
  }
  const history: { args: string[]; body?: string }[] = [];
  let calls = 0;
  const reply = async (args: string[], body?: string) => {
    calls++;
    history.push({ args, body });
    throw Error("disconnected");
  };
  const a = answer("one"),
    b = answer("two");
  const proof = (id: string) => () => ({
    parent: db.find("id=?", id)?.in_reply_to,
    original: "original",
    execution: contract.execution,
    actor: "parent",
    chat: "room",
    pending: true,
    forward: false,
    generation: 1,
  });
  await Promise.all([
    run(db, a, () => contract, reply, proof(a)),
    run(open(), b, () => contract, reply, proof(b)),
  ]);
  assert.deepEqual(history, [
    {
      args: ["orchestration", "reply", "--id", "original", "--body-file", "-", "--json"],
      body: msg.text,
    },
  ]);
  assert.equal(calls, 1);
  await run(open(), a, () => contract, reply);
  await run(db, answer("missing", false), () => contract, reply);
  assert.equal(calls, 1);
  assert.equal(db.jobs().find((x) => x.id === a)?.state, "held");
});
test("T-09 lost after reservation, absent record does not free the slot", async (t) => {
  const { db, open } = fixture(t);
  const q = db.post("orca", { ...msg, kind: "question" });
  bind(db, {
    parent: q.message_id,
    original: "fixed",
    execution: contract.execution,
    actor: "parent",
    chat: "room",
    pending: true,
    forward: false,
    generation: 1,
  });
  const a = db.post("dot", {
    ...msg,
    kind: "answer",
    reply_ref: db.get("dot", q.message_id).reply_via?.reply_ref,
  });
  let checks = 0,
    calls = 0;
  const runner = async () => {
    calls++;
    return "absent";
  };
  const proof = () => ({
    parent: q.message_id,
    original: "fixed",
    execution: contract.execution,
    actor: "parent",
    chat: "room",
    pending: true,
    forward: false,
    generation: 1,
  });
  await run(db, a.message_id, () => (++checks === 1 ? contract : null), runner, proof);
  assert.equal(calls, 0);
  const other = open();
  assert.equal(
    other.sql.prepare("SELECT admission FROM effects WHERE id=?").get(a.message_id)?.admission,
    null,
  );
  await run(other, a.message_id, () => contract, runner, proof);
  assert.equal(calls, 0);
});
test("T-09 final evidence gates one application to the original", async (t) => {
  for (const mode of ["processed", "wrong", "unknown", "success", "absent"]) {
    const { db, open } = fixture(t);
    const q = db.post("orca", { ...msg, kind: "question" });
    const proof = {
      parent: q.message_id,
      original: "fixed",
      execution: contract.execution,
      actor: "parent",
      chat: "room",
      pending: true,
      forward: false,
      generation: 1,
    };
    bind(db, proof);
    const answer = db.post("dot", {
      ...msg,
      kind: "answer",
      reply_ref: db.get("dot", q.message_id).reply_via?.reply_ref,
    });
    const history: string[] = [];
    let checks = 0;
    const read = () =>
      ++checks === 1
        ? proof
        : mode === "processed"
          ? { ...proof, pending: false }
          : mode === "wrong"
            ? { ...proof, actor: "other" }
            : mode === "unknown"
              ? null
              : proof;
    const execute = async (args: string[], body?: string) => {
      history.push(args[3] + ":" + body);
      if (mode === "absent") throw Error("unknown");
      return "accepted";
    };
    await run(db, answer.message_id, () => contract, execute, read);
    const restored = open();
    await run(
      restored,
      answer.message_id,
      () => contract,
      execute,
      () => proof,
    );
    assert.deepEqual(history, ["success", "absent"].includes(mode) ? ["fixed:" + msg.text] : []);
    assert.equal(
      restored.jobs().find((j) => j.id === answer.message_id)?.state,
      mode === "success" ? "accepted" : "held",
    );
  }
});

import { assemble } from "../src/service.ts";
import { hooks } from "./hooks.ts";

test("T-09 relay re-reads trusted formal state", async (t) => {
  const { db } = fixture(t);
  const { h } = hooks(db);
  const q = db.post("orca", { ...msg, kind: "question" });
  const proof = {
    parent: q.message_id,
    original: "fixed",
    execution: contract.execution,
    actor: "parent",
    chat: "room",
    pending: true,
    forward: false,
    generation: 1,
  };
  bind(db, proof);
  db.post("dot", {
    ...msg,
    kind: "answer",
    reply_ref: db.get("dot", q.message_id).reply_via?.reply_ref,
  });
  const history: string[] = [];
  const relay = assemble(
    h,
    () => contract,
    async (args) => {
      history.push(args[3]);
      return "accepted";
    },
    () => true,
    () => proof,
  );
  await relay.tick();
  await relay.tick();
  assert.deepEqual(history, ["fixed"]);
});
