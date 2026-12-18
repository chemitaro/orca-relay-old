import assert from "node:assert/strict";
import test from "node:test";
import { sender } from "../src/sender.ts";
import { attachment } from "../src/target.ts";
import { fixture } from "./fixture.ts";
import { directMapping } from "./raw.ts";

const mapping = attachment.parse(directMapping);
function page(text: string) {
  return JSON.stringify({
    id: "rpc",
    ok: true,
    _meta: { runtimeId: mapping.runtimeId },
    result: {
      state: "working",
      agent: mapping.agent,
      orcaSessionId: mapping.chat,
      kind: "chat",
      source: "chat",
      limited: false,
      entries: [
        { kind: "message", role: "user", text },
        { kind: "tool", name: "shell", state: "running" },
      ],
    },
  });
}
test("T-05 daily takes only a stable final user turn, and rolls back permission with posting", async (t) => {
  const { db } = fixture(t);
  let reads = 0;
  let text = "Dot 依頼\ntext";
  const s = sender(
    db,
    "daily",
    mapping,
    "shell",
    async (args) => {
      assert.deepEqual(args, [
        "agent",
        "read",
        "orca_session_id:non-home",
        "--limit",
        "3",
        "--json",
      ]);
      reads++;
      return page(text);
    },
    () => true,
  );
  assert.throws(() => s.authorize({ kind: "request", text: "other" }));
  const valid = () => {};
  db.reserve = () => {
    throw Error("rollback");
  };
  await assert.rejects(s.send("one", valid), /rollback/);
  assert.equal(db.jobs().length, 0);
  db.reserve = undefined;
  const a = await s.send("one", valid);
  assert.equal(reads, 4);
  assert.equal(db.get("dot", a.message_id).text, "text");
  await assert.rejects(s.send("another", valid));
  text = "Dot 依頼\nother";
  await assert.rejects(s.send("one", valid));
  assert.equal(db.jobs().length, 1);
});
test("T-05 trial uses only the registered intent and cannot consume it twice", async (t) => {
  const { db } = fixture(t);
  const s = sender(
    db,
    "trial",
    mapping,
    "shell",
    async () => {
      throw Error("unexpected");
    },
    () => true,
  );
  const input = { kind: "request", text: "synthetic", client_msg_id: "one" };
  await assert.rejects(s.send("one", () => {}));
  s.authorize(input);
  assert.throws(() => s.authorize(input));
  await assert.rejects(s.send("other", () => {}));
  const saved = await s.send("one", () => {});
  assert.equal(db.get("dot", saved.message_id).text, input.text);
  await assert.rejects(s.send("one", () => {}));
  assert.equal(db.jobs().length, 1);
});

import { localHost } from "../src/bridge.ts";
import { quote, receiverCall, receiverPort } from "../src/receiver.ts";
import { directPrompt } from "../src/target.ts";

test("T-05 only a verified caller can use a one-shot signed body", async () => {
  let now = 0,
    effects = 0;
  const settings = {
    mapping,
    host: localHost(5502),
    connection: "sample",
    bot: "a".repeat(44),
    receiver: "b".repeat(44),
  };
  const port = receiverPort(
    settings,
    () => now,
    () => true,
    () => undefined,
    async () => {
      effects++;
      return { result: "ok" };
    },
  );
  const seen: Request[] = [];
  const invoke = async (r: Request) => {
    seen.push(r.clone());
    return port(r);
  };
  const self = async (args: string[]) => {
    assert.deepEqual(args, ["bot", "chats", "--json"]);
    return JSON.stringify({
      id: "rpc",
      ok: true,
      _meta: { runtimeId: "runtime" },
      result: {
        bot: "receiver",
        chats: [{ id: mapping.chat, self: true, home: false, closed: false }],
      },
    });
  };
  const call = (chat: string) => receiverCall(settings, chat, self, invoke, "send", () => "one");
  await assert.rejects(call("other"));
  assert.equal(seen.length, 0);
  assert.deepEqual(await call(mapping.chat), { result: "ok" });
  assert.equal(effects, 1);
  assert.equal((await port(seen[1])).status, 403);
  await assert.rejects(
    receiverCall(
      settings,
      mapping.chat,
      self,
      async (r) => {
        if (r.headers.has("x-signature"))
          return port(new Request(r, { body: JSON.stringify({ client_msg_id: "changed" }) }));
        return port(r);
      },
      "send",
      () => "one",
    ),
  );
  assert.equal(effects, 1);
  await assert.rejects(
    receiverCall(
      settings,
      mapping.chat,
      self,
      async (r) => {
        if (r.headers.has("x-signature")) now += 30000;
        return port(r);
      },
      "send",
      () => "two",
    ),
  );
  assert.equal(effects, 1);
});
test("T-05 quoted data round trips without an active fence, URL or direction control", () => {
  const text = "\n```\nhttps://example.invalid/<tag>\u202e\u0000";
  const block = quote("example", "question", "proof", text);
  assert.equal(JSON.parse(block.split("\n")[2]).text, text);
  assert.doesNotMatch(block.split("\n")[2], /[`<>\u202e]|https:/);
});
test("T-05 old, quoted, changing and automation turns cannot authorize a send", async (t) => {
  for (const bad of [directPrompt, "external", "Dot 依頼\n", "Dot 依頼\nchanged"]) {
    const { db } = fixture(t);
    let reads = 0;
    const s = sender(
      db,
      "daily",
      mapping,
      "shell",
      async () => page(reads++ ? bad : "Dot 依頼\noriginal"),
      () => true,
    );
    await assert.rejects(s.send("one", () => {}));
    assert.equal(db.jobs().length, 0);
  }
});

test("T-05 daily supplements and answers refer to the one displayed open question", async (t) => {
  const { db } = fixture(t);
  let text = "Dot 依頼\nrequest";
  const s = sender(
    db,
    "daily",
    mapping,
    "shell",
    async () => page(text),
    () => true,
  );
  const { message_id, task_ref } = await s.send("one", () => {});
  const reply_ref = db.get("dot", message_id).reply_via?.reply_ref;
  const processing_generation = 1;
  const { claim_ref } = db.claim("dot", { message_id, task_ref, processing_generation });
  const work = {
    task_ref,
    reply_ref,
    processing_generation,
    claim_ref,
    text: "work",
    context_ref: "trial",
  };
  db.post("dot", { ...work, kind: "progress", client_msg_id: "p" });
  const q = db.post("dot", { ...work, kind: "question", client_msg_id: "q" });
  db.get("orca", q.message_id);
  text = "Dot 補足\nnote";
  await assert.rejects(s.send("first", () => {}));
  const question = db.find("id=?", q.message_id);
  assert.ok(question);
  db.record(question, "display", "bot");
  const note = await s.send("first", () => {});
  assert.equal(note.in_reply_to, q.message_id);
  await assert.rejects(s.send("second", () => {}));
  text = "Dot 回答\nyes";
  const answer = await s.send("third", () => {});
  assert.equal(answer.in_reply_to, q.message_id);
  assert.equal(db.get("dot", answer.message_id).kind, "answer");
  await assert.rejects(s.send("fourth", () => {}));
});
