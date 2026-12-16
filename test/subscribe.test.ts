import assert from "node:assert/strict";
import test from "node:test";
import { sign } from "../src/webhook.ts";

// Published Standard Webhooks JavaScript test vector, "sign function works".
test("T-06 known signature", () => {
  assert.equal(
    sign(
      "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw",
      "msg_p5jXN8AQM9LWM0D4loKWxJek",
      1614265330,
      Buffer.from('{"test": 2432232314}'),
    ),
    "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=",
  );
});

import { fixture } from "./fixture.ts";
import { address, hooks, secret, sub, unsub, url } from "./hooks.ts";

test("T-06 verification, cache, rotation, recovery and removal", async (t) => {
  const { db, clock, open, config } = fixture(t);
  const { h, calls, create } = hooks(db);
  for (const n of [23, 65]) await assert.rejects(h.subscribe(sub(n)));
  await assert.rejects(h.subscribe({ ...sub(), arguments: { context_ref: "other" } }));
  const { id } = await h.subscribe(sub());
  assert.equal((await h.subscribe(sub())).id, id);
  assert.equal(calls.length, 1);
  assert.equal(JSON.parse(calls[0].body.toString()).type, "verification");
  assert.equal(calls[0].headers["X-MCP-Subscription-Id"], id);
  assert.equal((await h.subscribe(sub(64))).id, id);
  assert.equal(create(open()).active()?.secrets.length, 2);
  assert.ok(
    !JSON.stringify(db.sql.prepare("SELECT * FROM subscriptions").all()).includes(secret()),
  );
  clock.ms += 60000;
  assert.equal(h.active()?.secrets.length, 1);
  h.unsubscribe(unsub);
  h.unsubscribe(unsub);
  assert.equal(h.active(), undefined);
  await h.subscribe({ ...sub(), ttlMs: 1 });
  clock.ms++;
  assert.equal(h.active(), undefined);
  await h.subscribe(sub());
  config.active = false;
  assert.equal(h.active(), undefined);
});
test("T-06 reject unsafe targets, stale validation, bad responses", async (t) => {
  const { db, clock } = fixture(t);
  const { net, h } = hooks(db);
  await assert.rejects(
    h.subscribe({ ...sub(), delivery: { ...sub().delivery, url: url.replace("https", "http") } }),
  );
  net.resolve = async () => [address, [10, 0, 0, 1].join(".")];
  await assert.rejects(h.subscribe(sub()));
  net.resolve = async () => [address];
  for (const mode of ["peer", "late", "redirect", "mismatch", "remove", "race"]) {
    net.send = async (_u, ip, p, before) => {
      before(mode === "peer" ? "other" : ip);
      if (mode === "late") clock.ms += 10001;
      if (mode === "remove") h.unsubscribe(unsub);
      if (mode === "race") {
        net.send = async (_u, ip, p, b) => {
          b(ip);
          return { status: 200, body: p.body };
        };
        await h.subscribe(sub(64));
      }
      return {
        status: mode === "redirect" ? 302 : 200,
        body: mode === "mismatch" ? Buffer.from("{}") : p.body,
      };
    };
    await assert.rejects(h.subscribe(sub()));
    if (mode !== "race") assert.equal(h.active(), undefined);
    else assert.equal(h.active()?.secrets[0], secret(64));
  }
});
test("T-06 expired challenge cannot validate another revision", async (t) => {
  const { db, clock } = fixture(t);
  const { h, calls, net } = hooks(db);
  await h.subscribe(sub());
  clock.ms += 60000;
  net.send = async (_url, ip, _packet, before) => {
    before(ip);
    return { status: 200, body: calls[0].body };
  };
  await assert.rejects(h.subscribe(sub()));
  assert.equal(h.active(), undefined);
});
test("T-06 byte arrays cannot echo a challenge", async (t) => {
  const { db } = fixture(t);
  const { net, h } = hooks(db);
  net.send = async (_, ip, p, b) => {
    b(ip);
    return {
      status: 200,
      body: Buffer.from(
        JSON.stringify({ challenge: [...Buffer.from(JSON.parse(p.body.toString()).challenge)] }),
      ),
    };
  };
  await assert.rejects(h.subscribe(sub()));
});
test("T-06 revocation during DNS prevents connection", async (t) => {
  const { db, config } = fixture(t);
  const { net, h } = hooks(db);
  let connections = 0;
  net.resolve = async () => {
    config.active = false;
    return [address];
  };
  net.send = async () => {
    connections++;
    throw Error();
  };
  await assert.rejects(h.subscribe(sub()));
  assert.equal(connections, 0);
});
