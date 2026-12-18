import assert from "node:assert/strict";
import test from "node:test";
import { restrict } from "../src/case.ts";
import { observe, run } from "../src/orca.ts";
import { disconnected, readReceipt, receiptJournal, written } from "../src/receipt.ts";
import { contract } from "./contract.ts";
import { fixture, msg } from "./fixture.ts";

test("T-01 a lost question response and a transient read failure never repeat delivery", async (t) => {
  const { db, clock } = fixture(t);
  restrict(db, () => true);
  const notice = db.post("orca", { ...msg, kind: "request" });
  const [item] = db.list("dot", { context_ref: msg.context_ref }).messages;
  assert.equal(item.message_id, notice.message_id);
  const request = db.get("dot", item.message_id);
  assert.equal(request.text, msg.text);
  assert.ok(request.reply_via);
  const processing_generation = 1;
  const task_ref = request.task_ref;
  const { claim_ref } = db.claim("dot", {
    message_id: item.message_id,
    task_ref,
    processing_generation,
  });
  const work = {
    ...msg,
    task_ref,
    processing_generation,
    claim_ref,
    reply_ref: request.reply_via.reply_ref,
  };
  db.post("dot", { ...work, kind: "progress", client_msg_id: "start" });
  const key = { client_msg_id: "question" };
  const question = { ...work, ...key, kind: "question" };
  db.post("dot", question);
  const original = db.sql.prepare.bind(db.sql);
  const fault = t.mock.method(db.sql, "prepare", (sql: string) => {
    if (sql.includes("min(at)"))
      throw Object.assign(Error("private"), { errcode: 5, code: "ERR_SQLITE_ERROR" });
    return original(sql);
  });
  assert.deepEqual(readReceipt(db, "dot", key), { code: "unavailable" });
  fault.mock.restore();
  const { message_id } = db.receipt("dot", key);
  const read = () => {
    const a = readReceipt(db, "dot", key);
    assert.ok(!("code" in a));
    assert.deepEqual(a, db.receipt("dot", { message_id }));
    assert.equal(a.question, "unanswered");
    return [a.queued, a.target_admitted, a.fetch, a.display, a.missing];
  };
  assert.deepEqual(read(), [1000, null, null, null, ["target_admitted", "fetch", "display"]]);
  let calls = 0;
  clock.ms++;
  await run(
    db,
    message_id,
    () => contract,
    async () => {
      calls++;
      return "run";
    },
  );
  assert.deepEqual(read(), [1000, 1001, null, null, ["fetch", "display"]]);
  clock.ms++;
  db.get("orca", message_id);
  assert.deepEqual(read(), [1000, 1001, 1002, null, ["display"]]);
  clock.ms++;
  observe(db, {
    trial: "trial",
    chat: "room",
    actor: "bot",
    generation: 1,
    source: "dot",
    message_id,
    at: clock.ms,
    display: "proof",
  });
  const counts = () =>
    ["messages", "jobs", "effects", "evidence", "positions"].map(
      (table) => db.sql.prepare(`SELECT count(*) n FROM ${table}`).get()?.n,
    );
  const before = counts();
  assert.deepEqual(read(), [1000, 1001, 1002, 1003, []]);
  assert.throws(() => db.post("dot", { ...question, text: "different" }), /id_conflict/);
  assert.deepEqual(counts(), before);
  assert.deepEqual(before.slice(0, 3), [3, 3, 1]);
  assert.equal(calls, 1);
});

test("T-01 anonymous transitions distinguish a written response from a disconnect", (t) => {
  const { db } = fixture(t);
  const trace = receiptJournal(db);
  const request = new Request("data:,invalid");
  const response = new Response("private");
  const first = trace(request);
  first.checked("get_receipt", "unavailable");
  first.reply(response);
  written(response);
  disconnected(request);
  const second = trace(new Request("data:,invalid"));
  second.checked("get_receipt", "denied");
  second.disconnect();
  const rows = db.sql.prepare("SELECT * FROM transitions ORDER BY seq").all();
  assert.deepEqual(
    rows.map((r) => [r.operation, r.stage, r.reason]),
    [
      [1, "received", null],
      [1, "checked", "unavailable"],
      [1, "written", null],
      [4, "received", null],
      [4, "checked", "denied"],
      [4, "disconnected", null],
    ],
  );
  assert.doesNotMatch(JSON.stringify(rows), /private|invalid/);
});
