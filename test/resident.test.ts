import assert from "node:assert/strict";
import test from "node:test";
import { approvalLock } from "../src/approval.ts";
import { directBudget } from "../src/limits.ts";
import { residentState, supervise } from "../src/resident.ts";
import { prepareDirect } from "../src/trial.ts";
import { fixture, msg } from "./fixture.ts";
import { directFiles, now } from "./trial.ts";

test("T-10 SQLite idle recovery preserves cumulative usage and a durable stop wins", (t) => {
  const { db, open, clock } = fixture(t, "daily");
  clock.ms = now;
  const { config } = prepareDirect(directFiles({ profile: "daily" }), now);
  const quota = directBudget(
    db,
    config,
    () => 0,
    () => true,
  );
  quota.reserve("one", "manual", () => {});
  let permit = true;
  const control = {
    allowed: () => permit,
    disable: () => {
      permit = false;
    },
  };
  const initial = residentState(db, config, control, true);
  initial.acquire(() => false);
  initial.child(123);
  assert.throws(() => residentState(open(), config, control).acquire(() => true));
  const restored = open();
  const state = residentState(restored, config, control);
  state.acquire(() => false);
  state.attempt();
  assert.equal(
    directBudget(
      restored,
      config,
      () => 0,
      () => true,
      true,
    ).totals().launches,
    1,
  );
  state.stop();
  assert.equal(permit, false);
  permit = true;
  assert.throws(() => residentState(open(), config, control).acquire(() => false));
});
test("T-10 a pending task, orphan or backwards clock is never auto-resumed", (t) => {
  for (const mode of ["task", "orphan", "clock"]) {
    const { db, open, clock, config: r } = fixture(t, "daily");
    clock.ms = now;
    r.until = now + 9000000;
    r.due = now + 6000000;
    const { config } = prepareDirect(directFiles({ profile: "daily" }), now);
    directBudget(
      db,
      config,
      () => 0,
      () => true,
    );
    const control = { allowed: () => true, disable: () => {} };
    const state = residentState(db, config, control, true);
    state.acquire(() => false);
    if (mode === "task") db.post("orca", { ...msg, kind: "request" });
    if (mode === "orphan") state.child(123);
    if (mode === "clock") clock.ms--;
    assert.throws(() => residentState(open(), config, control).acquire((pid) => pid === 123));
  }
});
test("T-10 ready loss closes business before stopping the owned child and retries are bounded", async (t) => {
  const { db, clock } = fixture(t, "daily");
  clock.ms = now;
  const { config } = prepareDirect(directFiles({ profile: "daily" }), now);
  directBudget(
    db,
    config,
    () => 0,
    () => true,
  );
  let permit = true;
  const state = residentState(
    db,
    config,
    {
      allowed: () => permit,
      disable: () => {
        permit = false;
      },
    },
    true,
  );
  state.acquire(() => false);
  const order: string[] = [];
  let ready = true;
  const observed: unknown[] = [];
  const supervisor = supervise(
    state,
    () => clock.ms,
    () => {
      order.push("closed");
    },
    async () => ({
      pid: 123,
      alive: () => true,
      ready: async () => ready,
      stop: async () => {
        order.push("exited");
      },
    }),
    (...event) => observed.push(event),
  );
  await supervisor.start();
  await supervisor.tick();
  assert.equal(supervisor.ready(), true);
  ready = false;
  clock.ms += 5000;
  await supervisor.tick();
  assert.deepEqual(order, ["closed", "exited"]);
  assert.deepEqual(observed.slice(-5), [
    ["tick", null, 4000],
    ["age", null, 5000],
    ["probe", "unknown", 0],
    ["closure", "probe"],
    ["idle", true],
  ]);
  assert.equal(supervisor.ready(), false);
  assert.throws(() => state.attempt());
  for (let i = 0; i < 2; i++) {
    clock.ms += 60000;
    state.attempt();
  }
  clock.ms += 60000;
  assert.throws(() => state.attempt());
  assert.equal(permit, false);
});

import { localHost } from "../src/bridge.ts";
import { adminRequest, validateClient } from "../src/daemon.ts";

