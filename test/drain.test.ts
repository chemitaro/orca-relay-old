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

import { chmodSync, copyFileSync, lstatSync, readdirSync, writeFileSync } from "node:fs";
import { databaseFiles } from "../src/trial.ts";

function snapshot(root: string) {
  return readdirSync(root)
    .filter((name) => !name.startsWith("inspect-"))
    .sort()
    .map((name) => {
      const path = `${root}/${name}`;
      const { dev, ino, birthtimeNs, mode } = lstatSync(path, { bigint: true });
      return [name, dev, ino, birthtimeNs, mode, readFileSync(path).toString("base64")];
    });
}

test("T-17 foreign WAL rejection leaves every original byte and identity intact", (t) => {
  const root = mkdtempSync("../.workbench/tests/wal-");
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = new DatabaseSync(`${root}/source`);
  source.exec(
    "PRAGMA journal_mode=WAL; CREATE TABLE unrelated(x); INSERT INTO unrelated VALUES(1)",
  );
  for (const name of databaseFiles.slice(0, 3)) {
    const path = `${root}/${name}`;
    copyFileSync(`${root}/source${name.slice(databaseFiles[0].length)}`, path);
    chmodSync(path, 0o600);
  }
  source.close();
  writeFileSync(`${root}/trial.json`, "config", { mode: 0o600 });
  const before = snapshot(root);
  const { config } = fixture(t);
  assert.throws(
    () =>
      new Ledger(
        `${root}/ledger.sqlite3`,
        () => config,
        Date.now,
        (sql) => verifyOwner(sql, "config", () => false),
      ),
  );
  assert.deepEqual(
    snapshot(root).map((row) => row[0]),
    before.map((row) => row[0]),
  );
  assert.deepEqual(snapshot(root), before);
});

test("T-17 ambiguous owners and invalid PIDs cannot authorize recovery", (t) => {
  const { db } = fixture(t);
  lifecycle(
    db,
    "config",
    () => {},
    () => {},
  );
  const verify = () => verifyOwner(db.sql, "config", () => false);
  db.sql.exec("INSERT INTO owner SELECT * FROM owner");
  assert.throws(verify);
  db.sql.exec("DELETE FROM owner WHERE rowid=2; UPDATE owner SET pid=1.5");
  assert.throws(verify);
});

import { renameSync, unlinkSync } from "node:fs";
import type { TestContext } from "node:test";

function ownedFiles(t: TestContext, wal: boolean) {
  const root = mkdtempSync("../.workbench/tests/owned-");
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = `${root}/ledger.sqlite3`;
  const { config } = fixture(t);
  writeFileSync(`${root}/trial.json`, "config", { mode: 0o600 });
  const identity = (name: string) => {
    if (["forwarder", "bot", "seal"].includes(name)) return name;
    const stat = lstatSync(`${root}/${name}`, { bigint: true, throwIfNoEntry: false });
    if (stat) return [stat.dev, stat.ino, stat.birthtimeNs].join("/");
  };
  const seed = new Ledger(
    `${root}/seed`,
    () => config,
    () => 1000,
  );
  t.after(() => seed.close());
  const names = databaseFiles.slice(0, wal ? 3 : 1);
  for (const name of names) writeFileSync(`${root}/${name}`, "", { mode: 0o600 });
  lifecycle(
    seed,
    "config",
    () => {},
    () => {},
    identity,
  );
  seed.post("orca", msg);
  if (!wal) seed.close();
  for (const name of names)
    writeFileSync(
      `${root}/${name}`,
      readFileSync(`${root}/seed${name.slice(databaseFiles[0].length)}`),
    );
  seed.close();
  const original = new Map(databaseFiles.map((name) => [name, identity(name)]));
  const initial = (name: string) => (original.has(name) ? original.get(name) : identity(name));
  const opened: string[] = [];
  const open = (alive = (_pid: number) => false, remove?: (path: string) => void) =>
    new Ledger(
      path,
      () => config,
      Date.now,
      (sql) => {
        const recheck = verifyOwner(sql, "config", alive, initial);
        assert.equal(identity(databaseFiles[0]), initial(databaseFiles[0]));
        return recheck;
      },
      {
        raw: "config",
        remove,
        open(file) {
          opened.push(file);
          return new DatabaseSync(file);
        },
      },
    );
  return { root, path, identity: initial, opened, open, config };
}
for (const wal of [false, true])
  test(`T-17 accepts owned WAL=${wal} only after copy verification`, (t) => {
    const { open, opened, path, identity, root } = ownedFiles(t, wal);
    const db = open();
    assert.equal(opened.length, 2);
    assert.equal(opened[1], path);
    assert.equal(existsSync(opened[0]), false);
    const admin = recover(
      db,
      "config",
      () => false,
      () => unlinkSync(path),
      identity,
    );
    assert.equal(admin.jobs()[0].state, "held");
    assert.equal(admin.notices().length, 1);
    assert.throws(() => admin.withdraw({}));
    admin.withdraw({
      subscription: true,
      tunnel: true,
      computers: true,
      credentials: true,
      finished: true,
      reconciled: true,
    });
    assert.equal(existsSync(path), false);
    assert.ok(!readdirSync(root).some((n) => n.startsWith("inspect-")));
  });
