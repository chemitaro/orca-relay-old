import assert from "node:assert/strict";
import test from "node:test";
import { generateKeyPair, SignJWT } from "jose";
import type { Side } from "../src/mcp.ts";
import { observe } from "../src/orca.ts";
import { assemble } from "../src/service.ts";
import { contract } from "./contract.ts";
import { fixture, msg } from "./fixture.ts";
import { hooks, sub, transport } from "./hooks.ts";

test("T-11 shutdown isolates pending work", (t) => {
  const { db, open } = fixture(t);
  const { h } = hooks(db);
  db.post("orca", msg);
  db.post("dot", msg);
  db.sql.exec("UPDATE jobs SET state='sending' WHERE rowid=1");
  const relay = assemble(
    h,
    () => contract,
    async () => {
      throw Error();
    },
    () => true,
  );
  relay.stop();
  assert.deepEqual(
    open()
      .jobs()
      .map((j) => j.state),
    ["held", "held"],
  );
});
test("T-11 authenticated round trip", async (t) => {
  const { db, config, clock } = fixture(t);
  const { h, calls } = hooks(db);
  const actions: string[][] = [];
  const relay = assemble(
    h,
    () => contract,
    async (args) => {
      actions.push(args);
      return "admitted";
    },
    () => true,
  );
  const { privateKey, publicKey } = await generateKeyPair("ES256");
  const a = {
    publicKey,
    subject: config.dot.subject,
    issuer: "https://issuer.invalid",
    resource: "https://service.invalid/mcp",
    client: "fixture",
    bearer: "synthetic",
    host: "service.invalid",
    origin: "https://service.invalid",
  };
  const jwt = await new SignJWT({
    iss: a.issuer,
    sub: a.subject,
    aud: a.resource,
    client_id: a.client,
    scope: "relay",
    exp: 500,
  })
    .setProtectedHeader({ alg: "ES256" })
    .sign(privateKey);
  async function call(side: Side, name: string, args: unknown) {
    clock.ms += 100;
    const event = name.startsWith("events/");
    const response = await relay.http(
      side,
      a,
      new Request(a.resource, {
        method: "POST",
        headers: {
          host: a.host,
          "content-type": "application/json",
          "mcp-protocol-version": "2025-11-25",
          authorization: `Bearer ${side === "dot" ? jwt : a.bearer}`,
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: event ? name : "tools/call",
          params: event ? args : { name, arguments: args },
        }),
      }),
    );
    const { result } = await response.json();
    assert.ok(result && !result.isError);
    return event ? result : JSON.parse(result.content[0].text);
  }
  await call("dot", "events/subscribe", sub());
  const request = await call("orca", "post_message", { ...msg, kind: "request" });
  await relay.tick();
  assert.equal(calls.length, 2);
  const { task_ref, message_id } = request;
  const req = await call("dot", "get_message", { message_id });
  const claim = { task_ref, message_id, processing_generation: 1 };
  const { claim_ref } = await call("dot", "claim_task", claim);
  const work = {
    ...msg,
    task_ref,
    claim_ref,
    processing_generation: 1,
    reply_ref: req.reply_via.reply_ref,
  };
  await call("dot", "post_message", { ...work, kind: "progress" });
  const q = await call("dot", "post_message", { ...work, kind: "question", client_msg_id: "q" });
  await relay.tick();
  const question = await call("orca", "get_message", { message_id: q.message_id });
  await call("orca", "post_message", { ...msg, client_msg_id: "note", task_ref });
  const answer = await call("orca", "post_message", {
    ...msg,
    client_msg_id: "answer",
    kind: "answer",
    task_ref,
    reply_ref: question.reply_via.reply_ref,
  });
  assert.equal(answer.in_reply_to, q.message_id);
  await relay.tick();
  await call("dot", "get_message", { message_id: answer.message_id });
  assert.equal((await call("dot", "claim_task", claim)).state, "started");
  const result = await call("dot", "post_message", {
    ...work,
    kind: "result",
    client_msg_id: "result",
    scope_ref: config.scope,
  });
  assert.equal(result.in_reply_to, message_id);
  await relay.tick();
  assert.equal(actions.length, 3);
  assert.equal(calls.length, 4);
  clock.ms += 100;
  observe(db, {
    trial: config.id,
    chat: config.conversation,
    actor: config.orca.subject,
    generation: 1,
    source: "dot",
    message_id: result.message_id,
    at: clock.ms,
    display: "record",
  });
  const receipt = await call("dot", "get_receipt", { message_id: result.message_id });
  assert.equal(receipt.task.state, "completed");
  assert.equal(receipt.target_observed, receipt.display);
  assert.ok(receipt.display > receipt.queued);
  relay.stop();
  assert.equal(h.active(), undefined);
  assert.equal((await relay.http("dot", a, new Request(a.resource))).status, 503);
});

