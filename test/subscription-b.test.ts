import assert from "node:assert/strict";
import test from "node:test";
import { TrialSubscriptions } from "../src/webhook.ts";
import { fixture } from "./fixture.ts";
import { sub, transport, url } from "./hooks.ts";

test("T-05 first candidate only, rotation retains life and expires permanently", async (t) => {
  const { db, clock } = fixture(t);
  const { net, calls } = transport();
  const h = new TrialSubscriptions(db, Buffer.alloc(32), net);
  await assert.rejects(h.subscribe(sub()));
  assert.equal(calls.length, 0);
  h.arm();
  for (const input of [sub(23), sub(65), { ...sub(), arguments: { context_ref: "other" } }])
    await assert.rejects(h.subscribe(input));
  const first = h.subscribe(sub());
  await assert.rejects(
    h.subscribe({ ...sub(), delivery: { ...sub().delivery, url: `${url}/other` } }),
  );
  const { id } = await first;
  const life = h.active()?.life;
  await h.subscribe(sub());
  assert.equal(calls.length, 1);
  await h.subscribe({ ...sub(64), ttlMs: 61000 });
  assert.equal(h.active()?.id, id);
  assert.equal(h.active()?.life, life);
  assert.equal(h.active()?.secrets.length, 2);
  clock.ms += 60000;
  assert.equal(h.active()?.secrets.length, 1);
  clock.ms += 1000;
  assert.equal(h.active(), undefined);
  await assert.rejects(h.subscribe(sub()));
});
test("T-05 failures are terminal and use fixed reasons", async (t) => {
  for (const mode of ["expired", "wrong", "late", "unsafe", "status", "replay"]) {
    const { db, clock } = fixture(t);
    const { net } = transport();
    const h = new TrialSubscriptions(db, Buffer.alloc(32), net);
    h.arm();
    if (mode === "expired") clock.ms += 300000;
    if (mode === "unsafe") net.resolve = async () => [];
    let previous = Buffer.alloc(0);
    net.send = async (_u, ip, p, before) => {
      before(ip);
      if (mode === "late") clock.ms += 10000;
      const body = mode === "wrong" ? Buffer.from("{}") : previous.length ? previous : p.body;
      previous = Buffer.from(p.body);
      return { status: mode === "status" ? 302 : 200, body };
    };
    if (mode === "replay") {
      await h.subscribe(sub());
      clock.ms += 60000;
    }
    await assert.rejects(
      h.subscribe(sub()),
      mode === "expired"
        ? /denied/
        : mode === "late"
          ? /timeout/
          : mode === "unsafe"
            ? /unsafe_destination/
            : /challenge_failed/,
    );
    await assert.rejects(h.subscribe(sub()));
    assert.equal(h.active(), undefined);
  }
});
test("T-05 expiry at renewal transaction cannot create a fresh life", async (t) => {
  const { db, clock } = fixture(t);
  const { net, calls } = transport();
  const h = new TrialSubscriptions(db, Buffer.alloc(32), net);
  h.arm();
  await h.subscribe({ ...sub(), ttlMs: 61000 });
  clock.ms += 60999;
  let reads = 0;
  const previous = db.now;
  Object.assign(db, {
    now: () => {
      if (++reads === 2) clock.ms++;
      return previous();
    },
  });
  await assert.rejects(h.subscribe(sub(25)));
  assert.equal(h.active(), undefined);
  assert.equal(calls.length, 1);
});

test("initial challenge must finish within five minutes of arm", async (t) => {
  const { db, clock } = fixture(t);
  const { net } = transport();
  const h = new TrialSubscriptions(db, Buffer.alloc(32), net);
  h.arm();
  clock.ms += 299000;
  net.send = async (_u, ip, p, before) => {
    before(ip);
    clock.ms += 2000;
    return { status: 200, body: p.body };
  };
  await assert.rejects(h.subscribe(sub()));
  assert.equal(h.active(), undefined);
});