for (const fault of [
  "alive",
  "unknown",
  "revived",
  "config",
  "swap",
  "journal",
  "missing",
  "cleanup",
  "query",
  "fingerprint",
  "unsafe",
]) {
  test(`T-17 rejects ${fault} before SQLite opens originals`, (t) => {
    const { root, path, opened, open, config } = ownedFiles(t, true);
    if (fault === "journal") writeFileSync(path + "-journal", "", { mode: 0o600 });
    if (fault === "missing") unlinkSync(path);
    if (fault === "unsafe") chmodSync(path, 0o644);
    if (fault === "query") {
      writeFileSync(path, "broken");
      unlinkSync(path + "-wal");
    }
    if (fault === "config") writeFileSync(`${root}/trial.json`, "other");
    const swap = () => {
      renameSync(path, path + ".old");
      writeFileSync(path, readFileSync(path + ".old"), { mode: 0o600 });
    };
    if (fault === "fingerprint") {
      swap();
    }
    let before = snapshot(root),
      calls = 0;
    assert.throws(
      () =>
        open(
          () => {
            if (fault === "unknown") throw Error("unknown");
            if (fault === "swap") {
              swap();
              before = snapshot(root);
            }
            return fault === "alive" || (fault === "revived" && ++calls === 2);
          },
          fault === "cleanup"
            ? () => {
                throw Error("busy");
              }
            : undefined,
        ),
      fault === "cleanup" ? /remaining/ : /./,
    );
    assert.ok(!opened.includes(path));
    assert.deepEqual(snapshot(root), before);
    assert.equal(
      readdirSync(root).some((n) => n.startsWith("inspect-")),
      fault === "cleanup",
    );
    assert.throws(() => new Ledger(path, () => config, Date.now));
    assert.deepEqual(snapshot(root), before);
  });
}

test("T-19 quarantine failure closes both ports permanently", (t) => {
  const { db } = fixture(t);
  let bot = 0,
    dot = 0;
  const life = lifecycle(
    db,
    "config",
    () => bot++,
    () => dot++,
  );
  db.sql.exec("DROP TABLE jobs");
  assert.throws(() => life.drain());
  assert.equal(life.state(), "stop");
  life.stop();
  assert.deepEqual([bot, dot], [1, 1]);
});

import { inventory } from "../src/main.ts";

