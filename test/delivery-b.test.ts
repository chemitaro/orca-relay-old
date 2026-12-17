import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { deliver } from "../src/event.ts";
import { TrialSubscriptions } from "../src/webhook.ts";
import { fixture, msg } from "./fixture.ts";
import { address, secret, sub, transport, url } from "./hooks.ts";

test("T-06 independent receiver checks bytes and each write consumes a slot", async (t) => {
  const { db, clock } = fixture(t);
  const { net, calls } = transport();
  let used = 0;
  const h = new TrialSubscriptions(
    db,
    Buffer.alloc(32),
    net,
    () => true,
    (write) => {
      used++;
      write();
    },
  );
  h.arm();
  const { id } = await h.subscribe(sub());
  const { message_id } = db.post("orca", msg);
  net.send = async (_u, ip, p, before) => {
    before(ip);
    calls.push(p);
    return { status: 503, body: Buffer.alloc(0) };
  };
  for (const ms of [1000, 2999, 3000, 7000, 15000, 31000]) {
    clock.ms = ms;
    await deliver(h, message_id);
  }
  assert.equal(used, 4);
  assert.deepEqual(
    calls.map((c) => c.headers["webhook-timestamp"]),
    ["1", "1", "3", "7", "15"],
  );
  for (const [i, { body, headers }] of calls.entries()) {
    const sign = (b: Buffer) =>
      `v1,${createHmac("sha256", Buffer.alloc(24, 7)).update(`${headers["webhook-id"]}.${headers["webhook-timestamp"]}.`).update(b).digest("base64")}`;
    assert.equal(headers["Content-Type"], "application/json");
    assert.equal(headers["X-MCP-Subscription-Id"], id);
    assert.equal(headers["webhook-signature"], sign(body));
    assert.notEqual(headers["webhook-signature"], sign(Buffer.concat([body, Buffer.of(0)])));
    if (i) {
      assert.deepEqual(body, calls[1].body);
      assert.equal(headers["webhook-id"], calls[1].headers["webhook-id"]);
      assert.deepEqual(JSON.parse(body.toString()).data, { message_id });
    }
  }
  const send = (n: number) => h.send(url, id, [secret()], "packet", Buffer.alloc(n), () => {});
  await send(262144);
  await assert.rejects(send(262145));
  net.resolve = async () => [address, [10, 0, 0, 1].join(".")];
  await assert.rejects(send(1));
  assert.equal(used, 5);
});
test("T-06 renewal before TLS write keeps the unsent job, permanent outcomes never retry", async (t) => {
  for (const delay of [0, 10000])
    for (const status of [410, 413, 302, 0]) {
      const { db, clock } = fixture(t);
      const { net } = transport();
      let used = 0;
      const h = new TrialSubscriptions(
        db,
        Buffer.alloc(32),
        net,
        () => true,
        (write) => {
          used++;
          write();
        },
      );
      h.arm();
      await h.subscribe(sub());
      const { message_id } = db.post("orca", msg);
      const pending = deliver(h, message_id);
      await h.subscribe(sub(25));
      await pending;
      assert.equal(used, 0);
      net.send = async (_u, ip, _p, before) => {
        before(status ? ip : "wrong");
        clock.ms += delay;
        return { status, body: Buffer.alloc(0) };
      };
      await deliver(h, message_id);
      clock.ms += 20000;
      await deliver(h, message_id);
      assert.equal(used, status ? 1 : 0);
      assert.equal(!!h.active(), status !== 410);
    }
});
test("T-06 TLS write starts inside the reserved action", async (t) => {
  const { db } = fixture(t);
  const { net } = transport();
  const order: string[] = [];
  const h = new TrialSubscriptions(
    db,
    Buffer.alloc(32),
    net,
    () => true,
    (write: () => void) => {
      order.push("reserve");
      write();
      order.push("finish");
    },
  );
  h.arm();
  await h.subscribe(sub());
  net.send = async (_url, ip, _packet, before) => {
    before(ip, () => order.push("write"));
    return { status: 200, body: Buffer.alloc(0) };
  };
  await deliver(h, db.post("orca", msg).message_id);
  assert.deepEqual(order, ["reserve", "write", "finish"]);
});
test("T-06 expiry during launch reservation blocks the TLS write", async (t) => {
  const { db, clock } = fixture(t);
  const { net } = transport();
  let writes = 0;
  const h = new TrialSubscriptions(
    db,
    Buffer.alloc(32),
    net,
    () => true,
    (write) => {
      clock.ms += 61000;
      write();
    },
  );
  h.arm();
  await h.subscribe({ ...sub(), ttlMs: 61000 });
  net.send = async (_url, ip, _packet, before) => {
    before(ip, () => writes++);
    return { status: 200, body: Buffer.alloc(0) };
  };
  await deliver(h, db.post("orca", msg).message_id);
  assert.equal(writes, 0);
  assert.equal(db.jobs()[0].state, "held");
});
