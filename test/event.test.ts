import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { deliver, receive } from "../src/event.ts";
import { fixture, msg } from "./fixture.ts";
import { hooks, sub, unsub } from "./hooks.ts";

test("T-07 transient failures retain bytes across reopen", async (t) => {
  const { db, clock, open } = fixture(t);
  const { net, calls, h, create } = hooks(db);
  const { id } = await h.subscribe(sub());
  const saved = db.post("orca", msg);
  net.send = async (_u, ip, p, before) => {
    before(ip);
    calls.push(p);
    return { status: 503, body: Buffer.alloc(0) };
  };
  for (const ms of [1000, 2999, 3000, 7000, 15000, 31000]) {
    clock.ms = ms;
    await deliver(create(open()), saved.message_id);
  }
  assert.deepEqual(
    calls.slice(1).map((x) => x.headers["webhook-timestamp"]),
    ["1", "3", "7", "15"],
  );
  for (const { body, headers } of calls.slice(1)) {
    assert.deepEqual(body, calls[1].body);
    assert.deepEqual(JSON.parse(body.toString()).data, { message_id: saved.message_id });
    const prefix = `${headers["webhook-id"]}.${headers["webhook-timestamp"]}.`;
    assert.equal(
      headers["webhook-signature"],
      `v1,${createHmac("sha256", Buffer.alloc(24, 7)).update(prefix).update(body).digest("base64")}`,
    );
  }
  const accept = (body: Buffer) => receive(db, id, Buffer.alloc(24, 7), calls[1].headers, body);
  assert.throws(() => accept(Buffer.concat([calls[1].body, Buffer.from(" ")])));
  assert.deepEqual(accept(calls[1].body), [saved.message_id]);
  assert.deepEqual(accept(calls[1].body), []);
});
test("T-07 no transfer to replacement and permanent responses", async (t) => {
  for (const status of [200, 410, 413, 302, 429]) {
    const { db, clock } = fixture(t);
    const { net, h } = hooks(db);
    const before = db.post("orca", msg);
    await h.subscribe(sub());
    let count = 0;
    net.send = async (_u, ip, _p, b) => {
      b(ip);
      count++;
      return { status, body: Buffer.alloc(0) };
    };
    await deliver(h, before.message_id);
    assert.equal(count, 0);
    const { message_id } = db.post("orca", { ...msg, client_msg_id: "after" });
    await deliver(h, message_id);
    if (status === 429) h.unsubscribe(unsub);
    clock.ms += 10000;
    await deliver(h, message_id);
    assert.equal(count, 1);
    if (status === 410) assert.equal(h.active(), undefined);
  }
});
test("T-07 reverse order and missing events recover from saved cursor", async (t) => {
  const { db } = fixture(t);
  const { h, calls } = hooks(db);
  const { id } = await h.subscribe(sub());
  const ids = [];
  for (let i = 0; i < 53; i++)
    ids.push(db.post("orca", { ...msg, client_msg_id: String(i) }).message_id);
  await deliver(h, ids[0]);
  await deliver(h, ids[52]);
  const accept = (index: number) =>
    receive(db, id, Buffer.alloc(24, 7), calls[index].headers, calls[index].body);
  assert.deepEqual(accept(2), ids);
  assert.deepEqual(accept(1), []);
  assert.deepEqual(accept(2), []);
});
