import assert from "node:assert/strict";
import test from "node:test";
import { monitor } from "../src/monitor.ts";
import { observe } from "../src/orca.ts";
import { fixture, msg } from "./fixture.ts";

test("T-10 recovery accounts for every missed deadline once", (t) => {
  const { db, clock, config, open } = fixture(t);
  const { message_id } = db.post("dot", { ...msg, kind: "question" });
  clock.ms = 121000;
  assert.equal(monitor(db).length, 0);
  clock.ms = config.due + 1;
  const restored = open();
  restored.get("orca", message_id);
  for (const x of [restored, open()])
    assert.deepEqual(
      monitor(x).map((n) => n.kind),
      ["arrival", "answer"],
    );
  assert.equal(restored.receipt("dot", { message_id }).question, "unanswered");
});
test("T-10 either timely proof suffices", (t) => {
  for (const fetch of [false, true])
    for (const display of [false, true]) {
      const { db, clock } = fixture(t);
      const { message_id } = db.post("dot", msg);
      clock.ms = 121000;
      if (fetch) db.get("orca", message_id);
      if (display)
        observe(db, {
          trial: "trial",
          chat: "room",
          actor: "bot",
          generation: 1,
          source: "dot",
          message_id,
          at: 120999,
          display: "record",
        });
      clock.ms++;
      assert.equal(monitor(db).length, fetch || display ? 0 : 1);
      assert.equal(
        db.receipt("dot", { message_id }).target_observed,
        display ? 120999 : fetch ? 121000 : null,
      );
    }
});
test("T-10 progress intervals fixed at start", (t) => {
  const { db, clock, open } = fixture(t);
  const { message_id, task_ref } = db.post("orca", { ...msg, kind: "request" });
  const reply_ref = db.get("dot", message_id).reply_via?.reply_ref;
  const processing_generation = 1;
  const { claim_ref } = db.claim("dot", { message_id, task_ref, processing_generation });
  db.post("dot", {
    ...msg,
    task_ref,
    reply_ref,
    processing_generation,
    claim_ref,
    kind: "progress",
  });
  clock.ms += 900001;
  assert.deepEqual(
    monitor(open())
      .filter((n) => n.kind === "progress")
      .map((n) => n.due),
    [301000, 601000, 901000],
  );
});
test("T-10 unknown effects identify the reconciliation path", async (t) => {
  const { db } = fixture(t);
  const { message_id } = db.post("dot", msg);
  const { run } = await import("../src/orca.ts");
  const { contract } = await import("./contract.ts");
  await run(
    db,
    message_id,
    () => contract,
    async () => {
      throw Error("unknown");
    },
  );
  const receipt = db.receipt("dot", { message_id });
  assert.equal(receipt.held_reason, "effect_unknown");
  assert.match(receipt.next, /history/);
});
test("T-10 notices show last evidence and missing steps after expiry", (t) => {
  const { db, clock, config, open } = fixture(t);
  const a = db.post("orca", msg);
  db.post("orca", { ...msg, client_msg_id: "other" });
  const saved = db.find("id=?", a.message_id);
  assert.ok(saved);
  db.record(saved, "callback_accepted", "synthetic");
  clock.ms = config.until;
  const notices = monitor(open());
  const sent = notices.find((n) => n.id === a.message_id);
  assert.equal(sent?.last_kind, "callback_accepted");
  assert.equal(sent?.last_at, 1000);
  assert.ok(sent?.missing.includes("fetch"));
  assert.ok(!sent?.missing.includes("callback_accepted"));
  assert.equal(notices.find((n) => n.id !== a.message_id)?.last_kind, "queued");
});
