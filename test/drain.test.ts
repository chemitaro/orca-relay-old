import assert from "node:assert/strict";
import test from "node:test";
import { lifecycle } from "../src/drain.ts";
import { deliver } from "../src/event.ts";
import { TrialSubscriptions } from "../src/webhook.ts";
import { fixture, msg } from "./fixture.ts";
import { address, sub, transport, unsub } from "./hooks.ts";

test("T-11 drain during DNS, TLS or a delayed response never restores delivery", async (t) => {
  for (const timing of ["dns", "tls", "late", "retry"]) {
    const { db, clock } = fixture(t);
    const { net } = transport();
    let writes = 0;
    const h = new TrialSubscriptions(db, Buffer.alloc(32), net);
    const l = lifecycle(
      db,
      "config",
      () => {},
      () => {},
    );
    h.arm();
    await h.subscribe(sub());
    const { message_id } = db.post("orca", msg);
    net.resolve = async () => {
      if (timing === "dns") l.drain();
      return [address];
    };
    net.send = async (_u, ip, p, before) => {
      if (timing === "tls") l.drain();
      before(ip);
      writes++;
      if (timing === "late") l.drain();
      return { status: timing === "retry" ? 503 : 200, body: p.body };
    };
    await deliver(h, message_id);
    l.drain();
    clock.ms += 5000;
    await deliver(h, message_id);
    assert.equal(writes, ["late", "retry"].includes(timing) ? 1 : 0);
    assert.equal(db.jobs()[0].state, "held");
    assert.equal(h.row()?.box, "");
    assert.deepEqual(h.unsubscribe(unsub), {});
    assert.deepEqual(h.unsubscribe(unsub), {});
    assert.throws(() =>
      h.unsubscribe({ ...unsub, delivery: { ...unsub.delivery, url: "https://other.invalid/" } }),
    );
  }
});

import { recover, verifyOwner } from "../src/drain.ts";

test("T-11 crash recovery needs original fingerprint, dead owner, confirmed cleanup", async (t) => {
  const { db, open } = fixture(t);
  const { net } = transport();
  const h = new TrialSubscriptions(db, Buffer.alloc(32), net);
  lifecycle(
    db,
    "config",
    () => {},
    () => {},
  );
  h.arm();
  await h.subscribe(sub());
  db.post("orca", msg);
  assert.throws(() =>
    lifecycle(
      db,
      "config",
      () => {},
      () => {},
    ),
  );
  db.close();
  let removed = 0;
  for (const [raw, alive] of [
    ["different", false],
    ["config", true],
  ] as const)
    assert.throws(() =>
      recover(
        open(),
        raw,
        () => alive,
        () => removed++,
      ),
    );
  const admin = recover(
    open(),
    "config",
    () => false,
    () => {
      removed++;
      throw Error("residual");
    },
  );
  assert.equal(admin.jobs()[0].state, "held");
  assert.throws(() => admin.withdraw(true));
  assert.equal(removed, 0);
  assert.throws(
    () =>
      admin.withdraw({
        subscription: true,
        tunnel: true,
        computers: true,
        credentials: true,
        finished: true,
        reconciled: true,
      }),
    /residual/,
  );
  assert.equal(removed, 1);
});

import { automation } from "../src/automation.ts";
import { cli, mapping } from "./raw.ts";

test("T-11 no revival during challenge, show or run", async (t) => {
  for (const stage of ["challenge", "show", "run"]) {
    const { db } = fixture(t);
    const { net } = transport();
    const l = lifecycle(
      db,
      "config",
      () => {},
      () => {},
    );
    const live = () => l.state() === "active";
    const h = new TrialSubscriptions(db, Buffer.alloc(32), net, live);
    h.arm();
    if (stage === "challenge") {
      const pending = h.subscribe(sub());
      l.stop();
      await assert.rejects(pending);
      assert.equal(h.active(), undefined);
      continue;
    }
    let attached = false,
      runs = 0;
    const a = automation(
      db,
      () => mapping,
      async (args) => {
        if (args[1] === "run") runs++;
        if (attached && args[1] === stage) l.stop();
        return cli(args);
      },
      live,
      (_id, fn) => fn(),
    );
    await a.attach();
    attached = true;
    const { message_id } = db.post("dot", msg);
    await a.dispatch(message_id);
    assert.equal(runs, stage === "run" ? 1 : 0);
    assert.equal(db.jobs()[0].state, "held");
  }
});
test("T-11 recovery refuses replaced credentials and unclaimed attachments", (t) => {
  for (const changed of ["bot", "attach.json", "ledger.sqlite3", "none"]) {
    const { db, open } = fixture(t);
    const ids = new Map(["bot", "forwarder", "seal", "ledger.sqlite3"].map((name) => [name, name]));
    const identity = (name: string) => ids.get(name);
    lifecycle(
      db,
      "config",
      () => {},
      () => {},
      identity,
    );
    db.close();
    if (changed !== "none") ids.set(changed, "replacement");
    let removed = false;
    const a = recover(
      open(),
      "config",
      () => false,
      () => {
        removed = true;
      },
      identity,
    );
    const withdraw = () =>
      a.withdraw({
        subscription: true,
        tunnel: true,
        computers: true,
        credentials: true,
        finished: true,
        reconciled: true,
      });
    if (changed === "none") withdraw();
    else assert.throws(withdraw);
    assert.equal(removed, changed === "none");
  }
});

import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { Ledger } from "../src/ledger.ts";

test("T-11 reject a foreign database before initialization writes", (t) => {
  const root = mkdtempSync("../.workbench/tests/foreign-");
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = `${root}/other`;
  const sql = new DatabaseSync(path);
  sql.exec("CREATE TABLE unrelated(value TEXT)");
  sql.close();
  const original = readFileSync(path);
  const { config } = fixture(t);
  assert.throws(
    () =>
      new Ledger(
        path,
        () => config,
        Date.now,
        (db) =>
          verifyOwner(
            db,
            "config",
            () => false,
            () => "other",
          ),
      ),
  );
  assert.deepEqual(readFileSync(path), original);
  assert.equal(existsSync(`${path}-wal`), false);
});
test("T-11 verified inspection opens the original ledger only", (t) => {
  const { config } = fixture(t);
  const root = mkdtempSync("../.workbench/tests/owner-");
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = `${root}/ledger.sqlite3`;
  const identity = (name: string) =>
    ["bot", "forwarder", "seal", "ledger.sqlite3"].includes(name) ? name : undefined;
  const db = new Ledger(path, () => config, Date.now);
  lifecycle(
    db,
    "config",
    () => {},
    () => {},
    identity,
  );
  db.close();
  const open = (id: typeof identity) =>
    new Ledger(
      path,
      () => config,
      Date.now,
      (sql) => verifyOwner(sql, "config", () => false, id),
    );
  assert.throws(() => open(() => "replacement"));
  const owned = open(identity);
  const inspection = recover(
    owned,
    "config",
    () => false,
    () => {},
    identity,
  );
  assert.deepEqual(inspection.jobs(), []);
  inspection.stop();
});