import { exportSPKI } from "jose";
import { launch } from "../src/runtime.ts";
import { url } from "./hooks.ts";

test("T-11 explicit trial, revocation, shutdown and withdrawal", async (t) => {
  const { db, config } = fixture(t);
  const { net } = hooks(db);
  const { publicKey } = await generateKeyPair("ES256");
  const material = JSON.stringify({
    publicKey: await exportSPKI(publicKey),
    bearer: "synthetic".repeat(5),
    protection: Buffer.alloc(32, 1).toString("base64"),
  });
  const endpoint = { host: "relay.invalid", origin: "https://relay.invalid", port: 8100 };
  const approval = {
    registration: config.id,
    approved: true,
    until: config.until,
    max: 5,
    secretRef: "credentials",
    version: config.scope,
  };
  const settings = {
    registration: config,
    owner: "owner",
    workspace: "work",
    contract,
    executable: "/synthetic",
    issuer: "https://issuer.invalid",
    resource: "https://relay.invalid/mcp",
    client: "fixture",
    orca: { ...endpoint, ...approval, destination: contract.execution },
    dot: { ...endpoint, ...approval, port: 8101, destination: url },
  };
  let opened = 0,
    closed = 0,
    secrets = 0,
    removed = 0;
  const boundary = {
    read: () => JSON.stringify(settings),
    credentials: () => {
      secrets++;
      return material;
    },
    database: () => db,
    network: net,
    execute: () => async () => {
      throw Error("private");
    },
    listen: async () => {
      opened++;
      return () => {
        closed++;
      };
    },
    withdraw: () => {
      removed++;
    },
    now: db.now,
  };
  settings.orca.approved = false;
  await assert.rejects(launch(boundary));
  assert.equal(secrets, 0);
  settings.orca.approved = true;
  const runtime = await launch(boundary);
  assert.equal(opened, 2);
  settings.dot.approved = false;
  await runtime.tick();
  assert.equal(closed, 2);
  runtime.withdraw(true);
  assert.equal(removed, 1);
});
test("T-11 revoked before write and unbound answer stay isolated", async (t) => {
  const { db, config } = fixture(t);
  const { h, net, calls } = hooks(db);
  await h.subscribe(sub());
  const q = db.post("orca", { ...msg, kind: "question" });
  const reply_ref = db.get("dot", q.message_id).reply_via?.reply_ref;
  const answer = db.post("dot", { ...msg, kind: "answer", reply_ref });
  let effects = 0;
  const relay = assemble(
    h,
    () => contract,
    async () => {
      effects++;
      throw Error("sensitive");
    },
    () => true,
  );
  net.send = async (_url, ip, p, before) => {
    config.active = false;
    before(ip);
    calls.push(p);
    throw Error("sensitive");
  };
  await relay.tick();
  assert.equal(calls.length, 1);
  assert.equal(effects, 0);
  assert.equal(db.jobs().find((j) => j.id === answer.message_id)?.state, "held");
  assert.ok(!JSON.stringify(db.jobs()).includes("sensitive"));
});
test("T-11 revocation while authenticating prevents even discovery", async (t) => {
  const { db, config } = fixture(t);
  const { h } = hooks(db);
  const relay = assemble(
    h,
    () => contract,
    async () => "",
    () => true,
  );
  const { privateKey, publicKey } = await generateKeyPair("ES256");
  const a = {
    publicKey,
    subject: "parent",
    issuer: "https://issuer.invalid",
    resource: "https://service.invalid/mcp",
    client: "fixture",
    bearer: "synthetic",
    host: "service.invalid",
    origin: "https://service.invalid",
  };
  const jwt = await new SignJWT({
    iss: a.issuer,
    sub: a.subject,
    aud: a.resource,
    client_id: a.client,
    scope: "relay",
    exp: 500,
  })
    .setProtectedHeader({ alg: "ES256" })
    .sign(privateKey);
  const response = relay.http(
    "dot",
    a,
    new Request(a.resource, {
      method: "POST",
      headers: {
        host: a.host,
        "content-type": "application/json",
        authorization: `Bearer ${jwt}`,
        "mcp-protocol-version": "2025-11-25",
      },
      body: JSON.stringify({ jsonrpc: "2.0", method: "tools/list", id: 1 }),
    }),
  );
  config.active = false;
  assert.equal((await response).status, 503);
});
async function trial(t: import("node:test").TestContext) {
  const f = fixture(t);
  const { db, config } = f;
  const { net, calls } = transport();
  const { publicKey, privateKey } = await generateKeyPair("ES256");
  const keys = {
    publicKey: await exportSPKI(publicKey),
    bearer: "synthetic".repeat(5),
    protection: Buffer.alloc(32, 1).toString("base64"),
  };
  const route = {
    host: "relay.invalid",
    origin: "https://relay.invalid",
    registration: config.id,
    approved: true,
    until: 50000,
    max: 1,
    secretRef: "credentials",
    version: config.scope,
  };
  const cfg = {
    registration: config,
    owner: "owner",
    workspace: "work",
    contract,
    executable: "/synthetic",
    issuer: "https://issuer.invalid",
    resource: "https://relay.invalid/mcp",
    client: "fixture",
    orca: { ...route, port: 8100, destination: contract.execution },
    dot: { ...route, port: 8101, destination: url },
  };
  const jwt = await new SignJWT({
    iss: cfg.issuer,
    sub: config.dot.subject,
    aud: cfg.resource,
    client_id: cfg.client,
    scope: "relay",
    exp: 500,
  })
    .setProtectedHeader({ alg: "ES256" })
    .sign(privateKey);
  const listeners = new Map<number, (req: Request) => Promise<Response>>();
  const effects: string[][] = [];
  let removed = false;
  const boundary = {
    read: () => JSON.stringify(cfg),
    credentials: () => JSON.stringify(keys),
    database: () => db,
    network: net,
    execute: () => async (args: string[]) => {
      effects.push(args);
      return "ok";
    },
    listen: async (port: number, handler: (req: Request) => Promise<Response>) => {
      listeners.set(port, handler);
      return () => {
        listeners.delete(port);
      };
    },
    withdraw: () => {
      removed = true;
    },
    now: db.now,
  };
  const subscribe = (method = "events/subscribe", params: unknown = sub()) => {
    const handler = listeners.get(cfg.dot.port);
    assert.ok(handler);
    return handler(
      new Request(cfg.resource, {
        method: "POST",
        headers: {
          host: route.host,
          "content-type": "application/json",
          "mcp-protocol-version": "2025-11-25",
          authorization: "Bearer " + jwt,
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      }),
    );
  };
  return {
    ...f,
    net,
    calls,
    keys,
    cfg,
    boundary,
    effects,
    listeners,
    subscribe,
    removed: () => removed,
  };
}

import { unsub } from "./hooks.ts";

test("T-01 last verification returns its result and allows removal", async (t) => {
  const { boundary, subscribe, calls, db } = await trial(t);
  const app = await launch(boundary);
  const response = await subscribe();
  assert.equal(response.status, 200);
  assert.ok((await response.json()).result.id);
  db.post("orca", msg);
  await app.tick();
  assert.equal(calls.length, 1);
  assert.equal((await subscribe()).status, 503);
  assert.deepEqual((await (await subscribe("events/unsubscribe", unsub)).json()).result, {});
  assert.equal(db.sql.prepare("SELECT state FROM subscriptions").get()?.state, "off");
  app.stop();
});
test("T-01 launch enforces both budgets and exact deadline", async (t) => {
  for (const expired of [false, true]) {
    const { boundary, db, effects, clock, cfg, calls, subscribe } = await trial(t);
    cfg.dot.max = 2;
    const app = await launch(boundary);
    assert.equal((await subscribe()).status, 200);
    for (const client_msg_id of ["first", "second"]) {
      db.post("dot", { ...msg, client_msg_id });
      db.post("orca", { ...msg, client_msg_id });
    }
    clock.ms = cfg.orca.until - (expired ? 0 : 1);
    await app.tick();
    await app.tick();
    assert.equal(effects.length, expired ? 0 : 1);
    assert.equal(calls.length, expired ? 1 : 2);
    assert.equal(db.jobs().filter((j) => j.state === "held").length, expired ? 4 : 2);
    app.stop();
  }
});
test("T-11 crash never reopens listeners even with replaced credentials", async (t) => {
  const { boundary, open, keys, db, subscribe } = await trial(t);
  await launch(boundary);
  await subscribe();
  db.post("orca", msg);
  const listen = async () => {
    assert.fail("opened");
  };
  const retry = { ...boundary, database: open, listen };
  for (const bearer of [keys.bearer, "replacement".repeat(4)]) {
    keys.bearer = bearer;
    await assert.rejects(launch(retry), /denied/);
  }
});

import * as runtime from "../src/runtime.ts";

test("T-11 offline inspection and withdrawal after exit or crash", async (t) => {
  for (const crash of [false, true]) {
    const { db, open, boundary, removed, clock, config, subscribe } = await trial(t);
    const app = await launch(boundary);
    await subscribe();
    db.post("orca", msg);
    if (!crash) app.stop();
    db.close();
    clock.ms = config.until + 1;
    const offline = {
      ...boundary,
      database: open,
      credentials: () => {
        throw Error("no secrets");
      },
      listen: async () => assert.fail(),
      execute: () => assert.fail(),
    };
    assert.throws(() => runtime.inspect(offline, () => true));
    const inspected = runtime.inspect(offline, () => false);
    assert.deepEqual(
      inspected.admin("jobs").map((j) => ("state" in j ? j.state : null)),
      ["held"],
    );
    assert.equal(inspected.admin("notices").length, 1);
    assert.throws(() => inspected.admin("bind"));
    assert.throws(() => inspected.withdraw(false));
    inspected.withdraw(true);
    assert.equal(removed(), true);
  }
});
test("T-01 stop during DNS prevents even starting the connection", async (t) => {
  const { boundary, net, subscribe } = await trial(t);
  const app = await launch(boundary);
  const resolve = net.resolve;
  let attempts = 0;
  net.resolve = async (host) => {
    app.stop();
    return resolve(host);
  };
  net.send = async () => {
    attempts++;
    throw Error();
  };
  assert.equal((await subscribe()).status, 503);
  assert.equal(attempts, 0);
});

import { createHash } from "node:crypto";

test("T-11 inspect interrupted initialization before subscription schema", async (t) => {
  const { db, boundary, open, removed, listeners } = await trial(t);
  assert.equal(
    db.sql.prepare("SELECT 1 FROM sqlite_schema WHERE name='subscriptions'").get(),
    undefined,
  );
  db.sql.exec("CREATE TABLE trial(config TEXT PRIMARY KEY,stopped INTEGER,pid INTEGER)");
  db.sql
    .prepare("INSERT INTO trial VALUES(?,0,?)")
    .run(createHash("sha256").update(boundary.read()).digest("hex"), process.pid);
  db.close();
  await assert.rejects(launch({ ...boundary, database: open }));
  const view = runtime.inspect({ ...boundary, database: open }, () => false);
  assert.equal(listeners.size, 0);
  assert.deepEqual(view.admin("jobs"), []);
  assert.deepEqual(view.admin("notices"), []);
  view.withdraw(true);
  assert.ok(removed());
});

import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { Ledger, type Registration } from "../src/ledger.ts";
import type { Verify } from "../src/storage.ts";

test("T-17 legacy launch and inspect share exclusive creation and copy inspection", async (t) => {
  const { boundary } = await trial(t);
  const root = mkdtempSync("../.workbench/tests/legacy-");
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = root + "/ledger.sqlite3",
    raw = boundary.read();
  writeFileSync(root + "/trial.json", raw, { mode: 0o600 });
  const opened: string[] = [];
  const b = {
    ...boundary,
    database: (current: () => Registration, verify?: Verify, config?: string) =>
      new Ledger(path, current, boundary.now, verify, {
        raw: config,
        exact: false,
        open(name) {
          opened.push(name);
          return new DatabaseSync(name);
        },
      }),
  };
  const app = await launch(b);
  app.stop();
  app.withdraw(true);
  const snapshot = () =>
    readdirSync(root)
      .sort()
      .map((name) => readFileSync(root + "/" + name));
  const before = snapshot();
  await assert.rejects(launch(b));
  assert.throws(() => runtime.inspect(b, () => true));
  assert.equal(opened.filter((name) => name === path).length, 1);
  assert.deepEqual(snapshot(), before);
  const view = runtime.inspect(b, () => false);
  assert.deepEqual(view.admin("jobs"), []);
  view.withdraw(true);
  assert.equal(opened.filter((name) => name === path).length, 2);
});

import { lifecycle } from "../src/drain.ts";

test("T-19 legacy inspect cannot adopt a b ledger", async (t) => {
  const { boundary, config } = await trial(t);
  const root = mkdtempSync("../.workbench/tests/mixed-");
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = `${root}/ledger.sqlite3`,
    raw = boundary.read();
  writeFileSync(`${root}/trial.json`, raw, { mode: 0o600 });
  const db = new Ledger(path, () => config, boundary.now);
  lifecycle(
    db,
    raw,
    () => {},
    () => {},
  );
  db.close();
  const before = readFileSync(path);
  const opened: string[] = [];
  const b = {
    ...boundary,
    database: (current: () => Registration, verify?: Verify) =>
      new Ledger(path, current, boundary.now, verify, {
        raw,
        exact: false,
        open(name) {
          opened.push(name);
          return new DatabaseSync(name);
        },
      }),
  };
  await assert.rejects(launch(b));
  assert.throws(() => runtime.inspect(b, () => false));
  assert.equal(opened.includes(path), false);
  assert.deepEqual(readFileSync(path), before);
  assert.deepEqual(readdirSync(root).sort(), ["ledger.sqlite3", "trial.json"]);
});
