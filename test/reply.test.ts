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
  let calls = 0;
  const reply = async (args: string[], body?: string) => {
    calls++;
    assert.deepEqual(args, [
      "orchestration",
      "reply",
      "--id",
      "original",
      "--body-file",
      "-",
      "--json",
    ]);
    assert.equal(body, msg.text);
    throw Error("disconnected");
  };
  const a = answer("one"),
    b = answer("two");
  await Promise.all([run(db, a, () => contract, reply), run(open(), b, () => contract, reply)]);
  assert.equal(calls, 1);
  await run(open(), a, () => contract, reply);
  await run(db, answer("missing", false), () => contract, reply);
  assert.equal(calls, 1);
  assert.equal(db.jobs().find((x) => x.id === a)?.state, "held");
});