test("T-10 only one local forwarder and file-based credentials are accepted", () => {
  const root = "/mock",
    port = 5501,
    health = 5503;
  const input = {
    control_plane: { tunnel_id: "synthetic", api_key: "file:/mock/client-key" },
    mcp: {
      server_urls: [{ channel: "main", url: `http://${localHost(port)}/mcp` }],
      extra_headers: { "X-Relay-Forwarder": "file:/mock/forwarder" },
      oauth_discovery: "disabled",
    },
    health: { listen_addr: localHost(health) },
  };
  validateClient(JSON.stringify(input), root, port, health);
  assert.throws(() => validateClient(JSON.stringify(input), root, port + 1, health));
  for (const patch of [{ oauth_discovery: "enabled" }, { commands: [] }, { extra_headers: {} }])
    assert.throws(() =>
      validateClient(
        JSON.stringify({ ...input, mcp: { ...input.mcp, ...patch } }),
        root,
        port,
        health,
      ),
    );
  assert.throws(() => adminRequest('{"credential":"wrong","command":"stop"}', "private"));
  assert.throws(() => adminRequest('{"credential":"private","command":"stop"}\n{}', "private"));
  assert.equal(
    adminRequest('{"credential":"private","command":"stop"}', "private").command,
    "stop",
  );
});

import { lstatSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { registration } from "../src/p0.ts";
import * as resident from "../src/resident.ts";
import { openResident } from "../src/resident.ts";

test("T-10 init and two clean SQLite reopens verify copies and preserve the same owner", (t) => {
  const dir = mkdtempSync("../.workbench/tests/resident-");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const f = directFiles({ profile: "daily" });
  const trial = prepareDirect(f, now);
  const path = dir + "/ledger.sqlite3";
  writeFileSync(dir + "/trial.json", trial.raw, { mode: 0o600 });
  let allowed = false;
  const control = {
    allowed: () => allowed,
    disable: () => {
      allowed = false;
    },
    init: () => {
      allowed = true;
    },
  };
  const files = {
    ...f,
    fresh: () => !lstatSync(path, { throwIfNoEntry: false }),
    identity: (name: string) => {
      if (!name.startsWith("ledger")) return name;
      return lstatSync(dir + "/" + name, { throwIfNoEntry: false })?.ino.toString();
    },
  };
  const open = (init: boolean) =>
    openResident(
      path,
      trial,
      files,
      registration(trial.config),
      control,
      () => false,
      () => now,
      init,
    );
  assert.throws(() => open(false));
  open(true);
  assert.throws(() => open(true));
  for (let n = 1; n <= 2; n++) {
    const app = open(false);
    assert.ok(app);
    assert.equal(app.state.own().epoch, n);
    app.db.close();
  }
});

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { databaseFiles } from "../src/trial.ts";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
function generations(t: import("node:test").TestContext) {
  const home = realpathSync(mkdtempSync("../.workbench/tests/approval-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const area = join(home, ".orca-relay", "approvals", sha("trial"));
  mkdirSync(area, { recursive: true, mode: 0o700 });
  const record = join(area, "record.json");
  const write = (path: string, text: string) => writeFileSync(path, text, { mode: 0o600 });
  function generation(n: number) {
    const root = join(home, String(n));
    mkdirSync(root, { mode: 0o700 });
    const context = String(n).repeat(32);
    const f = directFiles({ profile: "daily", generation: n, context });
    f.values.set(
      "attach.json",
      JSON.stringify({ ...JSON.parse(f.read("attach.json")), trial: context, generation: n }),
    );
    for (const [name, value] of f.values) write(join(root, name), value);
    const trial = prepareDirect(f, now);
    const path = join(root, databaseFiles[0]);
    const identity = (name: string) => {
      const p = join(root, name);
      const s = lstatSync(p, { bigint: true, throwIfNoEntry: false });
      if (s)
        return (
          [s.dev, s.ino, s.birthtimeNs].join("/") +
          (databaseFiles.includes(name) ? "" : "/" + readFileSync(p, "utf8"))
        );
    };
    const files = { ...f, identity, fresh: () => !identity(databaseFiles[0]) };
    const op = join(root, "operation.json");
    const control = {
      init: () =>
        writeFileSync(op, JSON.stringify({ stamp: "mock", allowed: true }), {
          flag: "wx",
          mode: 0o600,
        }),
      disable: () => write(op, JSON.stringify({ stamp: "mock", allowed: false })),
      allowed: () => JSON.parse(readFileSync(op, "utf8")).allowed,
      resources: identity,
    };
    for (const name of ["admin", "client-key", "client.json", "daemon.json"])
      write(join(root, name), "mock");
    const open = (init: boolean, at = now) => {
      const approval = approvalLock("trial", { home, sync: () => {} });
      try {
        return openResident(
          path,
          trial,
          files,
          registration(trial.config),
          { ...control, approval },
          () => false,
          () => at,
          init,
        );
      } finally {
        approval.close();
      }
    };
    return {
      root,
      files,
      control,
      path,
      open,
      stop(at = now, alive = (_pid: number) => false, interrupt = false) {
        const approval = approvalLock("trial", { home, sync: () => {} });
        try {
          return resident.stopResident(
            path,
            trial.config,
            files,
            {
              ...control,
              approval,
              disabled: () => !control.allowed(),
              disable() {
                control.disable();
                if (interrupt) throw Error("interrupted");
              },
            },
            alive,
            () => at,
          );
        } finally {
          approval.close();
        }
      },
      c: trial.config,
      permit: { root, config: sha(trial.raw), attachment: sha(f.read("attach.json")) },
    };
  }
  const first = generation(1),
    next = generation(2);
  write(join(area, "lock"), "");
  write(record, JSON.stringify({ phase: "unused", history: [], permit: first.permit }));
  function authorize(target = next) {
    const state = JSON.parse(readFileSync(record, "utf8"));
    state.permit = {
      ...target.permit,
      previous: state.history.at(-1)?.db,
      approved: true,
      unregistered: true,
      unsubscribed: true,
      reconciled: true,
      extra: 1,
      cents: 3,
    };
    write(record, JSON.stringify(state));
  }
  return { first, next, authorize, record, area, home, generation };
}
test("T-10 replacement carries spent reservations, costs and recovery attempts exactly once", (t) => {
  const { first, next, authorize } = generations(t);
  first.open(true);
  const old = first.open(false);
  assert.ok(old);
  const quota = directBudget(
    old.db,
    first.c,
    () => 0,
    () => true,
    true,
  );
  quota.reserve("spent", "retry", () => {});
  quota.usage({ at: now, cents: 10, forecast: 4, extra: 0, orca: 0, confirmed: true });
  old.state.attempt();
  old.state.stop();
  old.db.close();
  authorize();
  next.open(true);
  const current = next.open(false);
  assert.ok(current);
  try {
    const budget = directBudget(
      current.db,
      next.c,
      () => 0,
      () => true,
      true,
    );
    assert.deepEqual(
      { ...budget.totals() },
      { launches: 2, retries: 1, cents: 13, forecast: 4, last: now, reported: now },
    );
    assert.throws(() => current.state.attempt());
    assert.equal(current.db.jobs().length, 0);
  } finally {
    current.db.close();
  }
  assert.throws(() => next.open(true));
  assert.throws(() => first.open(false));
});

test("T-10 approval lock, registration identity and interrupted handover fail closed", (t) => {
  const { first, next, record, area, home, authorize, generation } = generations(t);
  const lock = () => approvalLock("trial", { home, sync: () => {} });
  const held = lock();
  assert.throws(() => lock());
  held.close();
  const unused = readFileSync(record);
  rmSync(record);
  assert.throws(() => first.open(true));
  writeFileSync(record, unused, { mode: 0o600 });
  first.open(true);
  const old = first.open(false);
  assert.ok(old);
  old.db.close();
  authorize();
  assert.throws(() => next.open(true));
  assert.throws(() => first.open(false));
  const skip = generation(3);
  authorize(skip);
  assert.throws(() => skip.open(true));
  authorize();
  assert.equal(JSON.parse(readFileSync(record, "utf8")).phase, "current");
  assert.deepEqual(readdirSync(area).sort(), ["lock", "record.json"]);
});

import { chmodSync, linkSync, readdirSync, renameSync } from "node:fs";

test("T-10 replacing a registered directory or linking the record blocks access", (t) => {
  const { first, area, record } = generations(t);
  first.open(true);
  chmodSync(record, 0o640);
  assert.throws(() => first.open(false));
  chmodSync(record, 0o600);
  linkSync(record, join(area, "alias"));
  assert.throws(() => first.open(false));
  rmSync(join(area, "alias"));
  renameSync(first.root, first.root + "-old");
  mkdirSync(first.root, { mode: 0o700 });
  for (const name of readdirSync(first.root + "-old"))
    renameSync(join(first.root + "-old", name), join(first.root, name));
  assert.throws(() => first.open(false));
});

test("T-10 final withdrawal preserves the approval on partial failure and removes it last", (t) => {
  for (const fail of [true, false]) {
    const { first, next, authorize, area, home, record } = generations(t);
    for (const g of [first, next]) {
      if (g === next) authorize();
      g.open(true);
      const app = g.open(false);
      assert.ok(app);
      app.db.close();
      assert.equal(g.stop(g === first ? now : now + 10800000), "stopped");
    }
    const remove = (root: string) => {
      const lock = approvalLock("trial", { home, sync: () => {} });
      try {
        lock.withdraw(
          root,
          () => false,
          now + 10800000,
          () => {
            const names = [
              "forwarder",
              "bot",
              "seal",
              "attach.json",
              "receiver",
              ...managementFiles,
              ...databaseFiles.slice(1),
              databaseFiles[0],
            ];
            removal(root, fail ? names.slice(0, 1) : names)();
            if (fail) throw Error("partial");
          },
        );
      } finally {
        lock.close();
      }
    };
    if (fail) {
      assert.throws(() => remove(first.root), /partial/);
      assert.equal(JSON.parse(readFileSync(record, "utf8")).phase, "withdrawing");
      assert.throws(() => next.open(false));
    } else {
      remove(first.root);
      assert.ok(lstatSync(area).isDirectory());
      const copy = join(first.root, "inspect-abandoned");
      mkdirSync(copy);
      assert.throws(() => remove(next.root));
      assert.ok(lstatSync(record).isFile());
      assert.ok(lstatSync(copy).isDirectory());
      rmSync(copy, { recursive: true });
      remove(next.root);
      assert.equal(lstatSync(area, { throwIfNoEntry: false }), undefined);
    }
  }
});

test("T-10 unconfirmed work blocks transfer before creating the new database", (t) => {
  const { first, next, authorize, record } = generations(t);
  first.open(true);
  const old = first.open(false);
  assert.ok(old);
  old.db.sql.exec("INSERT INTO tasks(id,context,state) VALUES('unfinished','old','queued')");
  old.state.stop();
  old.db.close();
  authorize();
  assert.throws(() => next.open(true));
  assert.equal(JSON.parse(readFileSync(record, "utf8")).phase, "current");
  assert.equal(lstatSync(join(next.root, databaseFiles[0]), { throwIfNoEntry: false }), undefined);
});
test("T-10 failure after preparation never reopens or clears either registration", (t) => {
  const { first, next, authorize, record } = generations(t);
  first.open(true);
  const old = first.open(false);
  assert.ok(old);
  old.state.stop();
  old.db.close();
  authorize();
  writeFileSync(join(next.root, "operation.json"), "unverified", { mode: 0o600 });
  assert.throws(() => next.open(true));
  assert.equal(JSON.parse(readFileSync(record, "utf8")).phase, "preparing");
  assert.throws(() => next.open(true));
  assert.throws(() => next.open(false));
  assert.throws(() => first.open(false));
});
test("T-10 a lost external charge cannot be hidden by valid reservations", (t) => {
  const { first, next, authorize } = generations(t);
  first.open(true);
  const old = first.open(false);
  assert.ok(old);
  directBudget(
    old.db,
    first.c,
    () => 0,
    () => true,
    true,
  ).usage({ at: now, cents: 7, forecast: 1, extra: 2, orca: 0, confirmed: true });
  old.db.sql.exec("UPDATE usage SET launches=1,cents=6");
  old.state.stop();
  old.db.close();
  authorize();
  assert.throws(() => next.open(true));
});

test("T-10 a missing work ledger cannot prove that handover is idle", (t) => {
  const { first, next, authorize } = generations(t);
  first.open(true);
  const old = first.open(false);
  assert.ok(old);
  old.state.stop();
  old.db.sql.exec("DROP TABLE jobs");
  old.db.close();
  authorize();
  assert.throws(() => next.open(true));
});

import { DatabaseSync } from "node:sqlite";
import { managementFiles, recover } from "../src/drain.ts";
import { removal } from "../src/main.ts";

test("daily inspection preserves queued work and the running permit", (t) => {
  const { first } = generations(t);
  first.open(true);
  const app = first.open(false);
  assert.ok(app);
  app.db.sql.exec("PRAGMA foreign_keys=OFF; INSERT INTO jobs(id) VALUES('pending')");
  const inspection = recover(
    app.db,
    readFileSync(join(first.root, "trial.json"), "utf8"),
    () => false,
    () => {},
  );
  try {
    assert.equal(inspection.jobs()[0].state, "queued");
    assert.equal(app.state.own().stopped, 0);
  } finally {
    inspection.stop();
  }
});

test("offline stop checks absence and time, then prevents restart even for unused registrations", (t) => {
  for (const late of [false, true]) {
    const { first, next, authorize } = generations(t);
    first.open(true);
    assert.throws(() => first.stop(now, () => true));
    assert.throws(() => first.stop(now - 1));
    const at = late ? Math.max(first.c.keyUntil, first.c.approvalUntil, first.c.end) + 1 : now;
    assert.equal(first.stop(at), "stopped");
    assert.equal(first.stop(at), "stopped");
    assert.throws(() => first.open(false, at));
    authorize();
    if (late) assert.throws(() => next.open(true, at));
    else next.open(true, at);
  }
});

test("offline stop preserves an interrupted revocation and rejects a prior transfer permit", (t) => {
  const { first, next, authorize } = generations(t);
  first.open(true);
  assert.throws(() => first.stop(now, () => false, true), /interrupted/);
  assert.throws(() => first.open(false));
  assert.throws(() => first.stop());
  authorize();
  assert.throws(() => next.open(true));
  const other = generations(t);
  other.first.open(true);
  other.authorize();
  assert.throws(() => other.first.stop());
});

import { TrialSubscriptions } from "../src/webhook.ts";
import { sub, transport } from "./hooks.ts";

async function subscribed(first: ReturnType<typeof generations>["first"], ttlMs = 10) {
  first.open(true);
  const app = first.open(false);
  assert.ok(app);
  const { net, calls } = transport();
  const h = new TrialSubscriptions(app.db, Buffer.from(first.files.read("seal"), "base64"), net);
  h.onChallenge = (id) => {
    app.db.sql.prepare("INSERT INTO reservations VALUES(?,'challenge',?)").run(id, now);
  };
  h.arm();
  await h.subscribe({ ...sub(), arguments: { context_ref: first.c.context }, ttlMs });
  assert.ok(h.active());
  return { ...app, calls };
}

for (const damage of [
  "life=NULL",
  "life=''",
  "life='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'",
  "until=until+1",
  "binding='{}'",
  "id=NULL",
  "box='sealed'",
  "revision=1.5",
  "until=0",
])
  test("broken subscription is preserved before resume and stop: " + damage, async (t) => {
    const { first } = generations(t);
    const { db } = await subscribed(first);
    db.sql.exec("UPDATE subscriptions SET " + damage);
    const before = db.sql.prepare("SELECT * FROM subscriptions").get();
    db.close();
    assert.throws(() => first.open(false));
    assert.throws(() => first.stop());
    assert.ok(first.control.allowed());
    const saved = new DatabaseSync(first.path);
    try {
      assert.deepEqual(saved.prepare("SELECT * FROM subscriptions").get(), before);
      assert.equal(saved.prepare("SELECT stopped FROM resident").get()?.stopped, 0);
    } finally {
      saved.close();
    }
  });

test("expired subscription and pending jobs are isolated without deleting the history", async (t) => {
  const { first, next, authorize } = generations(t);
  const app = await subscribed(first);
  const saved = app.db.post("orca", { ...msg, context_ref: first.c.context, kind: "request" });
  app.db.close();
  assert.equal(first.stop(now + 10), "stopped");
  const db = new DatabaseSync(join(first.root, databaseFiles[0]));
  try {
    assert.equal(db.prepare("SELECT state FROM subscriptions").get()?.state, "off");
    assert.equal(
      db.prepare("SELECT state FROM jobs WHERE id=?").get(saved.message_id)?.state,
      "held",
    );
    assert.equal(db.prepare("SELECT count(*) n FROM reservations").get()?.n, 1);
  } finally {
    db.close();
  }
  assert.throws(() => first.open(false, now + 10));
  authorize();
  assert.throws(() => next.open(true, now + 10));
});

test("idle subscription expiry refuses recovery, then offline stop permits approved replacement", async (t) => {
  const { first, next, authorize } = generations(t);
  const app = await subscribed(first);
  app.db.close();
  assert.throws(() => first.open(false, now + 10));
  assert.equal(first.stop(now + 10), "stopped");
  authorize();
  next.open(true, now + 10);
});

import { startDirect } from "../src/direct.ts";
import { compatible } from "./preflight.test.ts";

test("idle runtime replacement closes business before confirmed stop and approved transfer", async (t) => {
  const { first, next, authorize, home } = generations(t);
  const { db } = await subscribed(first, 3600000);
  db.close();
  const approval = approvalLock("trial", { home, sync: () => {} });
  const effects: string[] = [];
  try {
    await assert.rejects(
      startDirect("--serve-b", {
        control: { ...first.control, approval },
        alive: () => false,
        files: first.files,
        file: first.path,
        now: () => now + 1,
        mono: () => 0,
        execute: async (args) =>
          args[0] === "status"
            ? args[1] === "--help"
              ? "Usage: orca status [--json]"
              : JSON.stringify({
                  id: "local-status",
                  ok: true,
                  result: {
                    target: { kind: "local" },
                    app: { running: true, pid: 12 },
                    runtime: { state: "ready", reachable: true, runtimeId: "runtime" },
                    graph: { state: "ready" },
                  },
                  _meta: { runtimeId: "runtime" },
                })
            : compatible(args).replace('"runtime"', '"other"'),
        listen: async () => {
          effects.push("listen");
          throw Error("listen");
        },
        launch: async () => {
          effects.push("launch");
          throw Error("launch");
        },
        network: transport().net,
      }),
      { message: "incompatible", report: { check: "automations show", reason: "runtime" } },
    );
  } finally {
    approval.close();
  }
  assert.deepEqual(effects, []);
  assert.equal(first.control.allowed(), false);
  assert.equal(first.stop(now + 2), "stopped");
  assert.throws(() => first.open(false, now + 3));
  authorize();
  next.open(true, now + 4);
});

for (const limit of ["subscription", "due", "end"] as const)
  for (const offset of [-1, 0, 1])
    test(`offline stop and transfer at ${limit} ${offset}`, async (t) => {
      const { first, next, authorize } = generations(t);
      const { db, calls } = await subscribed(first);
      db.close();
      const at = (limit === "subscription" ? now + 10 : first.c[limit]) + offset;
      assert.equal(first.stop(at), "stopped");
      assert.equal(first.stop(at), "stopped");
      assert.equal(first.control.allowed(), false);
      const saved = new DatabaseSync(first.path);
      try {
        assert.equal(saved.prepare("SELECT stopped FROM resident").get()?.stopped, 1);
        assert.equal(saved.prepare("SELECT state FROM subscriptions").get()?.state, "off");
        assert.equal(saved.prepare("SELECT count(*) n FROM reservations").get()?.n, 1);
      } finally {
        saved.close();
      }
      assert.throws(() => first.open(false, at));
      assert.equal(calls.length, 1);
      authorize();
      if (at < first.c.due) next.open(true, at);
      else assert.throws(() => next.open(true, at));
    });

test("failed permit write still blocks resident restart", (t) => {
  const { first } = generations(t);
  first.open(true);
  first.control.disable = () => {
    throw Error("interrupted");
  };
  const app = first.open(false);
  assert.ok(app);
  assert.throws(() => app.state.stop(), /interrupted/);
  app.db.close();
  assert.throws(() => first.open(false));
});

test("T-19 separate child streams retain only exact poll classifications", async () => {
  const { pollLines } = await import("../src/daemon.ts");
  const seen: string[] = [];
  const [out, err] = [0, 1].map(() => pollLines((value) => seen.push(value)));
  const line = (msg: string) =>
    JSON.stringify({ msg, error: "secret https://example.invalid ID header body" });
  const timeout = line("poll timed out; backing off"),
    failed = line("poll failed; backing off"),
    recovered = line("poller recovered; polling operational");
  out(Buffer.from(timeout.slice(0, 4)));
  err(Buffer.from(`${failed}\n${recovered}\n`));
  out(
    Buffer.from(
      `${timeout.slice(4)}\n${timeout.padEnd(16384)}\n${failed.padEnd(16385)}\n${recovered}\n`,
    ),
  );
  err(
    Buffer.concat([
      Buffer.from(failed.slice(0, -2)),
      Buffer.from([255]),
      Buffer.from(
        `"}\n${failed.slice(0, -1)},"msg":"poll failed; backing off"}\n${line("poll failed; backing off ")}\n${timeout}`,
      ),
    ]),
  );
  assert.deepEqual(seen, ["failure", "recovered", "timeout", "timeout", "recovered"]);
});

test("T-19 daily observations rotate in two groups and mark overload and failed writes", async (t) => {
  const { db } = fixture(t, "daily");
  residentState(
    db,
    prepareDirect(directFiles({ profile: "daily" }), now).config,
    { allowed: () => true, disable() {} },
    true,
  );
  const { observations } = await import("../src/observe.ts");
  const log = observations(
    db.sql,
    () => now,
    () => 27,
  );
  const read = () =>
    db.sql
      .prepare("SELECT data FROM observations ORDER BY seq")
      .all()
      .map((r) => JSON.parse(String(r.data)));
  for (let batch = 0; batch < 8; batch++) {
    for (let n = 0; n < 257; n++) log.record("poll", "failure");
    log.flush();
  }
  assert.equal(read().length, 2048);
  db.sql.exec(
    "CREATE TRIGGER fail BEFORE INSERT ON observations BEGIN SELECT RAISE(FAIL,'hidden'); END",
  );
  log.record("poll", "timeout");
  log.flush();
  db.sql.exec("DROP TRIGGER fail");
  log.record("poll", "recovered");
  log.flush();
  const rows = read();
  assert.equal(rows.length, 1025);
  assert.ok(rows.every((r) => Buffer.byteLength(JSON.stringify(r)) <= 512));
  assert.deepEqual(rows.at(-1), {
    utc: now,
    mono: 27,
    event: "poll",
    value: "recovered",
    ms: null,
    missing: true,
  });
});

import { EventEmitter } from "node:events";
import type { Socket } from "node:net";

class Wire extends EventEmitter {
  destroyed = false;
  output = "";
  end(raw: string) {
    this.output = raw;
    this.emit("finish");
    return this;
  }
  destroy() {
    this.destroyed = true;
    this.emit("close");
    return this;
  }
}
test("T-20 absolute receive and processing deadlines survive partial data and stale timers", async () => {
  const { adminConnection } = await import("../src/daemon.ts");
  for (const receive of [9999, 10000, 10001])
    for (const duration of [29999, 30000, 30001]) {
      let now = 0,
        calls = 0;
      const timers: (() => void)[] = [];
      const wire = new Wire();
      const done = Promise.withResolvers<void>();
      adminConnection(
        wire as unknown as Socket,
        "secret",
        async () => {
          calls++;
          await done.promise;
        },
        () => {},
        {
          now: () => now,
          alarm: (fn) => {
            timers.push(fn);
            return () => {};
          },
        },
      );
      wire.emit("data", Buffer.from('{"credential":"secret",'));
      now = receive;
      wire.emit("data", Buffer.from('"command":"stop"}'));
      wire.emit("end");
      timers[0]();
      assert.equal(calls, Number(receive < 10000));
      if (calls) assert.equal(wire.destroyed, false);
      now += duration;
      done.resolve();
      await new Promise((r) => setImmediate(r));
      assert.equal(wire.output, calls && duration < 30000 ? '{"result":"ok"}' : "");
    }
});
test("T-20 attach response loss returns only its own lookup token, without retry", async () => {
  const { adminClient } = await import("../src/daemon.ts");
  for (const raw of [
    "",
    "{}",
    '{"result":"ok"',
    '{"result":"ok","result":"ok"}',
    '{"result":"denied"}',
    '{"result":"ok"}',
  ])
    for (const delay of [14999, 15000, 15001]) {
      const wire = new Wire();
      let now = 0,
        calls = 0;
      const result = adminClient("unused", '{"command":"attach","data":{"saved":true}}', {
        credential: () => "secret",
        connect: () => {
          calls++;
          return wire as unknown as Socket;
        },
        now: () => now,
        alarm: () => () => {},
      });
      now = delay;
      wire.emit("data", Buffer.from(raw));
      wire.emit("end");
      wire.destroy();
      const response = await result;
      assert.equal(calls, 1);
      const { attempt } = JSON.parse(wire.output).data;
      assert.match(attempt, /^[a-f0-9]{32}$/);
      assert.deepEqual(
        response,
        delay < 15000 && ['{"result":"ok"}', '{"result":"denied"}'].includes(raw)
          ? JSON.parse(raw)
          : { result: "unknown", attempt },
      );
    }
});
test("T-20 a lost operation, missing management state or failed commit prevents recovery", (t) => {
  for (const fault of ["pending", "missing", "table", "commit"]) {
    const { db, clock, open } = fixture(t, "daily");
    clock.ms = now;
    const { config } = prepareDirect(directFiles({ profile: "daily" }), now);
    const control = { allowed: () => true, disable() {} };
    directBudget(
      db,
      config,
      () => 0,
      () => true,
    );
    const state = residentState(db, config, control, true);
    state.acquire(() => false);
    state.attempt();
    const finish = state.begin("a".repeat(32));
    if (fault === "missing") db.sql.exec("DELETE FROM management");
    if (fault === "table") db.sql.exec("DROP TABLE management");
    if (fault === "commit") {
      db.sql.exec(
        "CREATE TRIGGER fail BEFORE UPDATE ON management BEGIN SELECT RAISE(FAIL,'failed'); END",
      );
      assert.throws(() => finish("succeeded", () => {}));
      assert.equal(db.sql.prepare("SELECT attempts FROM resident").get()?.attempts, 1);
    }
    assert.throws(() => residentState(open(), config, control).acquire(() => false));
  }
});
test("T-20 incomplete, invalid and oversized requests never invoke", async () => {
  const { adminConnection } = await import("../src/daemon.ts");
  for (const fault of ["close", "oversize", "invalid"]) {
    const wire = new Wire();
    let calls = 0;
    adminConnection(
      wire as unknown as Socket,
      "secret",
      async () => {
        calls++;
      },
      () => {},
    );
    wire.emit("data", Buffer.from('{"credential":"secret","command":"stop"}'));
    if (fault === "close") wire.destroy();
    else wire.emit("data", fault === "invalid" ? Buffer.from([255]) : Buffer.alloc(65536, 32));
    wire.emit("end");
    assert.equal(calls, 0);
  }
});
test("T-20 management success must match the requested command and complete payload", async () => {
  const { adminClient } = await import("../src/daemon.ts");
  for (const [command, value] of [
    ...["status", "usage", "reserve", "receipt", "jobs", "notices", "other"].map((name) => [
      name,
      { result: "ok" },
    ]),
    ["jobs", [{}]],
    ["notices", [{}]],
    [
      "status",
      {
        phase: "active",
        ready: true,
        attached: true,
        business: true,
        attaching: false,
        attach_result: "succeeded",
        subscription: "active",
        reason: "ready",
        launches: 0,
      },
    ],
    ["receipt", { phase: "stop", delivery: "held", missing: [] }],
  ]) {
    const wire = new Wire();
    const result = adminClient("unused", JSON.stringify({ command }), {
      credential: () => "secret",
      connect: () => wire as unknown as Socket,
      now: () => 0,
      alarm: () => () => {},
    });
    wire.emit("data", Buffer.from(JSON.stringify(value)));
    wire.emit("end");
    assert.deepEqual(await result, { result: "unknown" }, String(command));
  }
});

test("T-25 only unsuccessful exit schedules another resident", () => {
  const xml = readFileSync("../src/resident.example.plist", "utf8").replace(/\s/g, "");
  assert.match(xml, /<key>Disabled<\/key><true\/>/);
  assert.match(xml, /<key>RunAtLoad<\/key><true\/>/);
  assert.doesNotMatch(xml, /StartInterval|StartCalendarInterval/);
  assert.match(xml, /<key>KeepAlive<\/key><dict><key>SuccessfulExit<\/key><false\/><\/dict>/);
  assert.match(xml, /<key>ThrottleInterval<\/key><integer>60<\/integer>/);
});

import { residentRun } from "../src/main.ts";
import { ResidentExit } from "../src/resident.ts";

test("T-25 only confirmed temporary exits repeat on the virtual launch schedule", async () => {
  const xml = readFileSync("../src/resident.example.plist", "utf8");
  const launches = (periodic: boolean, code: number) => {
    let starts = 1;
    for (let seconds = 60; seconds <= 240; seconds += 60)
      if (periodic || (code !== 0 && xml.includes("<key>SuccessfulExit</key><false/>"))) starts++;
    return starts;
  };
  for (const result of ["idle_closed", "temporary", "stopped", "denied", "unknown"] as const) {
    const exit = await residentRun(async () => {
      if (result === "unknown") throw Error("temporary");
      throw new ResidentExit(result);
    });
    assert.equal(exit.result, result);
    assert.equal(launches(true, exit.code), 5);
    assert.equal(
      launches(xml.includes("<key>StartInterval</key>"), exit.code),
      result === "temporary" || result === "idle_closed" ? 5 : 1,
    );
  }
  const failed = await residentRun(async () => {
    try {
      throw new ResidentExit("temporary");
    } finally {
      await Promise.reject(Error("cleanup"));
    }
  });
  assert.deepEqual(failed, { result: "unknown", code: 0 });
});
