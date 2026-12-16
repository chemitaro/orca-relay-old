import assert from "node:assert/strict";
import test from "node:test";
import { observe, run } from "../src/orca.ts";
import { contract } from "./contract.ts";
import { fixture, msg } from "./fixture.ts";

test("T-08 never fall back to Home", async (t) => {
  for (const patch of [
    { home: true },
    { generation: 0 },
    { permitted: false },
    { chat: "other" },
    { scheduled: true },
    { forward: true },
  ]) {
    const { db } = fixture(t);
    const saved = db.post("dot", msg);
    let count = 0;
    await run(
      db,
      saved.message_id,
      () => ({ ...contract, ...patch }),
      async () => {
        count++;
        return "accepted";
      },
    );
    assert.equal(count, 0);
  }
});
test("T-08 admission, retrieval and display are independent", async (t) => {
  const { db, open } = fixture(t);
  for (const mode of ["fetch", "display", "lost"]) {
    const { message_id } = db.post("dot", { ...msg, client_msg_id: mode, kind: "question" });
    let count = 0;
    const runner = async (args: string[], body?: string) => {
      count++;
      assert.deepEqual(args, ["automations", "run", contract.automation, "--json"]);
      assert.equal(body, undefined);
      if (mode === "lost") throw Error();
      return "admitted";
    };
    await run(db, message_id, () => contract, runner);
    await run(open(), message_id, () => contract, runner);
    assert.equal(count, 1);
    const receipt = () => db.receipt("dot", { message_id });
    assert.equal(receipt().target_observed, null);
    if (mode === "lost") continue;
    assert.equal(receipt().target_admitted, 1000);
    if (mode === "fetch") db.get("orca", message_id);
    else {
      const proof = {
        trial: "trial",
        chat: "room",
        actor: "bot",
        generation: 1,
        source: "dot",
        message_id,
        at: 1000,
        display: "record",
      };
      assert.throws(() => observe(db, { ...proof, actor: "other" }));
      observe(db, proof);
    }
    assert.equal(receipt().target_observed, 1000);
    assert.equal(receipt().display, mode === "display" ? 1000 : null);
    assert.equal(receipt().fetch, mode === "fetch" ? 1000 : null);
  }
});
