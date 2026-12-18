import assert from "node:assert/strict";
import test from "node:test";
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
  assert.throws(() => residentState(open(), config, control).acquire(() => true));
  const restored = open();
  const state = residentState(restored, config, control);
  state.acquire(() => false);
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
  );
  await supervisor.start();
  await supervisor.tick();
  assert.equal(supervisor.ready(), true);
  ready = false;
  clock.ms += 5000;
  await supervisor.tick();
  assert.deepEqual(order, ["closed", "exited"]);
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