test("T-19 legacy withdrawal refuses replaced or newly appeared files before deletion", (t) => {
  for (const changed of ["ledger.sqlite3", "credentials", "ledger.sqlite3-journal", "none"]) {
    const root = mkdtempSync("../.workbench/tests/remove-");
    t.after(() => rmSync(root, { recursive: true, force: true }));
    for (const name of ["credentials", "ledger.sqlite3"])
      writeFileSync(`${root}/${name}`, "original", { mode: 0o600 });
    const report = () => inventory(root);
    if (changed !== "none") {
      const path = `${root}/${changed}`;
      if (existsSync(path)) renameSync(path, path + ".old");
      writeFileSync(path, "replacement", { mode: 0o600 });
    }
    const before = snapshot(root);
    assert.deepEqual(
      report()
        .remaining.map((item) => item.path)
        .sort(),
      readdirSync(root).sort(),
    );
    assert.deepEqual(snapshot(root), before);
  }
});

import { removal } from "../src/main.ts";

test("T-19 fresh launch rejects every sidecar alone and b removal rechecks the set", (t) => {
  const { config } = fixture(t);
  for (const name of databaseFiles.slice(1)) {
    const root = mkdtempSync("../.workbench/tests/sidecar-");
    t.after(() => rmSync(root, { recursive: true, force: true }));
    writeFileSync(`${root}/${name}`, "foreign", { mode: 0o600 });
    const before = snapshot(root);
    assert.throws(() => new Ledger(`${root}/ledger.sqlite3`, () => config, Date.now));
    assert.deepEqual(snapshot(root), before);
    const remove = removal(root, databaseFiles);
    writeFileSync(`${root}/ledger.sqlite3`, "later", { mode: 0o600 });
    const after = snapshot(root);
    assert.throws(remove);
    assert.deepEqual(snapshot(root), after);
  }
});

test("T-19 WAL without SHM is recoverable, missing owner WAL is rejected", (t) => {
  for (const missing of ["-shm", "-wal"]) {
    const { root, path, opened, config } = ownedFiles(t, true);
    unlinkSync(path + missing);
    const before = snapshot(root);
    const ids = new Map(
      databaseFiles.map((name) => {
        const s = lstatSync(`${root}/${name}`, { bigint: true, throwIfNoEntry: false });
        return [name, s ? [s.dev, s.ino, s.birthtimeNs].join("/") : undefined];
      }),
    );
    const open = () =>
      new Ledger(
        path,
        () => config,
        Date.now,
        (sql) =>
          verifyOwner(
            sql,
            "config",
            () => false,
            (name) => ids.get(name),
          ),
        {
          raw: "config",
          open(name) {
            opened.push(name);
            return new DatabaseSync(name);
          },
        },
      );
    if (missing === "-wal") {
      assert.throws(open);
      assert.deepEqual(snapshot(root), before);
      assert.ok(!opened.includes(path));
    } else {
      const db = open();
      assert.equal(db.jobs().length, 1);
      db.close();
    }
  }
});
test("T-19 failure on accepted connection closes it and leaves the ledger for inspection", (t) => {
  const { path, config } = ownedFiles(t, false);
  let accepted: DatabaseSync | undefined;
  const open = () =>
    new Ledger(
      path,
      () => config,
      Date.now,
      (sql) => verifyOwner(sql, "config", () => !!accepted),
      {
        raw: "config",
        open(name) {
          const sql = new DatabaseSync(name);
          if (name === path) accepted = sql;
          return sql;
        },
      },
    );
  assert.throws(open, /remaining/);
  assert.equal(accepted?.isOpen, false);
  assert.ok(existsSync(path));
});

test("T-19 legacy formal state must be created before startup and updated in place", (t) => {
  for (const change of ["update", "late", "replace"]) {
    const root = mkdtempSync("../.workbench/tests/formal-");
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const path = `${root}/formal.json`;
    writeFileSync(`${root}/credentials`, "original", { mode: 0o600 });
    if (change !== "late") writeFileSync(path, "", { mode: 0o600 });
    const report = () => inventory(root);
    if (change === "replace") renameSync(path, path + ".old");
    writeFileSync(path, JSON.stringify({ pending: true }), { mode: 0o600 });
    const before = snapshot(root);
    assert.ok(
      report().remaining.some(
        (item) => item.path === "formal.json" && item.reason === "manual_only",
      ),
    );
    assert.deepEqual(snapshot(root), before);
    assert.ok(existsSync(path));
  }
});
