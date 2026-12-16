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
test("T-07 410 stops renewed life only", async (t) => {
  for (const replace of [false, true]) {
    const { db } = fixture(t);
    const { net, h } = hooks(db);
    await h.subscribe(sub());
    const { message_id } = db.post("orca", msg);
    const send = net.send;
    net.send = async (_, ip, _p, b) => {
      b(ip);
      net.send = send;
      if (replace) h.unsubscribe(unsub);
      await h.subscribe(sub());
      return { status: 410, body: Buffer.alloc(0) };
    };
    await deliver(h, message_id);
    assert.equal(!!h.active(), replace);
  }
});
test("T-07 no expired signature at TLS write", async (t) => {
  const { db, clock } = fixture(t);
  const { net, h, calls } = hooks(db);
  await h.subscribe(sub());
  await h.subscribe(sub(32));
  clock.ms += 59999;
  const { message_id } = db.post("orca", msg);
  const send = net.send;
  net.send = async (...args) => {
    clock.ms++;
    return send(...args);
  };
  await deliver(h, message_id);
  assert.equal(calls.length, 2);
});

import { PassThrough } from "node:stream";
import { readResponse } from "../src/webhook.ts";

test("T-07 permanent status survives truncated response", async () => {
  for (const statusCode of [410, 413]) {
    const res = Object.assign(new PassThrough(), { statusCode });
    const result = readResponse(res);
    res.destroy(Object.assign(Error(), { code: "ECONNRESET" }));
    assert.equal((await result).status, statusCode);
  }
});
test("T-07 signed event must match the listed ID before advancing", async (t) => {
  const { db, open } = fixture(t);
  const { h, calls } = hooks(db);
  const { id } = await h.subscribe(sub());
  const a = db.post("orca", msg);
  const b = db.post("orca", { ...msg, client_msg_id: "other" });
  await deliver(h, a.message_id);
  const { headers, body } = calls[1];
  const key = Buffer.alloc(24, 7);
  for (const message_id of [undefined, b.message_id]) {
    const wrong = Buffer.from(
      JSON.stringify({ ...JSON.parse(body.toString()), data: { message_id } }),
    );
    const sig = createHmac("sha256", key)
      .update(headers["webhook-id"] + "." + headers["webhook-timestamp"] + ".")
      .update(wrong)
      .digest("base64");
    assert.throws(() =>
      receive(db, id, key, { ...headers, "webhook-signature": "v1," + sig }, wrong),
    );
  }
  assert.deepEqual(receive(db, id, key, headers, body), [a.message_id, b.message_id]);
  assert.deepEqual(
    open()
      .sql.prepare("SELECT id FROM pending ORDER BY rowid")
      .all()
      .map((x) => x.id),
    [a.message_id, b.message_id],
  );
});
test("T-06 verification and rotated notification signatures on wire", async (t) => {
  const { db, clock } = fixture(t);
  const { h, calls } = hooks(db);
  const { id } = await h.subscribe(sub());
  await h.subscribe(sub(32));
  await deliver(h, db.post("orca", msg).message_id);
  clock.ms += 60000;
  await deliver(h, db.post("orca", { ...msg, client_msg_id: "after" }).message_id);
  assert.equal(calls.length, 4);
  assert.equal(new Set(calls.map((p) => p.headers["webhook-id"])).size, 4);
  for (const [i, { body, headers }] of calls.entries()) {
    const prefix = headers["webhook-id"] + "." + headers["webhook-timestamp"] + ".";
    assert.equal(headers["Content-Type"], "application/json");
    assert.equal(headers["X-MCP-Subscription-Id"], id);
    assert.equal(headers["webhook-timestamp"], i === 3 ? "61" : "1");
    assert.ok(headers["webhook-id"]);
    const value = JSON.parse(body.toString());
    if (i < 2) {
      assert.equal(value.type, "verification");
      assert.ok(value.challenge);
    } else assert.equal(headers["webhook-id"], value.eventId);
    const expected = [[24], [32], [32, 24], [32]][i].map(
      (n) =>
        "v1," +
        createHmac("sha256", Buffer.alloc(n, 7)).update(prefix).update(body).digest("base64"),
    );
    assert.equal(headers["webhook-signature"], expected.join(" "));
  }
});
test("T-07 notification status survives oversized or lost bodies, verification stays bounded", async (t) => {
  for (const statusCode of [200, 503, 429, 410, 413, 400]) {
    const res = Object.assign(new PassThrough(), { statusCode });
    const response = readResponse(res, false);
    res.write(Buffer.alloc(4097));
    res.destroy(Error("cut"));
    assert.equal((await response).status, statusCode);
    const { db } = fixture(t);
    const { net, h } = hooks(db);
    await h.subscribe(sub());
    const { message_id } = db.post("orca", msg);
    net.send = async (_, ip, _p, b) => {
      b(ip);
      return { status: statusCode, body: Buffer.alloc(4097) };
    };
    await deliver(h, message_id);
    assert.equal(
      db.jobs()[0].state,
      statusCode === 200 ? "accepted" : [429, 503].includes(statusCode) ? "queued" : "held",
    );
    assert.equal(
      db.receipt("orca", { message_id }).callback_accepted,
      statusCode === 200 ? 1000 : null,
    );
  }
  const res = Object.assign(new PassThrough(), { statusCode: 200 });
  const result = readResponse(res, true);
  res.end(Buffer.alloc(4097));
  await assert.rejects(result);
});
